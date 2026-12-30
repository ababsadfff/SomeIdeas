/**
 * 纯 JS 像素缓冲：Uint8ClampedArray RGBA，浏览器与 Node 共用。
 */

export function createImage(width, height, fill = [0, 0, 0, 255]) {
  const w = Math.max(1, width | 0);
  const h = Math.max(1, height | 0);
  const data = new Uint8ClampedArray(w * h * 4);
  const [r, g, b, a] = fill;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = a;
  }
  return { width: w, height: h, data };
}

export function cloneImage(img) {
  return {
    width: img.width,
    height: img.height,
    data: new Uint8ClampedArray(img.data),
  };
}

export function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

export function idx(img, x, y) {
  return (y * img.width + x) * 4;
}

export function getPixel(img, x, y) {
  const cx = x < 0 ? 0 : x >= img.width ? img.width - 1 : x;
  const cy = y < 0 ? 0 : y >= img.height ? img.height - 1 : y;
  const i = idx(img, cx, cy);
  return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
}

export function setPixel(img, x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  const i = idx(img, x, y);
  img.data[i] = r;
  img.data[i + 1] = g;
  img.data[i + 2] = b;
  img.data[i + 3] = a;
}

export function luminance(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function imagesEqual(a, b, tolerance = 0) {
  if (!a || !b) return false;
  if (a.width !== b.width || a.height !== b.height) return false;
  if (a.data.length !== b.data.length) return false;
  for (let i = 0; i < a.data.length; i++) {
    if (Math.abs(a.data[i] - b.data[i]) > tolerance) return false;
  }
  return true;
}

export function sampleBilinear(img, x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = x0 + 1;
  const y1 = y0 + 1;
  const tx = x - x0;
  const ty = y - y0;
  const p00 = getPixel(img, x0, y0);
  const p10 = getPixel(img, x1, y0);
  const p01 = getPixel(img, x0, y1);
  const p11 = getPixel(img, x1, y1);
  const out = [0, 0, 0, 0];
  for (let c = 0; c < 4; c++) {
    const a = p00[c] * (1 - tx) + p10[c] * tx;
    const b = p01[c] * (1 - tx) + p11[c] * tx;
    out[c] = a * (1 - ty) + b * ty;
  }
  return out;
}

export function matchSize(img, width, height, method = "bilinear") {
  if (img.width === width && img.height === height) return img;
  return resizeImage(img, width, height, method);
}

export function resizeImage(img, width, height, method = "bilinear") {
  const w = Math.max(1, Math.min(2048, width | 0));
  const h = Math.max(1, Math.min(2048, height | 0));
  const out = createImage(w, h);
  const sx = img.width / w;
  const sy = img.height / h;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let px;
      if (method === "nearest") {
        const ix = Math.min(img.width - 1, Math.floor((x + 0.5) * sx));
        const iy = Math.min(img.height - 1, Math.floor((y + 0.5) * sy));
        px = getPixel(img, ix, iy);
      } else {
        px = sampleBilinear(img, (x + 0.5) * sx - 0.5, (y + 0.5) * sy - 0.5);
      }
      setPixel(out, x, y, px[0], px[1], px[2], px[3]);
    }
  }
  return out;
}

export function downscaleThumb(img, maxW = 148, maxH = 92) {
  const scale = Math.min(maxW / img.width, maxH / img.height, 1);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  return resizeImage(img, w, h, "bilinear");
}

export function fillRect(img, x, y, w, h, color) {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(img.width, Math.ceil(x + w));
  const y1 = Math.min(img.height, Math.ceil(y + h));
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      setPixel(img, px, py, color[0], color[1], color[2], color[3] ?? 255);
    }
  }
}

export function fillCircle(img, cx, cy, radius, color) {
  const r2 = radius * radius;
  const x0 = Math.max(0, Math.floor(cx - radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const x1 = Math.min(img.width - 1, Math.ceil(cx + radius));
  const y1 = Math.min(img.height - 1, Math.ceil(cy + radius));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= r2) {
        setPixel(img, x, y, color[0], color[1], color[2], color[3] ?? 255);
      }
    }
  }
}

export function fillTriangle(img, ax, ay, bx, by, cx, cy, color) {
  const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
  const maxX = Math.min(img.width - 1, Math.ceil(Math.max(ax, bx, cx)));
  const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
  const maxY = Math.min(img.height - 1, Math.ceil(Math.max(ay, by, cy)));
  const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  if (area === 0) return;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const w0 = (bx - ax) * (py - ay) - (px - ax) * (by - ay);
      const w1 = (cx - bx) * (py - by) - (px - bx) * (cy - by);
      const w2 = (ax - cx) * (py - cy) - (px - cx) * (ay - cy);
      if ((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0)) {
        setPixel(img, x, y, color[0], color[1], color[2], color[3] ?? 255);
      }
    }
  }
}

export function verticalGradient(img, top, bottom) {
  for (let y = 0; y < img.height; y++) {
    const t = img.height === 1 ? 0 : y / (img.height - 1);
    const r = top[0] + (bottom[0] - top[0]) * t;
    const g = top[1] + (bottom[1] - top[1]) * t;
    const b = top[2] + (bottom[2] - top[2]) * t;
    for (let x = 0; x < img.width; x++) {
      setPixel(img, x, y, r, g, b, 255);
    }
  }
}

export function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

export function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  if (s === 0) {
    const v = l * 255;
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hk = h / 360;
  const conv = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [conv(hk + 1 / 3) * 255, conv(hk) * 255, conv(hk - 1 / 3) * 255];
}

export function imageToRgbaBytes(img) {
  return img.data;
}
