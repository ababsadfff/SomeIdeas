/** Simulated camera / print distortions on RGBA pixel buffers. */

import { cloneImage, createImage, sampleBilinear } from "./raster.mjs";

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function applyBrightnessTemp(img, brightness = 1, temperature = 0) {
  const out = cloneImage(img);
  const t = temperature / 100;
  for (let i = 0; i < out.data.length; i += 4) {
    let r = out.data[i] * brightness;
    let g = out.data[i + 1] * brightness;
    let b = out.data[i + 2] * brightness;
    r += 40 * t;
    b -= 40 * t;
    g += 8 * t;
    out.data[i] = clamp(r, 0, 255);
    out.data[i + 1] = clamp(g, 0, 255);
    out.data[i + 2] = clamp(b, 0, 255);
  }
  return out;
}

export function applyGaussianBlur(img, radius = 0) {
  if (radius <= 0.05) return cloneImage(img);
  const sigma = Math.max(0.3, radius);
  const k = Math.max(1, Math.ceil(sigma * 3));
  const kernel = [];
  let sum = 0;
  for (let i = -k; i <= k; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel.push(v);
    sum += v;
  }
  for (let i = 0; i < kernel.length; i++) kernel[i] /= sum;

  const tmp = createImage(img.width, img.height);
  const out = createImage(img.width, img.height);
  const w = img.width;
  const h = img.height;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let i = -k; i <= k; i++) {
        const xx = clamp(x + i, 0, w - 1);
        const p = (y * w + xx) * 4;
        const wt = kernel[i + k];
        r += img.data[p] * wt;
        g += img.data[p + 1] * wt;
        b += img.data[p + 2] * wt;
        a += img.data[p + 3] * wt;
      }
      const q = (y * w + x) * 4;
      tmp.data[q] = r;
      tmp.data[q + 1] = g;
      tmp.data[q + 2] = b;
      tmp.data[q + 3] = a;
    }
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let i = -k; i <= k; i++) {
        const yy = clamp(y + i, 0, h - 1);
        const p = (yy * w + x) * 4;
        const wt = kernel[i + k];
        r += tmp.data[p] * wt;
        g += tmp.data[p + 1] * wt;
        b += tmp.data[p + 2] * wt;
        a += tmp.data[p + 3] * wt;
      }
      const q = (y * w + x) * 4;
      out.data[q] = r;
      out.data[q + 1] = g;
      out.data[q + 2] = b;
      out.data[q + 3] = a;
    }
  }
  return out;
}

export function applyNoise(img, saltPepper = 0, gaussian = 0, rng = Math.random) {
  const out = cloneImage(img);
  for (let i = 0; i < out.data.length; i += 4) {
    if (saltPepper > 0 && rng() < saltPepper) {
      const v = rng() < 0.5 ? 0 : 255;
      out.data[i] = v;
      out.data[i + 1] = v;
      out.data[i + 2] = v;
      continue;
    }
    if (gaussian > 0) {
      const n = gauss(rng) * gaussian;
      out.data[i] = clamp(out.data[i] + n, 0, 255);
      out.data[i + 1] = clamp(out.data[i + 1] + n, 0, 255);
      out.data[i + 2] = clamp(out.data[i + 2] + n, 0, 255);
    }
  }
  return out;
}

function gauss(rng) {
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Solve 8x8 homography mapping src quad -> dst quad. Points are [x,y]. */
export function homography(src, dst) {
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solveLinear(A, b);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

export function applyHomography(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}

function solveLinear(A, b) {
  const n = b.length;
  const M = A.map((row, i) => row.concat([b[i]]));
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (Math.abs(M[pivot][col]) < 1e-12) throw new Error("奇异变换矩阵");
    if (pivot !== col) {
      const tmp = M[col];
      M[col] = M[pivot];
      M[pivot] = tmp;
    }
    const div = M[col][col];
    for (let c = col; c <= n; c++) M[col][c] /= div;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col];
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  return M.map((row) => row[n]);
}

export function warpImage(img, Hinv, outW, outH, fill = [247, 244, 236]) {
  const out = createImage(outW, outH, fill);
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const [sx, sy] = applyHomography(Hinv, x + 0.5, y + 0.5);
      if (sx < 0 || sy < 0 || sx >= img.width || sy >= img.height) continue;
      const [r, g, b] = sampleBilinear(img, sx, sy);
      const p = (y * outW + x) * 4;
      out.data[p] = r;
      out.data[p + 1] = g;
      out.data[p + 2] = b;
      out.data[p + 3] = 255;
    }
  }
  return out;
}

