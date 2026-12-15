import { scenarios, terrain, parseMap, updateMap } from './maps.js';
import { algorithms, search } from './search.js';
import { PondScene } from './scene.js';

const byId = id => document.getElementById(id);
const canvas = byId('scene');
const scene = new PondScene(canvas);
const scenarioSelect = byId('scenario');
const algorithmSelect = byId('algorithm');
const status = byId('status');
const run = byId('run');
const step = byId('step');
const back = byId('back');
const swim = byId('swim');
const speed = byId('speed');
const coordinate = byId('coordinate');
const tools = {
  ...terrain,
  start: { label: '起点', color: '#f5c75a' },
  goal: { label: '终点', color: '#49755b' },
};

let map = parseMap(scenarios.bay.rows);
let brush = 'rock';
let cursor = null;
let trace = null;
let comparison = null;
let frame = 0;
let playing = false;
let lastStep = 0;
let swimAt = null;
let duck = null;
let redraw = true;

for (const [key, { label }] of Object.entries(scenarios)) scenarioSelect.add(new Option(label, key));
for (const [key, { label }] of Object.entries(algorithms)) algorithmSelect.add(new Option(label, key));
algorithmSelect.value = 'astar';

for (const [key, tool] of Object.entries(tools)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.brush = key;
  button.setAttribute('aria-pressed', String(key === brush));
  button.style.setProperty('--swatch', tool.color);
  const swatch = document.createElement('i');
  swatch.setAttribute('aria-hidden', 'true');
  button.append(swatch, tool.label);
  if ('cost' in tool) {
    const detail = document.createElement('small');
    detail.textContent = tool.cost ?? '阻挡';
    button.append(detail);
  }
  button.addEventListener('click', () => {
    byId('brushes').querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-pressed', 'true');
    brush = key;
  });
  byId('brushes').append(button);
}

function compare() {
  comparison = Object.keys(algorithms).map(id => [id, search(map, id)]);
  renderComparison();
}

function renderComparison() {
  const rows = comparison.map(([key, result]) => {
    const row = document.createElement('tr');
    row.classList.toggle('active', key === algorithmSelect.value);
    const label = document.createElement('th');
    label.scope = 'row';
    label.textContent = algorithms[key].label;
    row.append(label);
    for (const value of [result.moves, result.cost, result.expanded]) {
      const cell = row.insertCell();
      cell.textContent = value ?? '—';
    }
    return row;
  });
  byId('results').replaceChildren(...rows);
}

function completed() {
  return trace !== null && frame === trace.steps.length;
}

function controls() {
  run.lastChild.textContent = playing ? ' 暂停搜索' : completed() ? ' 重新搜索' :
    frame ? ' 继续搜索' : ' 开始搜索';
  run.firstElementChild.textContent = playing ? 'Ⅱ' : '▶';
  back.disabled = frame === 0;
  step.disabled = completed();
  swim.disabled = !completed() || trace.path.length < 2;
  swim.textContent = swimAt !== null ? '停止小鸭动画' : '播放小鸭路线';
}

function stopDuck() {
  swimAt = null;
  duck = null;
}

function resetSearch(message = '选好算法后开始搜索。') {
  trace = null;
  frame = 0;
  playing = false;
  stopDuck();
  status.textContent = message;
  controls();
  redraw = true;
}

function prepare() {
  if (!trace) trace = search(map, algorithmSelect.value, { trace: true });
}

function advance(amount, announce = true) {
  prepare();
  frame = Math.max(0, Math.min(trace.steps.length, frame + amount));
  if (completed()) {
    playing = false;
    status.textContent = trace.path.length
      ? `已找到路线 · ${trace.moves} 步，总代价 ${trace.cost}。`
      : `无法到达 · 已扩展 ${trace.expanded} 个格子。`;
  } else if (announce) {
    const event = trace.steps[frame - 1];
    status.textContent = event
      ? `已扩展 ${frame} 格 · 当前 ${position(event.cell)}，g = ${event.g}。`
      : '已回到搜索起点。';
  }
  controls();
  redraw = true;
}

function draw() {
  const visited = new Set();
  const frontier = new Set(trace ? [map.start] : []);
  for (let i = 0; i < frame; i++) {
    const event = trace.steps[i];
    visited.add(event.cell);
    frontier.delete(event.cell);
    for (const cell of event.opened) frontier.add(cell);
  }
  scene.draw(map, {
    visited, frontier, cursor, duck,
    path: completed() ? trace.path : [],
    current: frame ? trace.steps[frame - 1].cell : null,
  });
}

function position(cell) {
  return `${cell % map.width + 1} 列 ${Math.floor(cell / map.width) + 1} 行`;
}

function showCoordinate(cell) {
  coordinate.textContent = cell === null ? `${map.width} × ${map.height}`
    : `${position(cell)} · ${terrain[map.cells[cell]].label}`;
}

