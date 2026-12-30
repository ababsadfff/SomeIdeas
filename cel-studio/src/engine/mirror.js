/** Horizontal / vertical symmetry helpers. */

export function mirrorPoints(x, y, width, height, { horizontal = false, vertical = false } = {}) {
  const points = [{ x, y }];
  const seen = new Set([`${x},${y}`]);
  const add = (px, py) => {
    const key = `${px},${py}`;
    if (seen.has(key)) return;
    seen.add(key);
    points.push({ x: px, y: py });
  };
  if (horizontal) add(width - 1 - x, y);
  if (vertical) add(x, height - 1 - y);
  if (horizontal && vertical) add(width - 1 - x, height - 1 - y);
  return points;
}

export function applyMirrored(buffer, x, y, plot, options = {}) {
  const pts = mirrorPoints(x, y, buffer.width, buffer.height, options);
  for (const p of pts) plot(p.x, p.y);
  return pts;
}
