export const PALETTES = Object.freeze([
  {
    id: "aurora",
    name: "极光深海",
    interior: [4, 10, 22],
    stops: [
      [2, 8, 28],
      [8, 42, 92],
      [18, 128, 148],
      [92, 214, 196],
      [186, 246, 214],
      [48, 92, 168],
      [10, 18, 48],
    ],
  },
  {
    id: "ukiyo",
    name: "浮世金墨",
    interior: [18, 12, 8],
    stops: [
      [28, 18, 12],
      [92, 48, 22],
      [176, 112, 42],
      [232, 196, 112],
      [248, 236, 206],
      [120, 72, 36],
      [36, 22, 14],
    ],
  },
  {
    id: "nebula",
    name: "星云紫霞",
    interior: [12, 6, 24],
    stops: [
      [18, 8, 42],
      [72, 24, 112],
      [148, 52, 168],
      [214, 112, 196],
      [246, 196, 228],
      [96, 64, 188],
      [28, 16, 64],
    ],
  },
  {
    id: "lava",
    name: "烈焰熔岩",
    interior: [8, 2, 2],
    stops: [
      [18, 4, 2],
      [92, 12, 8],
      [176, 36, 12],
      [232, 96, 18],
      [252, 196, 64],
      [255, 236, 168],
      [64, 12, 8],
    ],
  },
  {
    id: "ink",
    name: "水墨留白",
    interior: [22, 22, 24],
    stops: [
      [248, 246, 240],
      [214, 210, 200],
      [156, 152, 146],
      [88, 86, 84],
      [36, 36, 38],
      [12, 12, 14],
      [232, 228, 220],
    ],
  },
]);

export const PALETTE_MAP = Object.freeze(
  Object.fromEntries(PALETTES.map((p) => [p.id, p])),
);

export function getPalette(id) {
  return PALETTE_MAP[id] || PALETTES[0];
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function wrap01(t) {
  return t - Math.floor(t);
}

export function samplePalette(palette, t) {
  const stops = palette.stops;
  const n = stops.length;
  const u = wrap01(t) * n;
  const i = Math.floor(u) % n;
  const f = u - Math.floor(u);
  const a = stops[i];
  const b = stops[(i + 1) % n];
  return [
    Math.round(lerp(a[0], b[0], f)),
    Math.round(lerp(a[1], b[1], f)),
    Math.round(lerp(a[2], b[2], f)),
  ];
}

const NEWTON_BASINS = [
  [232, 196, 112],
  [92, 196, 188],
  [196, 112, 168],
];

export function colorizeSample(sample, family, palette, phase, maxIter) {
  if (family === "newton") {
    if (!sample.converged || sample.root < 0) {
      return palette.interior;
    }
    const basin = NEWTON_BASINS[sample.root] || NEWTON_BASINS[0];
    const tint = samplePalette(palette, sample.root / 3 + phase);
    const shade = 0.42 + 0.58 * (1 - Math.min(sample.iter / Math.max(maxIter, 1), 1));
    return [
      Math.round((basin[0] * 0.62 + tint[0] * 0.38) * shade),
      Math.round((basin[1] * 0.62 + tint[1] * 0.38) * shade),
      Math.round((basin[2] * 0.62 + tint[2] * 0.38) * shade),
    ];
  }

  if (!sample.escaped) {
    return palette.interior;
  }

  const t = sample.smooth * 0.035 + phase;
  return samplePalette(palette, t);
}

export function paletteCssGradient(palette) {
  const parts = palette.stops.map((c, i) => {
    const pct = (i / (palette.stops.length - 1)) * 100;
    return `rgb(${c[0]}, ${c[1]}, ${c[2]}) ${pct}%`;
  });
  return `linear-gradient(90deg, ${parts.join(", ")})`;
}
