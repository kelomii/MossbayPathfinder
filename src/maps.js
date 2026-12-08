export const terrain = {
  grass: { label: '草地', cost: 1, color: '#b0ca79', rgb: [176, 202, 121] },
  water: { label: '浅水', cost: 2, color: '#90c4c6', rgb: [144, 196, 198] },
  mud: { label: '泥滩', cost: 5, color: '#d4a66d', rgb: [212, 166, 109] },
  rock: { label: '岩石', cost: null, color: '#a2a597', rgb: [162, 165, 151] },
};

const symbols = { '.': 'grass', '~': 'water', m: 'mud', '#': 'rock', S: 'grass', G: 'grass' };

export function parseMap(rows) {
  if (!Array.isArray(rows) || !rows.length || typeof rows[0] !== 'string' || !rows[0].length) {
    throw new Error('地图必须包含至少一个格子');
  }
  const width = rows[0].length;
  let start = null;
  let goal = null;
  const cells = [];
  for (const row of rows) {
    if (typeof row !== 'string' || row.length !== width) throw new Error('地图各行必须等宽');
    for (const char of row) {
      if (!Object.hasOwn(symbols, char)) throw new Error(`未知地形 ${char}`);
      if (char === 'S') {
        if (start !== null) throw new Error('起点重复');
        start = cells.length;
      }
      if (char === 'G') {
        if (goal !== null) throw new Error('终点重复');
        goal = cells.length;
      }
      cells.push(symbols[char]);
    }
  }
  if (start === null || goal === null) throw new Error('地图必须包含起点和终点');
  return { width, height: rows.length, cells, start, goal };
}

export const scenarios = {
  bay: {
    label: '苔湾浅滩',
    rows: [
      '..............',
      '..#.......#...',
      '...~~~~~~~....',
      '..~~~~~~~~~~..',
      '..~mmmmmmmm~..',
      '.Smmmmmmmmm.G.',
      '..~~mmmmmm~~..',
      '...~~~~~~~~...',
      '..#..~~....#..',
      '..............',
    ],
  },
  field: {
    label: '环岛草径',
    rows: [
      '..............',
      '..............',
      '.....####.....',
      '.....####.....',
      '.S...####...G.',
      '.....####.....',
      '.....####.....',
      '..............',
      '..............',
      '..............',
    ],
  },
  closed: {
    label: '断开的堤坝',
    rows: [
      '.......#......',
      '.......#..~~..',
      '...~~..#..~~..',
      '..~~~~.#......',
      '.S~~~~.#....G.',
      '.......#......',
      '.mmm...#......',
      '..mm...#......',
      '.......#......',
      '.......#......',
    ],
  },
};

export function updateMap(map, cell, tool) {
  if (!Number.isInteger(cell) || cell < 0 || cell >= map.cells.length) return map;
  if (tool === 'start' || tool === 'goal') {
    if (map[tool] === cell || map.cells[cell] === 'rock') return map;
    return { ...map, [tool]: cell };
  }
  if (!Object.hasOwn(terrain, tool) || map.cells[cell] === tool) return map;
  if (tool === 'rock' && (cell === map.start || cell === map.goal)) return map;
  const cells = map.cells.slice();
  cells[cell] = tool;
  return { ...map, cells };
}
