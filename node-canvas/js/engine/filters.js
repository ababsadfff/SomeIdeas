/**
 * 经典图像处理算法（Classical Image Processing）
 * 全部在 Uint8ClampedArray RGBA 缓冲上运算，无神经网络、无外部模型。
 */

import {
  cloneImage,
  createImage,
  getPixel,
  hslToRgb,
  luminance,
  matchSize,
  resizeImage,
  rgbToHsl,
  setPixel,
} from "./image.js";

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function colorAdjust(img, params = {}) {
  const brightness = Number(params.brightness ?? 0);
  const contrast = Number(params.contrast ?? 1);
  const saturation = Number(params.saturation ?? 1);
  const hue = Number(params.hue ?? 0);
  const out = cloneImage(img);
  const c = contrast;
  for (let i = 0; i < out.data.length; i += 4) {
    let r = out.data[i];
    let g = out.data[i + 1];
    let b = out.data[i + 2];
    r = (r - 128) * c + 128 + brightness;
    g = (g - 128) * c + 128 + brightness;
    b = (b - 128) * c + 128 + brightness;
    if (hue !== 0 || saturation !== 1) {
      let [hh, ss, ll] = rgbToHsl(clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255));
      hh += hue;
      ss = clamp(ss * saturation, 0, 1);
      [r, g, b] = hslToRgb(hh, ss, ll);
    }
    out.data[i] = r;
    out.data[i + 1] = g;
    out.data[i + 2] = b;
  }
  return out;
}

export function levelsAdjust(img, params = {}) {
  const inBlack = clamp(Number(params.inBlack ?? 0), 0, 254);
  const inWhite = clamp(Number(params.inWhite ?? 255), inBlack + 1, 255);
  const gamma = clamp(Number(params.gamma ?? 1), 0.1, 4);
  const invert = Boolean(params.invert);
  const curve = params.curve === "s" ? "s" : "linear";
  const out = cloneImage(img);
  const range = inWhite - inBlack;
  for (let i = 0; i < out.data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      let v = (out.data[i + c] - inBlack) / range;
      v = clamp(v, 0, 1);
      v = Math.pow(v, 1 / gamma);
      if (curve === "s") {
        v = v * v * (3 - 2 * v);
      }
      let px = v * 255;
      if (invert) px = 255 - px;
      out.data[i + c] = px;
    }
  }
  return out;
}

export function invertImage(img) {
  return levelsAdjust(img, { invert: true });
}

export function resizeFilter(img, params = {}) {
  const width = clamp(Number(params.width ?? img.width), 1, 1024) | 0;
  const height = clamp(Number(params.height ?? img.height), 1, 1024) | 0;
  const method = params.method === "nearest" ? "nearest" : "bilinear";
  return resizeImage(img, width, height, method);
}

function boxBlur(img, radius) {
  const r = Math.max(1, radius | 0);
  const tmp = createImage(img.width, img.height);
  const out = createImage(img.width, img.height);
  const w = img.width;
  const h = img.height;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0, n = 0;
      for (let k = -r; k <= r; k++) {
        const p = getPixel(img, x + k, y);
        sr += p[0]; sg += p[1]; sb += p[2]; sa += p[3]; n++;
      }
      setPixel(tmp, x, y, sr / n, sg / n, sb / n, sa / n);
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0, n = 0;
      for (let k = -r; k <= r; k++) {
        const p = getPixel(tmp, x, y + k);
        sr += p[0]; sg += p[1]; sb += p[2]; sa += p[3]; n++;
      }
      setPixel(out, x, y, sr / n, sg / n, sb / n, sa / n);
    }
  }
  return out;
}

function gaussianKernel(radius) {
  const r = Math.max(1, radius | 0);
  const sigma = Math.max(0.6, r / 2);
  const size = r * 2 + 1;
  const k = new Float64Array(size);
  let sum = 0;
  for (let i = 0; i < size; i++) {
    const x = i - r;
    k[i] = Math.exp(-(x * x) / (2 * sigma * sigma));
    sum += k[i];
  }
  for (let i = 0; i < size; i++) k[i] /= sum;
  return k;
}

function gaussianBlur(img, radius) {
  const kernel = gaussianKernel(radius);
  const r = (kernel.length - 1) / 2;
  const tmp = createImage(img.width, img.height);
  const out = createImage(img.width, img.height);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let i = 0; i < kernel.length; i++) {
        const p = getPixel(img, x + i - r, y);
        const w = kernel[i];
        sr += p[0] * w; sg += p[1] * w; sb += p[2] * w; sa += p[3] * w;
      }
      setPixel(tmp, x, y, sr, sg, sb, sa);
    }
  }
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let i = 0; i < kernel.length; i++) {
        const p = getPixel(tmp, x, y + i - r);
        const w = kernel[i];
        sr += p[0] * w; sg += p[1] * w; sb += p[2] * w; sa += p[3] * w;
      }
      setPixel(out, x, y, sr, sg, sb, sa);
    }
  }
  return out;
}

