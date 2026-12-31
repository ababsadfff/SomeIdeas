import { idx } from './generate.mjs';

const EDGE_TABLE = [
  [],
  [[3, 0]],
  [[0, 1]],
  [[3, 1]],
  [[1, 2]],
  [[3, 0], [1, 2]],
  [[0, 2]],
  [[3, 2]],
  [[2, 3]],
  [[0, 2]],
  [[0, 1], [2, 3]],
  [[1, 2]],
  [[1, 3]],
  [[0, 1]],
  [[3, 0]],
  [],
];

function interp(a, b, va, vb, level) {
  const d = vb - va;
  const t = Math.abs(d) < 1e-8 ? 0.5 : (level - va) / d;
  return a + (b - a) * t;
}

function edgePoint(edge, x, y, v, level) {
  const [v00, v10, v11, v01] = v;
  if (edge === 0) return { x: interp(x, x + 1, v00, v10, level), y };
  if (edge === 1) return { x: x + 1, y: interp(y, y + 1, v10, v11, level) };
  if (edge === 2) return { x: interp(x, x + 1, v01, v11, level), y: y + 1 };
  return { x, y: interp(y, y + 1, v00, v01, level) };
}

function keyOf(p) {
  return `${p.x.toFixed(3)},${p.y.toFixed(3)}`;
}

export function extractContours(elevation, width, height, level) {
  const segments = [];
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const v00 = elevation[idx(x, y, width)];
      const v10 = elevation[idx(x + 1, y, width)];
      const v11 = elevation[idx(x + 1, y + 1, width)];
      const v01 = elevation[idx(x, y + 1, width)];
      let code = 0;
      if (v00 >= level) code |= 1;
      if (v10 >= level) code |= 2;
      if (v11 >= level) code |= 4;
      if (v01 >= level) code |= 8;
      const pairs = EDGE_TABLE[code];
      const values = [v00, v10, v11, v01];
      for (const [e0, e1] of pairs) {
        segments.push([
          edgePoint(e0, x, y, values, level),
          edgePoint(e1, x, y, values, level),
        ]);
      }
    }
  }
  return stitchSegments(segments);
}

function stitchSegments(segments) {
  const unused = segments.map((seg, i) => i);
  const used = new Uint8Array(segments.length);
  const startMap = new Map();

  const add = (p, i, end) => {
    const k = keyOf(p);
    if (!startMap.has(k)) startMap.set(k, []);
    startMap.get(k).push({ i, end });
  };

  segments.forEach((seg, i) => {
    add(seg[0], i, 0);
    add(seg[1], i, 1);
  });

  const polylines = [];
  for (const startIndex of unused) {
    if (used[startIndex]) continue;
    used[startIndex] = 1;
    const line = [segments[startIndex][0], segments[startIndex][1]];

    const extend = (atStart) => {
      let guard = 0;
      while (guard++ < segments.length + 2) {
        const tip = atStart ? line[0] : line[line.length - 1];
        const options = startMap.get(keyOf(tip)) || [];
        let found = null;
        for (const opt of options) {
          if (!used[opt.i]) {
            found = opt;
            break;
          }
        }
        if (!found) break;
        used[found.i] = 1;
        const seg = segments[found.i];
        const next = found.end === 0 ? seg[1] : seg[0];
        if (atStart) line.unshift(next);
        else line.push(next);
      }
    };

    extend(false);
    extend(true);
    if (line.length >= 2) polylines.push(line);
  }
  return polylines;
}

export function chaikin(points, iterations = 2) {
  let pts = points;
  for (let n = 0; n < iterations; n++) {
    if (pts.length < 3) return pts;
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      next.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
      next.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    next.push(pts[pts.length - 1]);
    pts = next;
  }
  return pts;
}

export function offsetPolyline(points, amount) {
  if (points.length < 2) return points;
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    out.push({
      x: points[i].x + (-dy / len) * amount,
      y: points[i].y + (dx / len) * amount,
    });
  }
  return out;
}
