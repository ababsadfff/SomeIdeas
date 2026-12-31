/**
 * High-resolution wallpaper renderer. Browser Canvas; also usable with OffscreenCanvas.
 */

import { bilinearSample, normalizeCorners } from "./quilt.mjs";
import { clamp01 } from "./color.mjs";

export const WALLPAPER_PRESETS = {
  desktop: { width: 1920, height: 1080, label: "桌面 1920×1080" },
  mobile: { width: 1080, height: 1920, label: "手机 1080×1920" },
};

export function paintWallpaper(ctx, width, height, corners, space = "oklab") {
  const rgbCorners = normalizeCorners(corners);
  const image = ctx.createImageData(width, height);
  const data = image.data;
  const maxX = Math.max(1, width - 1);
  const maxY = Math.max(1, height - 1);

  for (let y = 0; y < height; y += 1) {
    const v = y / maxY;
    for (let x = 0; x < width; x += 1) {
      const u = x / maxX;
      const rgb = bilinearSample(rgbCorners, u, v, space);
      const i = (y * width + x) * 4;
      data[i] = Math.round(clamp01(rgb.r) * 255);
      data[i + 1] = Math.round(clamp01(rgb.g) * 255);
      data[i + 2] = Math.round(clamp01(rgb.b) * 255);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

export function renderWallpaperCanvas(corners, preset = "desktop", space = "oklab") {
  const spec = WALLPAPER_PRESETS[preset] ?? WALLPAPER_PRESETS.desktop;
  const canvas = document.createElement("canvas");
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: false });
  paintWallpaper(ctx, spec.width, spec.height, corners, space);
  return canvas;
}

export function downloadCanvasPng(canvas, filename) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("无法生成 PNG"));
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      resolve({ blob, filename });
    }, "image/png");
  });
}
