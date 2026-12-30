import { parseHex } from "./color.js";
import { PixelBuffer } from "./buffer.js";
import { createLayer, createProject, uid } from "./project.js";
import { clonePaletteColors, getPalette } from "./palette.js";
import { drawEllipse, stampBrush } from "./raster.js";
import { floodFill } from "./fill.js";

const CEL = {
  k: parseHex("#1b1220"),
  h: parseHex("#5b4b8a"),
  H: parseHex("#8b78c2"),
  s: parseHex("#f7d7c4"),
  d: parseHex("#e8b089"),
  e: parseHex("#2f6f8f"),
  w: parseHex("#ffffff"),
  b: parseHex("#f0a0a8"),
  c: parseHex("#c45c6a"),
  C: parseHex("#6b3a4a"),
  g: parseHex("#f2c14e"),
  n: parseHex("#7a3e2e"),
  m: parseHex("#4aa3c7"),
  G: parseHex("#8fbf78"),
  o: parseHex("#e07a3d"),
  r: parseHex("#c45c6a"),
  R: parseHex("#6b3a4a"),
  y: parseHex("#f6c98a"),
  t: parseHex("#4f8a62"),
  T: parseHex("#2d4a3e"),
  p: parseHex("#9ad7ea"),
  P: parseHex("#2f6f8f"),
};

function padRow(row, width) {
  if (row.length > width) {
    throw new Error(`样例像素行过长 (${row.length} > ${width}): ${row}`);
  }
  const extra = width - row.length;
  const left = Math.floor(extra / 2);
  return ".".repeat(left) + row + ".".repeat(extra - left);
}

export function paintRows(rows, { width = 32, height = 32, palette = CEL, ox = 0, oy = 0 } = {}) {
  const buf = new PixelBuffer(width, height);
  rows.forEach((raw, y) => {
    const row = padRow(raw, width);
    for (let x = 0; x < width; x++) {
      const ch = row[x];
      if (ch === "." || ch === " ") continue;
      const color = palette[ch];
      if (!color) throw new Error(`未知样例色键: ${ch}`);
      buf.setPixel(x + ox, y + oy, color);
    }
  });
  return buf;
}

function blit(dst, src, dx = 0, dy = 0) {
  dst.blit(src, dx, dy, { skipTransparent: true });
  return dst;
}

function shiftRows(rows, dx, dy, width = 32, height = 32) {
  const blank = ".".repeat(width);
  const out = [];
  for (let y = 0; y < height; y++) {
    const sy = y - dy;
    if (sy < 0 || sy >= rows.length) {
      out.push(blank);
      continue;
    }
    const src = padRow(rows[sy], width);
    let row = "";
    for (let x = 0; x < width; x++) {
      const sx = x - dx;
      row += sx >= 0 && sx < width ? src[sx] : ".";
    }
    out.push(row);
  }
  return out;
}

const GIRL_HEAD = [
  "..........kk......kk..........",
  ".........khHk....kHhk.........",
  ".........khhhk..khhhk.........",
  "........khhhhhkkhhhhhk........",
  "........khhHhhhhhhHhhk........",
  ".......khhsssssssssshhk.......",
  ".......khsswessssewsshk.......",
  ".......khsssessssessshk.......",
  ".......khsssbbssbbssshk.......",
  "........khssdssssdsshk........",
  ".........kssssssssssk.........",
];

const GIRL_BODY_A = [
  "..........kccccccck...........",
  ".........kcCcccccCck..........",
  "........kccckcccckcck.........",
  "........kcck.cccc.kcck........",
  "........kkk..cccc..kkk........",
  ".............ckkc.............",
  "............cc..cc............",
  "............cd..dc............",
  "............kk..kk............",
  "...........kk....kk...........",
];

const GIRL_BODY_B = [
  "..........kccccccck...........",
  ".........kcCcccccCck..........",
  "........kccckcccckcck.........",
  ".......kcck..cccc..kcck.......",
  ".......kkk...cccc...kkk.......",
  ".............ckkc.............",
  "...........ccc..ccc...........",
  "...........cd....dc...........",
  "...........kk....kk...........",
  "..........kk......kk..........",
];

const GIRL_BODY_C = [
  "..........kccccccck...........",
  ".........kcCcccccCck..........",
  "........kccckcccckcck.........",
  "........kcck.cccc.kcck........",
  ".........kk..cccc..kk.........",
  ".............ckkc.............",
  ".............cccc.............",
  "............cc.cc.............",
  "............ck.kc.............",
  "...........kk...kk............",
];

const GIRL_WAND = [
  "......................kgk.....",
  ".....................kgmgk....",
  "......................kgk.....",
  ".......................n......",
  ".......................n......",
];

