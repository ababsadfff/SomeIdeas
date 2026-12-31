/** 双二阶 IIR：陷波、高通、低通，以及零相位 filtfilt。 */

export function biquadNotch(f0, q, sampleRate) {
  const w0 = (2 * Math.PI * f0) / sampleRate;
  const alpha = Math.sin(w0) / (2 * q);
  const cos = Math.cos(w0);
  const b0 = 1;
  const b1 = -2 * cos;
  const b2 = 1;
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  return normalize(b0, b1, b2, a0, a1, a2);
}

export function biquadHighpass(f0, q, sampleRate) {
  const w0 = (2 * Math.PI * f0) / sampleRate;
  const alpha = Math.sin(w0) / (2 * q);
  const cos = Math.cos(w0);
  const b0 = (1 + cos) / 2;
  const b1 = -(1 + cos);
  const b2 = (1 + cos) / 2;
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  return normalize(b0, b1, b2, a0, a1, a2);
}

export function biquadLowpass(f0, q, sampleRate) {
  const w0 = (2 * Math.PI * f0) / sampleRate;
  const alpha = Math.sin(w0) / (2 * q);
  const cos = Math.cos(w0);
  const b0 = (1 - cos) / 2;
  const b1 = 1 - cos;
  const b2 = (1 - cos) / 2;
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  return normalize(b0, b1, b2, a0, a1, a2);
}

function normalize(b0, b1, b2, a0, a1, a2) {
  return {
    b0: b0 / a0,
    b1: b1 / a0,
    b2: b2 / a0,
    a1: a1 / a0,
    a2: a2 / a0,
  };
}

export function applyBiquad(input, c) {
  const out = new Float32Array(input.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x0 = input[i];
    const y0 = c.b0 * x0 + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
    out[i] = y0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
  }
  return out;
}

function reverseCopy(input) {
  const out = new Float32Array(input.length);
  for (let i = 0, j = input.length - 1; i < input.length; i++, j--) out[i] = input[j];
  return out;
}

export function filtfiltBiquad(input, coeffs) {
  const fwd = applyBiquad(input, coeffs);
  const back = applyBiquad(reverseCopy(fwd), coeffs);
  return reverseCopy(back);
}

export function applyNotchCascade(input, sampleRate, fundamental, harmonics, q) {
  let x = input;
  const maxH = Math.max(1, harmonics | 0);
  for (let h = 1; h <= maxH; h++) {
    const f = fundamental * h;
    if (f >= sampleRate * 0.48) break;
    x = filtfiltBiquad(x, biquadNotch(f, q, sampleRate));
  }
  return x;
}

export function applyHighpass(input, sampleRate, cutoff, order = 2) {
  const q = 0.7071067811865476;
  let x = filtfiltBiquad(input, biquadHighpass(cutoff, q, sampleRate));
  if (order >= 4) x = filtfiltBiquad(x, biquadHighpass(cutoff, q, sampleRate));
  return x;
}

export function applyLowpass(input, sampleRate, cutoff, order = 2) {
  const q = 0.7071067811865476;
  let x = filtfiltBiquad(input, biquadLowpass(cutoff, q, sampleRate));
  if (order >= 4) x = filtfiltBiquad(x, biquadLowpass(cutoff, q, sampleRate));
  return x;
}

export function normalizePeak(channels, targetDb = -1) {
  const target = Math.pow(10, targetDb / 20);
  let peak = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i]);
      if (a > peak) peak = a;
    }
  }
  if (peak < 1e-12) return channels.map((ch) => Float32Array.from(ch));
  const g = target / peak;
  return channels.map((ch) => {
    const out = new Float32Array(ch.length);
    for (let i = 0; i < ch.length; i++) out[i] = ch[i] * g;
    return out;
  });
}

export function trimChannels(channels, startSample, endSample) {
  const n = channels[0]?.length ?? 0;
  const start = Math.max(0, Math.min(n, startSample | 0));
  const end = Math.max(start, Math.min(n, endSample | 0));
  return channels.map((ch) => ch.slice(start, end));
}

export function processChannels(channels, fn) {
  return channels.map((ch) => fn(ch));
}
