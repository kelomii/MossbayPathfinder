import { parseMap, scenarios, updateMap } from '../src/maps.js';
import { algorithms, search } from '../src/search.js';

const examples = Object.values(scenarios).map(({ label, rows }) => [label, parseMap(rows)]);
const sealed = parseMap(scenarios.closed.rows);
examples.push(['堤坝开放 (8 列 5 行)', updateMap(sealed, 4 * sealed.width + 7, 'grass')]);

console.log('地图\t算法\t步数\t代价\t扩展节点');
for (const [name, map] of examples) {
  for (const [id, { label }] of Object.entries(algorithms)) {
    const { moves, cost, expanded } = search(map, id);
    console.log([name, label, moves ?? '无路线', cost ?? '—', expanded].join('\t'));
  }
}
