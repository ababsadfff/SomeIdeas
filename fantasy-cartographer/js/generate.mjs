import { createRng, hashGrid } from './rng.mjs';
import { clamp, createNoise2D, smoothstep } from './noise.mjs';
import { generateMapTitle, generatePlaceName, LANDMARK_TYPES } from './names.mjs';

export const SEA_LEVEL = 0.46;
export const DEFAULT_WIDTH = 96;
export const DEFAULT_HEIGHT = 72;

export const ARCHETYPES = {
  continent: { id: 'continent', label: '大陆王国' },
  archipelago: { id: 'archipelago', label: '群岛海疆' },
  inlandSea: { id: 'inlandSea', label: '内陆海湾' },
  twinStraits: { id: 'twinStraits', label: '双岸海峡' },
};

const NEIGHBORS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

export function idx(x, y, width) {
  return y * width + x;
}

export function inBounds(x, y, width, height) {
  return x >= 0 && y >= 0 && x < width && y < height;
}

export function isSea(map, x, y) {
  if (!inBounds(x, y, map.width, map.height)) return true;
  return map.elevation[idx(x, y, map.width)] < map.seaLevel;
}

export function landFraction(map) {
  let land = 0;
  for (let i = 0; i < map.elevation.length; i++) {
    if (map.elevation[i] >= map.seaLevel) land++;
  }
  return land / map.elevation.length;
}

function archetypeElevation(archetype, nx, ny, noise, rng, extras) {
  const warpX = noise.fbm(nx * 3.1 + 8.2, ny * 3.1 - 2.4, 4) * 0.16;
  const warpY = noise.fbm(nx * 3.1 - 4.7, ny * 3.1 + 6.1, 4) * 0.16;
  const wx = nx + warpX;
  const wy = ny + warpY;
  const hills = noise.fbm(wx * 4.4, wy * 4.4, 5);
  const ridges = noise.ridged(wx * 3.2 + 1.7, wy * 3.2 - 0.8, 4);
  const detail = hills * 0.55 + ridges * 0.45;

  if (archetype === 'continent') {
    const dx = (wx - 0.5) * 1.18;
    const dy = (wy - 0.5) * 1.38;
    const dist = Math.hypot(dx, dy);
    const mask = 1 - smoothstep(0.34, 0.62, dist);
    return clamp(mask * (0.5 + detail * 0.5) + (1 - mask) * (0.18 + detail * 0.12), 0, 1);
  }

  if (archetype === 'archipelago') {
    let elev = 0.12 + detail * 0.08;
    for (const isle of extras.islands) {
      const dx = (wx - isle.x) / isle.rx;
      const dy = (wy - isle.y) / isle.ry;
      const d = Math.hypot(dx, dy);
      const blob = 1 - smoothstep(0.55, 1.05, d);
      elev = Math.max(elev, blob * (0.52 + detail * 0.46) + (1 - blob) * 0.1);
    }
    return clamp(elev, 0, 1);
  }

  if (archetype === 'inlandSea') {
    const dx = (wx - 0.5) * 1.12;
    const dy = (wy - 0.5) * 1.28;
    const dist = Math.hypot(dx, dy);
    const rim = smoothstep(0.18, 0.42, dist);
    const island = extras.innerIsle;
    const idx0 = (wx - island.x) / island.rx;
    const idy = (wy - island.y) / island.ry;
    const isle = 1 - smoothstep(0.5, 1.05, Math.hypot(idx0, idy));
    const mask = Math.max(rim, isle * 0.92);
    return clamp(mask * (0.5 + detail * 0.48) + (1 - mask) * (0.16 + detail * 0.1), 0, 1);
  }

  // twinStraits
  const left = extras.left;
  const right = extras.right;
  const ldx = (wx - left.x) / left.rx;
  const ldy = (wy - left.y) / left.ry;
  const rdx = (wx - right.x) / right.rx;
  const rdy = (wy - right.y) / right.ry;
  const leftBlob = 1 - smoothstep(0.52, 1.08, Math.hypot(ldx, ldy));
  const rightBlob = 1 - smoothstep(0.52, 1.08, Math.hypot(rdx, rdy));
  let mask = Math.max(leftBlob, rightBlob);
  for (const isle of extras.straitIsles) {
    const d = Math.hypot((wx - isle.x) / isle.rx, (wy - isle.y) / isle.ry);
    mask = Math.max(mask, (1 - smoothstep(0.45, 1.0, d)) * 0.85);
  }
  const channel = 1 - smoothstep(0.04, 0.16, Math.abs(wx - 0.5));
  mask *= 1 - channel * 0.72;
  return clamp(mask * (0.5 + detail * 0.48) + (1 - mask) * (0.14 + detail * 0.1), 0, 1);
}

