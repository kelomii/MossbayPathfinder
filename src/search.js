import { MinHeap } from './heap.js';
import { terrain } from './maps.js';

export const algorithms = {
  bfs: { label: 'BFS', explanation: '按层扩展，优先找步数最少的路线。' },
  dijkstra: { label: 'Dijkstra', explanation: '优先扩展累计代价 g 最小的格子。' },
  astar: { label: 'A*', explanation: '按 f = g + h 扩展，h 为到终点的曼哈顿距离。' },
};

function neighbors(cell, width, size) {
  const result = [];
  if (cell % width < width - 1) result.push(cell + 1);
  if (cell + width < size) result.push(cell + width);
  if (cell % width > 0) result.push(cell - 1);
  if (cell >= width) result.push(cell - width);
  return result;
}

function validate({ width, height, cells, start, goal }) {
  if (!Number.isInteger(width) || width < 1 || !Number.isInteger(height) || height < 1 ||
      !Array.isArray(cells) || cells.length !== width * height ||
      Array.from(cells).some(type => !Object.hasOwn(terrain, type))) {
    throw new Error('地图尺寸或地形无效');
  }
  for (const point of [start, goal]) {
    if (!Number.isInteger(point) || point < 0 || point >= cells.length || terrain[cells[point]].cost === null) {
      throw new Error('起点或终点不可用');
    }
  }
}

function manhattan(a, b, width) {
  return Math.abs((a % width) - (b % width)) + Math.abs(Math.floor(a / width) - Math.floor(b / width));
}

export function search(map, algorithm, { trace = false } = {}) {
  if (!Object.hasOwn(algorithms, algorithm)) throw new Error('未知算法');
  validate(map);
  const { width, cells, start, goal } = map;
  const distance = new Float64Array(cells.length).fill(Infinity);
  const parent = new Int32Array(cells.length).fill(-1);
  const closed = new Uint8Array(cells.length);
  const steps = [];
  const bfs = algorithm === 'bfs';
  const queue = [];
  let readIndex = 0;
  let serial = 0;
  let expanded = 0;
  const heap = bfs ? null : new MinHeap((a, b) =>
    a.f < b.f || (a.f === b.f && (a.h < b.h || (a.h === b.h && a.serial < b.serial))));

  function enqueue(cell, g) {
    if (bfs) {
      queue.push({ cell, g });
      return;
    }
    const h = algorithm === 'astar' ? manhattan(cell, goal, width) : 0;
    heap.push({ cell, g, h, f: g + h, serial: serial++ });
  }

  distance[start] = 0;
  enqueue(start, 0);
  while (bfs ? readIndex < queue.length : heap.size > 0) {
    const { cell, g } = bfs ? queue[readIndex++] : heap.pop();
    // 堆允许新旧条目共存，只接受当前最优的那条。
    if (closed[cell] || g !== distance[cell]) continue;
    closed[cell] = 1;
    expanded++;
    const event = trace ? { cell, g, opened: [] } : null;
    if (event) steps.push(event);
    if (cell === goal) {
      const path = [];
      let cost = 0;
      for (let point = goal; point !== -1; point = parent[point]) {
        path.push(point);
        if (point !== start) cost += terrain[cells[point]].cost;
      }
      path.reverse();
      return { path, cost, moves: path.length - 1, expanded, steps };
    }

    for (const next of neighbors(cell, width, cells.length)) {
      const cost = terrain[cells[next]].cost;
      if (cost === null || closed[next]) continue;
      const candidate = g + (bfs ? 1 : cost);
      if (candidate >= distance[next]) continue;
      distance[next] = candidate;
      parent[next] = cell;
      enqueue(next, candidate);
      if (event) event.opened.push(next);
    }
  }
  return { path: [], cost: null, moves: null, expanded, steps };
}
