import {
  dist,
  dist2,
  isDegenerateShape,
  maxInscribedRadius,
  normalizeShape,
  randomPointInShape,
  shapeArea,
} from "./geometry.js";
import { mulberry32, randRange } from "./rng.js";

export const FLOWER_TYPES = ["sakura", "daisy", "sunflower", "bud", "leaf"];

const TYPE_LABELS = {
  sakura: "樱花",
  daisy: "雏菊",
  sunflower: "向日葵",
  bud: "花苞",
  leaf: "叶片",
};

export function typeLabel(type) {
  return TYPE_LABELS[type] ?? type;
}

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function chooseType(rng, radius, minSize, maxSize) {
  const t = (radius - minSize) / Math.max(1e-6, maxSize - minSize);
  if (t > 0.72) return rng() < 0.58 ? "sunflower" : "daisy";
  if (t > 0.42) return rng() < 0.62 ? "sakura" : "daisy";
  if (t > 0.18) return rng() < 0.42 ? "bud" : "sakura";
  return rng() < 0.55 ? "leaf" : "bud";
}

function nearestDistance(point, others) {
  let best = Infinity;
  for (const other of others) {
    const d = dist(point, other);
    if (d < best) best = d;
  }
  return best;
}

function mitchellSample(shape, count, rng) {
  const points = [];
  const first = randomPointInShape(shape, rng, 120);
  if (!first) return points;
  points.push(first);
  const candidates = 22;
  for (let i = 1; i < count; i += 1) {
    let best = null;
    let bestScore = -1;
    for (let c = 0; c < candidates; c += 1) {
      const p = randomPointInShape(shape, rng, 60);
      if (!p) continue;
      const score = nearestDistance(p, points);
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (best) points.push(best);
  }
  return points;
}

function allowedRadius(x, y, shape, placed, padding) {
  let allowed = maxInscribedRadius(x, y, shape) - 0.35;
  for (const el of placed) {
    allowed = Math.min(allowed, dist({ x, y }, el) - el.r - padding);
  }
  return allowed;
}

function canPlace(x, y, r, shape, placed, padding) {
  if (!Number.isFinite(r) || r <= 0) return false;
  if (maxInscribedRadius(x, y, shape) + 1e-6 < r) return false;
  for (const el of placed) {
    const min = el.r + r + padding;
    if (dist2({ x, y }, el) < min * min - 1e-10) return false;
  }
  return true;
}

function makeElement(x, y, r, rng, minSize, maxSize, index) {
  const type = chooseType(rng, r, minSize, maxSize);
  return {
    id: index,
    type,
    x,
    y,
    r,
    rotation: rng() * Math.PI * 2,
    hueShift: randRange(rng, -10, 10),
    petalJitter: randRange(rng, 0.92, 1.08),
    bloomDelay: rng(),
  };
}

/**
 * Deterministic floral packing.
 * Every returned element is a disk that lies inside the outer boundary,
 * outside every hole, and strictly apart from every other disk.
 */
export function packFlowers(shapeInput, options = {}) {
  const shape = normalizeShape(shapeInput);
  const seed = options.seed ?? 1;
  const rng = mulberry32(seed);
  let minSize = Number(options.minSize);
  let maxSize = Number(options.maxSize);
  if (!Number.isFinite(minSize)) minSize = 10;
  if (!Number.isFinite(maxSize)) maxSize = 28;
  if (minSize > maxSize) {
    const tmp = minSize;
    minSize = maxSize;
    maxSize = tmp;
  }
  minSize = clamp(minSize, 2, 80);
  maxSize = clamp(maxSize, minSize, 96);
  const density = clamp(Number(options.density) || 0.62, 0.08, 1);
  const padding = clamp(Number(options.padding) || 1.15, 0, 8);

  if (isDegenerateShape(shape)) {
    return {
      elements: [],
      seed,
      degenerate: true,
      message: "形状退化，无法填充",
    };
  }

  const area = shapeArea(shape);
  if (area < minSize * minSize * 2) {
    return {
      elements: [],
      seed,
      degenerate: true,
      message: "可用面积过小，无法填充",
    };
  }

  const avgR = (minSize + maxSize) * 0.5;
  const target = clamp(Math.round((area * density) / (Math.PI * avgR * avgR * 0.92)), 4, 420);
  const samples = mitchellSample(shape, Math.round(target * 1.35), rng);
  const placed = [];

  const ranked = samples
    .map((p) => ({ p, space: maxInscribedRadius(p.x, p.y, shape) }))
    .sort((a, b) => b.space - a.space);

  for (const item of ranked) {
    const { p } = item;
    const room = allowedRadius(p.x, p.y, shape, placed, padding);
    let r = Math.min(maxSize, room);
    if (r < minSize) r = Math.min(room, minSize);
    if (r < Math.max(2.2, minSize * 0.55)) continue;
    r *= randRange(rng, 0.94, 1);
    r = Math.min(r, room);
    if (!canPlace(p.x, p.y, r, shape, placed, padding)) continue;
    placed.push(makeElement(p.x, p.y, r, rng, minSize, maxSize, placed.length));
  }

  const fillAttempts = Math.round(120 + density * density * 2200);
  const fillCap = Math.round(target * (0.72 + density * 0.7));
  for (let i = 0; i < fillAttempts; i += 1) {
    if (placed.length >= fillCap) break;
    const p = randomPointInShape(shape, rng, 50);
    if (!p) break;
    const room = allowedRadius(p.x, p.y, shape, placed, padding);
    const rMax = Math.min(maxSize * 0.86, room);
    if (rMax < Math.max(4.2, minSize * 0.58)) continue;
    const r = clamp(randRange(rng, Math.min(rMax, minSize * 0.72), rMax), 4, rMax);
    if (!canPlace(p.x, p.y, r, shape, placed, padding)) continue;
    placed.push(makeElement(p.x, p.y, r, rng, minSize, maxSize, placed.length));
    if (placed.length >= 480) break;
  }

  placed.sort((a, b) => a.bloomDelay - b.bloomDelay || a.id - b.id);
  placed.forEach((el, i) => {
    el.order = i;
  });

  return {
    elements: placed,
    seed,
    degenerate: false,
    message: placed.length ? "" : "当前参数下没有可放置的花材",
  };
}

export function packingFingerprint(result) {
  return (result.elements ?? [])
    .map((el) =>
      [el.type, el.x.toFixed(5), el.y.toFixed(5), el.r.toFixed(5), el.rotation.toFixed(5)].join(":"),
    )
    .join("|");
}

export function assertPackingInvariants(shape, result, padding = 0) {
  const errors = [];
  const elements = result.elements ?? [];
  for (const el of elements) {
    if (maxInscribedRadius(el.x, el.y, shape) + 1e-5 < el.r) {
      errors.push(`element ${el.id} escapes boundary or enters a hole`);
    }
  }
  for (let i = 0; i < elements.length; i += 1) {
    for (let j = i + 1; j < elements.length; j += 1) {
      const a = elements[i];
      const b = elements[j];
      const min = a.r + b.r + padding;
      if (dist2(a, b) < min * min - 1e-8) {
        errors.push(`elements ${a.id} and ${b.id} overlap`);
      }
    }
  }
  return errors;
}
