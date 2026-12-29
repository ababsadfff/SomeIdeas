/**
 * Fast HTML5 Canvas ImageData relief renderer.
 * Hypsometric tint, Lambertian hillshade, contours, water, raincloud.
 */

const LIGHT = (() => {
  const x = -0.45;
  const y = -0.55;
  const z = 0.7;
  const inv = 1 / Math.hypot(x, y, z);
  return { x: x * inv, y: y * inv, z: z * inv };
})();

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mixRgb(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

/** Hypsometric ramp: valley greens → highlands → rock → snow. */
export function hypsometricColor(elev) {
  const t = clamp(elev, 0, 1);
  const stops = [
    [0.0, [34, 78, 52]],
    [0.18, [62, 112, 58]],
    [0.36, [118, 132, 64]],
    [0.52, [150, 128, 78]],
    [0.68, [128, 112, 96]],
    [0.82, [168, 164, 158]],
    [0.92, [214, 216, 220]],
    [1.0, [244, 248, 252]],
  ];
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const t0 = stops[i - 1][0];
      const t1 = stops[i][0];
      const u = (t - t0) / (t1 - t0);
      return mixRgb(stops[i - 1][1], stops[i][1], u);
    }
  }
  return stops[stops.length - 1][1];
}

function waterColor(depth, speed) {
  const d = clamp(depth / 0.28, 0, 1);
  const shallow = [72, 196, 188];
  const deep = [12, 48, 112];
  let rgb = mixRgb(shallow, deep, d * d);
  const foam = clamp((speed - 0.55) / 1.4, 0, 1) * clamp(depth / 0.04, 0, 1);
  if (foam > 0) {
    rgb = mixRgb(rgb, [236, 246, 250], foam * 0.72);
  }
  const alpha = clamp(0.28 + d * 0.62, 0.28, 0.88);
  return { rgb, alpha };
}

function contourMask(h, width, height, x, y, interval) {
  const i = y * width + x;
  const e = h[i];
  const band = Math.floor(e / interval);
  if (x + 1 < width && Math.floor(h[i + 1] / interval) !== band) return true;
  if (y + 1 < height && Math.floor(h[i + width] / interval) !== band) return true;
  return false;
}