export function applyRotationPerspective(img, angleDeg = 0, tilt = 0) {
  if (Math.abs(angleDeg) < 0.01 && Math.abs(tilt) < 0.01) return cloneImage(img);
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const w = img.width;
  const h = img.height;
  const cx = w / 2;
  const cy = h / 2;
  const t = tilt / 100;

  const src = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ];
  const dst = src.map(([x, y]) => {
    let dx = x - cx;
    let dy = y - cy;
    // perspective: squeeze top/bottom based on tilt
    const persp = 1 + t * (dy / h);
    dx *= persp;
    const rx = dx * cos - dy * sin;
    const ry = dx * sin + dy * cos;
    return [rx + cx, ry + cy];
  });

  // Expand canvas so rotated corners stay visible
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of dst) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const pad = 8;
  const outW = Math.ceil(maxX - minX + pad * 2);
  const outH = Math.ceil(maxY - minY + pad * 2);
  const shifted = dst.map(([x, y]) => [x - minX + pad, y - minY + pad]);
  const H = homography(src, shifted); // src -> dst
  const Hinv = homography(shifted, src); // dst -> src
  void H;
  return warpImage(img, Hinv, outW, outH);
}

export function applyOcclusionStrokes(img, strokes) {
  if (!strokes || !strokes.length) return img;
  const out = cloneImage(img);
  for (const s of strokes) {
    paintStroke(out, s);
  }
  return out;
}

function paintStroke(img, stroke) {
  const { points, radius, mode } = stroke;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    stamp(img, p.x, p.y, radius, mode);
    if (i > 0) {
      const q = points[i - 1];
      const dx = p.x - q.x;
      const dy = p.y - q.y;
      const dist = Math.hypot(dx, dy);
      const steps = Math.max(1, Math.ceil(dist));
      for (let s = 1; s < steps; s++) {
        stamp(img, q.x + (dx * s) / steps, q.y + (dy * s) / steps, radius, mode);
      }
    }
  }
}

function stamp(img, cx, cy, radius, mode) {
  const r = Math.max(1, radius);
  const x0 = Math.max(0, Math.floor(cx - r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const x1 = Math.min(img.width - 1, Math.ceil(cx + r));
  const y1 = Math.min(img.height - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > r * r) continue;
      const p = (y * img.width + x) * 4;
      if (mode === "cutout") {
        img.data[p] = 247;
        img.data[p + 1] = 244;
        img.data[p + 2] = 236;
      } else if (mode === "scratch") {
        img.data[p] = 230;
        img.data[p + 1] = 230;
        img.data[p + 2] = 225;
      } else {
        img.data[p] = 12;
        img.data[p + 1] = 10;
        img.data[p + 2] = 14;
      }
    }
  }
}

export function applyDistortionPipeline(img, params = {}, strokes = []) {
  let out = cloneImage(img);
  if (params.brightness !== 1 || params.temperature) {
    out = applyBrightnessTemp(out, params.brightness ?? 1, params.temperature ?? 0);
  }
  if (params.blur) out = applyGaussianBlur(out, params.blur);
  if (params.angle || params.tilt) {
    out = applyRotationPerspective(out, params.angle ?? 0, params.tilt ?? 0);
  }
  if (params.saltPepper || params.gaussianNoise) {
    out = applyNoise(out, params.saltPepper ?? 0, params.gaussianNoise ?? 0, params.rng);
  }
  if (strokes.length) out = applyOcclusionStrokes(out, strokes);
  return out;
}
