/**
 * 2D shallow-water virtual-pipe hydrology on a regular grid.
 * Tracks terrain h, water depth w, 4-way outflow flux, and velocity.
 * Zero dependencies; runs in browsers and Node.js >= 18.
 */

const DEFAULTS = Object.freeze({
  gravity: 9.81,
  cellSize: 1,
  pipeArea: 0.8,
  fluxDamping: 0.98,
  evaporation: 0,
  rainRate: 0,
  boundary: "closed",
  erosion: false,
  erosionRate: 0.08,
  depositRate: 0.06,
  sedimentCapacity: 0.35,
  minTilt: 0.02,
  cfl: 0.45,
  maxSubsteps: 24,
  dryEpsilon: 1e-6,
  minDepthForVelocity: 0.01,
  maxSpeed: 12,
});

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function idx(x, y, width) {
  return y * width + x;
}

export class HydrologySim {
  /**
   * @param {number} width
   * @param {number} height
   * @param {Float32Array} terrain
   * @param {object} [options]
   */
  constructor(width, height, terrain, options = {}) {
    this.width = width | 0;
    this.height = height | 0;
    const n = this.width * this.height;
    if (!terrain || terrain.length !== n) {
      throw new Error("terrain Float32Array length must equal width * height");
    }
    this.opts = { ...DEFAULTS, ...options };
    this.h = new Float32Array(terrain);
    this.w = new Float32Array(n);
    this.fL = new Float32Array(n);
    this.fR = new Float32Array(n);
    this.fT = new Float32Array(n);
    this.fB = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.sediment = new Float32Array(n);
    this._scratchSed = new Float32Array(n);
    this.time = 0;
  }

  setTerrain(terrain) {
    if (!terrain || terrain.length !== this.h.length) {
      throw new Error("terrain size mismatch");
    }
    this.h.set(terrain);
  }

  copyTerrainTo(target) {
    target.set(this.h);
  }

  setOptions(partial) {
    Object.assign(this.opts, partial);
  }

  resetWater() {
    this.w.fill(0);
    this.fL.fill(0);
    this.fR.fill(0);
    this.fT.fill(0);
    this.fB.fill(0);
    this.vx.fill(0);
    this.vy.fill(0);
    this.sediment.fill(0);
    this.time = 0;
  }

