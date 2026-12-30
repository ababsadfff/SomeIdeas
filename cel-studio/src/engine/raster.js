import { TRANSPARENT } from "./color.js";
import { applyMirrored } from "./mirror.js";

function brushOffsets(size) {
  const s = Math.max(1, Math.floor(size));
  const offsets = [];
  const half = Math.floor((s - 1) / 2);
  for (let oy = 0; oy < s; oy++) {
    for (let ox = 0; ox < s; ox++) {
      offsets.push({ dx: ox - half, dy: oy - half });
    }
  }
  return offsets;
}

export function stampBrush(buffer, x, y, color, options = {}) {
  const {
    size = 1,
    erase = false,
    horizontal = false,
    vertical = false,
  } = options;
  const paint = erase ? TRANSPARENT : color;
  const offsets = brushOffsets(size);
  const plot = (px, py) => {
    for (const o of offsets) buffer.setPixel(px + o.dx, py + o.dy, paint);
  };
  applyMirrored(buffer, x, y, plot, { horizontal, vertical });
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

export function drawLine(buffer, x0, y0, x1, y1, color, options = {}) {
  const pts = bresenhamLine(x0, y0, x1, y1);
  for (const p of pts) stampBrush(buffer, p.x, p.y, color, options);
  return pts;
}

export function drawPencilStroke(buffer, points, color, options = {}) {
  if (!points.length) return;
  stampBrush(buffer, points[0].x, points[0].y, color, options);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const line = bresenhamLine(a.x, a.y, b.x, b.y);
    for (let j = 1; j < line.length; j++) {
      stampBrush(buffer, line[j].x, line[j].y, color, options);
    }
  }
}

export function rectBounds(x0, y0, x1, y1) {
  const left = Math.min(x0, x1);
  const top = Math.min(y0, y1);
  const right = Math.max(x0, x1);
  const bottom = Math.max(y0, y1);
  return { x: left, y: top, w: right - left + 1, h: bottom - top + 1, right, bottom };
}

export function drawRect(buffer, x0, y0, x1, y1, color, options = {}) {
  const { filled = false } = options;
  const b = rectBounds(x0, y0, x1, y1);
  if (filled) {
    for (let y = b.y; y <= b.bottom; y++) {
      for (let x = b.x; x <= b.right; x++) {
        stampBrush(buffer, x, y, color, options);
      }
    }
    return b;
  }
  for (let x = b.x; x <= b.right; x++) {
    stampBrush(buffer, x, b.y, color, options);
    stampBrush(buffer, x, b.bottom, color, options);
  }
  for (let y = b.y + 1; y < b.bottom; y++) {
    stampBrush(buffer, b.x, y, color, options);
    stampBrush(buffer, b.right, y, color, options);
  }
  return b;
}

/** Midpoint ellipse outline / filled rasterization. */
export function ellipsePoints(x0, y0, x1, y1) {
  const b = rectBounds(x0, y0, x1, y1);
  const cx = (b.x + b.right) / 2;
  const cy = (b.y + b.bottom) / 2;
  const rx = Math.max(0.5, (b.right - b.x) / 2);
  const ry = Math.max(0.5, (b.bottom - b.y) / 2);
  const points = [];
  const seen = new Set();
  const add = (x, y) => {
    const px = Math.round(x);
    const py = Math.round(y);
    const key = `${px},${py}`;
    if (seen.has(key)) return;
    seen.add(key);
    points.push({ x: px, y: py });
  };

  const rx2 = rx * rx;
  const ry2 = ry * ry;
  let x = 0;
  let y = ry;
  let px = 0;
  let py = 2 * rx2 * y;

  let p = ry2 - rx2 * ry + 0.25 * rx2;
  while (px < py) {
    add(cx + x, cy + y);
    add(cx - x, cy + y);
    add(cx + x, cy - y);
    add(cx - x, cy - y);
    x++;
    px += 2 * ry2;
    if (p < 0) {
      p += ry2 + px;
    } else {
      y--;
      py -= 2 * rx2;
      p += ry2 + px - py;
    }
  }

  p = ry2 * (x + 0.5) * (x + 0.5) + rx2 * (y - 1) * (y - 1) - rx2 * ry2;
  while (y >= 0) {
    add(cx + x, cy + y);
    add(cx - x, cy + y);
    add(cx + x, cy - y);
    add(cx - x, cy - y);
    y--;
    py -= 2 * rx2;
    if (p > 0) {
      p += rx2 - py;
    } else {
      x++;
      px += 2 * ry2;
      p += rx2 - py + px;
    }
  }
  return { bounds: b, points, cx, cy, rx, ry };
}

export function drawEllipse(buffer, x0, y0, x1, y1, color, options = {}) {
  const { filled = false } = options;
  const { bounds, points, cx, cy, rx, ry } = ellipsePoints(x0, y0, x1, y1);
  if (filled) {
    for (let y = bounds.y; y <= bounds.bottom; y++) {
      for (let x = bounds.x; x <= bounds.right; x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        if (nx * nx + ny * ny <= 1.05) stampBrush(buffer, x, y, color, options);
      }
    }
    return bounds;
  }
  for (const p of points) stampBrush(buffer, p.x, p.y, color, options);
  return bounds;
}

export function drawShape(buffer, kind, x0, y0, x1, y1, color, options = {}) {
  if (kind === "line") return drawLine(buffer, x0, y0, x1, y1, color, options);
  if (kind === "rect") return drawRect(buffer, x0, y0, x1, y1, color, options);
  if (kind === "ellipse") return drawEllipse(buffer, x0, y0, x1, y1, color, options);
  throw new Error(`未知图形: ${kind}`);
}
