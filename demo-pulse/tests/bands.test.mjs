import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  splitBands,
  smoothBands,
  normalizeBands,
  applyReactivity,
  hzToBin,
} from "../js/bands.js";

function spectrumWithEnergy(fftSize, sampleRate, ranges) {
  const bins = fftSize / 2;
  const data = new Uint8Array(bins);
  for (const [lo, hi, value] of ranges) {
    const start = hzToBin(lo, sampleRate, fftSize, bins);
    const end = hzToBin(hi, sampleRate, fftSize, bins);
    for (let i = start; i <= end; i += 1) data[i] = value;
  }
  return data;
}

describe("FFT 频段拆分", () => {
  it("静音频谱的低中高频接近 0", () => {
    const silent = new Uint8Array(1024);
    const bands = splitBands(silent, 44100, 2048);
    assert.equal(bands.bass, 0);
    assert.equal(bands.mid, 0);
    assert.equal(bands.high, 0);
  });

  it("低频能量主要落在 bass，且结果归一化到 0–1", () => {
    const spec = spectrumWithEnergy(2048, 44100, [[20, 250, 220]]);
    const bands = splitBands(spec, 44100, 2048);
    assert.ok(bands.bass > 0.7);
    assert.ok(bands.mid < 0.15);
    assert.ok(bands.high < 0.1);
    assert.ok(bands.bass <= 1 && bands.mid <= 1 && bands.high <= 1);
  });

  it("中频与高频能量可被分开", () => {
    const midSpec = spectrumWithEnergy(2048, 44100, [[250, 2000, 200]]);
    const highSpec = spectrumWithEnergy(2048, 44100, [[2000, 8000, 200]]);
    const mid = splitBands(midSpec, 44100, 2048);
    const high = splitBands(highSpec, 44100, 2048);
    assert.ok(mid.mid > mid.bass);
    assert.ok(mid.mid > mid.high);
    assert.ok(high.high > high.bass);
    assert.ok(high.high > high.mid);
  });

  it("normalizeBands 会钳制非法值", () => {
    const n = normalizeBands({ bass: 2, mid: -1, high: Number.NaN, peak: 0.4 });
    assert.equal(n.bass, 1);
    assert.equal(n.mid, 0);
    assert.equal(n.high, 0);
    assert.ok(n.energy >= 0 && n.energy <= 1);
  });

  it("smoothBands 上升快于下降", () => {
    const prev = { bass: 0.1, mid: 0.8, high: 0.2, peak: 0.8 };
    const next = { bass: 0.9, mid: 0.1, high: 0.2, peak: 0.9 };
    const smoothed = smoothBands(prev, next, 0.6, 0.2);
    const rise = smoothed.bass - prev.bass;
    const fall = prev.mid - smoothed.mid;
    assert.ok(rise > fall);
    assert.ok(smoothed.bass > prev.bass);
    assert.ok(smoothed.mid < prev.mid);
  });

  it("applyReactivity 只放大低音并保持归一化", () => {
    const out = applyReactivity({ bass: 0.4, mid: 0.3, high: 0.2, peak: 0.4 }, 2);
    assert.equal(out.bass, 0.8);
    assert.equal(out.mid, 0.3);
    const clipped = applyReactivity({ bass: 0.8, mid: 0.3, high: 0.2 }, 2);
    assert.equal(clipped.bass, 1);
  });
});
