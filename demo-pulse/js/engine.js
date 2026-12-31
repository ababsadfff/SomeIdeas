/** 可视化引擎：读取频段、推进时钟并绘制当前效果。 */

import { splitBands, smoothBands, applyReactivity, emptyBands, normalizeBands } from "./bands.js";
import { demoEnvelope } from "./envelope.js";
import { createEffectState, drawEffect } from "./effects.js";

export class VisualEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.state = createEffectState();
    this.bands = emptyBands();
    this.time = 0;
    this.lastTs = 0;
    this.running = false;
    this.freq = null;
    this.raf = 0;
    this.getFrameInput = () => ({});
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(2, Math.floor(rect.width * dpr));
    const h = Math.max(2, Math.floor(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    return { w, h, dpr };
  }

  readBands(analyser, demoMode, bpm, bassReact) {
    let raw = emptyBands();
    let source = "demo";
    if (!demoMode && analyser) {
      if (!this.freq || this.freq.length !== analyser.frequencyBinCount) {
        this.freq = new Uint8Array(analyser.frequencyBinCount);
      }
      analyser.getByteFrequencyData(this.freq);
      const sampleRate = analyser.context?.sampleRate || 44100;
      raw = splitBands(this.freq, sampleRate, analyser.fftSize);
      source = "fft";
      if (raw.energy < 0.012) {
        raw = demoEnvelope(this.time, bpm);
        source = "demo";
      }
    } else {
      raw = demoEnvelope(this.time, bpm);
    }
    const reacted = applyReactivity(raw, bassReact);
    this.bands = smoothBands(this.bands, reacted, 0.58, 0.16);
    return { bands: this.bands, source };
  }

  composeFrame(input, dt) {
    const { bands } = input;
    return {
      effect: input.effect,
      palette: input.palette,
      speed: input.speed,
      density: input.density,
      symmetry: input.symmetry,
      glow: input.glow,
      bass: bands.bass,
      mid: bands.mid,
      high: bands.high,
      energy: bands.energy,
      time: this.time,
      dt,
    };
  }

  renderTo(ctx, w, h, frame) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawEffect(ctx, w, h, frame, this.state);
  }

  tick(ts) {
    if (!this.running) return;
    const now = ts || performance.now();
    const dt = this.lastTs ? Math.min(0.05, (now - this.lastTs) / 1000) : 1 / 60;
    this.lastTs = now;
    const input = this.getFrameInput();
    this.time += dt * (0.35 + (input.speed || 1) * 0.65);
    const { w, h } = this.resize();
    const sampled = this.readBands(input.analyser, input.demoMode, input.bpm, input.bassReact);
    const frame = this.composeFrame({ ...input, bands: sampled.bands }, dt);
    this.renderTo(this.ctx, w, h, frame);
    if (typeof input.onFrame === "function") {
      input.onFrame({ bands: sampled.bands, source: sampled.source, time: this.time });
    }
    this.raf = requestAnimationFrame((t) => this.tick(t));
  }

  start(getFrameInput) {
    this.getFrameInput = getFrameInput;
    if (this.running) return;
    this.running = true;
    this.lastTs = 0;
    this.raf = requestAnimationFrame((t) => this.tick(t));
  }

  stop() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
  }

  snapshot(width = 1920, height = 1080, input) {
    const off = document.createElement("canvas");
    off.width = width;
    off.height = height;
    const ctx = off.getContext("2d", { alpha: false });
    const sampled = this.readBands(input.analyser, input.demoMode, input.bpm, input.bassReact);
    const frame = this.composeFrame({ ...input, bands: sampled.bands }, 1 / 60);
    this.renderTo(ctx, width, height, frame);
    return off;
  }
}

export { normalizeBands };
