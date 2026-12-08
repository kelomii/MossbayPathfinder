import base64
import json
import os
import pathlib
import subprocess
import tempfile
import time
import urllib.request

import websocket

ROOT = pathlib.Path(__file__).resolve().parents[1]
EDGE = pathlib.Path(os.environ.get("EDGE_BINARY", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"))
URL = "http://127.0.0.1:4173/"
PORT = 9451

def wait_for(func, timeout=8):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            value = func()
            if value:
                return value
        except (OSError, StopIteration):
            pass
        time.sleep(.08)
    raise RuntimeError("Timed out")

def tab():
    with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json/list", timeout=1) as resp:
        return next(info for info in json.load(resp) if info["type"] == "page")

def main():
    profile = tempfile.TemporaryDirectory(prefix="mossbay-edge-", ignore_cleanup_errors=True)
    proc = subprocess.Popen([
        str(EDGE), "--headless=new", "--no-first-run", "--disable-gpu", "--disable-extensions",
        f"--remote-debugging-port={PORT}",
        f"--user-data-dir={profile.name}", "about:blank",
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        ws = websocket.create_connection(wait_for(tab)["webSocketDebuggerUrl"], timeout=9, suppress_origin=True)
        seq = 0
        errors = []

        def send(method, **params):
            nonlocal seq
            seq += 1
            ws.send(json.dumps({"id": seq, "method": method, "params": params}))
            while True:
                result = json.loads(ws.recv())
                if result.get("method") == "Runtime.exceptionThrown":
                    errors.append(result["params"]["exceptionDetails"])
                if result.get("id") == seq:
                    if "error" in result:
                        raise RuntimeError(result)
                    return result["result"]

        def ev(expression):
            result = send("Runtime.evaluate", expression=expression, returnByValue=True)
            if "exceptionDetails" in result:
                raise RuntimeError(result["exceptionDetails"])
            return result["result"].get("value")

        def click(selector):
            ev(f"document.querySelector({json.dumps(selector)}).click()")

        def setting(selector, value, kind="change"):
            ev(f"""(() => {{const el = document.querySelector({json.dumps(selector)});
                el.value = {json.dumps(value)}; el.dispatchEvent(new Event('{kind}')); }})()""")

        def message():
            return ev("document.querySelector('#status').textContent")

        def table():
            return ev("[...document.querySelectorAll('tbody tr')].map(r => [...r.cells].map(c => c.textContent))")

        def screenshot(filename):
            time.sleep(.18)
            result = send("Page.captureScreenshot", format="png", captureBeyondViewport=False)
            (ROOT / "docs" / filename).write_bytes(base64.b64decode(result["data"]))

        def physical_cell(column, row):
            # 俯视且缩放为 1 时，地图中心、边距和比例由窗口尺寸决定。
            rect = ev("document.querySelector('canvas').getBoundingClientRect().toJSON()")
            scale = min((rect["width"] - 42) / 15, (rect["height"] - 51) / 10.9)
            x = rect["left"] + rect["width"] * .5 + (column - .5 - 7) * scale
            y = rect["top"] + rect["height"] * .51 + (row - .5 - 5) * scale
            send("Input.dispatchMouseEvent", type="mouseMoved", x=x, y=y)
            send("Input.dispatchMouseEvent", type="mousePressed", button="left", clickCount=1, x=x, y=y)
            send("Input.dispatchMouseEvent", type="mouseReleased", button="left", clickCount=1, x=x, y=y)

        send("Runtime.enable")
        send("Page.enable")
        send("Emulation.setDeviceMetricsOverride", width=1440, height=1010, deviceScaleFactor=1, mobile=False)
        send("Page.navigate", url=URL)
        wait_for(lambda: ev("document.querySelectorAll('#results tr').length") == 3)
        assert table() == [["BFS", "11", "47", "94"], ["Dijkstra", "19", "19", "121"], ["A*", "19", "19", "50"]]
        screenshot("mossbay-workbench.png")

        click("#step")
        assert "已扩展 1" in message() and "g = 0" in message()
        click("#step")
        assert "已扩展 2" in message()
        click("#back")
        assert "已扩展 1" in message()
        setting("#speed", "1", "input")
        click("#run")
        click("#run")
        paused = message()
        time.sleep(.3)
        assert message() == paused
        setting("#speed", "5", "input")
        click("#run")
        wait_for(lambda: "19 步，总代价 19" in message())
        screenshot("mossbay-search.png")
        click("#swim")
        wait_for(lambda: "小鸭已到达终点" in message(), timeout=7)

        click("#overhead")
        assert ev("document.querySelector('#overhead').getAttribute('aria-pressed')") == "true"
        before = ev("document.querySelector('canvas').toDataURL()")
        click("#rotate")
        time.sleep(.16)
        assert ev("document.querySelector('canvas').toDataURL()") != before
        bounds = ev("document.querySelector('canvas').getBoundingClientRect().toJSON()")
        x = bounds["left"] + bounds["width"] / 2
        y = bounds["top"] + bounds["height"] / 2
        time.sleep(.1)
        before_zoom = ev("document.querySelector('canvas').toDataURL()")
        send("Input.dispatchMouseEvent", type="mouseWheel", x=x, y=y, deltaX=0, deltaY=-100)
        time.sleep(.16)
        assert ev("document.querySelector('canvas').toDataURL()") != before_zoom
        send("Input.dispatchMouseEvent", type="mouseWheel", x=x, y=y, deltaX=0, deltaY=100)
        click("#overhead")
        time.sleep(.14)
        setting("#scenario", "closed")
        assert all(row[1:3] == ["—", "—"] for row in table())
        click("#run")
        wait_for(lambda: "无法到达" in message())
        assert ev("document.querySelector('#swim').disabled")
        click('[data-brush="grass"]')
        physical_cell(8, 5)
        assert "已更新 8 列 5 行" in message(), message()
        assert table()[-1] == ["A*", "13", "13", "16"]
        click('[data-brush="rock"]')
        physical_cell(2, 5)
        assert "不能画成岩石" in message()

        click('[data-brush="start"]')
        ev("document.querySelector('canvas').focus()")
        send("Input.dispatchKeyEvent", type="keyDown", key="Home")
        send("Input.dispatchKeyEvent", type="keyDown", key="ArrowDown")
        send("Input.dispatchKeyEvent", type="keyDown", key="Enter")
        assert "已更新 2 列 6 行" in message()
        click("#reset")
        assert all(row[1:3] == ["—", "—"] for row in table())
        setting("#scenario", "field")
        assert table()[-1] == ["A*", "17", "17", "35"]
        setting("#algorithm", "bfs")
        assert ev("document.querySelector('tr.active th').textContent") == "BFS"
        send("Emulation.setDeviceMetricsOverride", width=390, height=844, deviceScaleFactor=1, mobile=False)
        time.sleep(.15)
        assert ev("document.documentElement.scrollWidth === document.documentElement.clientWidth")
        assert not errors, errors
        print("Edge browser passed: table, step/back, pause/resume, duck arrival, rotate/overhead, unreachable,")
        print("physical click to open dam, endpoint validation, keyboard editing, reset, narrow viewport, no JS exceptions")
        ws.close()
    finally:
        if proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=5)
        profile.cleanup()

if __name__ == "__main__":
    main()