  /**
   * Pour water around (x, y) in grid coordinates.
   * intensity is depth-per-second at the brush center.
   */
  pour(x, y, radius, intensity, dt) {
    const r = Math.max(0.5, radius);
    const add = Math.max(0, intensity) * Math.max(0, dt);
    if (add === 0) return 0;
    const x0 = Math.max(0, Math.floor(x - r));
    const x1 = Math.min(this.width - 1, Math.ceil(x + r));
    const y0 = Math.max(0, Math.floor(y - r));
    const y1 = Math.min(this.height - 1, Math.ceil(y + r));
    let volume = 0;
    const area = this.opts.cellSize * this.opts.cellSize;
    for (let gy = y0; gy <= y1; gy++) {
      for (let gx = x0; gx <= x1; gx++) {
        const dx = gx - x;
        const dy = gy - y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > r) continue;
        const t = 1 - d / r;
        const falloff = t * t * (3 - 2 * t);
        const i = idx(gx, gy, this.width);
        const dw = add * falloff;
        this.w[i] += dw;
        volume += dw * area;
      }
    }
    return volume;
  }

  addRain(amount) {
    const a = Math.max(0, amount);
    if (a === 0) return;
    for (let i = 0; i < this.w.length; i++) this.w[i] += a;
  }

  totalVolume() {
    const area = this.opts.cellSize * this.opts.cellSize;
    let sum = 0;
    for (let i = 0; i < this.w.length; i++) sum += this.w[i];
    return sum * area;
  }

  stats() {
    const eps = this.opts.dryEpsilon;
    let volume = 0;
    let wet = 0;
    let maxDepth = 0;
    let maxSpeed = 0;
    let nan = false;
    let negative = false;
    const area = this.opts.cellSize * this.opts.cellSize;
    for (let i = 0; i < this.w.length; i++) {
      const depth = this.w[i];
      if (!Number.isFinite(depth) || !Number.isFinite(this.h[i])) nan = true;
      if (depth < 0) negative = true;
      volume += depth;
      if (depth > eps) wet++;
      if (depth > maxDepth) maxDepth = depth;
      const speed = Math.hypot(this.vx[i], this.vy[i]);
      if (speed > maxSpeed) maxSpeed = speed;
    }
    return {
      totalWaterVolume: volume * area,
      wetCellCount: wet,
      maxWaterDepth: maxDepth,
      maxFlowSpeed: maxSpeed,
      hasNaN: nan,
      hasNegativeWater: negative,
      time: this.time,
    };
  }

  /**
   * Advance the simulation by dt seconds, internally substepping for CFL.
   */
  step(dt) {
    let remaining = Math.max(0, dt);
    if (remaining === 0) return;
    const maxSub = Math.max(1, this.opts.maxSubsteps | 0);
    let steps = 0;
    while (remaining > 1e-8 && steps < maxSub) {
      const sub = this._cflTimestep(remaining);
      this._stepOnce(sub);
      remaining -= sub;
      steps++;
    }
    while (remaining > 1e-8 && steps < maxSub * 2) {
      const sub = Math.min(remaining, this._cflTimestep(remaining));
      this._stepOnce(sub);
      remaining -= sub;
      steps++;
    }
  }

  _cflTimestep(requested) {
    const g = this.opts.gravity;
    const l = this.opts.cellSize;
    let maxWave = 0.15;
    for (let i = 0; i < this.w.length; i++) {
      const depth = Math.max(this.w[i], 0);
      const c = Math.sqrt(g * depth);
      const speed = Math.hypot(this.vx[i], this.vy[i]) + c;
      if (speed > maxWave) maxWave = speed;
    }
    const cflDt = (this.opts.cfl * l) / maxWave;
    return Math.min(requested, Math.max(cflDt, 1e-4));
  }

  _neighborHeight(x, y) {
    const { width, height, h, w, opts } = this;
    if (x >= 0 && y >= 0 && x < width && y < height) {
      const i = idx(x, y, width);
      return h[i] + w[i];
    }
    if (opts.boundary === "open") {
      const cx = clamp(x, 0, width - 1);
      const cy = clamp(y, 0, height - 1);
      const i = idx(cx, cy, width);
      return h[i] - 0.04;
    }
    return Infinity;
  }

  _stepOnce(dt) {
    this._updateFlux(dt);
    this._scaleFlux(dt);
    this._updateWater(dt);
    this._updateVelocity();
    this._evaporate(dt);
    if (this.opts.rainRate > 0) this.addRain(this.opts.rainRate * dt);
    if (this.opts.erosion) this._erode(dt);
    this._sanitize();
    this.time += dt;
  }

  _updateFlux(dt) {
    const { width, height, h, w, fL, fR, fT, fB, opts } = this;
    const factor = (dt * opts.pipeArea * opts.gravity) / opts.cellSize;
    const damp = opts.fluxDamping;
    const closed = opts.boundary !== "open";

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = idx(x, y, width);
        const surface = h[i] + w[i];

        const leftH = this._neighborHeight(x - 1, y);
        const rightH = this._neighborHeight(x + 1, y);
        const topH = this._neighborHeight(x, y - 1);
        const botH = this._neighborHeight(x, y + 1);

        let nL = Math.max(0, fL[i] * damp + factor * (surface - leftH));
        let nR = Math.max(0, fR[i] * damp + factor * (surface - rightH));
        let nT = Math.max(0, fT[i] * damp + factor * (surface - topH));
        let nB = Math.max(0, fB[i] * damp + factor * (surface - botH));

        if (closed) {
          if (x === 0) nL = 0;
          if (x === width - 1) nR = 0;
          if (y === 0) nT = 0;
          if (y === height - 1) nB = 0;
        }

        if (w[i] <= opts.dryEpsilon) {
          nL = 0;
          nR = 0;
          nT = 0;
          nB = 0;
        }

        fL[i] = nL;
        fR[i] = nR;
        fT[i] = nT;
        fB[i] = nB;
      }
    }
  }

  _scaleFlux(dt) {
    const { width, height, w, fL, fR, fT, fB, opts } = this;
    const cellVol = opts.cellSize * opts.cellSize;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = idx(x, y, width);
        const outflow = fL[i] + fR[i] + fT[i] + fB[i];
        if (outflow <= 0) continue;
        const available = Math.max(0, w[i]) * cellVol;
        const want = outflow * dt;
        if (want > available) {
          const k = available / want;
          fL[i] *= k;
          fR[i] *= k;
          fT[i] *= k;
          fB[i] *= k;
        }
      }
    }
  }

  _inFlux(x, y, dir) {
    const { width, height, fL, fR, fT, fB } = this;
    if (dir === "L") {
      if (x <= 0) return 0;
      return fR[idx(x - 1, y, width)];
    }
    if (dir === "R") {
      if (x >= width - 1) return 0;
      return fL[idx(x + 1, y, width)];
    }
    if (dir === "T") {
      if (y <= 0) return 0;
      return fB[idx(x, y - 1, width)];
    }
    if (y >= height - 1) return 0;
    return fT[idx(x, y + 1, width)];
  }

  _updateWater(dt) {
    const { width, height, w, fL, fR, fT, fB, opts } = this;
    const invArea = 1 / (opts.cellSize * opts.cellSize);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = idx(x, y, width);
        const inflow =
          this._inFlux(x, y, "L") +
          this._inFlux(x, y, "R") +
          this._inFlux(x, y, "T") +
          this._inFlux(x, y, "B");
        const outflow = fL[i] + fR[i] + fT[i] + fB[i];
        const dV = dt * (inflow - outflow);
        w[i] += dV * invArea;
      }
    }
  }

  _updateVelocity() {
    const { width, height, w, fL, fR, fT, fB, vx, vy, opts } = this;
    const l = opts.cellSize;
    const eps = opts.dryEpsilon;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = idx(x, y, width);
        const depth = w[i];
        if (depth <= eps) {
          vx[i] = 0;
          vy[i] = 0;
          continue;
        }
        const inL = this._inFlux(x, y, "L");
        const inR = this._inFlux(x, y, "R");
        const inT = this._inFlux(x, y, "T");
        const inB = this._inFlux(x, y, "B");
        const netX = 0.5 * (inL - fL[i] + fR[i] - inR);
        const netY = 0.5 * (inT - fT[i] + fB[i] - inB);
        const denom = Math.max(depth, opts.minDepthForVelocity) * l;
        let ux = netX / denom;
        let uy = netY / denom;
        const speed = Math.hypot(ux, uy);
        if (speed > opts.maxSpeed) {
          const s = opts.maxSpeed / speed;
          ux *= s;
          uy *= s;
        }
        vx[i] = ux;
        vy[i] = uy;
      }
    }
  }

  _evaporate(dt) {
    const rate = this.opts.evaporation;
    if (rate <= 0) return;
    const keep = Math.max(0, 1 - rate * dt);
    for (let i = 0; i < this.w.length; i++) {
      this.w[i] *= keep;
      if (this.w[i] < this.opts.dryEpsilon) this.w[i] = 0;
    }
  }

  _erode(dt) {
    const { width, height, h, w, vx, vy, sediment, opts } = this;
    const Kc = opts.sedimentCapacity;
    const Ks = opts.erosionRate;
    const Kd = opts.depositRate;
    const minTilt = opts.minTilt;
    const l = opts.cellSize;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = idx(x, y, width);
        if (w[i] <= opts.dryEpsilon) continue;
        const hL = x > 0 ? h[i - 1] : h[i];
        const hR = x < width - 1 ? h[i + 1] : h[i];
        const hT = y > 0 ? h[i - width] : h[i];
        const hB = y < height - 1 ? h[i + width] : h[i];
        const dzdx = (hR - hL) / (2 * l);
        const dzdy = (hB - hT) / (2 * l);
        const slope = Math.hypot(dzdx, dzdy);
        const tilt = Math.max(minTilt, slope / Math.sqrt(1 + slope * slope));
        const speed = Math.hypot(vx[i], vy[i]);
        const capacity = Kc * tilt * speed * w[i];
        const s = sediment[i];
        if (capacity > s) {
          const delta = Math.min(h[i] - 0, Ks * (capacity - s) * dt);
          h[i] -= delta;
          sediment[i] += delta;
        } else {
          const delta = Kd * (s - capacity) * dt;
          h[i] += delta;
          sediment[i] -= delta;
        }
      }
    }

    this._advectSediment(dt);

    for (let i = 0; i < h.length; i++) {
      if (h[i] < -0.15) h[i] = -0.15;
      if (h[i] > 1.35) h[i] = 1.35;
      if (sediment[i] < 0) sediment[i] = 0;
    }
  }

  _advectSediment(dt) {
    const { width, height, vx, vy, sediment, _scratchSed, opts } = this;
    _scratchSed.fill(0);
    const l = opts.cellSize;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = idx(x, y, width);
        const sx = x - (vx[i] * dt) / l;
        const sy = y - (vy[i] * dt) / l;
        const x0 = Math.floor(sx);
        const y0 = Math.floor(sy);
        const tx = sx - x0;
        const ty = sy - y0;
        const s00 = this._sedAt(x0, y0);
        const s10 = this._sedAt(x0 + 1, y0);
        const s01 = this._sedAt(x0, y0 + 1);
        const s11 = this._sedAt(x0 + 1, y0 + 1);
        const a = s00 + (s10 - s00) * tx;
        const b = s01 + (s11 - s01) * tx;
        _scratchSed[i] = a + (b - a) * ty;
      }
    }
    sediment.set(_scratchSed);
  }

  _sedAt(x, y) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    return this.sediment[idx(x, y, this.width)];
  }

  _sanitize() {
    for (let i = 0; i < this.w.length; i++) {
      let depth = this.w[i];
      if (!Number.isFinite(depth) || depth < 0) depth = 0;
      this.w[i] = depth;
      if (!Number.isFinite(this.vx[i])) this.vx[i] = 0;
      if (!Number.isFinite(this.vy[i])) this.vy[i] = 0;
      if (!Number.isFinite(this.h[i])) this.h[i] = 0;
    }
  }
}

export function createSimulation(width, height, terrain, options) {
  return new HydrologySim(width, height, terrain, options);
}

/** Build a simple tilted plane, high on the left, useful for tests. */
export function makeTiltedPlane(width, height, high = 0.8, low = 0.2) {
  const data = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = width === 1 ? 0 : x / (width - 1);
      data[y * width + x] = high + (low - high) * t;
    }
  }
  return data;
}

/** Bowl / crater: high rim, low center. */
export function makeCrater(width, height) {
  const data = new Float32Array(width * height);
  const cx = (width - 1) * 0.5;
  const cy = (height - 1) * 0.5;
  const maxR = Math.min(cx, cy);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const r = Math.hypot(x - cx, y - cy) / maxR;
      data[y * width + x] = clamp(0.15 + 0.75 * r * r, 0, 1);
    }
  }
  return data;
}