function girlFrame(body, bob, stride) {
  const rows = [
    ...Array(2).fill(".".repeat(32)),
    ...GIRL_HEAD,
    ...body,
    ...Array(8).fill(".".repeat(32)),
  ].slice(0, 32);
  const shifted = shiftRows(rows, stride, bob);
  const buf = paintRows(shifted);
  const wand = paintRows(
    shiftRows(
      [...Array(4 + bob).fill(".".repeat(32)), ...GIRL_WAND, ...Array(23).fill(".".repeat(32))].slice(0, 32),
      stride,
      0,
    ),
  );
  blit(buf, wand);
  return buf;
}

function shadowLayer(width, height, cx, cy, rx, ry) {
  const buf = new PixelBuffer(width, height);
  drawEllipse(buf, cx - rx, cy - ry, cx + rx, cy + ry, parseHex("#1b1220"), { filled: true });
  for (let i = 0; i < buf.data.length; i += 4) {
    if (buf.data[i + 3] > 0) buf.data[i + 3] = 70;
  }
  return buf;
}

function makeFrame(width, height, layers) {
  return {
    id: uid("frame"),
    layers: layers.map((layer, i) => ({
      id: uid("layer"),
      name: layer.name || `图层 ${i + 1}`,
      visible: layer.visible !== false,
      opacity: layer.opacity ?? 1,
      pixels: layer.pixels,
    })),
  };
}

export function sampleCatgirlRun() {
  const width = 32;
  const height = 32;
  const poses = [
    { body: GIRL_BODY_A, bob: 0, stride: 0, shadow: 6 },
    { body: GIRL_BODY_C, bob: 1, stride: 1, shadow: 5 },
    { body: GIRL_BODY_B, bob: 0, stride: 1, shadow: 7 },
    { body: GIRL_BODY_A, bob: -1, stride: 0, shadow: 5 },
    { body: GIRL_BODY_C, bob: 0, stride: -1, shadow: 6 },
    { body: GIRL_BODY_B, bob: 1, stride: 0, shadow: 7 },
  ];
  const project = createProject({
    name: "奔跑的猫耳少女",
    width,
    height,
    fps: 8,
    paletteId: "cel-anime",
  });
  project.frames = poses.map((pose) =>
    makeFrame(width, height, [
      { name: "影子", pixels: shadowLayer(width, height, 16, 29, pose.shadow, 2), opacity: 0.85 },
      { name: "少女", pixels: girlFrame(pose.body, pose.bob, pose.stride) },
    ]),
  );
  project.currentLayer = 1;
  return project;
}

const LANTERN_BODY = [
  ".............gg...............",
  "............g..g..............",
  "...........kkkkkk.............",
  "..........krrrrrrk............",
  ".........krryyyyrrk...........",
  ".........kryyyyyyrk...........",
  ".........krryyyyrrk...........",
  "..........krrrrrrk............",
  "...........kkkkkk.............",
  "............k..k..............",
  ".............gg...............",
  ".............yy...............",
];

export function sampleLantern() {
  const width = 32;
  const height = 32;
  const swings = [
    { dx: 0, dy: 0, glow: 5 },
    { dx: 1, dy: 1, glow: 6 },
    { dx: 2, dy: 0, glow: 5 },
    { dx: 1, dy: -1, glow: 4 },
    { dx: 0, dy: 0, glow: 5 },
    { dx: -1, dy: 1, glow: 6 },
    { dx: -2, dy: 0, glow: 5 },
    { dx: -1, dy: -1, glow: 4 },
  ];
  const project = createProject({
    name: "飘动的灯笼",
    width,
    height,
    fps: 7,
    paletteId: "warm-pixel",
  });
  project.paletteColors = clonePaletteColors(getPalette("warm-pixel").colors);
  project.frames = swings.map((s) => {
    const glow = new PixelBuffer(width, height);
    drawEllipse(glow, 10 + s.dx, 8 + s.dy, 22 + s.dx, 22 + s.dy, parseHex("#f6c98a"), { filled: true });
    for (let i = 0; i < glow.data.length; i += 4) {
      if (glow.data[i + 3] > 0) glow.data[i + 3] = 40 + s.glow * 8;
    }
    const cord = new PixelBuffer(width, height);
    for (let y = 0; y < 8 + s.dy; y++) stampBrush(cord, 16 + Math.round((s.dx * y) / 10), y, parseHex("#6b4a32"));
    const body = paintRows(shiftRows([...Array(7).fill(".".repeat(32)), ...LANTERN_BODY, ...Array(13).fill(".".repeat(32))], s.dx, s.dy));
    blit(cord, body);
    return makeFrame(width, height, [
      { name: "光晕", pixels: glow, opacity: 0.9 },
      { name: "灯笼", pixels: cord },
    ]);
  });
  project.currentLayer = 1;
  return project;
}