export function blurFilter(img, params = {}) {
  const radius = clamp(Number(params.radius ?? 2), 1, 12) | 0;
  const mode = params.mode === "mean" ? "mean" : "gaussian";
  return mode === "mean" ? boxBlur(img, radius) : gaussianBlur(img, radius);
}

export function sharpenFilter(img, params = {}) {
  const amount = clamp(Number(params.amount ?? 1), 0, 4);
  const blurred = gaussianBlur(img, 1);
  const out = cloneImage(img);
  for (let i = 0; i < out.data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const v = img.data[i + c] + amount * (img.data[i + c] - blurred.data[i + c]);
      out.data[i + c] = v;
    }
  }
  return out;
}

export function sobelEdges(img, params = {}) {
  const strength = clamp(Number(params.strength ?? 1), 0.1, 4);
  const invert = Boolean(params.invert);
  const out = createImage(img.width, img.height);
  const gxk = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
  const gyk = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      let gx = 0, gy = 0;
      let n = 0;
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const p = getPixel(img, x + kx, y + ky);
          const lum = luminance(p[0], p[1], p[2]);
          gx += lum * gxk[n];
          gy += lum * gyk[n];
          n++;
        }
      }
      let mag = Math.min(255, Math.hypot(gx, gy) * strength);
      if (invert) mag = 255 - mag;
      setPixel(out, x, y, mag, mag, mag, 255);
    }
  }
  return out;
}

export function celShade(img, params = {}) {
  const levels = clamp(Number(params.levels ?? 4), 2, 12) | 0;
  const edge = clamp(Number(params.edge ?? 0.4), 0, 1);
  const ink = clamp(Number(params.ink ?? 24), 0, 80);
  const poster = cloneImage(img);
  const step = 255 / (levels - 1);
  for (let i = 0; i < poster.data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      poster.data[i + c] = Math.round(Math.round(poster.data[i + c] / step) * step);
    }
  }
  const edges = sobelEdges(img, { strength: 1.2, invert: false });
  const threshold = 40 + (1 - edge) * 140;
  const out = cloneImage(poster);
  for (let i = 0; i < out.data.length; i += 4) {
    if (edges.data[i] >= threshold) {
      out.data[i] = ink;
      out.data[i + 1] = ink;
      out.data[i + 2] = ink;
    }
  }
  return out;
}

export function halftone(img, params = {}) {
  const cell = clamp(Number(params.cell ?? 6), 3, 16) | 0;
  const paper = params.paper !== false;
  const out = createImage(img.width, img.height, paper ? [248, 244, 232, 255] : [255, 255, 255, 255]);
  for (let cy = 0; cy < img.height; cy += cell) {
    for (let cx = 0; cx < img.width; cx += cell) {
      let lum = 0, n = 0, sr = 0, sg = 0, sb = 0;
      const x1 = Math.min(img.width, cx + cell);
      const y1 = Math.min(img.height, cy + cell);
      for (let y = cy; y < y1; y++) {
        for (let x = cx; x < x1; x++) {
          const p = getPixel(img, x, y);
          lum += luminance(p[0], p[1], p[2]);
          sr += p[0]; sg += p[1]; sb += p[2];
          n++;
        }
      }
      lum /= n;
      const darkness = 1 - lum / 255;
      const radius = darkness * cell * 0.62;
      const mx = cx + (x1 - cx) / 2;
      const my = cy + (y1 - cy) / 2;
      const color = [sr / n * 0.15, sg / n * 0.15, sb / n * 0.15, 255];
      const r2 = radius * radius;
      for (let y = cy; y < y1; y++) {
        for (let x = cx; x < x1; x++) {
          const dx = x + 0.5 - mx;
          const dy = y + 0.5 - my;
          if (dx * dx + dy * dy <= r2) {
            setPixel(out, x, y, color[0], color[1], color[2], 255);
          }
        }
      }
    }
  }
  return out;
}

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function quantize(v, levels) {
  const lv = Math.max(2, levels | 0);
  const step = 255 / (lv - 1);
  return Math.round(Math.round(v / step) * step);
}

export function orderedDither(img, params = {}) {
  const levels = clamp(Number(params.levels ?? 2), 2, 8) | 0;
  const out = cloneImage(img);
  const scale = 255 / (levels - 1);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const t = (BAYER4[y & 3][x & 3] + 0.5) / 16 - 0.5;
      const i = (y * img.width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const v = img.data[i + c] + t * scale;
        out.data[i + c] = quantize(v, levels);
      }
    }
  }
  return out;
}