function makeExtras(archetype, rng) {
  if (archetype === 'archipelago') {
    const count = 7 + rng.int(5);
    const islands = [];
    for (let i = 0; i < count; i++) {
      islands.push({
        x: rng.range(0.16, 0.84),
        y: rng.range(0.16, 0.84),
        rx: rng.range(0.08, 0.18),
        ry: rng.range(0.07, 0.16),
      });
    }
    return { islands };
  }
  if (archetype === 'inlandSea') {
    return {
      innerIsle: {
        x: rng.range(0.42, 0.58),
        y: rng.range(0.42, 0.58),
        rx: rng.range(0.06, 0.11),
        ry: rng.range(0.05, 0.1),
      },
    };
  }
  if (archetype === 'twinStraits') {
    const straitIsles = [];
    const n = 1 + rng.int(3);
    for (let i = 0; i < n; i++) {
      straitIsles.push({
        x: rng.range(0.46, 0.54),
        y: rng.range(0.22, 0.78),
        rx: rng.range(0.035, 0.06),
        ry: rng.range(0.03, 0.055),
      });
    }
    return {
      left: { x: rng.range(0.2, 0.28), y: rng.range(0.46, 0.54), rx: rng.range(0.22, 0.28), ry: rng.range(0.34, 0.42) },
      right: { x: rng.range(0.72, 0.8), y: rng.range(0.46, 0.54), rx: rng.range(0.22, 0.28), ry: rng.range(0.34, 0.42) },
      straitIsles,
    };
  }
  return {};
}

function smoothElevation(elevation, width, height, passes = 2) {
  const next = new Float32Array(elevation.length);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0;
        let wsum = 0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const nx = x + ox;
            const ny = y + oy;
            if (!inBounds(nx, ny, width, height)) continue;
            const w = ox === 0 && oy === 0 ? 4 : 1;
            sum += elevation[idx(nx, ny, width)] * w;
            wsum += w;
          }
        }
        next[idx(x, y, width)] = sum / wsum;
      }
    }
    elevation.set(next);
  }
}

function classifyCover(map, noise) {
  const { width, height, elevation, seaLevel } = map;
  map.forest = new Uint8Array(width * height);
  map.mountain = new Uint8Array(width * height);
  map.moisture = new Float32Array(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = idx(x, y, width);
      const e = elevation[i];
      const nx = x / (width - 1);
      const ny = y / (height - 1);
      const moist = (noise.fbm(nx * 5.2 + 20, ny * 5.2 - 11, 4) + 1) * 0.5;
      map.moisture[i] = moist;
      if (e < seaLevel) continue;
      if (e > 0.72) map.mountain[i] = 1;
      else if (e > 0.64 && moist < 0.42) map.mountain[i] = 1;
      if (e > seaLevel + 0.04 && e < 0.7 && moist > 0.52) map.forest[i] = 1;
    }
  }
}

function computeDistanceToSea(map) {
  const { width, height, elevation, seaLevel } = map;
  const dist = new Float32Array(width * height);
  dist.fill(1e9);
  const queue = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = idx(x, y, width);
      if (elevation[i] < seaLevel) {
        dist[i] = 0;
        queue.push(i);
      }
    }
  }
  let qh = 0;
  while (qh < queue.length) {
    const i = queue[qh++];
    const x = i % width;
    const y = (i / width) | 0;
    for (const [ox, oy] of NEIGHBORS) {
      const nx = x + ox;
      const ny = y + oy;
      if (!inBounds(nx, ny, width, height)) continue;
      const ni = idx(nx, ny, width);
      const step = ox !== 0 && oy !== 0 ? 1.414 : 1;
      if (dist[ni] > dist[i] + step) {
        dist[ni] = dist[i] + step;
        queue.push(ni);
      }
    }
  }
  return dist;
}

