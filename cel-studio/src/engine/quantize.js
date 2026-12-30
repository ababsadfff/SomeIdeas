import { colorDistanceSq, cloneColor, TRANSPARENT } from "./color.js";
import { PixelBuffer } from "./buffer.js";

export function nearestPaletteColor(color, paletteColors, { preserveAlpha = true } = {}) {
  if (!paletteColors || paletteColors.length === 0) return cloneColor(color);
  if (preserveAlpha && (color[3] ?? 255) < 16) return cloneColor(TRANSPARENT);
  let best = paletteColors[0];
  let bestDist = Infinity;
  const probe = [color[0], color[1], color[2], 255];
  for (const candidate of paletteColors) {
    const dist = colorDistanceSq(probe, [candidate[0], candidate[1], candidate[2], 255]);
    if (dist < bestDist) {
      bestDist = dist;
      best = candidate;
    }
  }
  const alpha = preserveAlpha ? color[3] ?? 255 : 255;
  return [best[0], best[1], best[2], alpha];
}

export function quantizeBuffer(buffer, paletteColors, options = {}) {
  const out = buffer.clone();
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      out.setPixel(x, y, nearestPaletteColor(out.getPixel(x, y), paletteColors, options));
    }
  }
  return out;
}

/**
 * Nearest-neighbor resize of raw RGBA pixels into a target PixelBuffer.
 * `src` is { width, height, data } with data length width*height*4.
 */
export function pixelateRgba(src, targetWidth, targetHeight) {
  const out = new PixelBuffer(targetWidth, targetHeight);
  for (let y = 0; y < targetHeight; y++) {
    const sy = Math.min(src.height - 1, Math.floor(((y + 0.5) * src.height) / targetHeight));
    for (let x = 0; x < targetWidth; x++) {
      const sx = Math.min(src.width - 1, Math.floor(((x + 0.5) * src.width) / targetWidth));
      const i = (sy * src.width + sx) * 4;
      out.setPixel(x, y, [src.data[i], src.data[i + 1], src.data[i + 2], src.data[i + 3]]);
    }
  }
  return out;
}

export function importAndQuantize(src, targetWidth, targetHeight, paletteColors, options = {}) {
  const pixelated = pixelateRgba(src, targetWidth, targetHeight);
  return quantizeBuffer(pixelated, paletteColors, options);
}
