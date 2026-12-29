/**
 * Procedural terrain: seeded PRNG, 2D noise, presets, sculpting, and slope.
 * Works in modern browsers and Node.js >= 18. Zero dependencies.
 */

export const ELEVATION_MIN = 0;
export const ELEVATION_MAX = 1;

export const PRESETS = Object.freeze({
  alpine: {
    id: "alpine",
    nameEn: "Alpine Ridge",
    nameZh: "高山脊线",
  },
  caldera: {
    id: "caldera",
    nameEn: "Volcanic Caldera",
    nameZh: "火山口湖",
  },
  valley: {
    id: "valley",
    nameEn: "River Valley",
    nameZh: "河谷盆地",
  },
  archipelago: {
    id: "archipelago",
    nameEn: "Archipelago",
    nameZh: "群岛地形",
  },
  canyon: {
    id: "canyon",
    nameEn: "Terraced Canyon",
    nameZh: "阶梯峡谷",
  },
});

export const PRESET_IDS = Object.freeze(Object.keys(PRESETS));

/** Mulberry32 seeded PRNG. Returns a function yielding [0, 1). */
export function createRng(seed) {
  let t = (Number(seed) >>> 0) || 1;
  return function rng() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Integer hash to [0, 1). Deterministic for a given seed. */
export function hash2(ix, iy, seed) {
  let n = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = (n + Math.imul(seed | 0, 1597334677)) | 0;
  n = Math.imul(n ^ (n >>> 16), 2246822519);
  n = Math.imul(n ^ (n >>> 13), 3266489917);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}

/** 2D value noise in approximately [0, 1]. */
export function valueNoise2D(x, y, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = fade(x - x0);
  const fy = fade(y - y0);
  const v00 = hash2(x0, y0, seed);
  const v10 = hash2(x0 + 1, y0, seed);
  const v01 = hash2(x0, y0 + 1, seed);
  const v11 = hash2(x0 + 1, y0 + 1, seed);
  return lerp(lerp(v00, v10, fx), lerp(v01, v11, fx), fy);
}

const SIMPLEX_F2 = 0.5 * (Math.sqrt(3) - 1);
const SIMPLEX_G2 = (3 - Math.sqrt(3)) / 6;
const GRAD2 = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function gradDot(ix, iy, seed, x, y) {
  const g = GRAD2[(hash2(ix, iy, seed) * 8) | 0];
  return g[0] * x + g[1] * y;
}

/** 2D simplex noise remapped to approximately [0, 1]. */
export function simplexNoise2D(x, y, seed) {
  const s = (x + y) * SIMPLEX_F2;
  const i = Math.floor(x + s);
  const j = Math.floor(y + s);
  const t = (i + j) * SIMPLEX_G2;
  const x0 = x - (i - t);
  const y0 = y - (j - t);
  const i1 = x0 > y0 ? 1 : 0;
  const j1 = x0 > y0 ? 0 : 1;
  const x1 = x0 - i1 + SIMPLEX_G2;
  const y1 = y0 - j1 + SIMPLEX_G2;
  const x2 = x0 - 1 + 2 * SIMPLEX_G2;
  const y2 = y0 - 1 + 2 * SIMPLEX_G2;

  let n0 = 0;
  let n1 = 0;
  let n2 = 0;
  let t0 = 0.5 - x0 * x0 - y0 * y0;
  if (t0 > 0) {
    t0 *= t0;
    n0 = t0 * t0 * gradDot(i, j, seed, x0, y0);
  }
  let t1 = 0.5 - x1 * x1 - y1 * y1;
  if (t1 > 0) {
    t1 *= t1;
    n1 = t1 * t1 * gradDot(i + i1, j + j1, seed, x1, y1);
  }
  let t2 = 0.5 - x2 * x2 - y2 * y2;
  if (t2 > 0) {
    t2 *= t2;
    n2 = t2 * t2 * gradDot(i + 1, j + 1, seed, x2, y2);
  }
  const n = 70 * (n0 + n1 + n2);
  return clamp(n * 0.5 + 0.5, 0, 1);
}

/**
 * Multi-octave fractal noise.
 * @param {"value"|"simplex"} kind
 */
export function fbm2D(x, y, seed, octaves = 5, lacunarity = 2, gain = 0.5, kind = "value") {
  const noise = kind === "simplex" ? simplexNoise2D : valueNoise2D;
  let amp = 1;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise(x * freq, y * freq, (seed + o * 1013) | 0);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
}

/** Ridged multi-fractal in [0, 1], sharp crests. */
export function ridgedFbm2D(x, y, seed, octaves = 5, kind = "simplex") {
  const noise = kind === "simplex" ? simplexNoise2D : valueNoise2D;
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  let weight = 1;
  for (let o = 0; o < octaves; o++) {
    let n = noise(x * freq, y * freq, (seed + o * 9176) | 0);
    n = 1 - Math.abs(n * 2 - 1);
    n *= n;
    n *= weight;
    weight = clamp(n * 2, 0, 1);
    sum += n * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / Math.max(norm, 1e-8);
}

function idx(x, y, width) {
  return y * width + x;
}

function sampleClamped(h, width, height, x, y) {
  const cx = clamp(x, 0, width - 1);
  const cy = clamp(y, 0, height - 1);
  return h[idx(cx, cy, width)];
}

function normalizeField(h) {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < h.length; i++) {
    const v = h[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = max - min;
  if (span < 1e-8) {
    h.fill(0.5);
    return h;
  }
  for (let i = 0; i < h.length; i++) {
    h[i] = (h[i] - min) / span;
  }
  return h;
}

function clampField(h, lo = ELEVATION_MIN, hi = ELEVATION_MAX) {
  for (let i = 0; i < h.length; i++) {
    const v = h[i];
    h[i] = !Number.isFinite(v) ? lo : clamp(v, lo, hi);
  }
  return h;
}

function generateAlpine(width, height, seed) {
  const h = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = x / (width - 1);
      const ny = y / (height - 1);
      const wx = nx * 3.2 + fbm2D(nx * 2.1, ny * 2.1, seed + 11, 3, 2, 0.5, "value") * 0.35;
      const wy = ny * 3.2 + fbm2D(nx * 2.1 + 8, ny * 2.1, seed + 29, 3, 2, 0.5, "value") * 0.35;
      const ridgeLine = 0.5 + 0.12 * Math.sin(nx * Math.PI * 2.2) + 0.05 * Math.sin(nx * Math.PI * 5.4);
      const dist = Math.abs(ny - ridgeLine);
      const mask = Math.exp(-(dist * dist) / 0.045);
      const ridges = ridgedFbm2D(wx, wy, seed + 3, 6, "simplex");
      const base = fbm2D(nx * 2.4, ny * 2.4, seed + 71, 5, 2, 0.5, "value");
      h[idx(x, y, width)] = 0.12 + 0.22 * base + 0.66 * ridges * (0.28 + 0.72 * mask);
    }
  }
  return clampField(normalizeField(h));
}

function generateCaldera(width, height, seed) {
  const h = new Float32Array(width * height);
  const cx = 0.5;
  const cy = 0.5;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = x / (width - 1);
      const ny = y / (height - 1);
      const dx = nx - cx;
      const dy = ny - cy;
      const r = Math.sqrt(dx * dx + dy * dy);
      const n = fbm2D(nx * 4.5, ny * 4.5, seed + 5, 5, 2, 0.52, "simplex");
      const rim = Math.exp(-((r - 0.23) * (r - 0.23)) / 0.0038);
      const bowl = r < 0.2 ? 0.18 + 0.22 * (r / 0.2) * (r / 0.2) : 0;
      const outer = r > 0.23 ? Math.max(0, 0.42 - (r - 0.23) * 1.15) : 0.4;
      const cone = Math.max(outer, bowl);
      h[idx(x, y, width)] = cone + rim * 0.38 + (n - 0.5) * 0.08;
    }
  }
  return clampField(normalizeField(h));
}

