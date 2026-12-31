import { TILE, beltPath } from './engine.js';

function belt(x, y, dir) {
  return { type: TILE.BELT, x, y, dir };
}

function splitter(x, y, dir, alt) {
  return { type: TILE.SPLITTER, x, y, dir, alt };
}

function sorter(x, y, dir, alt, color) {
  return { type: TILE.SORTER, x, y, dir, alt, color };
}

function bridge(x, y) {
  return { type: TILE.BRIDGE, x, y };
}

function wall(x, y) {
  return { type: TILE.WALL, x, y };
}

function spawner(x, y, dir, color, extra = {}) {
  return {
    type: TILE.SPAWNER,
    x,
    y,
    dir,
    color,
    interval: extra.interval ?? 3,
    limit: extra.limit ?? 3,
    phase: extra.phase ?? 0,
    sequence: extra.sequence ?? [color],
  };
}

function chute(x, y, color, quota) {
  return { type: TILE.CHUTE, x, y, color, quota };
}

export const LEVELS = [
  {
    id: '01',
    name: '直线启程',
    blurb: '把红色货箱沿直线送到同色收件口。先学会铺设传送带。',
    width: 9,
    height: 5,
    budget: 8,
    par: 7,
    allowed: ['belt'],
    tiles: [
      spawner(0, 2, 'E', 'red', { interval: 3, limit: 3 }),
      chute(8, 2, 'red', 3),
    ],
    solution: beltPath([[1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2]]),
  },
  {
    id: '02',
    name: '转角入库',
    blurb: '收件口不在同一行。用转弯把货箱送进仓库。',
    width: 9,
    height: 6,
    budget: 13,
    par: 10,
    allowed: ['belt'],
    tiles: [
      spawner(0, 1, 'E', 'blue', { interval: 3, limit: 3 }),
      chute(8, 4, 'blue', 3),
    ],
    solution: [
      ...beltPath([[1, 1], [2, 1], [3, 1], [4, 1], [4, 2], [4, 3], [4, 4], [5, 4], [6, 4], [7, 4]]),
    ],
  },
  {
    id: '03',
    name: '双色并行',
    blurb: '红蓝两条产线同时开工，互不干扰地送到各自收件口。',
    width: 9,
    height: 6,
    budget: 16,
    par: 14,
    allowed: ['belt'],
    tiles: [
      spawner(0, 1, 'E', 'red', { interval: 3, limit: 3 }),
      chute(8, 1, 'red', 3),
      spawner(0, 4, 'E', 'blue', { interval: 3, limit: 3 }),
      chute(8, 4, 'blue', 3),
    ],
    solution: [
      ...beltPath([[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1]]),
      ...beltPath([[1, 4], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4]]),
    ],
  },
  {
    id: '04',
    name: '一分为二',
    blurb: '分流器会把货箱轮流送往两个出口。上下两座红仓都要装满。',
    width: 10,
    height: 7,
    budget: 20,
    par: 17,
    allowed: ['belt', 'splitter'],
    tiles: [
      spawner(0, 3, 'E', 'red', { interval: 3, limit: 4 }),
      chute(9, 1, 'red', 2),
      chute(9, 5, 'red', 2),
    ],
    solution: [
      belt(1, 3, 'E'),
      belt(2, 3, 'E'),
      splitter(3, 3, 'N', 'S'),
      ...beltPath([[3, 2], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1]]),
      ...beltPath([[3, 4], [3, 5], [4, 5], [5, 5], [6, 5], [7, 5], [8, 5]]),
    ],
  },
  {
    id: '05',
    name: '按色分拣',
    blurb: '同一发件口会交替吐出红蓝货箱。颜色分拣器把它们送去不同仓库。',
    width: 10,
    height: 7,
    budget: 18,
    par: 15,
    allowed: ['belt', 'sorter'],
    tiles: [
      spawner(0, 3, 'E', 'red', { interval: 3, limit: 4, sequence: ['red', 'blue', 'red', 'blue'] }),
      chute(9, 3, 'red', 2),
      chute(9, 5, 'blue', 2),
    ],
    solution: [
      belt(1, 3, 'E'),
      belt(2, 3, 'E'),
      sorter(3, 3, 'E', 'S', 'red'),
      ...beltPath([[4, 3], [5, 3], [6, 3], [7, 3], [8, 3]]),
      ...beltPath([[3, 4], [3, 5], [4, 5], [5, 5], [6, 5], [7, 5], [8, 5]]),
    ],
  },
  {
    id: '06',
    name: '立体交叉',
    blurb: '两条产线必须十字交叉。立交桥让横向与纵向货箱各走各的桥面。',
    width: 9,
    height: 7,
    budget: 14,
    par: 11,
    allowed: ['belt', 'bridge'],
    tiles: [
      spawner(0, 3, 'E', 'red', { interval: 3, limit: 3 }),
      chute(8, 3, 'red', 3),
      spawner(4, 0, 'S', 'blue', { interval: 3, limit: 3 }),
      chute(4, 6, 'blue', 3),
    ],
    solution: [
      ...beltPath([[1, 3], [2, 3], [3, 3]]),
      bridge(4, 3),
      ...beltPath([[5, 3], [6, 3], [7, 3]]),
      ...beltPath([[4, 1], [4, 2]]),
      ...beltPath([[4, 4], [4, 5]]),
    ],
  },
  {
    id: '07',
    name: '绕开立柱',
    blurb: '车间立柱挡住了直线。绕路时注意别让货箱掉出传送带。',
    width: 10,
    height: 7,
    budget: 15,
    par: 12,
    allowed: ['belt'],
    tiles: [
      spawner(0, 3, 'E', 'yellow', { interval: 3, limit: 3 }),
      chute(9, 3, 'yellow', 3),
      wall(4, 2), wall(4, 3), wall(4, 4),
      wall(5, 3),
    ],
    solution: [
      ...beltPath([[1, 3], [2, 3], [3, 3], [3, 2], [3, 1], [4, 1], [5, 1], [6, 1], [6, 2], [6, 3], [7, 3], [8, 3]]),
    ],
  },
  {
    id: '08',
    name: '分拣过桥',
    blurb: '先按颜色分开，再让纵向黄线连续穿过红蓝两条产线。',
    width: 11,
    height: 8,
    budget: 26,
    par: 23,
    allowed: ['belt', 'sorter', 'bridge'],
    tiles: [
      spawner(0, 2, 'E', 'red', { interval: 3, limit: 4, sequence: ['red', 'blue', 'red', 'blue'] }),
      chute(10, 2, 'red', 2),
      chute(10, 6, 'blue', 2),
      spawner(8, 0, 'S', 'yellow', { interval: 4, limit: 2 }),
      chute(8, 7, 'yellow', 2),
    ],
    solution: [
      belt(1, 2, 'E'),
      belt(2, 2, 'E'),
      sorter(3, 2, 'E', 'S', 'red'),
      ...beltPath([[4, 2], [5, 2], [6, 2], [7, 2]]),
      bridge(8, 2),
      belt(9, 2, 'E'),
      ...beltPath([[3, 3], [3, 4], [3, 5], [3, 6], [4, 6], [5, 6], [6, 6], [7, 6]]),
      bridge(8, 6),
      belt(9, 6, 'E'),
      belt(8, 1, 'S'),
      ...beltPath([[8, 3], [8, 4], [8, 5]]),
    ],
  },
  {
    id: '09',
    name: '三口协同',
    blurb: '一座红仓、一座蓝仓，外加分流后的第二座红仓。零件预算开始收紧。',
    width: 11,
    height: 8,
    budget: 30,
    par: 27,
    allowed: ['belt', 'splitter', 'sorter'],
    tiles: [
      spawner(0, 2, 'E', 'red', { interval: 3, limit: 4, sequence: ['red', 'blue', 'red', 'blue'] }),
      spawner(0, 6, 'E', 'red', { interval: 3, limit: 2 }),
      chute(10, 1, 'red', 2),
      chute(10, 4, 'blue', 2),
      chute(10, 6, 'red', 2),
    ],
    solution: [
      belt(1, 2, 'E'),
      belt(2, 2, 'E'),
      sorter(3, 2, 'N', 'S', 'red'),
      ...beltPath([[3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [9, 1]]),
      ...beltPath([[3, 3], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [9, 4]]),
      ...beltPath([[1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [6, 6], [7, 6], [8, 6], [9, 6]]),
    ],
  },
  {
    id: '10',
    name: '总装考核',
    blurb: '立柱、分拣、分流与立交同时出现。用最少的零件让整座工坊转起来。',
    width: 12,
    height: 9,
    budget: 40,
    par: 36,
    allowed: ['belt', 'splitter', 'sorter', 'bridge'],
    tiles: [
      spawner(0, 2, 'E', 'red', { interval: 3, limit: 4, sequence: ['red', 'green', 'red', 'green'] }),
      spawner(0, 6, 'E', 'blue', { interval: 3, limit: 4 }),
      chute(11, 1, 'red', 2),
      chute(11, 7, 'green', 2),
      chute(11, 6, 'blue', 2),
      chute(6, 8, 'blue', 2),
      wall(4, 4), wall(5, 3), wall(8, 3), wall(8, 5),
    ],
    solution: [
      belt(1, 2, 'E'),
      belt(2, 2, 'E'),
      sorter(3, 2, 'N', 'S', 'red'),
      ...beltPath([[3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [9, 1], [10, 1]]),
      ...beltPath([[3, 3], [3, 4], [3, 5], [4, 5], [5, 5]]),
      belt(6, 5, 'S'),
      ...beltPath([[6, 7], [7, 7], [8, 7], [9, 7], [10, 7]]),
      belt(1, 6, 'E'),
      belt(2, 6, 'E'),
      splitter(3, 6, 'E', 'S'),
      ...beltPath([[4, 6], [5, 6]]),
      bridge(6, 6),
      ...beltPath([[7, 6], [8, 6], [9, 6], [10, 6]]),
      ...beltPath([[3, 7], [3, 8], [4, 8], [5, 8]]),
    ],
  },
];

export const SANDBOX_LEVEL = {
  id: 'sandbox',
  name: '自由沙盒',
  blurb: '自由放置发件口、收件口与全部零件，保存或载入 JSON 关卡。',
  width: 12,
  height: 8,
  budget: 80,
  par: 40,
  allowed: ['belt', 'splitter', 'sorter', 'bridge', 'spawner', 'chute', 'wall'],
  failOnError: true,
  tiles: [
    spawner(0, 3, 'E', 'red', { interval: 3, limit: 6 }),
    chute(11, 3, 'red', 6),
  ],
  solution: [],
};

export function getLevel(id) {
  if (id === 'sandbox') return SANDBOX_LEVEL;
  return LEVELS.find((level) => level.id === id) || LEVELS[0];
}

export function nextLevelId(id) {
  const index = LEVELS.findIndex((level) => level.id === id);
  if (index < 0 || index >= LEVELS.length - 1) return null;
  return LEVELS[index + 1].id;
}
