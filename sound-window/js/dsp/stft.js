import { fftInPlace, ifftInPlace, hannWindow } from "./fft.js";

export function yieldToEventLoop() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function frameCount(length, fftSize, hop) {
  if (length <= 0) return 0;
  if (length <= fftSize) return 1;
  return 1 + Math.ceil((length - fftSize) / hop);
}

export function computeStft(signal, fftSize, hop, window) {
  const win = window || hannWindow(fftSize);
  const frames = frameCount(signal.length, fftSize, hop);
  const bins = (fftSize >> 1) + 1;
  const mag = new Float32Array(frames * bins);
  const phase = new Float32Array(frames * bins);
  const re = new Float64Array(fftSize);
  const im = new Float64Array(fftSize);

  for (let f = 0; f < frames; f++) {
    const off = f * hop;
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < fftSize; i++) {
      const idx = off + i;
      const s = idx < signal.length ? signal[idx] : 0;
      re[i] = s * win[i];
    }
    fftInPlace(re, im);
    const base = f * bins;
    for (let k = 0; k < bins; k++) {
      mag[base + k] = Math.hypot(re[k], im[k]);
      phase[base + k] = Math.atan2(im[k], re[k]);
    }
  }
  return { mag, phase, frames, bins, fftSize, hop };
}

export async function computeStftAsync(signal, fftSize, hop, window, onProgress) {
  const win = window || hannWindow(fftSize);
  const frames = frameCount(signal.length, fftSize, hop);
  const bins = (fftSize >> 1) + 1;
  const mag = new Float32Array(frames * bins);
  const phase = new Float32Array(frames * bins);
  const re = new Float64Array(fftSize);
  const im = new Float64Array(fftSize);

  for (let f = 0; f < frames; f++) {
    const off = f * hop;
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < fftSize; i++) {
      const idx = off + i;
      const s = idx < signal.length ? signal[idx] : 0;
      re[i] = s * win[i];
    }
    fftInPlace(re, im);
    const base = f * bins;
    for (let k = 0; k < bins; k++) {
      mag[base + k] = Math.hypot(re[k], im[k]);
      phase[base + k] = Math.atan2(im[k], re[k]);
    }
    if ((f & 31) === 31) {
      onProgress?.(f / frames);
      await yieldToEventLoop();
    }
  }
  onProgress?.(1);
  return { mag, phase, frames, bins, fftSize, hop };
}

export function istft(stft, length, window) {
  const { mag, phase, frames, bins, fftSize, hop } = stft;
  const win = window || hannWindow(fftSize);
  const outLen = length ?? (frames - 1) * hop + fftSize;
  const out = new Float64Array(outLen);
  const winSum = new Float64Array(outLen);
  const re = new Float64Array(fftSize);
  const im = new Float64Array(fftSize);

  for (let f = 0; f < frames; f++) {
    const base = f * bins;
    re.fill(0);
    im.fill(0);
    for (let k = 0; k < bins; k++) {
      const m = mag[base + k];
      const p = phase[base + k];
      re[k] = m * Math.cos(p);
      im[k] = m * Math.sin(p);
    }
    for (let k = 1; k < bins - 1; k++) {
      re[fftSize - k] = re[k];
      im[fftSize - k] = -im[k];
    }
    ifftInPlace(re, im);
    const off = f * hop;
    for (let i = 0; i < fftSize; i++) {
      const idx = off + i;
      if (idx >= outLen) break;
      const w = win[i];
      out[idx] += re[i] * w;
      winSum[idx] += w * w;
    }
  }

  const result = new Float32Array(outLen);
  let midSum = 0;
  let midCount = 0;
  const mid0 = Math.floor(outLen * 0.25);
  const mid1 = Math.floor(outLen * 0.75);
  for (let i = mid0; i < mid1; i++) {
    if (winSum[i] > 0) {
      midSum += winSum[i];
      midCount++;
    }
  }
  const typical = midCount ? midSum / midCount : 1;
  const floor = Math.max(1e-8, typical * 0.2);
  for (let i = 0; i < outLen; i++) {
    result[i] = out[i] / Math.max(winSum[i], floor);
  }
  return result;
}

export function learnNoiseProfile(signal, startSample, endSample, fftSize, hop) {
  const start = Math.max(0, startSample | 0);
  const end = Math.min(signal.length, Math.max(start + fftSize, endSample | 0));
  const slice = signal.subarray(start, end);
  const stft = computeStft(slice, fftSize, hop);
  const profile = new Float64Array(stft.bins);
  if (stft.frames === 0) return profile;
  for (let f = 0; f < stft.frames; f++) {
    const base = f * stft.bins;
    for (let k = 0; k < stft.bins; k++) profile[k] += stft.mag[base + k];
  }
  for (let k = 0; k < stft.bins; k++) profile[k] /= stft.frames;
  return profile;
}