function fillDepressions(map) {
  const { width, height, elevation, seaLevel } = map;
  const filled = Float32Array.from(elevation);
  const closed = new Uint8Array(width * height);
  const heap = [];

  const push = (i, h) => {
    heap.push({ i, h });
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p].h <= heap[k].h) break;
      const tmp = heap[p];
      heap[p] = heap[k];
      heap[k] = tmp;
      k = p;
    }
  };

  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      while (true) {
        const l = k * 2 + 1;
        const r = l + 1;
        let s = k;
        if (l < heap.length && heap[l].h < heap[s].h) s = l;
        if (r < heap.length && heap[r].h < heap[s].h) s = r;
        if (s === k) break;
        const tmp = heap[s];
        heap[s] = heap[k];
        heap[k] = tmp;
        k = s;
      }
    }
    return top;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = idx(x, y, width);
      if (elevation[i] < seaLevel || x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        closed[i] = 1;
        push(i, filled[i]);
      }
    }
  }

  while (heap.length) {
    const { i, h } = pop();
    const x = i % width;
    const y = (i / width) | 0;
    for (const [ox, oy] of NEIGHBORS) {
      const nx = x + ox;
      const ny = y + oy;
      if (!inBounds(nx, ny, width, height)) continue;
      const ni = idx(nx, ny, width);
      if (closed[ni]) continue;
      closed[ni] = 1;
      filled[ni] = Math.max(elevation[ni], h);
      push(ni, filled[ni]);
    }
  }
  return filled;
}

export function traceRivers(map) {
  const { width, height, elevation, seaLevel } = map;
  const filled = fillDepressions(map);
  const dist = computeDistanceToSea(map);
  const flowTo = new Int32Array(width * height);
  flowTo.fill(-1);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = idx(x, y, width);
      if (elevation[i] < seaLevel) continue;
      let best = -1;
      let bestScore = Infinity;
      for (const [ox, oy] of NEIGHBORS) {
        const nx = x + ox;
        const ny = y + oy;
        if (!inBounds(nx, ny, width, height)) continue;
        const ni = idx(nx, ny, width);
        const score = filled[ni] * 4 + dist[ni] * 0.08 + elevation[ni] * 0.2;
        if (score < bestScore) {
          bestScore = score;
          best = ni;
        }
      }
      flowTo[i] = best;
    }
  }

  const candidates = [];
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const i = idx(x, y, width);
      if (elevation[i] < 0.68) continue;
      if (map.mountain && !map.mountain[i] && elevation[i] < 0.74) continue;
      let isPeak = true;
      for (const [ox, oy] of NEIGHBORS) {
        if (elevation[idx(x + ox, y + oy, width)] > elevation[i] + 0.002) {
          isPeak = false;
          break;
        }
      }
      if (isPeak) candidates.push(i);
    }
  }
  candidates.sort((a, b) => elevation[b] - elevation[a]);

  const used = new Uint8Array(width * height);
  const rivers = [];
  const maxRivers = 9;

  for (const source of candidates) {
    if (rivers.length >= maxRivers) break;
    if (used[source]) continue;
    const sx = source % width;
    const sy = (source / width) | 0;
    if (rivers.some((river) => {
      const p = river.points[0];
      return Math.hypot(p.x - sx, p.y - sy) < 9;
    })) continue;
    const path = [];
    let cur = source;
    const seen = new Set();
    let guard = 0;
    while (cur >= 0 && guard++ < width * height) {
      if (seen.has(cur)) break;
      seen.add(cur);
      const x = cur % width;
      const y = (cur / width) | 0;
      path.push({ x, y });
      if (elevation[cur] < seaLevel) break;
      const next = flowTo[cur];
      if (next < 0 || next === cur) break;
      cur = next;
    }
    if (path.length < 6) continue;
    const last = path[path.length - 1];
    const lastI = idx(last.x, last.y, width);
    if (elevation[lastI] >= seaLevel && dist[lastI] > 1.5) continue;

    for (let p = 1; p < path.length; p++) {
      const prev = path[p - 1];
      const cell = path[p];
      const pi = idx(prev.x, prev.y, width);
      const ci = idx(cell.x, cell.y, width);
      if (elevation[ci] > elevation[pi]) {
        elevation[ci] = Math.max(seaLevel - 0.001, elevation[pi] - 0.0015);
      } else if (elevation[ci] >= seaLevel) {
        elevation[ci] = Math.min(elevation[ci], elevation[pi] - 0.0008);
      }
      used[ci] = 1;
      if (map.forest) map.forest[ci] = 0;
    }
    used[source] = 1;
    rivers.push({
      points: path.map((pt) => ({ x: pt.x + 0.5, y: pt.y + 0.5 })),
    });
  }

  map.rivers = rivers;
  return rivers;
}