export function floydSteinberg(img, params = {}) {
  const levels = clamp(Number(params.levels ?? 2), 2, 8) | 0;
  const w = img.width;
  const h = img.height;
  const buf = new Float32Array(w * h * 3);
  for (let i = 0, p = 0; i < img.data.length; i += 4, p += 3) {
    buf[p] = img.data[i];
    buf[p + 1] = img.data[i + 1];
    buf[p + 2] = img.data[i + 2];
  }
  const out = cloneImage(img);
  const at = (x, y) => (y * w + x) * 3;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = at(x, y);
      const oi = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const old = buf[p + c];
        const neu = quantize(old, levels);
        const err = old - neu;
        out.data[oi + c] = neu;
        if (x + 1 < w) buf[at(x + 1, y) + c] += err * (7 / 16);
        if (y + 1 < h) {
          if (x > 0) buf[at(x - 1, y + 1) + c] += err * (3 / 16);
          buf[at(x, y + 1) + c] += err * (5 / 16);
          if (x + 1 < w) buf[at(x + 1, y + 1) + c] += err * (1 / 16);
        }
      }
    }
  }
  return out;
}

export function ditherFilter(img, params = {}) {
  return params.mode === "floyd" ? floydSteinberg(img, params) : orderedDither(img, params);
}

export function lumaMask(img, params = {}) {
  const threshold = clamp(Number(params.threshold ?? 128), 0, 255);
  const softness = clamp(Number(params.softness ?? 24), 0, 128);
  const invert = Boolean(params.invert);
  const out = createImage(img.width, img.height);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const p = getPixel(img, x, y);
      const lum = luminance(p[0], p[1], p[2]);
      let m;
      if (softness <= 0) m = lum >= threshold ? 255 : 0;
      else m = clamp(((lum - (threshold - softness)) / (2 * softness)) * 255, 0, 255);
      if (invert) m = 255 - m;
      setPixel(out, x, y, m, m, m, 255);
    }
  }
  return out;
}

export function radialMask(img, params = {}) {
  const cx = clamp(Number(params.cx ?? 0.5), 0, 1) * (img.width - 1);
  const cy = clamp(Number(params.cy ?? 0.5), 0, 1) * (img.height - 1);
  const radius = clamp(Number(params.radius ?? 0.45), 0.02, 1.5) * Math.max(img.width, img.height);
  const softness = clamp(Number(params.softness ?? 0.22), 0.001, 1) * Math.max(img.width, img.height);
  const invert = Boolean(params.invert);
  const out = createImage(img.width, img.height);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const d = Math.hypot(x - cx, y - cy);
      let m = 1 - clamp((d - radius) / softness, 0, 1);
      m = m * m * (3 - 2 * m);
      let v = m * 255;
      if (invert) v = 255 - v;
      setPixel(out, x, y, v, v, v, 255);
    }
  }
  return out;
}

function blendChannel(mode, a, b) {
  const A = a / 255;
  const B = b / 255;
  let r;
  switch (mode) {
    case "multiply":
      r = A * B;
      break;
    case "screen":
      r = 1 - (1 - A) * (1 - B);
      break;
    case "overlay":
      r = A < 0.5 ? 2 * A * B : 1 - 2 * (1 - A) * (1 - B);
      break;
    case "add":
      r = Math.min(1, A + B);
      break;
    case "normal":
    default:
      r = B;
      break;
  }
  return r * 255;
}

export function blendImages(base, overlay, params = {}, mask = null) {
  if (!base && overlay) return cloneImage(overlay);
  if (!overlay) return cloneImage(base);
  const mode = params.mode || "normal";
  const opacity = clamp(Number(params.opacity ?? 1), 0, 1);
  const a = base;
  const b = matchSize(overlay, a.width, a.height, "bilinear");
  const m = mask ? matchSize(mask, a.width, a.height, "bilinear") : null;
  const out = cloneImage(a);
  for (let i = 0; i < out.data.length; i += 4) {
    let mix = opacity;
    if (m) mix *= luminance(m.data[i], m.data[i + 1], m.data[i + 2]) / 255;
    for (let c = 0; c < 3; c++) {
      const blended = blendChannel(mode, a.data[i + c], b.data[i + c]);
      out.data[i + c] = a.data[i + c] * (1 - mix) + blended * mix;
    }
    out.data[i + 3] = a.data[i + 3];
  }
  return out;
}

export function grayscalePreview(img) {
  const out = cloneImage(img);
  for (let i = 0; i < out.data.length; i += 4) {
    const y = luminance(out.data[i], out.data[i + 1], out.data[i + 2]);
    out.data[i] = y;
    out.data[i + 1] = y;
    out.data[i + 2] = y;
  }
  return out;
}
