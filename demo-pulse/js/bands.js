/** FFT 频段能量拆分：低音 / 中频 / 高频，可在 Node 中直接测试。 */

export const BAND_EDGES_HZ = {
  bass: [20, 250],
  mid: [250, 2000],
  high: [2000, 8000],
};

export function clamp01(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  if (n <= 0) return 0;
  if (n >= 1) return 1;
  return n;
}

export function binFrequency(binIndex, sampleRate, fftSize) {
  return (binIndex * sampleRate) / fftSize;
}

export function hzToBin(hz, sampleRate, fftSize, binCount) {
  const nyquist = sampleRate / 2;
  const clampedHz = Math.max(0, Math.min(nyquist, hz));
  const raw = Math.round((clampedHz * fftSize) / sampleRate);
  return Math.max(0, Math.min(binCount - 1, raw));
}

function bandAverage(spectrum, startBin, endBin) {
  const start = Math.max(0, startBin);
  const end = Math.min(spectrum.length - 1, endBin);
  if (end < start) return 0;
  let sum = 0;
  let count = 0;
  for (let i = start; i <= end; i += 1) {
    const v = Number(spectrum[i]);
    sum += Number.isFinite(v) ? v : 0;
    count += 1;
  }
  return count === 0 ? 0 : sum / count;
}

/**
 * 将频谱幅度拆成 bass / mid / high。
 * spectrum 可以是 0–255 的字节频谱，或 0–1 的归一化幅度。
 */
export function splitBands(spectrum, sampleRate = 44100, fftSize = 2048) {
  if (!spectrum || spectrum.length === 0) {
    return { bass: 0, mid: 0, high: 0, peak: 0 };
  }

  const bins = spectrum.length;
  const bassStart = hzToBin(BAND_EDGES_HZ.bass[0], sampleRate, fftSize, bins);
  const bassEnd = hzToBin(BAND_EDGES_HZ.bass[1], sampleRate, fftSize, bins);
  const midStart = hzToBin(BAND_EDGES_HZ.mid[0], sampleRate, fftSize, bins);
  const midEnd = hzToBin(BAND_EDGES_HZ.mid[1], sampleRate, fftSize, bins);
  const highStart = hzToBin(BAND_EDGES_HZ.high[0], sampleRate, fftSize, bins);
  const highEnd = hzToBin(BAND_EDGES_HZ.high[1], sampleRate, fftSize, bins);

  let maxVal = 0;
  for (let i = 0; i < bins; i += 1) {
    const v = Number(spectrum[i]);
    if (Number.isFinite(v) && v > maxVal) maxVal = v;
  }
  const scale = maxVal > 1.5 ? 255 : 1;

  const bass = clamp01(bandAverage(spectrum, bassStart, bassEnd) / scale);
  const mid = clamp01(bandAverage(spectrum, midStart, midEnd) / scale);
  const high = clamp01(bandAverage(spectrum, highStart, highEnd) / scale);
  const peak = clamp01(maxVal / scale);

  return { bass, mid, high, peak };
}

export function normalizeBands(bands) {
  const bass = clamp01(bands?.bass);
  const mid = clamp01(bands?.mid);
  const high = clamp01(bands?.high);
  const peak = clamp01(bands?.peak ?? Math.max(bass, mid, high));
  const energy = clamp01((bass + mid + high) / 3);
  return { bass, mid, high, peak, energy };
}

/**
 * 指数平滑：上升用 attack，下降用 release。
 * attack / release 越大，跟随越快（0–1）。
 */
export function smoothBands(previous, next, attack = 0.55, release = 0.18) {
  const prev = normalizeBands(previous || {});
  const incoming = normalizeBands(next || {});
  const a = clamp01(attack);
  const r = clamp01(release);

  const mix = (from, to) => {
    const coeff = to > from ? a : r;
    return from + (to - from) * coeff;
  };

  return normalizeBands({
    bass: mix(prev.bass, incoming.bass),
    mid: mix(prev.mid, incoming.mid),
    high: mix(prev.high, incoming.high),
    peak: mix(prev.peak, incoming.peak),
  });
}

export function applyReactivity(bands, bassReact = 1) {
  const n = normalizeBands(bands);
  const react = Math.max(0, Math.min(2.5, Number(bassReact) || 0));
  return normalizeBands({
    bass: clamp01(n.bass * react),
    mid: n.mid,
    high: n.high,
    peak: n.peak,
  });
}

export function emptyBands() {
  return { bass: 0, mid: 0, high: 0, peak: 0, energy: 0 };
}