function generateValley(width, height, seed) {
  const h = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = x / (width - 1);
      const ny = y / (height - 1);
      const meander =
        0.5 +
        0.13 * Math.sin(nx * Math.PI * 2.6 + 0.4) +
        0.05 * Math.sin(nx * Math.PI * 6.1) +
        (fbm2D(nx * 2.0, 0.3, seed + 17, 3) - 0.5) * 0.08;
      const dist = Math.abs(ny - meander);
      const walls = smoothstep(0.035, 0.38, dist);
      const n = fbm2D(nx * 3.6, ny * 3.6, seed + 41, 5, 2, 0.5, "value");
      const floor = 0.08 + 0.04 * Math.sin(nx * Math.PI * 3);
      h[idx(x, y, width)] = floor + walls * 0.78 + (n - 0.5) * 0.1 * (0.35 + walls);
    }
  }
  return clampField(normalizeField(h));
}

function generateArchipelago(width, height, seed) {
  const h = new Float32Array(width * height);
  const rng = createRng(seed ^ 0x9e3779b9);
  const islands = [];
  const count = 5 + ((rng() * 4) | 0);
  for (let i = 0; i < count; i++) {
    islands.push({
      x: 0.12 + rng() * 0.76,
      y: 0.12 + rng() * 0.76,
      r: 0.08 + rng() * 0.14,
      peak: 0.45 + rng() * 0.5,
    });
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = x / (width - 1);
      const ny = y / (height - 1);
      let island = 0;
      for (let i = 0; i < islands.length; i++) {
        const it = islands[i];
        const dx = nx - it.x;
        const dy = ny - it.y;
        const d = Math.sqrt(dx * dx + dy * dy) / it.r;
        if (d < 1.6) {
          const fall = Math.max(0, 1 - d);
          island = Math.max(island, it.peak * fall * fall);
        }
      }
      const n = fbm2D(nx * 5.2, ny * 5.2, seed + 63, 5, 2.05, 0.5, "simplex");
      const shelf = 0.04 + n * 0.06;
      h[idx(x, y, width)] = Math.max(shelf, island + (n - 0.5) * 0.1 * island);
    }
  }
  return clampField(normalizeField(h));
}

