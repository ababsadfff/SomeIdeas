/**
 * 季节与昼夜调色板。
 */

export const SEASONS = {
  spring: { id: 'spring', name: '春', label: '春 Spring' },
  summer: { id: 'summer', name: '夏', label: '夏 Summer' },
  autumn: { id: 'autumn', name: '秋', label: '秋 Autumn' },
  winter: { id: 'winter', name: '冬', label: '冬 Winter' },
};

export const SEASON_IDS = Object.keys(SEASONS);

const SEASON_COLORS = {
  spring: {
    grass: ['#7ec86a', '#6bb85c', '#8fd478', '#5eaa52'],
    grassDark: '#4e9446',
    dirt: '#c4a06a',
    path: '#d2b07a',
    leaf: ['#f4a6c8', '#ffb7d5', '#7dcc6a', '#5aaa4e'],
    trunk: '#7a4a32',
    roof: ['#d4656a', '#c45468', '#e07870'],
    wall: ['#f3e2c4', '#efe0c8', '#f7ead4'],
    flower: ['#ff8fb8', '#ffe08a', '#ffffff', '#c9a0ff'],
    water: '#7ec8e0',
    snow: '#f4fbff',
  },
  summer: {
    grass: ['#4caf50', '#43a047', '#66bb6a', '#388e3c'],
    grassDark: '#2e7d32',
    dirt: '#b08958',
    path: '#c4a06a',
    leaf: ['#2e7d32', '#388e3c', '#43a047', '#1b5e20'],
    trunk: '#6d4c32',
    roof: ['#c45c3e', '#b54a32', '#d46a48'],
    wall: ['#f0dcb4', '#ead4a8', '#f6e6c4'],
    flower: ['#ff7043', '#ffee58', '#ffffff', '#ab47bc'],
    water: '#29b6f6',
    snow: '#e8f5e9',
  },
  autumn: {
    grass: ['#c4a24a', '#b8923e', '#d4b45a', '#a07c34'],
    grassDark: '#8a6a2c',
    dirt: '#a67c4a',
    path: '#c49a62',
    leaf: ['#e07030', '#d4542a', '#e8a030', '#c43c28'],
    trunk: '#5d4030',
    roof: ['#8d4a32', '#7a3e2a', '#a05838'],
    wall: ['#ead2a8', '#e0c898', '#f0dcb8'],
    flower: ['#ff8a50', '#ffd54f', '#ffe0b2', '#d4784a'],
    water: '#5aa0b8',
    snow: '#fff3e0',
  },
  winter: {
    grass: ['#dce8d8', '#cfdccb', '#e8f0e4', '#c2d0be'],
    grassDark: '#b0c0ae',
    dirt: '#c8b89a',
    path: '#d8c8ae',
    leaf: ['#8aa090', '#6e8478', '#a8b8a8', '#d0dcd0'],
    trunk: '#5a4638',
    roof: ['#8a5a62', '#7a4e58', '#9a6a70'],
    wall: ['#efe6d8', '#e6dccb', '#f6efe4'],
    flower: ['#d0e8f0', '#ffffff', '#c5d8e8', '#e8f0f8'],
    water: '#90c4d8',
    snow: '#f7fbff',
  },
};

export function seasonPalette(season) {
  return SEASON_COLORS[season] || SEASON_COLORS.spring;
}

export function wrapHour(hour) {
  const h = Number(hour);
  if (!Number.isFinite(h)) return 12;
  return ((h % 24) + 24) % 24;
}

export function timePeriod(hour) {
  const h = wrapHour(hour);
  if (h >= 5 && h < 8) return { id: 'morning', name: '清晨' };
  if (h >= 8 && h < 16) return { id: 'noon', name: '正午' };
  if (h >= 16 && h < 19) return { id: 'sunset', name: '黄昏' };
  return { id: 'night', name: '夜晚' };
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hexToRgb(hex) {
  const n = hex.replace('#', '');
  return [
    parseInt(n.slice(0, 2), 16),
    parseInt(n.slice(2, 4), 16),
    parseInt(n.slice(4, 6), 16),
  ];
}

function rgbToHex(r, g, b) {
  const h = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

export function mixHex(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t));
}

export function skyColors(hour, season) {
  const h = wrapHour(hour);
  const winter = season === 'winter';
  const autumn = season === 'autumn';

  const nightTop = winter ? '#0b1428' : '#0a1024';
  const nightBot = winter ? '#1a2744' : '#1a2040';
  const dawnTop = '#f0a070';
  const dawnBot = '#f8d8a8';
  const dayTop = winter ? '#8eb8d8' : autumn ? '#7eb0d8' : '#6eb6ea';
  const dayBot = winter ? '#d8e8f0' : '#c8e8f8';
  const duskTop = '#e07050';
  const duskBot = '#f0b070';

  let top;
  let bot;
  let ambient;
  if (h >= 5 && h < 8) {
    const t = (h - 5) / 3;
    top = mixHex(nightTop, dawnTop, t);
    bot = mixHex(nightBot, dawnBot, t);
    ambient = 0.45 + t * 0.4;
  } else if (h >= 8 && h < 16) {
    const t = Math.min(1, (h - 8) / 2);
    top = mixHex(dawnTop, dayTop, t);
    bot = mixHex(dawnBot, dayBot, t);
    ambient = 0.85 + t * 0.15;
  } else if (h >= 16 && h < 19) {
    const t = (h - 16) / 3;
    top = mixHex(dayTop, duskTop, t);
    bot = mixHex(dayBot, duskBot, t);
    ambient = 1 - t * 0.35;
  } else if (h >= 19 && h < 21) {
    const t = (h - 19) / 2;
    top = mixHex(duskTop, nightTop, t);
    bot = mixHex(duskBot, nightBot, t);
    ambient = 0.65 - t * 0.3;
  } else {
    top = nightTop;
    bot = nightBot;
    ambient = 0.32;
  }

  const nightness = ambient < 0.55 ? (0.55 - ambient) / 0.23 : 0;
  const duskness = h >= 16 && h < 21 ? Math.min(1, (h - 16) / 3) : h < 5 || h >= 21 ? 1 : 0;

  return {
    top,
    bot,
    ambient,
    nightness: Math.max(0, Math.min(1, nightness)),
    lantern: Math.max(0, Math.min(1, duskness * 0.85 + nightness)),
    sunVisible: h >= 5.5 && h < 19.2,
    moonVisible: h >= 18.5 || h < 6.2,
  };
}

export function shadeHex(hex, ambient) {
  const [r, g, b] = hexToRgb(hex);
  const a = Math.max(0.22, Math.min(1.08, ambient));
  return rgbToHex(r * a, g * a, b * a);
}

export function hash2(x, y) {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
