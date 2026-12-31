import { hannWindow, fftInPlace } from "../dsp/fft.js";
import { mixToMono } from "../dsp/wav.js";

function resizeCanvas(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: rect.width, h: rect.height };
}

function specColor(t) {
  const x = Math.max(0, Math.min(1, t));
  const stops = [
    [0, 6, 10, 22],
    [0.22, 18, 42, 92],
    [0.45, 28, 168, 196],
    [0.7, 240, 195, 106],
    [0.88, 255, 143, 184],
    [1, 255, 244, 230],
  ];
  let i = 0;
  while (i < stops.length - 2 && x > stops[i + 1][0]) i++;
  const a = stops[i];
  const b = stops[i + 1];
  const u = (x - a[0]) / (b[0] - a[0] || 1);
  const r = Math.round(a[1] + (b[1] - a[1]) * u);
  const g = Math.round(a[2] + (b[2] - a[2]) * u);
  const bl = Math.round(a[3] + (b[3] - a[3]) * u);
  return `rgb(${r},${g},${bl})`;
}

export class StudioViews {
  constructor({ wave, spec, fft }) {
    this.wave = wave;
    this.spec = spec;
    this.fft = fft;
    this.audio = null;
    this.processed = null;
    this.mode = "original";
    this.zoom = 1;
    this.offset = 0;
    this.selection = null;
    this.playhead = 0;
    this.specImage = null;
    this.specMeta = null;
    this.listeners = new Set();
    this.bindCanvas(wave);
    this.bindCanvas(spec);
    window.addEventListener("resize", () => this.draw());
  }

  onChange(fn) {
    this.listeners.add(fn);
  }

  emit() {
    for (const fn of this.listeners) fn(this.getState());
  }

  getState() {
    return {
      zoom: this.zoom,
      offset: this.offset,
      selection: this.selection,
      playhead: this.playhead,
    };
  }

  currentChannels() {
    if (this.mode === "processed" && this.processed) return this.processed.channels;
    return this.audio?.channels ?? null;
  }

  setAudio(audio) {
    this.audio = audio;
    this.processed = null;
    this.selection = null;
    this.zoom = 1;
    this.offset = 0;
    this.playhead = 0;
    this.specImage = null;
  }

  setProcessed(processed) {
    this.processed = processed;
  }

  setMode(mode) {
    this.mode = mode;
  }

  visibleRange() {
    const duration = this.duration();
    const span = duration / this.zoom;
    const start = Math.min(Math.max(0, this.offset), Math.max(0, duration - span));
    return { start, end: start + span, span, duration };
  }

  duration() {
    const ch = this.audio?.channels?.[0];
    if (!ch || !this.audio) return 0;
    return ch.length / this.audio.sampleRate;
  }

  timeToX(t, w) {
    const { start, span } = this.visibleRange();
    return ((t - start) / span) * w;
  }

  xToTime(x, w) {
    const { start, span } = this.visibleRange();
    return start + (x / w) * span;
  }