function generateCanyon(width, height, seed) {
  const h = new Float32Array(width * height);
  const terraces = 8;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = x / (width - 1);
      const ny = y / (height - 1);
      const path =
        0.5 +
        0.16 * Math.sin(ny * Math.PI * 2.1) +
        0.06 * Math.sin(ny * Math.PI * 5.3 + 1.2);
      const dist = Math.abs(nx - path);
      const plateau = 0.62 + fbm2D(nx * 2.8, ny * 2.8, seed + 8, 4, 2, 0.5, "value") * 0.18;
      const carve = smoothstep(0.02, 0.22, dist);
      let elev = 0.1 + carve * (plateau - 0.1);
      const stepped = Math.round(elev * terraces) / terraces;
      elev = lerp(elev, stepped, 0.82);
      const n = fbm2D(nx * 6, ny * 6, seed + 90, 3, 2, 0.5, "simplex");
      h[idx(x, y, width)] = elev + (n - 0.5) * 0.025;
    }
  }
  return clampField(h);
}

const GENERATORS = {
  alpine: generateAlpine,
  caldera: generateCaldera,
  valley: generateValley,
  archipelago: generateArchipelago,
  canyon: generateCanyon,
};

/**
 * Generate a height field for a named preset.
 * @returns {{ width: number, height: number, data: Float32Array, seed: number, preset: string }}
 */
export function generateTerrain(preset, seed, width, height) {
  const id = PRESETS[preset] ? preset : "alpine";
  const w = Math.max(8, width | 0);
  const h = Math.max(8, height | 0);
  const s = (Number(seed) >>> 0) || 1;
  const data = GENERATORS[id](w, h, s);
  clampField(data);
  return { width: w, height: h, data, seed: s, preset: id };
}

export function cloneHeightfield(src) {
  return new Float32Array(src);
}

function brushWeight(dx, dy, radius) {
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d >= radius) return 0;
  const t = 1 - d / radius;
  return t * t * (3 - 2 * t);
}

const SCULPT_MIN = -0.15;
const SCULPT_MAX = 1.35;

function applyBrush(heightfield, width, height, cx, cy, radius, fn) {
  const r = Math.max(0.5, radius);
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(width - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(height - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const w = brushWeight(x - cx, y - cy, r);
      if (w <= 0) continue;
      const i = idx(x, y, width);
      heightfield[i] = fn(heightfield[i], w, x, y, i);
    }
  }
  clampField(heightfield, SCULPT_MIN, SCULPT_MAX);
}

export function sculptRaise(heightfield, width, height, cx, cy, radius, amount) {
  applyBrush(heightfield, width, height, cx, cy, radius, (v, w) => v + amount * w);
}

export function sculptLower(heightfield, width, height, cx, cy, radius, amount) {
  applyBrush(heightfield, width, height, cx, cy, radius, (v, w) => v - amount * w);
}

export function sculptSmooth(heightfield, width, height, cx, cy, radius, amount) {
  const src = cloneHeightfield(heightfield);
  const strength = clamp(amount, 0, 1);
  applyBrush(heightfield, width, height, cx, cy, radius, (v, w, x, y) => {
    let sum = 0;
    let n = 0;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        sum += sampleClamped(src, width, height, x + ox, y + oy);
        n++;
      }
    }
    const avg = sum / n;
    return lerp(v, avg, strength * w);
  });
}

/**
 * Terrain gradient and unit normal at a cell.
 * Gradient uses central differences; edges clamp.
 */
export function sampleSlope(heightfield, width, height, x, y, cellSize = 1) {
  const hL = sampleClamped(heightfield, width, height, x - 1, y);
  const hR = sampleClamped(heightfield, width, height, x + 1, y);
  const hT = sampleClamped(heightfield, width, height, x, y - 1);
  const hB = sampleClamped(heightfield, width, height, x, y + 1);
  const dzdx = (hR - hL) / (2 * cellSize);
  const dzdy = (hB - hT) / (2 * cellSize);
  const nx = -dzdx;
  const ny = -dzdy;
  const nz = 1;
  const inv = 1 / Math.hypot(nx, ny, nz);
  const slope = Math.hypot(dzdx, dzdy);
  return {
    dzdx,
    dzdy,
    slope,
    nx: nx * inv,
    ny: ny * inv,
    nz: nz * inv,
  };
}

export function computeNormals(heightfield, width, height, cellSize = 1) {
  const normals = new Float32Array(width * height * 3);
  const slopes = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const s = sampleSlope(heightfield, width, height, x, y, cellSize);
      const i = idx(x, y, width);
      normals[i * 3] = s.nx;
      normals[i * 3 + 1] = s.ny;
      normals[i * 3 + 2] = s.nz;
      slopes[i] = s.slope;
    }
  }
  return { normals, slopes };
}

export function elevationBounds(heightfield) {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < heightfield.length; i++) {
    const v = heightfield[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
}
