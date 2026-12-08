import test from 'node:test';
import assert from 'node:assert/strict';
import { MinHeap } from '../src/heap.js';
import { algorithms, search } from '../src/search.js';
import { parseMap, scenarios, terrain, updateMap } from '../src/maps.js';

const ids = Object.keys(algorithms);

function adjacent(a, b, width) {
  return Math.abs(a % width - b % width) + Math.abs(Math.floor(a / width) - Math.floor(b / width)) === 1;
}

// 全量松弛所有成对格子的参照实现。只用于小图测试。
function oracle(map, weighted) {
  const distance = Array(map.cells.length).fill(Infinity);
  distance[map.start] = 0;
  for (let pass = 1; pass < distance.length; pass++) {
    for (let from = 0; from < distance.length; from++) {
      if (!Number.isFinite(distance[from])) continue;
      for (let to = 0; to < distance.length; to++) {
        const cost = terrain[map.cells[to]].cost;
        if (cost === null || !adjacent(from, to, map.width)) continue;
        distance[to] = Math.min(distance[to], distance[from] + (weighted ? cost : 1));
      }
    }
  }
  return Number.isFinite(distance[map.goal]) ? distance[map.goal] : null;
}

function checkPath(map, result) {
  if (result.moves === null) {
    assert.deepEqual(result.path, []);
    assert.equal(result.cost, null);
    return;
  }
  assert.equal(result.path[0], map.start);
  assert.equal(result.path.at(-1), map.goal);
  assert.equal(result.moves, result.path.length - 1);
  assert.equal(new Set(result.path).size, result.path.length);
  let cost = 0;
  for (let i = 1; i < result.path.length; i++) {
    assert.ok(adjacent(result.path[i - 1], result.path[i], map.width));
    const price = terrain[map.cells[result.path[i]]].cost;
    assert.notEqual(price, null);
    cost += price;
  }
  assert.equal(result.cost, cost);
}

test('最小堆覆盖空堆、重复优先级和交错压入弹出', () => {
  const heap = new MinHeap((a, b) => a < b);
  assert.equal(heap.pop(), undefined);
  for (const value of [9, 3, 7, 3, 4]) heap.push(value);
  assert.equal(heap.pop(), 3);
  heap.push(1);
  assert.equal(heap.size, 5);
  assert.deepEqual(Array.from({ length: 5 }, () => heap.pop()), [1, 3, 4, 7, 9]);
  assert.equal(heap.size, 0);
});

test('默认地图区分最少步数和最低代价，保留可复现的扩展数', () => {
  const map = parseMap(scenarios.bay.rows);
  assert.deepEqual(ids.map(id => {
    const result = search(map, id);
    checkPath(map, result);
    return [result.moves, result.cost, result.expanded];
  }), [[11, 47, 94], [19, 19, 121], [19, 19, 50]]);
});

test('单位代价地图的三种算法得到相同步数和代价', () => {
  const map = parseMap(scenarios.field.rows);
  for (const id of ids) {
    const result = search(map, id);
    assert.equal(result.moves, 17);
    assert.equal(result.cost, 17);
    checkPath(map, result);
  }
});

test('没有路线时正常终止，打开堤坝唯一缺口后恢复可达', () => {
  const blocked = parseMap(scenarios.closed.rows);
  for (const id of ids) {
    const result = search(blocked, id, { trace: true });
    assert.equal(result.moves, null);
    assert.equal(result.expanded, 70);
    checkPath(blocked, result);
    const opened = updateMap(blocked, 4 * blocked.width + 7, 'grass');
    const changed = search(opened, id);
    assert.ok(changed.path.includes(4 * blocked.width + 7));
    checkPath(opened, changed);
  }
});

test('单格和起终点重合的代价均为零', () => {
  const map = { width: 1, height: 1, cells: ['mud'], start: 0, goal: 0 };
  for (const id of ids) {
    assert.deepEqual(search(map, id, { trace: true }), {
      path: [0], moves: 0, cost: 0, expanded: 1, steps: [{ cell: 0, g: 0, opened: [] }],
    });
  }
});

test('四邻接不会跨行绕接，且代价包括进入的终点地形', () => {
  const map = parseMap(['#S', 'G#']);
  for (const id of ids) {
    assert.equal(search(map, id).cost, null);
    const adjacentMap = updateMap(parseMap(['SG']), 1, 'mud');
    assert.equal(search(adjacentMap, id).cost, 5);
  }
});

test('非法地图与算法可诊断，非法画笔操作不覆盖端点', () => {
  const map = parseMap(['S#G']);
  for (const rows of [[], ['S', 'G.'], ['S?G'], ['SSG'], ['SGG'], ['S..']]) {
    assert.throws(() => parseMap(rows));
  }
  assert.throws(() => search({ ...map, cells: ['grass'] }, 'bfs'), /尺寸/);
  assert.throws(() => search({ ...map, start: 1 }, 'bfs'), /起点/);
  assert.throws(() => search(map, 'missing'), /算法/);
  assert.equal(updateMap(map, 0, 'rock'), map);
  assert.equal(updateMap(map, 1, 'start'), map);
  assert.equal(updateMap(map, -1, 'grass'), map);
  assert.equal(updateMap(map, 1, 'missing'), map);
  assert.notEqual(updateMap(map, 1, 'grass').cells, map.cells);
  assert.equal(map.cells[1], 'rock');
});

test('扩展事件可重播，每次都从待扩展集合中移除一个唯一格子', () => {
  const map = parseMap(scenarios.bay.rows);
  for (const id of ids) {
    const result = search(map, id, { trace: true });
    const frontier = new Set([map.start]);
    const visited = new Set();
    for (const { cell, opened } of result.steps) {
      assert.ok(frontier.delete(cell));
      assert.ok(!visited.has(cell));
      visited.add(cell);
      for (const next of opened) {
        assert.ok(adjacent(cell, next, map.width));
        assert.ok(!visited.has(next));
        frontier.add(next);
      }
    }
    assert.equal(visited.size, result.expanded);
    assert.equal(result.steps.at(-1).cell, map.goal);
  }
});

test('80 张固定种子小图同独立松弛实现逐例交叉核对', () => {
  let seed = 20261208;
  const rand = n => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed >>> 8) % n;
  };
  for (let i = 0; i < 80; i++) {
    const width = 2 + rand(5);
    const height = 1 + rand(5);
    const cells = Array.from({ length: width * height }, () => ['grass', 'water', 'mud', 'rock'][rand(4)]);
    const start = rand(cells.length);
    const goal = rand(cells.length);
    cells[start] = cells[goal] = 'grass';
    const map = { width, height, cells, start, goal };
    const moves = oracle(map, false);
    const cost = oracle(map, true);
    for (const id of ids) {
      const result = search(map, id);
      assert.equal(id === 'bfs' ? result.moves : result.cost, id === 'bfs' ? moves : cost, `图 ${i} / ${id}`);
      checkPath(map, result);
    }
  }
});
