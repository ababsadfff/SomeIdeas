import { gx, gy, CRANK_LEN } from './constants.js';

function d(id, x, y, teeth, rpm, dir) {
  return { id, type: 'drive', x: gx(x), y: gy(y), teeth, rpm, dir, fixed: false };
}
function m(id, kind, x, y, teeth, targetRpm, targetDir) {
  return {
    id,
    type: 'machine',
    kind,
    x: gx(x),
    y: gy(y),
    teeth,
    targetRpm,
    targetDir,
    fixed: false,
  };
}
function g(id, x, y, teeth) {
  return { id, type: 'gear', x: gx(x), y: gy(y), teeth };
}
function p(id, x, y, radius) {
  return { id, type: 'pulley', x: gx(x), y: gy(y), radius };
}

export const PRESETS = [
  {
    id: 'idler',
    title: '惰轮同向',
    blurb: '两只十六齿夹一只惰轮，水车保持顺时针。',
    world: {
      nextId: 5,
      parts: [
        d(1, 10, 16, 16, 24, 1),
        g(2, 18, 16, 16),
        m(3, 'fountain', 26, 16, 16, 24, 1),
      ],
    },
  },
  {
    id: 'reverse',
    title: '双齿换向',
    blurb: '发条直接咬合磨坊，转向相反。',
    world: {
      nextId: 3,
      parts: [
        d(1, 14, 16, 16, 30, 1),
        m(2, 'mill', 22, 16, 16, 30, -1),
      ],
    },
  },
  {
    id: 'open-belt',
    title: '开口皮带',
    blurb: '等径滑轮与开口皮带，花洒同向运转。',
    world: {
      nextId: 6,
      parts: [
        d(1, 12, 16, 16, 26, 1),
        p(2, 12, 16, 40),
        p(3, 32, 16, 40),
        { id: 4, type: 'belt', a: 2, b: 3, crossed: false },
        m(5, 'sprinkler', 32, 16, 16, 26, 1),
      ],
    },
  },
  {
    id: 'cross-belt',
    title: '交叉皮带',
    blurb: '交叉皮带让花钟逆时针旋转。',
    world: {
      nextId: 6,
      parts: [
        d(1, 12, 14, 16, 22, 1),
        p(2, 12, 14, 40),
        p(3, 30, 18, 50),
        { id: 4, type: 'belt', a: 2, b: 3, crossed: true },
        m(5, 'clock', 30, 18, 16, 17.6, -1),
      ],
    },
  },
  {
    id: 'jam-triangle',
    title: '三角卡死',
    blurb: '八齿、十六齿、二十四齿围成直角闭环，求解器会报卡死。',
    world: {
      nextId: 5,
      parts: [
        d(1, 16, 20, 8, 24, 1),
        g(2, 22, 20, 16),
        g(3, 16, 12, 24),
      ],
    },
  },
  {
    id: 'compound',
    title: '复合减速',
    blurb: '同轴大小齿轮把七十二转降到八转。',
    world: {
      nextId: 5,
      parts: [
        d(1, 8, 16, 8, 72, 1),
        { ...g(2, 16, 16, 24), layer: 0 },
        { ...g(3, 16, 16, 8), layer: 1 },
        { ...m(4, 'clock', 24, 16, 24, 8, 1), layer: 1 },
      ],
    },
  },
  {
    id: 'linkage',
    title: '曲柄连杆',
    blurb: '等长曲柄与平行连杆，花洒同向跟随。',
    world: {
      nextId: 6,
      parts: [
        d(1, 12, 12, 16, 18, 1),
        { id: 2, type: 'crank', mountId: 1, x: gx(12), y: gy(12), length: CRANK_LEN },
        { id: 3, type: 'crank', mountId: 5, x: gx(30), y: gy(20), length: CRANK_LEN },
        {
          id: 4,
          type: 'rod',
          a: 2,
          b: 3,
          crossed: false,
          length: Math.hypot(gx(18), gy(8)),
        },
        m(5, 'sprinkler', 30, 20, 16, 18, 1),
      ],
    },
  },
  {
    id: 'garden',
    title: '花园全开',
    blurb: '齿轮、皮带与花钟、水车一起转动。',
    world: {
      nextId: 9,
      parts: [
        d(1, 10, 18, 8, 48, 1),
        g(2, 10, 12, 16),
        m(3, 'clock', 10, 2, 24, 16, 1),
        m(4, 'fountain', 14, 18, 8, 48, -1),
        p(5, 10, 18, 30),
        p(6, 28, 18, 30),
        { id: 7, type: 'belt', a: 5, b: 6, crossed: false },
        m(8, 'sprinkler', 28, 18, 16, 48, 1),
      ],
    },
  },
];

export function getPreset(id) {
  return PRESETS.find((p) => p.id === id) || PRESETS[0];
}