  bindCanvas(canvas) {
    const pointers = new Map();
    let drag = null;
    let pinch = null;

    canvas.addEventListener("pointerdown", (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pointers.size === 2) {
        const pts = [...pointers.values()];
        pinch = {
          dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
          mid: (pts[0].x + pts[1].x) / 2,
          zoom: this.zoom,
          offset: this.offset,
        };
        drag = null;
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      drag = { x0: x, x1: x, moved: false, pan: ev.shiftKey || ev.button === 1 };
    });

    canvas.addEventListener("pointermove", (ev) => {
      if (!pointers.has(ev.pointerId)) return;
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      const rect = canvas.getBoundingClientRect();
      if (pointers.size === 2 && pinch) {
        const pts = [...pointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const mid = (pts[0].x + pts[1].x) / 2;
        const scale = dist / Math.max(8, pinch.dist);
        this.zoom = Math.max(1, Math.min(64, pinch.zoom * scale));
        const duration = this.duration();
        const span = duration / this.zoom;
        const dx = (mid - pinch.mid) / rect.width;
        this.offset = pinch.offset - dx * (duration / pinch.zoom);
        this.offset = Math.max(0, Math.min(duration - span, this.offset));
        this.draw();
        this.emit();
        return;
      }
      if (!drag) return;
      const x = ev.clientX - rect.left;
      drag.x1 = x;
      if (Math.abs(drag.x1 - drag.x0) > 3) drag.moved = true;
      if (drag.pan) {
        const duration = this.duration();
        const span = duration / this.zoom;
        const dt = ((drag.x0 - drag.x1) / rect.width) * span;
        this.offset = Math.max(0, Math.min(duration - span, this.offset + dt));
        drag.x0 = drag.x1;
        this.draw();
        this.emit();
        return;
      }
      if (drag.moved) {
        const t0 = this.xToTime(Math.min(drag.x0, drag.x1), rect.width);
        const t1 = this.xToTime(Math.max(drag.x0, drag.x1), rect.width);
        this.selection = { start: Math.max(0, t0), end: Math.min(this.duration(), t1) };
        this.draw();
      }
    });

    const endPointer = (ev) => {
      pointers.delete(ev.pointerId);
      if (pointers.size < 2) pinch = null;
      if (!drag) return;
      const rect = canvas.getBoundingClientRect();
      if (!drag.moved && !drag.pan) {
        const t = this.xToTime(ev.clientX - rect.left, rect.width);
        this.playhead = Math.max(0, Math.min(this.duration(), t));
        this.emit();
      } else if (drag.moved && !drag.pan) {
        this.emit();
      }
      drag = null;
      this.draw();
    };
    canvas.addEventListener("pointerup", endPointer);
    canvas.addEventListener("pointercancel", endPointer);

    canvas.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const t = this.xToTime(x, rect.width);
      const factor = ev.deltaY < 0 ? 1.18 : 1 / 1.18;
      const duration = this.duration();
      this.zoom = Math.max(1, Math.min(64, this.zoom * factor));
      const span = duration / this.zoom;
      this.offset = t - (x / rect.width) * span;
      this.offset = Math.max(0, Math.min(Math.max(0, duration - span), this.offset));
      this.draw();
      this.emit();
    }, { passive: false });
  }

  zoomBy(factor) {
    const duration = this.duration();
    const { start, span } = this.visibleRange();
    const center = start + span / 2;
    this.zoom = Math.max(1, Math.min(64, this.zoom * factor));
    const nextSpan = duration / this.zoom;
    this.offset = Math.max(0, Math.min(Math.max(0, duration - nextSpan), center - nextSpan / 2));
    this.draw();
    this.emit();
  }

  resetZoom() {
    this.zoom = 1;
    this.offset = 0;
    this.draw();
    this.emit();
  }

  setPlayhead(t) {
    this.playhead = t;
    const { start, end, span, duration } = this.visibleRange();
    if (t < start || t > end) {
      this.offset = Math.max(0, Math.min(duration - span, t - span * 0.2));
    }
    this.drawLive();
  }

  draw() {
    this.drawWave();
    this.drawSpec();
    this.drawFft();
  }

  drawLive() {
    this.drawWave();
    this.drawSpec(true);
    this.drawFft();
  }

  drawWave() {
    const { ctx, w, h } = resizeCanvas(this.wave);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#070b14";
    ctx.fillRect(0, 0, w, h);
    this.drawGrid(ctx, w, h);
    const channels = this.currentChannels();
    if (!channels) return;
    const mono = mixToMono(channels);
    const sr = this.audio.sampleRate;
    const { start, end } = this.visibleRange();
    const i0 = Math.max(0, Math.floor(start * sr));
    const i1 = Math.min(mono.length, Math.ceil(end * sr));
    const mid = h / 2;
    ctx.strokeStyle = this.mode === "processed" ? "#ff8fb8" : "#6ce7ff";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    const samples = Math.max(1, i1 - i0);
    for (let x = 0; x < w; x++) {
      const a = i0 + Math.floor((x / w) * samples);
      const b = i0 + Math.floor(((x + 1) / w) * samples);
      let min = 1;
      let max = -1;
      for (let i = a; i < b && i < mono.length; i++) {
        const v = mono[i];
        if (v < min) min = v;
        if (v > max) max = v;
      }
      if (min > max) min = max = 0;
      ctx.moveTo(x + 0.5, mid - max * (mid - 8));
      ctx.lineTo(x + 0.5, mid - min * (mid - 8));
    }
    ctx.stroke();
    this.drawSelection(ctx, w, h);
    this.drawPlayhead(ctx, w, h);
  }

  drawGrid(ctx, w, h) {
    ctx.strokeStyle = "rgba(140,196,255,0.08)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const y = (h * i) / 4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }

  drawSelection(ctx, w, h) {
    if (!this.selection) return;
    const x0 = this.timeToX(this.selection.start, w);
    const x1 = this.timeToX(this.selection.end, w);
    ctx.fillStyle = "rgba(255, 143, 184, 0.16)";
    ctx.fillRect(x0, 0, Math.max(1, x1 - x0), h);
    ctx.strokeStyle = "rgba(255, 143, 184, 0.8)";
    ctx.strokeRect(x0 + 0.5, 0.5, Math.max(1, x1 - x0), h - 1);
  }

  drawPlayhead(ctx, w, h) {
    const x = this.timeToX(this.playhead, w);
    ctx.strokeStyle = "#f0c36a";
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
    ctx.stroke();
  }

  setSpectrogram(image, meta) {
    this.specImage = image;
    this.specMeta = meta;
    this.drawSpec();
  }

  drawSpec(overlayOnly = false) {
    const { ctx, w, h } = resizeCanvas(this.spec);
    if (!overlayOnly || !this.specImage) {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#070b14";
      ctx.fillRect(0, 0, w, h);
      if (this.specImage && this.specMeta) {
        const { start, end, duration } = this.visibleRange();
        const sx = (start / duration) * this.specImage.width;
        const sw = Math.max(1, ((end - start) / duration) * this.specImage.width);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.specImage, sx, 0, sw, this.specImage.height, 0, 0, w, h);
      }
    } else if (this.specImage && this.specMeta) {
      const { start, end, duration } = this.visibleRange();
      const sx = (start / duration) * this.specImage.width;
      const sw = Math.max(1, ((end - start) / duration) * this.specImage.width);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.specImage, sx, 0, sw, this.specImage.height, 0, 0, w, h);
    }
    this.drawSelection(ctx, w, h);
    this.drawPlayhead(ctx, w, h);
    ctx.fillStyle = "rgba(232,238,252,0.7)";
    ctx.font = "11px sans-serif";
    ctx.fillText("高频", 8, 14);
    ctx.fillText("低频", 8, h - 8);
  }

  drawFft(liveBytes) {
    const { ctx, w, h } = resizeCanvas(this.fft);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#070b14";
    ctx.fillRect(0, 0, w, h);
    this.drawGrid(ctx, w, h);
    const channels = this.currentChannels();
    if (!channels || !this.audio) return;

    let mags;
    let nyquist = this.audio.sampleRate / 2;
    if (liveBytes) {
      mags = liveBytes;
    } else {
      mags = this.localSpectrum();
    }
    if (!mags) return;
    ctx.beginPath();
    ctx.strokeStyle = this.mode === "processed" ? "#ff8fb8" : "#6ce7ff";
    ctx.lineWidth = 1.4;
    const n = mags.length;
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * w;
      const v = liveBytes ? mags[i] / 255 : Math.max(0, Math.min(1, (mags[i] + 96) / 96));
      const y = h - 8 - v * (h - 18);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.fillStyle = "rgba(232,238,252,0.65)";
    ctx.font = "11px sans-serif";
    ctx.fillText("0 Hz", 8, h - 6);
    ctx.fillText(`${Math.round(nyquist)} Hz`, w - 64, h - 6);
  }

  localSpectrum() {
    const channels = this.currentChannels();
    if (!channels) return null;
    const mono = mixToMono(channels);
    const sr = this.audio.sampleRate;
    const fftSize = 2048;
    const center = Math.floor(this.playhead * sr);
    const start = Math.max(0, Math.min(mono.length - fftSize, center - (fftSize >> 1)));
    const win = hannWindow(fftSize);
    const re = new Float64Array(fftSize);
    const im = new Float64Array(fftSize);
    for (let i = 0; i < fftSize; i++) {
      const idx = start + i;
      re[i] = (idx < mono.length ? mono[idx] : 0) * win[i];
    }
    fftInPlace(re, im);
    const half = fftSize >> 1;
    const db = new Float32Array(half);
    for (let k = 0; k < half; k++) {
      db[k] = 20 * Math.log10(Math.hypot(re[k], im[k]) / fftSize + 1e-12);
    }
    return db;
  }

  exportSpectrogramPng() {
    if (!this.specImage) return null;
    const canvas = document.createElement("canvas");
    canvas.width = this.specImage.width;
    canvas.height = this.specImage.height + 28;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#070b14";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(this.specImage, 0, 0);
    ctx.fillStyle = "#e8eefc";
    ctx.font = "14px sans-serif";
    ctx.fillText("声纹窗 · 语谱图 / 声纹图", 10, canvas.height - 8);
    return canvas.toDataURL("image/png");
  }
}

export function renderSpectrogramImage(stftDb, frames, bins, floorDb = -96) {
  const width = Math.max(1, frames);
  const height = Math.max(1, bins);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(width, height);
  for (let f = 0; f < frames; f++) {
    for (let k = 0; k < bins; k++) {
      const db = stftDb[f * bins + k];
      const t = (db - floorDb) / (0 - floorDb);
      const color = specColor(t);
      const m = color.match(/\d+/g).map(Number);
      const y = height - 1 - k;
      const idx = (y * width + f) * 4;
      img.data[idx] = m[0];
      img.data[idx + 1] = m[1];
      img.data[idx + 2] = m[2];
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
