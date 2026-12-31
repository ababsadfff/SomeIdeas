import { gx, gy, CRANK_LEN } from './constants.js';

function drive(id, x, y, teeth, rpm, dir, layer = 0) {
  return { id, type: 'drive', x: gx(x), y: gy(y), teeth, rpm, dir, layer, fixed: true };
}

function machine(id, kind, x, y, teeth, targetRpm, targetDir, layer = 0) {
  return {
    id,
    type: 'machine',
    kind,
    x: gx(x),
    y: gy(y),
    teeth,
    targetRpm,
    targetDir,
    layer,
    fixed: true,
  };
}

function gear(id, x, y, teeth, layer = 0) {
  return { id, type: 'gear', x: gx(x), y: gy(y), teeth, layer };
}

function pulley(id, x, y, radius) {
  return { id, type: 'pulley', x: gx(x), y: gy(y), radius };
}

function belt(id, a, b, crossed) {
  return { id, type: 'belt', a, b, crossed };
}

function crank(id, mountId, x, y) {
  return { id, type: 'crank', mountId, x: gx(x), y: gy(y), length: CRANK_LEN };
}

function rod(id, a, b, crossed, length) {
  return { id, type: 'rod', a, b, crossed, length };
}

/**
 * Ten progressive levels. Coordinates are grid cells.
 * Solutions are complete part lists that tests apply and verify.
 */
export const LEVELS = [
  {
    id: 'lv1',
    index: 1,
    title: '初绽水车',
    machine: 'fountain',
    hint: '发条与水车隔着一段空隙。放入一只十六齿齿轮，让它同时咬合两端。两次咬合会保持顺时针。',
    inventory: { gear16: 1 },
    fixed: [
      drive(1, 10, 16, 16, 24, 1),
      machine(2, 'fountain', 26, 16, 16, 24, 1),
    ],
    solution: [gear(3, 18, 16, 16)],
  },
  {
    id: 'lv2',
    index: 2,
    title: '减速花钟',
    machine: 'clock',
    hint: '花钟需要更慢的顺时针。先用十六齿咬合八齿发条，再让十六齿去推动二十四齿花钟。',
    inventory: { gear16: 1 },
    fixed: [
      drive(1, 8, 16, 8, 48, 1),
      machine(2, 'clock', 24, 16, 24, 16, 1),
    ],
    solution: [gear(3, 14, 16, 16)],
  },
  {
    id: 'lv3',
    index: 3,
    title: '反向磨坊',
    machine: 'mill',
    hint: '磨坊要逆时针。奇数次咬合才会换向，请用两只十六齿齿轮排成一列。',
    inventory: { gear16: 2 },
    fixed: [
      drive(1, 8, 16, 16, 36, 1),
      machine(2, 'mill', 32, 16, 16, 36, -1),
    ],
    solution: [gear(3, 16, 16, 16), gear(4, 24, 16, 16)],
  },
  {
    id: 'lv4',
    index: 4,
    title: '开口皮带',
    machine: 'sprinkler',
    hint: '把滑轮叠在发条与花洒的轴心上，再用开口皮带相连。开口皮带保持同向。',
    inventory: { pulley40: 2, belt: 1 },
    fixed: [
      drive(1, 12, 16, 16, 30, 1),
      machine(2, 'sprinkler', 32, 16, 16, 30, 1),
    ],
    solution: [
      pulley(3, 12, 16, 40),
      pulley(4, 32, 16, 40),
      belt(5, 3, 4, false),
    ],
  },
  {
    id: 'lv5',
    index: 5,
    title: '交叉换向',
    machine: 'fountain',
    hint: '水车需要逆时针。交叉皮带会反向，轮径相同则转速不变。可点选皮带切换开口/交叉。',
    inventory: { pulley40: 2, belt: 1 },
    fixed: [
      drive(1, 12, 15, 16, 28, 1),
      machine(2, 'fountain', 30, 18, 16, 28, -1),
    ],
    solution: [
      pulley(3, 12, 15, 40),
      pulley(4, 30, 18, 40),
      belt(5, 3, 4, true),
    ],
  },
  {
    id: 'lv6',
    index: 6,
    title: '曲柄花洒',
    machine: 'sprinkler',
    hint: '中间没有齿轮可走。在发条与花洒上各装一只等长曲柄，再用连杆接通。平行连杆保持同向同速。',
    inventory: { crank: 2, rod: 1 },
    fixed: [
      drive(1, 12, 12, 16, 20, 1),
      machine(2, 'sprinkler', 30, 20, 16, 20, 1),
    ],
    solution: [
      crank(3, 1, 12, 12),
      crank(4, 2, 30, 20),
      rod(5, 3, 4, false, Math.hypot(gx(18), gy(8))),
    ],
  },
  {
    id: 'lv7',
    index: 7,
    title: '复合减速',
    machine: 'clock',
    hint: '单级减速不够慢。把二十四齿放在下层咬合发条，再把八齿叠到上层去推花钟。点选齿轮可切换层次。',
    inventory: { gear24: 1, gear8: 1 },
    fixed: [
      drive(1, 8, 16, 8, 72, 1, 0),
      machine(2, 'clock', 24, 16, 24, 8, 1, 1),
    ],
    solution: [gear(3, 16, 16, 24, 0), gear(4, 16, 16, 8, 1)],
  },
  {
    id: 'lv8',
    index: 8,
    title: '避开卡死',
    machine: 'mill',
    hint: '三只互相咬合的齿轮会形成奇数闭环而卡死。请把两只十二齿齿轮排成直线，不要围成三角。',
    inventory: { gear12: 2 },
    fixed: [
      drive(1, 8, 16, 12, 30, 1),
      machine(2, 'mill', 26, 16, 12, 30, -1),
    ],
    solution: [gear(3, 14, 16, 12), gear(4, 20, 16, 12)],
  },
  {
    id: 'lv9',
    index: 9,
    title: '双机并联',
    machine: 'fountain',
    hint: '水车已能与发条直接咬合而换向。风铃磨坊在上方，需要一只十六齿惰轮才能保持顺时针。',
    inventory: { gear16: 1 },
    fixed: [
      drive(1, 16, 18, 16, 24, 1),
      machine(2, 'fountain', 24, 18, 16, 24, -1),
      machine(3, 'mill', 16, 2, 16, 24, 1),
    ],
    solution: [gear(4, 16, 10, 16)],
  },
  {
    id: 'lv10',
    index: 10,
    title: '花园交响',
    machine: 'clock',
    hint: '花钟要减速到十六转；水车要逆时针原速。上方用十六齿过渡，右侧让八齿水车直接咬合发条。',
    inventory: { gear16: 1 },
    fixed: [
      drive(1, 10, 18, 8, 48, 1),
      machine(2, 'clock', 10, 2, 24, 16, 1),
      machine(3, 'fountain', 14, 18, 8, 48, -1),
    ],
    solution: [gear(4, 10, 12, 16)],
  },
];

