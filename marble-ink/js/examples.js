import { PALETTES } from "./palettes.js";

const TRAY = 1200;

function drop(x, y, r, color) {
  return { type: "drop", x, y, r, color };
}

function stylus(points, lambda = 16) {
  return { type: "stylus", points, lambda };
}

function comb(ox, oy, dx, dy, spacing, alpha, lambda = 14) {
  return { type: "comb", ox, oy, dx, dy, spacing, alpha, lambda };
}

function vortex(x, y, alpha, lambda = 48) {
  return { type: "vortex", x, y, alpha, lambda };
}

function concentricRings() {
  const p = PALETTES[0];
  const colors = [p.colors[0], p.colors[3], p.colors[1], p.colors[6], p.colors[2], p.colors[4]];
  const ops = [];
  const cx = TRAY / 2;
  const cy = TRAY / 2;
  let r = 280;
  let i = 0;
  while (r >= 28) {
    ops.push(drop(cx, cy, r, colors[i % colors.length]));
    r -= 26;
    i += 1;
  }
  return {
    id: "rings",
    name: "经典同心水纹",
    bath: p.bath,
    paletteId: p.id,
    operations: ops,
  };
}

function peacockFeather() {
  const p = PALETTES[2];
  const ops = [];
  const cx = 600;
  const cy = 640;
  const bands = [
    [250, p.colors[4]],
    [214, p.colors[2]],
    [180, p.colors[1]],
    [148, p.colors[0]],
    [118, p.colors[5]],
    [90, p.colors[3]],
    [64, p.colors[2]],
    [40, p.colors[6]],
    [22, p.colors[4]],
  ];
  for (const [r, color] of bands) ops.push(drop(cx, cy, r, color));
  ops.push(drop(cx, cy - 8, 16, p.colors[3]));
  ops.push(
    stylus(
      [
        [cx, cy + 210],
        [cx, cy + 80],
        [cx, cy - 40],
        [cx, cy - 180],
        [cx, cy - 320],
      ],
      22,
    ),
  );
  ops.push(comb(cx, cy, 0, -1, 46, 70, 18));
  ops.push(
    stylus(
      [
        [cx - 18, cy + 40],
        [cx - 90, cy - 40],
        [cx - 150, cy - 150],
      ],
      14,
    ),
  );
  ops.push(
    stylus(
      [
        [cx + 18, cy + 40],
        [cx + 90, cy - 40],
        [cx + 150, cy - 150],
      ],
      14,
    ),
  );
  return {
    id: "peacock",
    name: "孔雀羽毛",
    bath: p.bath,
    paletteId: p.id,
    operations: ops,
  };
}

function sakuraVortex() {
  const p = PALETTES[1];
  const ops = [];
  const spots = [
    [600, 600, 340, p.colors[2]],
    [600, 600, 286, p.colors[0]],
    [600, 600, 232, p.colors[5]],
    [600, 600, 180, p.colors[1]],
    [600, 600, 128, p.colors[3]],
    [600, 600, 78, p.colors[6]],
    [600, 600, 36, p.colors[5]],
    [360, 390, 78, p.colors[0]],
    [840, 400, 74, p.colors[1]],
    [340, 820, 70, p.colors[6]],
    [860, 810, 76, p.colors[3]],
    [600, 250, 58, p.colors[1]],
    [600, 950, 56, p.colors[0]],
    [250, 600, 52, p.colors[5]],
    [950, 600, 52, p.colors[2]],
  ];
  for (const [x, y, r, c] of spots) ops.push(drop(x, y, r, c));
  ops.push(
    stylus(
      [
        [600, 980],
        [560, 760],
        [640, 600],
        [540, 430],
        [610, 220],
      ],
      28,
    ),
  );
  ops.push(vortex(612, 588, 380, 86));
  ops.push(vortex(430, 470, -180, 52));
  ops.push(vortex(780, 740, 190, 50));
  return {
    id: "sakura",
    name: "春樱漩涡",
    bath: p.bath,
    paletteId: p.id,
    operations: ops,
  };
}

function qinghuaWaves() {
  const p = PALETTES[0];
  const ops = [];
  const bands = [p.colors[0], p.colors[3], p.colors[1], p.colors[6], p.colors[2], p.colors[5], p.colors[4]];
  let band = 0;
  for (let y = 54; y <= 1146; y += 58) {
    const color = bands[band % bands.length];
    const offset = band % 2 === 0 ? 0 : 29;
    for (let x = 40 + offset; x <= 1160; x += 58) {
      ops.push(drop(x, y, 46, color));
    }
    band += 1;
  }
  ops.push(comb(600, 30, 0, 1, 44, 210, 15));
  ops.push(comb(600, 1170, 0, -1, 44, 210, 15));
  ops.push(comb(600, 30, 0, 1, 44, 150, 15));
  ops.push(comb(40, 600, 1, 0, 72, 56, 18));
  return {
    id: "waves",
    name: "青花波浪",
    bath: p.bath,
    paletteId: p.id,
    operations: ops,
  };
}

export const EXAMPLES = [concentricRings(), peacockFeather(), sakuraVortex(), qinghuaWaves()];

export function exampleById(id) {
  return EXAMPLES.find((e) => e.id === id) || EXAMPLES[0];
}