function pickLandCell(map, rng, predicate) {
  const { width, height, elevation, seaLevel } = map;
  for (let tries = 0; tries < 400; tries++) {
    const x = 2 + rng.int(width - 4);
    const y = 2 + rng.int(height - 4);
    const i = idx(x, y, width);
    if (elevation[i] < seaLevel) continue;
    if (predicate && !predicate(x, y, i)) continue;
    return { x: x + 0.5, y: y + 0.5 };
  }
  return null;
}

function nearSea(map, x, y) {
  const gx = Math.floor(x);
  const gy = Math.floor(y);
  for (let oy = -2; oy <= 2; oy++) {
    for (let ox = -2; ox <= 2; ox++) {
      if (isSea(map, gx + ox, gy + oy)) return true;
    }
  }
  return false;
}

function seedLandmarks(map, rng) {
  const types = ['castle', 'village', 'harbor', 'tower', 'ruins', 'lighthouse'];
  const landmarks = [];
  const used = [];

  const farEnough = (x, y) => used.every((p) => Math.hypot(p.x - x, p.y - y) > 10);

  for (const type of types) {
    const cell = pickLandCell(map, rng, (x, y, i) => {
      if (!farEnough(x + 0.5, y + 0.5)) return false;
      if (type === 'harbor' || type === 'lighthouse') return nearSea(map, x, y);
      if (type === 'tower') return map.elevation[i] > 0.62;
      if (type === 'castle') return map.elevation[i] > 0.54;
      return map.elevation[i] < 0.68;
    });
    if (!cell) continue;
    used.push(cell);
    landmarks.push({
      id: `lm-${landmarks.length + 1}`,
      type,
      x: cell.x,
      y: cell.y,
      label: generatePlaceName(rng, type),
    });
  }
  map.landmarks = landmarks;
}

export function generateMap(options = {}) {
  const seed = options.seed ?? '中洲草稿';
  const archetype = ARCHETYPES[options.archetype] ? options.archetype : 'continent';
  const width = options.width ?? DEFAULT_WIDTH;
  const height = options.height ?? DEFAULT_HEIGHT;
  const style = options.style ?? 'parchment';
  const rng = createRng(seed);
  const noise = createNoise2D(rng);
  const extras = makeExtras(archetype, rng);
  const elevation = new Float32Array(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = x / (width - 1);
      const ny = y / (height - 1);
      elevation[idx(x, y, width)] = archetypeElevation(archetype, nx, ny, noise, rng, extras);
    }
  }
  smoothElevation(elevation, width, height, 2);

  const map = {
    version: 1,
    seed: String(seed),
    archetype,
    style,
    width,
    height,
    seaLevel: SEA_LEVEL,
    elevation,
    moisture: null,
    forest: null,
    mountain: null,
    rivers: [],
    landmarks: [],
    title: {
      text: generateMapTitle(rng),
      x: 0.5,
      y: 0.08,
    },
  };

  classifyCover(map, noise);
  traceRivers(map);
  seedLandmarks(map, rng);
  return map;
}

export function cloneMap(map) {
  return {
    version: map.version,
    seed: map.seed,
    archetype: map.archetype,
    style: map.style,
    width: map.width,
    height: map.height,
    seaLevel: map.seaLevel,
    elevation: Float32Array.from(map.elevation),
    moisture: map.moisture ? Float32Array.from(map.moisture) : null,
    forest: map.forest ? Uint8Array.from(map.forest) : null,
    mountain: map.mountain ? Uint8Array.from(map.mountain) : null,
    rivers: (map.rivers || []).map((r) => ({
      points: r.points.map((p) => ({ x: p.x, y: p.y })),
    })),
    landmarks: (map.landmarks || []).map((lm) => ({ ...lm })),
    title: { ...map.title },
  };
}

export function applyBrush(map, tool, cx, cy, radius, strength = 1) {
  const { width, height } = map;
  const r = Math.max(1, radius);
  const x0 = Math.max(0, Math.floor(cx - r - 1));
  const y0 = Math.max(0, Math.floor(cy - r - 1));
  const x1 = Math.min(width - 1, Math.ceil(cx + r + 1));
  const y1 = Math.min(height - 1, Math.ceil(cy + r + 1));

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > r) continue;
      const falloff = 1 - d / r;
      const i = idx(x, y, width);
      if (tool === 'raise') {
        map.elevation[i] = clamp(map.elevation[i] + 0.045 * strength * falloff, 0, 1);
      } else if (tool === 'lower') {
        map.elevation[i] = clamp(map.elevation[i] - 0.045 * strength * falloff, 0, 1);
      } else if (tool === 'mountain') {
        map.elevation[i] = clamp(map.elevation[i] + 0.03 * strength * falloff, 0, 1);
        if (map.elevation[i] >= map.seaLevel) map.mountain[i] = 1;
        map.forest[i] = 0;
      } else if (tool === 'forest') {
        if (map.elevation[i] >= map.seaLevel) {
          map.forest[i] = 1;
          map.mountain[i] = 0;
        }
      } else if (tool === 'eraseCover') {
        map.forest[i] = 0;
        map.mountain[i] = 0;
      }
    }
  }
}

