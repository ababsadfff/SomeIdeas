/** Planar geometry for polygons, holes, and circle containment. */

export const EPS = 1e-7;

export function isFinitePoint(p) {
  return p && Number.isFinite(p.x) && Number.isFinite(p.y);
}

export function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function dist2(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

export function clonePoints(points) {
  return points.map((p) => ({ x: p.x, y: p.y }));
}

export function almostEqual(a, b, eps = 1e-6) {
  return Math.abs(a - b) <= eps;
}

export function pointsEqual(a, b, eps = 1e-6) {
  return almostEqual(a.x, b.x, eps) && almostEqual(a.y, b.y, eps);
}

export function closePolygon(points) {
  if (!Array.isArray(points) || points.length === 0) return [];
  const out = [];
  for (const p of points) {
    if (!isFinitePoint(p)) continue;
    if (out.length === 0 || !pointsEqual(out[out.length - 1], p, 1e-9)) {
      out.push({ x: p.x, y: p.y });
    }
  }
  if (out.length >= 2 && pointsEqual(out[0], out[out.length - 1], 1e-9)) {
    out.pop();
  }
  return out;
}

export function polygonArea(points) {
  const poly = closePolygon(points);
  if (poly.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

export function absArea(points) {
  return Math.abs(polygonArea(points));
}

export function centroid(points) {
  const poly = closePolygon(points);
  if (poly.length === 0) return { x: 0, y: 0 };
  if (poly.length < 3) {
    const sx = poly.reduce((s, p) => s + p.x, 0);
    const sy = poly.reduce((s, p) => s + p.y, 0);
    return { x: sx / poly.length, y: sy / poly.length };
  }
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const cross = p.x * q.y - q.x * p.y;
    a += cross;
    cx += (p.x + q.x) * cross;
    cy += (p.y + q.y) * cross;
  }
  if (Math.abs(a) < EPS) {
    const sx = poly.reduce((s, p) => s + p.x, 0);
    const sy = poly.reduce((s, p) => s + p.y, 0);
    return { x: sx / poly.length, y: sy / poly.length };
  }
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

export function boundingBox(points) {
  const poly = closePolygon(points);
  if (poly.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

export function distToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;
  const ab2 = abx * abx + aby * aby;
  if (ab2 < EPS) return Math.hypot(apx, apy);
  let t = (apx * abx + apy * aby) / ab2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

export function minDistToPolygon(x, y, points) {
  const poly = closePolygon(points);
  if (poly.length === 0) return Infinity;
  if (poly.length === 1) return Math.hypot(x - poly[0].x, y - poly[0].y);
  let min = Infinity;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const d = distToSegment(x, y, a.x, a.y, b.x, b.y);
    if (d < min) min = d;
  }
  return min;
}

/** Even-odd ray cast. Boundary counts as inside. */
export function pointInPolygon(x, y, points) {
  const poly = closePolygon(points);
  if (poly.length < 3) return false;
  if (minDistToPolygon(x, y, poly) <= 1e-9) return true;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 0.0) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function normalizeShape(shape) {
  const outer = closePolygon(shape?.outer ?? []);
  const holes = Array.isArray(shape?.holes)
    ? shape.holes.map((h) => closePolygon(h)).filter((h) => h.length >= 3)
    : [];
  return { outer, holes };
}

export function shapeArea(shape) {
  const { outer, holes } = normalizeShape(shape);
  let area = absArea(outer);
  for (const hole of holes) area -= absArea(hole);
  return Math.max(0, area);
}

export function isDegenerateShape(shape) {
  const { outer } = normalizeShape(shape);
  if (outer.length < 3) return true;
  if (absArea(outer) < 1e-4) return true;
  const box = boundingBox(outer);
  if (box.width < 1e-4 || box.height < 1e-4) return true;
  return false;
}

export function pointInShape(x, y, shape) {
  const { outer, holes } = normalizeShape(shape);
  if (!pointInPolygon(x, y, outer)) return false;
  for (const hole of holes) {
    if (pointInPolygon(x, y, hole) && minDistToPolygon(x, y, hole) > 1e-9) {
      return false;
    }
  }
  return true;
}

export function circleInsidePolygon(cx, cy, r, polygon, eps = 1e-6) {
  if (!(r >= 0) || !Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(r)) {
    return false;
  }
  const poly = closePolygon(polygon);
  if (poly.length < 3) return false;
  if (!pointInPolygon(cx, cy, poly)) return false;
  return minDistToPolygon(cx, cy, poly) + eps >= r;
}

export function circleOutsideHole(cx, cy, r, hole, eps = 1e-6) {
  if (!(r >= 0) || !Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(r)) {
    return false;
  }
  const poly = closePolygon(hole);
  if (poly.length < 3) return true;
  if (pointInPolygon(cx, cy, poly) && minDistToPolygon(cx, cy, poly) > 1e-9) {
    return false;
  }
  return minDistToPolygon(cx, cy, poly) + eps >= r;
}

export function circleInShape(cx, cy, r, shape, eps = 1e-6) {
  const { outer, holes } = normalizeShape(shape);
  if (!circleInsidePolygon(cx, cy, r, outer, eps)) return false;
  for (const hole of holes) {
    if (!circleOutsideHole(cx, cy, r, hole, eps)) return false;
  }
  return true;
}

export function maxInscribedRadius(cx, cy, shape) {
  const { outer, holes } = normalizeShape(shape);
  if (!pointInShape(cx, cy, { outer, holes })) return 0;
  let r = minDistToPolygon(cx, cy, outer);
  for (const hole of holes) {
    r = Math.min(r, minDistToPolygon(cx, cy, hole));
  }
  return Math.max(0, r);
}

export function circlesOverlap(a, b, padding = 0) {
  const min = a.r + b.r + padding;
  return dist2(a, b) < min * min - 1e-12;
}

export function circlesStrictlySeparate(a, b, padding = 0) {
  return !circlesOverlap(a, b, padding);
}

export function translatePolygon(points, dx, dy) {
  return closePolygon(points).map((p) => ({ x: p.x + dx, y: p.y + dy }));
}

export function scalePolygon(points, sx, sy, origin = { x: 0, y: 0 }) {
  return closePolygon(points).map((p) => ({
    x: origin.x + (p.x - origin.x) * sx,
    y: origin.y + (p.y - origin.y) * sy,
  }));
}

export function mapPolygonToBox(points, box, padding = 0) {
  const src = boundingBox(points);
  const innerW = Math.max(1e-6, box.width - padding * 2);
  const innerH = Math.max(1e-6, box.height - padding * 2);
  const scale = Math.min(innerW / Math.max(src.width, 1e-6), innerH / Math.max(src.height, 1e-6));
  const cx = (src.minX + src.maxX) / 2;
  const cy = (src.minY + src.maxY) / 2;
  const tx = box.x + box.width / 2;
  const ty = box.y + box.height / 2;
  return closePolygon(points).map((p) => ({
    x: tx + (p.x - cx) * scale,
    y: ty + (p.y - cy) * scale,
  }));
}

export function rdpSimplify(points, epsilon) {
  const pts = points.filter(isFinitePoint);
  if (pts.length < 3) return pts.map((p) => ({ x: p.x, y: p.y }));

  function rec(start, end, out) {
    let maxD = 0;
    let index = -1;
    const a = pts[start];
    const b = pts[end];
    for (let i = start + 1; i < end; i += 1) {
      const d = distToSegment(pts[i].x, pts[i].y, a.x, a.y, b.x, b.y);
      if (d > maxD) {
        maxD = d;
        index = i;
      }
    }
    if (maxD > epsilon && index !== -1) {
      rec(start, index, out);
      rec(index, end, out);
    } else {
      out.push({ x: a.x, y: a.y });
    }
  }

  const out = [];
  rec(0, pts.length - 1, out);
  out.push({ x: pts[pts.length - 1].x, y: pts[pts.length - 1].y });
  return out;
}

export function randomPointInShape(shape, rng, attempts = 80) {
  const { outer } = normalizeShape(shape);
  const box = boundingBox(outer);
  if (box.width <= 0 || box.height <= 0) return null;
  for (let i = 0; i < attempts; i += 1) {
    const x = box.minX + rng() * box.width;
    const y = box.minY + rng() * box.height;
    if (pointInShape(x, y, shape)) return { x, y };
  }
  const c = centroid(outer);
  if (pointInShape(c.x, c.y, shape)) return c;
  return null;
}
