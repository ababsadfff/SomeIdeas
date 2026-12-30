import { colorsEqual, cloneColor, TRANSPARENT } from "./color.js";

export class PixelBuffer {
  constructor(width, height, data = null) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
      throw new Error("画布尺寸必须为正整数");
    }
    this.width = width;
    this.height = height;
    const size = width * height * 4;
    if (data) {
      if (data.length !== size) throw new Error("像素数据长度与画布尺寸不匹配");
      this.data = data instanceof Uint8ClampedArray ? data : new Uint8ClampedArray(data);
    } else {
      this.data = new Uint8ClampedArray(size);
    }
  }

  index(x, y) {
    return (y * this.width + x) * 4;
  }

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  getPixel(x, y) {
    if (!this.inBounds(x, y)) return cloneColor(TRANSPARENT);
    const i = this.index(x, y);
    return [this.data[i], this.data[i + 1], this.data[i + 2], this.data[i + 3]];
  }

  setPixel(x, y, color) {
    if (!this.inBounds(x, y)) return false;
    const i = this.index(x, y);
    this.data[i] = color[0];
    this.data[i + 1] = color[1];
    this.data[i + 2] = color[2];
    this.data[i + 3] = color[3] ?? 255;
    return true;
  }

  fill(color) {
    for (let i = 0; i < this.data.length; i += 4) {
      this.data[i] = color[0];
      this.data[i + 1] = color[1];
      this.data[i + 2] = color[2];
      this.data[i + 3] = color[3] ?? 255;
    }
    return this;
  }

  clear() {
    this.data.fill(0);
    return this;
  }

  clone() {
    return new PixelBuffer(this.width, this.height, new Uint8ClampedArray(this.data));
  }

  copyFrom(other) {
    if (other.width !== this.width || other.height !== this.height) {
      throw new Error("无法复制不同尺寸的像素缓冲");
    }
    this.data.set(other.data);
    return this;
  }

  equals(other) {
    if (!other || other.width !== this.width || other.height !== this.height) return false;
    if (this.data.length !== other.data.length) return false;
    for (let i = 0; i < this.data.length; i++) {
      if (this.data[i] !== other.data[i]) return false;
    }
    return true;
  }

  countOpaque() {
    let n = 0;
    for (let i = 3; i < this.data.length; i += 4) {
      if (this.data[i] > 0) n++;
    }
    return n;
  }

  blit(src, dx, dy, { skipTransparent = true } = {}) {
    for (let y = 0; y < src.height; y++) {
      for (let x = 0; x < src.width; x++) {
        const c = src.getPixel(x, y);
        if (skipTransparent && c[3] === 0) continue;
        this.setPixel(dx + x, dy + y, c);
      }
    }
    return this;
  }

  extractRect(x, y, w, h) {
    const out = new PixelBuffer(Math.max(1, w), Math.max(1, h));
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        out.setPixel(xx, yy, this.getPixel(x + xx, y + yy));
      }
    }
    return out;
  }

  clearRect(x, y, w, h) {
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        this.setPixel(x + xx, y + yy, TRANSPARENT);
      }
    }
    return this;
  }
}

export function createBuffer(width, height) {
  return new PixelBuffer(width, height);
}

export function pixelsEqualAt(buf, x, y, color) {
  return colorsEqual(buf.getPixel(x, y), color);
}
