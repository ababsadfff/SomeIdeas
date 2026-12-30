import { colorsEqual, cloneColor } from "./color.js";
import { applyMirrored } from "./mirror.js";

/**
 * 4-connected flood fill. Returns the number of pixels painted.
 */
export function floodFill(buffer, x, y, color, options = {}) {
  const { horizontal = false, vertical = false, erase = false } = options;
  const target = buffer.getPixel(x, y);
  const paint = erase ? [0, 0, 0, 0] : color;
  if (!buffer.inBounds(x, y)) return 0;
  if (colorsEqual(target, paint)) return 0;

  const seeds = applyMirrored(buffer, x, y, () => {}, { horizontal, vertical });
  let painted = 0;
  const visited = new Uint8Array(buffer.width * buffer.height);

  for (const seed of seeds) {
    if (!buffer.inBounds(seed.x, seed.y)) continue;
    const seedColor = buffer.getPixel(seed.x, seed.y);
    if (!colorsEqual(seedColor, target)) continue;
    painted += fillFrom(buffer, seed.x, seed.y, target, paint, visited);
  }
  return painted;
}

function fillFrom(buffer, sx, sy, target, paint, visited) {
  const stack = [[sx, sy]];
  let painted = 0;
  while (stack.length) {
    const [x, y] = stack.pop();
    if (!buffer.inBounds(x, y)) continue;
    const idx = y * buffer.width + x;
    if (visited[idx]) continue;
    if (!colorsEqual(buffer.getPixel(x, y), target)) continue;
    visited[idx] = 1;
    buffer.setPixel(x, y, paint);
    painted++;
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return painted;
}

export function eyedrop(buffer, x, y) {
  return cloneColor(buffer.getPixel(x, y));
}