export function spectralSubtract(signal, noiseProfile, options = {}) {
  const fftSize = options.fftSize ?? 2048;
  const hop = options.hop ?? fftSize >> 2;
  const alpha = options.alpha ?? 1.6;
  const beta = options.beta ?? 0.03;
  const win = hannWindow(fftSize);
  const stft = computeStft(signal, fftSize, hop, win);
  applySubtraction(stft, noiseProfile, alpha, beta);
  return istft(stft, signal.length, win);
}

export async function spectralSubtractAsync(signal, noiseProfile, options = {}, onProgress) {
  const fftSize = options.fftSize ?? 2048;
  const hop = options.hop ?? fftSize >> 2;
  const alpha = options.alpha ?? 1.6;
  const beta = options.beta ?? 0.03;
  const win = hannWindow(fftSize);
  const stft = await computeStftAsync(signal, fftSize, hop, win, (p) => onProgress?.(p * 0.7));
  applySubtraction(stft, noiseProfile, alpha, beta);
  const out = istft(stft, signal.length, win);
  onProgress?.(1);
  return out;
}

function applySubtraction(stft, noiseProfile, alpha, beta) {
  const { mag, frames, bins } = stft;
  for (let f = 0; f < frames; f++) {
    const base = f * bins;
    for (let k = 0; k < bins; k++) {
      const y = mag[base + k];
      const n = noiseProfile[k] ?? 0;
      const cleaned = y - alpha * n;
      mag[base + k] = Math.max(cleaned, beta * y);
    }
  }
}

export function spectrogramDb(stft, floorDb = -96) {
  const { mag, frames, bins } = stft;
  const db = new Float32Array(frames * bins);
  let peak = 1e-12;
  for (let i = 0; i < mag.length; i++) if (mag[i] > peak) peak = mag[i];
  const inv = 1 / peak;
  for (let i = 0; i < mag.length; i++) {
    const v = 20 * Math.log10(mag[i] * inv + 1e-12);
    db[i] = v < floorDb ? floorDb : v;
  }
  return { db, frames, bins, floorDb };
}

export function bandEnergy(signal, sampleRate, freq, bandwidth = 8) {
  const fftSize = 8192;
  const mag = averageSafe(signal, fftSize);
  const binHz = sampleRate / fftSize;
  const center = Math.round(freq / binHz);
  const half = Math.max(1, Math.round(bandwidth / binHz));
  let e = 0;
  for (let k = Math.max(0, center - half); k <= Math.min(mag.length - 1, center + half); k++) {
    e += mag[k] * mag[k];
  }
  return e;
}

function averageSafe(signal, fftSize) {
  const hop = fftSize >> 1;
  return averageMagnitudeSpectrumLocal(signal, fftSize, hop);
}

function averageMagnitudeSpectrumLocal(signal, fftSize, hop) {
  const win = hannWindow(fftSize);
  const half = (fftSize >> 1) + 1;
  const acc = new Float64Array(half);
  let frames = 0;
  const re = new Float64Array(fftSize);
  const im = new Float64Array(fftSize);
  const last = Math.max(0, signal.length - fftSize);
  if (signal.length < fftSize) {
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < signal.length; i++) re[i] = signal[i] * win[i];
    fftInPlace(re, im);
    for (let k = 0; k < half; k++) acc[k] = Math.hypot(re[k], im[k]);
    return acc;
  }
  for (let off = 0; off <= last; off += hop) {
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < fftSize; i++) re[i] = signal[off + i] * win[i];
    fftInPlace(re, im);
    for (let k = 0; k < half; k++) acc[k] += Math.hypot(re[k], im[k]);
    frames++;
  }
  for (let k = 0; k < half; k++) acc[k] /= frames || 1;
  return acc;
}

export function highBandEnergy(signal, sampleRate, minHz) {
  const fftSize = 4096;
  const mag = averageMagnitudeSpectrumLocal(signal, fftSize, fftSize >> 1);
  const binHz = sampleRate / fftSize;
  const start = Math.max(1, Math.floor(minHz / binHz));
  let e = 0;
  for (let k = start; k < mag.length; k++) e += mag[k] * mag[k];
  return e;
}
