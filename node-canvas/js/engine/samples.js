/**
 * 程序生成的内置示例图：动漫风景、肖像剪影、几何工作室。
 * 不依赖外部图片资源。
 */

import {
  createImage,
  fillCircle,
  fillRect,
  fillTriangle,
  setPixel,
  verticalGradient,
} from "./image.js";

export const SAMPLE_IDS = ["landscape", "portrait", "geometric"];

export const SAMPLE_LABELS = {
  landscape: "动漫风景",
  portrait: "肖像剪影",
  geometric: "几何工作室",
};

function paintCloud(img, cx, cy, s, color) {
  fillCircle(img, cx, cy, 16 * s, color);
  fillCircle(img, cx + 14 * s, cy + 2 * s, 12 * s, color);
  fillCircle(img, cx - 13 * s, cy + 3 * s, 11 * s, color);
  fillCircle(img, cx + 4 * s, cy - 8 * s, 10 * s, color);
}

export function makeLandscape(width = 320, height = 200) {
  const img = createImage(width, height);
  verticalGradient(img, [62, 132, 214], [255, 186, 120]);
  fillCircle(img, width * 0.78, height * 0.28, height * 0.13, [255, 214, 92, 255]);
  fillCircle(img, width * 0.78, height * 0.28, height * 0.09, [255, 236, 160, 255]);
  paintCloud(img, width * 0.22, height * 0.22, 1.05, [255, 248, 240, 230]);
  paintCloud(img, width * 0.5, height * 0.16, 0.8, [255, 250, 245, 220]);

  for (let x = 0; x < width; x++) {
    const ridge = height * 0.52 + Math.sin(x * 0.035) * 10 + Math.sin(x * 0.011) * 16;
    for (let y = Math.floor(ridge); y < height; y++) {
      const t = (y - ridge) / (height - ridge);
      setPixel(img, x, y, 78 + t * 20, 92 + t * 18, 128 - t * 20, 255);
    }
  }
  for (let x = 0; x < width; x++) {
    const ridge = height * 0.64 + Math.sin(x * 0.05 + 1.2) * 8 + Math.cos(x * 0.02) * 10;
    for (let y = Math.floor(ridge); y < height; y++) {
      setPixel(img, x, y, 46, 122, 86, 255);
    }
  }
  fillRect(img, 0, height * 0.82, width, height * 0.18, [34, 96, 64, 255]);

  const trees = [0.12, 0.2, 0.33, 0.58, 0.7];
  for (const t of trees) {
    const x = width * t;
    const base = height * 0.84;
    fillRect(img, x - 2, base - 18, 4, 18, [78, 52, 36, 255]);
    fillTriangle(img, x, base - 46, x - 14, base - 16, x + 14, base - 16, [28, 92, 58, 255]);
    fillTriangle(img, x, base - 58, x - 11, base - 30, x + 11, base - 30, [36, 112, 68, 255]);
  }
  return img;
}

export function makePortrait(width = 320, height = 200) {
  const img = createImage(width, height);
  verticalGradient(img, [48, 36, 64], [196, 112, 92]);
  fillCircle(img, width * 0.5, height * 1.05, height * 0.72, [28, 22, 34, 255]);
  fillCircle(img, width * 0.5, height * 0.42, height * 0.2, [32, 24, 38, 255]);
  fillCircle(img, width * 0.5, height * 0.4, height * 0.175, [42, 32, 48, 255]);
  fillRect(img, width * 0.455, height * 0.56, width * 0.09, height * 0.12, [36, 28, 42, 255]);
  fillCircle(img, width * 0.5, height * 0.78, height * 0.28, [30, 24, 36, 255]);
  // 轮廓光
  for (let y = 0; y < height; y++) {
    for (let x = Math.floor(width * 0.5); x < width; x++) {
      const dx = x - width * 0.5;
      const dy = y - height * 0.42;
      const d = Math.hypot(dx * 0.9, dy);
      if (d > height * 0.16 && d < height * 0.195 && dx > 4) {
        const i = (y * width + x) * 4;
        img.data[i] = Math.min(255, img.data[i] + 90);
        img.data[i + 1] = Math.min(255, img.data[i + 1] + 50);
        img.data[i + 2] = Math.min(255, img.data[i + 2] + 30);
      }
    }
  }
  fillCircle(img, width * 0.18, height * 0.2, 18, [255, 196, 120, 70]);
  return img;
}

export function makeGeometric(width = 320, height = 200) {
  const img = createImage(width, height, [18, 22, 32, 255]);
  fillRect(img, 0, 0, width * 0.5, height, [28, 34, 52, 255]);
  fillCircle(img, width * 0.28, height * 0.38, 48, [232, 92, 74, 255]);
  fillCircle(img, width * 0.28, height * 0.38, 28, [248, 196, 92, 255]);
  fillRect(img, width * 0.52, height * 0.16, 86, 86, [64, 168, 196, 255]);
  fillRect(img, width * 0.62, height * 0.32, 70, 70, [244, 232, 208, 255]);
  fillTriangle(img, width * 0.5, height * 0.92, width * 0.18, height * 0.92, width * 0.34, height * 0.58, [120, 92, 196, 255]);
  fillCircle(img, width * 0.78, height * 0.74, 26, [92, 196, 140, 255]);
  for (let i = 0; i < 7; i++) {
    fillRect(img, 16 + i * 18, height - 22, 10, 10, [255, 255, 255, 40 + i * 20]);
  }
  return img;
}

export function makeSample(id, width = 320, height = 200) {
  if (id === "portrait") return makePortrait(width, height);
  if (id === "geometric") return makeGeometric(width, height);
  return makeLandscape(width, height);
}

export function makePlaceholder(width = 320, height = 200) {
  const img = createImage(width, height, [42, 46, 58, 255]);
  const cell = 16;
  for (let y = 0; y < height; y += cell) {
    for (let x = 0; x < width; x += cell) {
      if (((x / cell) + (y / cell)) % 2 === 0) {
        fillRect(img, x, y, cell, cell, [58, 64, 80, 255]);
      }
    }
  }
  return img;
}