export class ReliefRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.offscreen = document.createElement("canvas");
    this.offCtx = this.offscreen.getContext("2d", { alpha: false });
    this.image = null;
    this.showContours = false;
    this.contourInterval = 0.08;
  }

  resize(displayWidth, displayHeight, gridW, gridH) {
    this.canvas.width = Math.max(1, displayWidth | 0);
    this.canvas.height = Math.max(1, displayHeight | 0);
    this.offscreen.width = gridW;
    this.offscreen.height = gridH;
    this.image = this.offCtx.createImageData(gridW, gridH);
  }

  /**
   * @param {object} sim HydrologySim
   * @param {object} view { hover, pouring, brushRadius, time }
   */
  draw(sim, view = {}) {
    const { width, height, h, w, vx, vy } = sim;
    if (!this.image || this.image.width !== width || this.image.height !== height) {
      this.offscreen.width = width;
      this.offscreen.height = height;
      this.image = this.offCtx.createImageData(width, height);
    }
    const data = this.image.data;
    const cell = sim.opts.cellSize || 1;
    const contours = this.showContours;
    const interval = this.contourInterval;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const elev = h[i];
        const xL = x > 0 ? x - 1 : x;
        const xR = x < width - 1 ? x + 1 : x;
        const yT = y > 0 ? y - 1 : y;
        const yB = y < height - 1 ? y + 1 : y;
        const dzdx = (h[y * width + xR] - h[y * width + xL]) / ((xR - xL) * cell || 1);
        const dzdy = (h[yB * width + x] - h[yT * width + x]) / ((yB - yT) * cell || 1);
        let nx = -dzdx;
        let ny = -dzdy;
        let nz = 1;
        const inv = 1 / Math.hypot(nx, ny, nz);
        nx *= inv;
        ny *= inv;
        nz *= inv;
        const lambert = clamp(nx * LIGHT.x + ny * LIGHT.y + nz * LIGHT.z, 0, 1);
        const shade = 0.32 + 0.68 * lambert;

        let [r, g, b] = hypsometricColor(elev);
        r *= shade;
        g *= shade;
        b *= shade;

        if (contours && contourMask(h, width, height, x, y, interval)) {
          r *= 0.55;
          g *= 0.55;
          b *= 0.55;
        }

        const depth = w[i];
        if (depth > 0.0012) {
          const speed = Math.hypot(vx[i], vy[i]);
          const water = waterColor(depth, speed);
          const a = water.alpha;
          r = r * (1 - a) + water.rgb[0] * a;
          g = g * (1 - a) + water.rgb[1] * a;
          b = b * (1 - a) + water.rgb[2] * a;
        }

        const p = i * 4;
        data[p] = r;
        data[p + 1] = g;
        data[p + 2] = b;
        data[p + 3] = 255;
      }
    }

    this.offCtx.putImageData(this.image, 0, 0);
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(this.offscreen, 0, 0, this.canvas.width, this.canvas.height);

    if (view.hover) {
      this._drawBrush(view);
    }
    if (view.pouring && view.hover) {
      this._drawRaincloud(view);
    }
  }

  _gridToCanvas(gx, gy, gridW, gridH) {
    return {
      x: ((gx + 0.5) / gridW) * this.canvas.width,
      y: ((gy + 0.5) / gridH) * this.canvas.height,
    };
  }

  _drawBrush(view) {
    const { hover, brushRadius, gridW, gridH, tool } = view;
    const p = this._gridToCanvas(hover.x, hover.y, gridW, gridH);
    const rx = (brushRadius / gridW) * this.canvas.width;
    const ry = (brushRadius / gridH) * this.canvas.height;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.lineWidth = 1.5;
    if (tool === "raise") ctx.strokeStyle = "rgba(255, 196, 92, 0.9)";
    else if (tool === "lower") ctx.strokeStyle = "rgba(255, 120, 96, 0.9)";
    else if (tool === "smooth") ctx.strokeStyle = "rgba(180, 220, 255, 0.9)";
    else ctx.strokeStyle = "rgba(140, 220, 255, 0.75)";
    ctx.stroke();
    ctx.restore();
  }

  _drawRaincloud(view) {
    const { hover, brushRadius, gridW, gridH, time } = view;
    const p = this._gridToCanvas(hover.x, hover.y, gridW, gridH);
    const scale = Math.max(18, (brushRadius / gridW) * this.canvas.width * 1.35);
    const ctx = this.ctx;
    const t = time || 0;
    ctx.save();
    ctx.translate(p.x, p.y - scale * 0.85);

    ctx.fillStyle = "rgba(210, 222, 232, 0.88)";
    ctx.beginPath();
    ctx.ellipse(0, 0, scale * 0.95, scale * 0.42, 0, 0, Math.PI * 2);
    ctx.ellipse(-scale * 0.45, scale * 0.04, scale * 0.5, scale * 0.32, 0, 0, Math.PI * 2);
    ctx.ellipse(scale * 0.42, scale * 0.06, scale * 0.48, scale * 0.3, 0, 0, Math.PI * 2);
    ctx.ellipse(-scale * 0.1, -scale * 0.22, scale * 0.42, scale * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(150, 168, 184, 0.35)";
    ctx.beginPath();
    ctx.ellipse(0, scale * 0.12, scale * 0.8, scale * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(170, 220, 255, 0.7)";
    ctx.lineWidth = 1.2;
    const drops = 9;
    for (let i = 0; i < drops; i++) {
      const phase = (t * 3.2 + i * 0.37) % 1;
      const dx = ((i / (drops - 1)) - 0.5) * scale * 1.3;
      const y0 = scale * 0.28 + phase * scale * 0.95;
      ctx.beginPath();
      ctx.moveTo(dx, y0);
      ctx.lineTo(dx - 1.2, y0 + 7);
      ctx.stroke();
    }
    ctx.restore();
  }
}
