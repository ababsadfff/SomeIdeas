import { EMPTY, getVoxel, setVoxel } from "./volume.js";

export function mirroredPoints(volume, x, y, { mirrorX = false, mirrorY = false } = {}) {
  const points = [{ x, y }];
  const mx = volume.width - 1 - x;
  const my = volume.depth - 1 - y;
  if (mirrorX) points.push({ x: mx, y });
  if (mirrorY) points.push({ x, y: my });
  if (mirrorX && mirrorY) points.push({ x: mx, y: my });
  const unique = [];
  const seen = new Set();
  for (const p of points) {
    const key = `${p.x},${p.y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(p);
  }
  return unique;
}

export function paintPixel(volume, z, x, y, color, options = {}) {
  const points = mirroredPoints(volume, x, y, options);
  let changed = 0;
  for (const p of points) {
    if (getVoxel(volume, p.x, p.y, z) !== color) {
      if (setVoxel(volume, p.x, p.y, z, color)) changed += 1;
    }
  }
  return changed;
}

export function erasePixel(volume, z, x, y, options = {}) {
  return paintPixel(volume, z, x, y, EMPTY, options);
}

export function eyedrop(volume, z, x, y) {
  return getVoxel(volume, x, y, z);
}

export function bresenhamLine(x0, y0, x1, y1) {
  const points = [];
  let x = x0 | 0;
  let y = y0 | 0;
  const xEnd = x1 | 0;
  const yEnd = y1 | 0;
  const dx = Math.abs(xEnd - x);
  const dy = Math.abs(yEnd - y);
  const sx = x < xEnd ? 1 : -1;
  const sy = y < yEnd ? 1 : -1;
  let err = dx - dy;
  while (true) {
    points.push({ x, y });
    if (x === xEnd && y === yEnd) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
  return points;
}

export function paintStroke(volume, z, x0, y0, x1, y1, color, options = {}) {
  const line = bresenhamLine(x0, y0, x1, y1);
  let changed = 0;
  for (const p of line) {
    changed += paintPixel(volume, z, p.x, p.y, color, options);
  }
  return changed;
}

export function floodFill(volume, z, x, y, color, options = {}) {
  if (z < 0 || z >= volume.height) return 0;
  if (x < 0 || y < 0 || x >= volume.width || y >= volume.depth) return 0;
  const target = getVoxel(volume, x, y, z);
  if (target === color) return 0;

  const stack = [{ x, y }];
  const visited = new Uint8Array(volume.width * volume.depth);
  const filled = [];

  while (stack.length) {
    const p = stack.pop();
    if (p.x < 0 || p.y < 0 || p.x >= volume.width || p.y >= volume.depth) continue;
    const i = p.y * volume.width + p.x;
    if (visited[i]) continue;
    visited[i] = 1;
    if (getVoxel(volume, p.x, p.y, z) !== target) continue;
    filled.push(p);
    stack.push({ x: p.x + 1, y: p.y });
    stack.push({ x: p.x - 1, y: p.y });
    stack.push({ x: p.x, y: p.y + 1 });
    stack.push({ x: p.x, y: p.y - 1 });
  }

  let changed = 0;
  for (const p of filled) {
    changed += paintPixel(volume, z, p.x, p.y, color, options);
  }
  return changed;
}
