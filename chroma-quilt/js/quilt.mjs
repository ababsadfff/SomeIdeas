/**
 * 2D bilinear color-quilt generation in a perceptual space.
 */

import {
  hexToRgb,
  mixColor,
  rgbToHex,
  clamp01,
} from "./color.mjs";

export const GRID_SIZES = [4, 5, 6, 8];
export const COLOR_SPACES = ["oklab", "lab"];

export function normalizeCorners(corners) {
  const keys = ["tl", "tr", "bl", "br"];
  const out = {};
  for (const key of keys) {
    const value = corners?.[key];
    if (typeof value === "string") {
      out[key] = hexToRgb(value);
    } else if (value && typeof value === "object") {
      out[key] = {
        r: clamp01(Number(value.r)),
        g: clamp01(Number(value.g)),
        b: clamp01(Number(value.b)),
      };
    } else {
      throw new Error(`缺少角点颜色: ${key}`);
    }
  }
  return out;
}

export function bilinearSample(corners, u, v, space = "oklab") {
  const rgb = normalizeCorners(corners);
  const uu = clamp01(u);
  const vv = clamp01(v);
  const top = mixColor(rgb.tl, rgb.tr, uu, space);
  const bottom = mixColor(rgb.bl, rgb.br, uu, space);
  return mixColor(top, bottom, vv, space);
}

export function generateQuiltGrid(size, corners, space = "oklab") {
  if (!GRID_SIZES.includes(size) && !(Number.isInteger(size) && size >= 2 && size <= 16)) {
    throw new Error(`不支持的网格尺寸: ${size}`);
  }
  const tiles = [];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = size === 1 ? 0 : x / (size - 1);
      const v = size === 1 ? 0 : y / (size - 1);
      const rgb = bilinearSample(corners, u, v, space);
      const home = y * size + x;
      tiles.push({
        id: home,
        home,
        x,
        y,
        u,
        v,
        rgb,
        hex: rgbToHex(rgb),
      });
    }
  }
  return tiles;
}

export function quiltCornersMatch(grid, corners, epsilon = 1 / 255) {
  const size = Math.round(Math.sqrt(grid.length));
  const rgb = normalizeCorners(corners);
  const samples = [
    [0, rgb.tl],
    [size - 1, rgb.tr],
    [size * (size - 1), rgb.bl],
    [size * size - 1, rgb.br],
  ];
  return samples.every(([index, expected]) => {
    const actual = grid[index].rgb;
    return (
      Math.abs(actual.r - expected.r) <= epsilon &&
      Math.abs(actual.g - expected.g) <= epsilon &&
      Math.abs(actual.b - expected.b) <= epsilon
    );
  });
}