function slimePixels(width, height, squash, bounce) {
  const buf = new PixelBuffer(width, height);
  const cx = 16;
  const base = 24 - bounce;
  const rx = 9 + squash;
  const ry = 8 - squash;
  const top = base - ry * 2;
  const body = parseHex("#4aa3c7");
  const shade = parseHex("#2f6f8f");
  const shine = parseHex("#9ad7ea");
  drawEllipse(buf, cx - rx, top, cx + rx, base, body, { filled: true });
  drawEllipse(buf, cx - rx, top, cx + rx, base, parseHex("#1b1220"), { filled: false });
  floodFill(buf, cx, Math.round((top + base) / 2), body);
  drawEllipse(buf, cx - rx, top, cx + rx, base, parseHex("#1b1220"), { filled: false });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = buf.getPixel(x, y);
      if (c[3] === 0) continue;
      if (c[0] === 27 && c[1] === 18 && c[2] === 32) continue;
      if (x > cx + 1 && y > (top + base) / 2) buf.setPixel(x, y, shade);
    }
  }
  stampBrush(buf, cx - 3, Math.round(top + ry * 0.7), shine, { size: 2 });
  stampBrush(buf, cx - 3, Math.round(top + ry), parseHex("#1b1220"));
  stampBrush(buf, cx + 3, Math.round(top + ry), parseHex("#1b1220"));
  stampBrush(buf, cx - 3, Math.round(top + ry) - 1, parseHex("#ffffff"));
  stampBrush(buf, cx + 3, Math.round(top + ry) - 1, parseHex("#ffffff"));
  stampBrush(buf, cx, Math.round(top + ry) + 2, parseHex("#c45c6a"), { size: 2 });
  stampBrush(buf, cx - 5, Math.round(top + ry) + 1, parseHex("#f0a0a8"));
  stampBrush(buf, cx + 5, Math.round(top + ry) + 1, parseHex("#f0a0a8"));
  return buf;
}

export function sampleSlime() {
  const width = 32;
  const height = 32;
  const cycle = [
    { squash: 0, bounce: 0 },
    { squash: 2, bounce: 0 },
    { squash: 1, bounce: 2 },
    { squash: -1, bounce: 4 },
    { squash: 0, bounce: 2 },
    { squash: 2, bounce: 0 },
  ];
  const project = createProject({
    name: "弹跳史莱姆",
    width,
    height,
    fps: 8,
    paletteId: "cel-anime",
  });
  project.frames = cycle.map((c) =>
    makeFrame(width, height, [
      { name: "影子", pixels: shadowLayer(width, height, 16, 28, 8 + c.squash, 2), opacity: 0.8 },
      { name: "史莱姆", pixels: slimePixels(width, height, c.squash, c.bounce) },
    ]),
  );
  project.currentLayer = 1;
  return project;
}

const BADGE = [
  ".............kkkk.............",
  "...........kkgyygk............",
  "..........kgyyyyyygk..........",
  ".........kgyykkkkyygk.........",
  "........kgyyk....kyygk........",
  "........kgyk.kwwk.kygk........",
  "........kgyk.kwmk.kygk........",
  "........kgyyk....kyygk........",
  ".........kgyykkkkyygk.........",
  "..........kgyyyyyygk..........",
  "...........kkgyygk............",
  ".............kkkk.............",
];

export function sampleBadge() {
  const width = 32;
  const height = 32;
  const sparks = [
    [
      [6, 8],
      [25, 10],
    ],
    [
      [8, 6],
      [24, 22],
      [5, 20],
    ],
    [
      [26, 7],
      [7, 24],
    ],
    [
      [4, 12],
      [27, 18],
      [16, 4],
    ],
  ];
  const project = createProject({
    name: "发光像素徽章",
    width,
    height,
    fps: 6,
    paletteId: "neon-night",
  });
  project.frames = sparks.map((pts, fi) => {
    const glow = new PixelBuffer(width, height);
    drawEllipse(glow, 6, 6, 25, 25, parseHex("#7b5cff"), { filled: true });
    for (let i = 0; i < glow.data.length; i += 4) {
      if (glow.data[i + 3] > 0) glow.data[i + 3] = 50 + (fi % 2) * 20;
    }
    const badge = paintRows([...Array(10).fill(".".repeat(32)), ...BADGE, ...Array(10).fill(".".repeat(32))]);
    const spark = new PixelBuffer(width, height);
    for (const [x, y] of pts) {
      stampBrush(spark, x, y, parseHex("#ffffff"));
      stampBrush(spark, x + 1, y, parseHex("#ffd1ea"));
      stampBrush(spark, x, y + 1, parseHex("#7af0ff"));
    }
    return makeFrame(width, height, [
      { name: "辉光", pixels: glow, opacity: 0.85 },
      { name: "徽章", pixels: badge },
      { name: "闪光", pixels: spark },
    ]);
  });
  project.currentLayer = 1;
  return project;
}

export const SAMPLES = [
  { id: "catgirl", name: "奔跑的猫耳少女", build: sampleCatgirlRun },
  { id: "lantern", name: "飘动的灯笼", build: sampleLantern },
  { id: "slime", name: "弹跳史莱姆", build: sampleSlime },
  { id: "badge", name: "发光像素徽章", build: sampleBadge },
];

export function loadSample(id) {
  const sample = SAMPLES.find((s) => s.id === id);
  if (!sample) throw new Error(`未知样例: ${id}`);
  return sample.build();
}

export { createLayer };
