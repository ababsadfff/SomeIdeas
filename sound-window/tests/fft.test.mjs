import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fft, ifft, fftInPlace, ifftInPlace } from "../js/dsp/fft.js";

function maxAbsDiff(a, b) {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]));
  return m;
}

describe("FFT / IFFT", () => {
  it("reconstructs a random real signal within 1e-10", () => {
    const n = 256;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    let seed = 123456;
    for (let i = 0; i < n; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      re[i] = seed / 4294967296 - 0.5;
    }
    const orig = Float64Array.from(re);
    fftInPlace(re, im);
    ifftInPlace(re, im);
    assert.ok(maxAbsDiff(re, orig) < 1e-10);
    assert.ok(maxAbsDiff(im, new Float64Array(n)) < 1e-10);
  });

  it("places a cosine peak on the expected bin", () => {
    const n = 128;
    const k0 = 7;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = Math.cos((2 * Math.PI * k0 * i) / n);
    const spec = fft(re, im);
    let peak = 0;
    let peakBin = 0;
    for (let k = 0; k <= n / 2; k++) {
      const mag = Math.hypot(spec.re[k], spec.im[k]);
      if (mag > peak) {
        peak = mag;
        peakBin = k;
      }
    }
    assert.equal(peakBin, k0);
    assert.ok(peak > n * 0.45);
  });

  it("FFT of an impulse is flat", () => {
    const n = 64;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    re[0] = 1;
    const spec = fft(re, im);
    for (let k = 0; k < n; k++) {
      assert.ok(Math.abs(spec.re[k] - 1) < 1e-12);
      assert.ok(Math.abs(spec.im[k]) < 1e-12);
    }
    const back = ifft(spec.re, spec.im);
    assert.ok(Math.abs(back.re[0] - 1) < 1e-12);
  });
});