function paint(cell) {
  if (cell === null) return;
  const next = updateMap(map, cell, brush);
  if (next === map) {
    status.textContent = brush === 'rock' && (cell === map.start || cell === map.goal)
      ? '起点和终点不能画成岩石。'
      : ((brush === 'start' || brush === 'goal') && map.cells[cell] === 'rock')
        ? '请把起点或终点放在可通行格。' : '该格已是当前设置。';
    return;
  }
  map = next;
  resetSearch(`已更新 ${position(cell)} · ${tools[brush].label}。`);
  compare();
  showCoordinate(cell);
}

function pointerCell(event) {
  const bounds = canvas.getBoundingClientRect();
  return scene.hit(event.clientX - bounds.left, event.clientY - bounds.top, map);
}

canvas.addEventListener('pointermove', event => {
  scene.hover = pointerCell(event);
  showCoordinate(scene.hover ?? cursor);
  redraw = true;
});
canvas.addEventListener('pointerleave', () => {
  scene.hover = null;
  showCoordinate(cursor);
  redraw = true;
});
canvas.addEventListener('click', event => {
  const cell = pointerCell(event);
  if (cell === null) return;
  cursor = cell;
  paint(cell);
});
canvas.addEventListener('keydown', event => {
  const offsets = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (!Object.hasOwn(offsets, event.key) && !['Enter', ' ', 'Home'].includes(event.key)) return;
  event.preventDefault();
  scene.hover = null;
  cursor ??= map.start;
  if (event.key === 'Home') cursor = map.start;
  else if (Object.hasOwn(offsets, event.key)) {
    const [dx, dz] = offsets[event.key];
    const x = Math.max(0, Math.min(map.width - 1, cursor % map.width + dx));
    const z = Math.max(0, Math.min(map.height - 1, Math.floor(cursor / map.width) + dz));
    cursor = z * map.width + x;
  } else paint(cursor);
  showCoordinate(cursor);
  redraw = true;
});
canvas.addEventListener('wheel', event => {
  if (event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  scene.zoom = Math.min(1.28, Math.max(.7, scene.zoom - Math.sign(event.deltaY) * .055));
  scene.hover = null;
  redraw = true;
}, { passive: false });

function loadScenario() {
  map = parseMap(scenarios[scenarioSelect.value].rows);
  cursor = null;
  scene.hover = null;
  showCoordinate(null);
  resetSearch();
  compare();
}

scenarioSelect.addEventListener('change', loadScenario);
byId('reset').addEventListener('click', loadScenario);
algorithmSelect.addEventListener('change', () => {
  byId('explanation').textContent = algorithms[algorithmSelect.value].explanation;
  resetSearch();
  renderComparison();
});
run.addEventListener('click', () => {
  if (playing) {
    playing = false;
    advance(0, frame > 0);
    if (frame === 0) status.textContent = '已暂停，尚未扩展任何格子。';
    return;
  }
  if (completed()) resetSearch();
  prepare();
  playing = true;
  lastStep = performance.now();
  status.textContent = '正在播放搜索过程。';
  controls();
});
back.addEventListener('click', () => {
  playing = false;
  stopDuck();
  advance(-1);
});
step.addEventListener('click', () => {
  playing = false;
  stopDuck();
  advance(1);
});
swim.addEventListener('click', () => {
  if (swimAt !== null) stopDuck();
  else swimAt = performance.now();
  controls();
  redraw = true;
});

const overhead = byId('overhead');
overhead.addEventListener('click', () => {
  scene.top = !scene.top;
  overhead.setAttribute('aria-pressed', String(scene.top));
  redraw = true;
});
byId('rotate').addEventListener('click', () => {
  scene.top = false;
  scene.angle = (scene.angle + Math.PI / 4) % (2 * Math.PI);
  overhead.setAttribute('aria-pressed', 'false');
  redraw = true;
});
new ResizeObserver(() => { redraw = true; }).observe(canvas);

function animateDuck(now) {
  const path = trace.path;
  const at = Math.min((now - swimAt) / 190, path.length - 1);
  const index = Math.min(Math.floor(at), path.length - 2);
  const from = path[index];
  const to = path[index + 1];
  const t = at - index;
  const dx = (to % map.width) - (from % map.width);
  const dz = Math.floor(to / map.width) - Math.floor(from / map.width);
  const facing = scene.top ? dx : dx * Math.cos(scene.angle) - dz * Math.sin(scene.angle);
  duck = {
    x: from % map.width + dx * t + .5,
    z: Math.floor(from / map.width) + dz * t + .5,
    facing: facing === 0 ? (duck?.facing ?? 1) : Math.sign(facing),
  };
  if (at === path.length - 1) {
    swimAt = null;
    controls();
    status.textContent = '小鸭已到达终点。';
  }
  redraw = true;
}

function animate(now) {
  const interval = [260, 140, 68, 32, 12][speed.value - 1];
  if (playing && now - lastStep >= interval) {
    const count = Math.floor((now - lastStep) / interval);
    lastStep += count * interval;
    advance(count, false);
  }
  if (swimAt !== null) animateDuck(now);
  if (redraw) {
    redraw = false;
    draw();
  }
  requestAnimationFrame(animate);
}

byId('explanation').textContent = algorithms[algorithmSelect.value].explanation;
controls();
compare();
requestAnimationFrame(animate);
