import { PixelBuffer } from "./buffer.js";
import { TRANSPARENT } from "./color.js";
import { rectBounds } from "./raster.js";

export function normalizeSelection(x0, y0, x1, y1, width, height) {
  const b = rectBounds(x0, y0, x1, y1);
  const x = Math.max(0, Math.min(width - 1, b.x));
  const y = Math.max(0, Math.min(height - 1, b.y));
  const right = Math.max(0, Math.min(width - 1, b.right));
  const bottom = Math.max(0, Math.min(height - 1, b.bottom));
  return {
    x,
    y,
    w: Math.max(1, right - x + 1),
    h: Math.max(1, bottom - y + 1),
  };
}

export function liftSelection(buffer, sel) {
  const floating = buffer.extractRect(sel.x, sel.y, sel.w, sel.h);
  buffer.clearRect(sel.x, sel.y, sel.w, sel.h);
  return floating;
}

export function stampFloating(buffer, floating, x, y) {
  buffer.blit(floating, x, y, { skipTransparent: true });
  return buffer;
}

export function moveSelection(buffer, sel, dx, dy) {
  const floating = liftSelection(buffer, sel);
  const nx = sel.x + dx;
  const ny = sel.y + dy;
  stampFloating(buffer, floating, nx, ny);
  return {
    selection: { x: nx, y: ny, w: sel.w, h: sel.h },
    floating,
  };
}

export function clearSelection(buffer, sel) {
  buffer.clearRect(sel.x, sel.y, sel.w, sel.h);
}

export function selectionContains(sel, x, y) {
  if (!sel) return false;
  return x >= sel.x && y >= sel.y && x < sel.x + sel.w && y < sel.y + sel.h;
}

export function cloneFloating(floating) {
  return floating instanceof PixelBuffer ? floating.clone() : null;
}

export { TRANSPARENT };