export function getLevel(id) {
  return LEVELS.find((lv) => lv.id === id) || LEVELS[0];
}

export function levelWorld(level, extraParts = []) {
  const parts = [...level.fixed.map((p) => ({ ...p })), ...extraParts.map((p) => ({ ...p }))];
  const nextId = parts.reduce((m, p) => Math.max(m, p.id), 0) + 1;
  return { parts, nextId };
}

export function applySolution(level) {
  return levelWorld(level, level.solution);
}

export function inventoryCatalog() {
  return {
    gear8: { type: 'gear', teeth: 8, label: '8齿齿轮' },
    gear12: { type: 'gear', teeth: 12, label: '12齿齿轮' },
    gear16: { type: 'gear', teeth: 16, label: '16齿齿轮' },
    gear24: { type: 'gear', teeth: 24, label: '24齿齿轮' },
    pulley30: { type: 'pulley', radius: 30, label: '小滑轮' },
    pulley40: { type: 'pulley', radius: 40, label: '中滑轮' },
    pulley50: { type: 'pulley', radius: 50, label: '大滑轮' },
    belt: { type: 'belt', label: '皮带' },
    crank: { type: 'crank', label: '曲柄' },
    rod: { type: 'rod', label: '连杆' },
  };
}

export const SANDBOX_INVENTORY = {
  gear8: 12,
  gear12: 12,
  gear16: 12,
  gear24: 8,
  pulley30: 8,
  pulley40: 8,
  pulley50: 6,
  belt: 8,
  crank: 8,
  rod: 8,
};