export function refreshCoverFromElevation(map) {
  const { width, height, elevation, seaLevel } = map;
  if (!map.forest) map.forest = new Uint8Array(width * height);
  if (!map.mountain) map.mountain = new Uint8Array(width * height);
  for (let i = 0; i < elevation.length; i++) {
    if (elevation[i] < seaLevel) {
      map.forest[i] = 0;
      map.mountain[i] = 0;
    } else if (elevation[i] > 0.74) {
      map.mountain[i] = 1;
    }
  }
}

function nearestMatchingCell(map, x, y, predicate, radius = 10) {
  const gx = Math.floor(x);
  const gy = Math.floor(y);
  let best = null;
  let bestD = Infinity;
  for (let oy = -radius; oy <= radius; oy++) {
    for (let ox = -radius; ox <= radius; ox++) {
      const nx = gx + ox;
      const ny = gy + oy;
      if (!inBounds(nx, ny, map.width, map.height)) continue;
      if (!predicate(nx, ny)) continue;
      const d = Math.hypot(nx + 0.5 - x, ny + 0.5 - y);
      if (d < bestD) {
        bestD = d;
        best = { x: nx + 0.5, y: ny + 0.5 };
      }
    }
  }
  return best;
}

export function snapLandmarkPosition(map, type, x, y) {
  const coastal = type === 'harbor' || type === 'lighthouse';
  const onLand = (cx, cy) => !isSea(map, cx, cy);
  const onCoast = (cx, cy) => onLand(cx, cy) && nearSea(map, cx + 0.5, cy + 0.5);
  if (coastal && onCoast(Math.floor(x), Math.floor(y))) return { x, y };
  if (!coastal && onLand(Math.floor(x), Math.floor(y))) return { x, y };
  const snapped = nearestMatchingCell(map, x, y, coastal ? onCoast : onLand)
    || nearestMatchingCell(map, x, y, onLand);
  return snapped || { x, y };
}

export function placeLandmark(map, type, x, y, label) {
  if (!LANDMARK_TYPES[type]) {
    throw new Error(`未知地标类型: ${type}`);
  }
  const snapped = snapLandmarkPosition(map, type, x, y);
  const px = clamp(snapped.x, 0.5, map.width - 0.5);
  const py = clamp(snapped.y, 0.5, map.height - 0.5);
  const landmark = {
    id: `lm-${Date.now().toString(36)}-${map.landmarks.length + 1}`,
    type,
    x: px,
    y: py,
    label: label || generatePlaceName(`${map.seed}:${type}:${px}:${py}`, type),
  };
  map.landmarks.push(landmark);
  return landmark;
}

export function removeLandmark(map, id) {
  const before = map.landmarks.length;
  map.landmarks = map.landmarks.filter((lm) => lm.id !== id);
  return map.landmarks.length !== before;
}

export function elevationStats(map) {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < map.elevation.length; i++) {
    const v = map.elevation[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max, hash: hashGrid(map.elevation) };
}

export function riverIsDownhill(map, river, epsilon = 0.02) {
  const pts = river.points || [];
  if (pts.length < 2) return false;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const ax = clamp(Math.floor(a.x), 0, map.width - 1);
    const ay = clamp(Math.floor(a.y), 0, map.height - 1);
    const bx = clamp(Math.floor(b.x), 0, map.width - 1);
    const by = clamp(Math.floor(b.y), 0, map.height - 1);
    const ea = map.elevation[idx(ax, ay, map.width)];
    const eb = map.elevation[idx(bx, by, map.width)];
    if (eb > ea + epsilon) return false;
  }
  const last = pts[pts.length - 1];
  const lx = clamp(Math.floor(last.x), 0, map.width - 1);
  const ly = clamp(Math.floor(last.y), 0, map.height - 1);
  if (map.elevation[idx(lx, ly, map.width)] < map.seaLevel) return true;
  return nearSea(map, last.x, last.y);
}

export function listArchetypes() {
  return Object.values(ARCHETYPES);
}

