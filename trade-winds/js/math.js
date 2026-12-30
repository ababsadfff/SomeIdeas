/** Shared nautical math. Angles are radians, 0 = north, clockwise. */

export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;
export const KN_TO_MS = 0.514444;
export const MS_TO_KN = 1 / KN_TO_MS;

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function wrapAngle(a) {
  let x = a % TAU;
  if (x > Math.PI) x -= TAU;
  if (x < -Math.PI) x += TAU;
  return x;
}

export function wrap360(deg) {
  let x = deg % 360;
  if (x < 0) x += 360;
  return x;
}

export function headingVec(heading) {
  return { x: Math.sin(heading), y: -Math.cos(heading) };
}

export function vecHeading(x, y) {
  return Math.atan2(x, -y);
}

export function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.hypot(dx, dy);
}

export function headingTo(ax, ay, bx, by) {
  return vecHeading(bx - ax, by - ay);
}

export function angDiff(a, b) {
  return wrapAngle(b - a);
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const orient = (px, py, qx, qy, rx, ry) => {
    const v = (qy - py) * (rx - qx) - (qx - px) * (ry - qy);
    if (Math.abs(v) < 1e-9) return 0;
    return v > 0 ? 1 : 2;
  };
  const onSeg = (px, py, qx, qy, rx, ry) =>
    Math.min(px, rx) - 1e-9 <= qx &&
    qx <= Math.max(px, rx) + 1e-9 &&
    Math.min(py, ry) - 1e-9 <= qy &&
    qy <= Math.max(py, ry) + 1e-9;

  const o1 = orient(ax, ay, bx, by, cx, cy);
  const o2 = orient(ax, ay, bx, by, dx, dy);
  const o3 = orient(cx, cy, dx, dy, ax, ay);
  const o4 = orient(cx, cy, dx, dy, bx, by);

  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSeg(ax, ay, cx, cy, bx, by)) return true;
  if (o2 === 0 && onSeg(ax, ay, dx, dy, bx, by)) return true;
  if (o3 === 0 && onSeg(cx, cy, ax, ay, dx, dy)) return true;
  if (o4 === 0 && onSeg(cx, cy, bx, by, dx, dy)) return true;
  return false;
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  const whole = Math.floor(s);
  const cs = Math.floor((s - whole) * 100);
  return `${String(m).padStart(2, "0")}:${String(whole).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

export function formatKn(ms) {
  return (ms * MS_TO_KN).toFixed(1);
}

export function deg(rad) {
  return rad / DEG;
}

export function rad(degrees) {
  return degrees * DEG;
}
