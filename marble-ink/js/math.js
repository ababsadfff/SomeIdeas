/**
 * Exact mathematical marbling transforms.
 * Drop map is area-preserving: P' = C + (P - C) * sqrt(1 + r² / |P-C|²)
 */

export const EPS = 1e-12;

export function hypot2(x, y) {
  return Math.hypot(x, y);
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/**
 * Radial ink-drop displacement.
 * A point at distance d from C moves to distance sqrt(d² + r²).
 */
export function displaceByDrop(px, py, cx, cy, r) {
  const dx = px - cx;
  const dy = py - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 < EPS * EPS) {
    return { x: cx + r, y: cy };
  }
  const scale = Math.sqrt(1 + (r * r) / d2);
  return { x: cx + dx * scale, y: cy + dy * scale };
}

export function displacedRadius(d, r) {
  return Math.sqrt(d * d + r * r);
}

export function makeCircle(cx, cy, r, segments) {
  const n = Math.max(24, segments | 0);
  const pts = new Array(n);
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    pts[i] = { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  }
  return pts;
}

export function circleSegmentCount(r) {
  return clamp(Math.round(56 + r * 0.55), 64, 180);
}

export function distToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;
  const ab2 = abx * abx + aby * aby;
  if (ab2 < EPS) return Math.hypot(apx, apy);
  let t = (apx * abx + apy * aby) / ab2;
  t = clamp(t, 0, 1);
  const qx = ax + abx * t;
  const qy = ay + aby * t;
  return Math.hypot(px - qx, py - qy);
}

/**
 * Stylus / tine drag from A to B.
 * Points near the stroke are pulled along the motion; falloff is λ / (d + λ).
 */
export function displaceByStylus(px, py, ax, ay, bx, by, lambda) {
  const mx = bx - ax;
  const my = by - ay;
  const len = Math.hypot(mx, my);
  if (len < EPS) return { x: px, y: py };
  const lam = Math.max(lambda, 0.5);
  const d = distToSegment(px, py, ax, ay, bx, by);
  const w = lam / (d + lam);
  return { x: px + mx * w, y: py + my * w };
}

export function signedDistanceToLine(px, py, ox, oy, nx, ny) {
  return (px - ox) * nx + (py - oy) * ny;
}

export function distToNearestTooth(signedD, spacing) {
  const s = Math.max(spacing, 1);
  const m = ((signedD % s) + s) % s;
  return Math.min(m, s - m);
}

/**
 * Parallel comb: evenly spaced tines, rigid assembly.
 * dirX/dirY is the unit motion direction; teeth lie along the perpendicular.
 */
export function displaceByComb(px, py, ox, oy, dirX, dirY, spacing, alpha, lambda) {
  const len = Math.hypot(dirX, dirY);
  if (len < EPS || Math.abs(alpha) < EPS) return { x: px, y: py };
  const ux = dirX / len;
  const uy = dirY / len;
  const nx = -uy;
  const ny = ux;
  const signed = signedDistanceToLine(px, py, ox, oy, nx, ny);
  const d = distToNearestTooth(signed, spacing);
  const lam = Math.max(lambda, 0.5);
  const shift = (alpha * lam) / (d + lam);
  return { x: px + ux * shift, y: py + uy * shift };
}

/**
 * Vortex swirl around C.
 * Arc length l = α λ / (h + λ), angle θ = l / h. Center stays fixed.
 */
export function displaceByVortex(px, py, cx, cy, alpha, lambda) {
  const dx = px - cx;
  const dy = py - cy;
  const h = Math.hypot(dx, dy);
  if (h < EPS) return { x: px, y: py };
  const lam = Math.max(lambda, 0.5);
  const arc = (alpha * lam) / (h + lam);
  const theta = arc / h;
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return {
    x: cx + dx * c - dy * s,
    y: cy + dx * s + dy * c,
  };
}

export function polygonArea(points) {
  let a = 0;
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const p = points[i];
    const q = points[(i + 1) % n];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

export function clonePoints(points) {
  return points.map((p) => ({ x: p.x, y: p.y }));
}

export function mapPoints(points, fn) {
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    const q = fn(p.x, p.y);
    p.x = q.x;
    p.y = q.y;
  }
}

export function subdividePolygon(points, maxEdge, maxVerts) {
  if (points.length >= maxVerts) return points;
  const limit = Math.max(maxEdge, 1.5);
  let current = points;
  let guard = 0;
  while (guard < 6) {
    guard += 1;
    let longest = 0;
    for (let i = 0; i < current.length; i += 1) {
      const a = current[i];
      const b = current[(i + 1) % current.length];
      longest = Math.max(longest, Math.hypot(b.x - a.x, b.y - a.y));
    }
    if (longest <= limit || current.length * 2 > maxVerts) break;
    const next = [];
    for (let i = 0; i < current.length; i += 1) {
      const a = current[i];
      const b = current[(i + 1) % current.length];
      next.push(a);
      const edge = Math.hypot(b.x - a.x, b.y - a.y);
      if (edge > limit && next.length + (current.length - i) < maxVerts) {
        next.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      }
    }
    current = next;
  }
  return current;
}

export function almostEqual(a, b, tol = 1e-9) {
  return Math.abs(a - b) <= tol;
}

export function pointsAlmostEqual(p, q, tol = 1e-9) {
  return almostEqual(p.x, q.x, tol) && almostEqual(p.y, q.y, tol);
}
