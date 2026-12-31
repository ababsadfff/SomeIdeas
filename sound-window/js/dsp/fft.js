/** 经典基-2 Cooley–Tukey FFT / IFFT（原位，复数）。 */

export function isPowerOfTwo(n) {
  return n > 0 && (n & (n - 1)) === 0;
}

export function nextPow2(n) {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

function bitReverse(re, im) {
  const n = re.length;
  let j = 0;
  for (let i = 1; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }
}

export function fftInPlace(re, im) {
  const n = re.length;
  if (n !== im.length || !isPowerOfTwo(n)) {
    throw new Error("FFT 长度必须为 2 的幂且实部虚部等长");
  }
  bitReverse(re, im);
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = (-2 * Math.PI) / size;
    for (let i = 0; i < n; i += size) {
      for (let j = 0; j < half; j++) {
        const angle = step * j;
        const wr = Math.cos(angle);
        const wi = Math.sin(angle);
        const even = i + j;
        const odd = even + half;
        const tr = wr * re[odd] - wi * im[odd];
        const ti = wr * im[odd] + wi * re[odd];
        re[odd] = re[even] - tr;
        im[odd] = im[even] - ti;
        re[even] += tr;
        im[even] += ti;
      }
    }
  }
}

export function ifftInPlace(re, im) {
  const n = re.length;
  for (let i = 0; i < n; i++) im[i] = -im[i];
  fftInPlace(re, im);
  for (let i = 0; i < n; i++) {
    re[i] /= n;
    im[i] = -im[i] / n;
  }
}

export function fft(reIn, imIn) {
  const re = Float64Array.from(reIn);
  const im = imIn ? Float64Array.from(imIn) : new Float64Array(re.length);
  fftInPlace(re, im);
  return { re, im };
}

export function ifft(reIn, imIn) {
  const re = Float64Array.from(reIn);
  const im = imIn ? Float64Array.from(imIn) : new Float64Array(re.length);
  ifftInPlace(re, im);
  return { re, im };
}

export function hannWindow(n) {
  const w = new Float64Array(n);
  if (n === 1) {
    w[0] = 1;
    return w;
  }
  for (let i = 0; i < n; i++) {
    w[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
  }
  return w;
}

export function applyWindow(signal, window, offset = 0) {
  const n = window.length;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const idx = offset + i;
    const s = idx >= 0 && idx < signal.length ? signal[idx] : 0;
    re[i] = s * window[i];
  }
  return { re, im };
}

export function magnitudeSpectrum(signal, fftSize, window) {
  const n = fftSize;
  const win = window || hannWindow(n);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  const len = Math.min(signal.length, n);
  for (let i = 0; i < len; i++) re[i] = signal[i] * (win[i] ?? 1);
  fftInPlace(re, im);
  const half = (n >> 1) + 1;
  const mag = new Float64Array(half);
  for (let k = 0; k < half; k++) mag[k] = Math.hypot(re[k], im[k]);
  return mag;
}

export function averageMagnitudeSpectrum(signal, fftSize, hop) {
  const n = fftSize;
  const step = hop || n >> 1;
  const win = hannWindow(n);
  const half = (n >> 1) + 1;
  const acc = new Float64Array(half);
  let frames = 0;
  if (signal.length < n) {
    return magnitudeSpectrum(signal, n, win);
  }
  for (let off = 0; off + n <= signal.length; off += step) {
    const mag = magnitudeSpectrum(signal.subarray(off, off + n), n, win);
    for (let k = 0; k < half; k++) acc[k] += mag[k];
    frames++;
  }
  if (frames === 0) return magnitudeSpectrum(signal, n, win);
  for (let k = 0; k < half; k++) acc[k] /= frames;
  return acc;
}
