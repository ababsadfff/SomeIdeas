import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyNotchCascade } from "../js/dsp/filters.js";
import { bandEnergy, highBandEnergy, learnNoiseProfile, spectralSubtract } from "../js/dsp/stft.js";
import { synthTwoTone, synthVoiceHumHiss, synthWhiteNoise, mulberry32 } from "../js/dsp/synth.js";
import { trimChannels } from "../js/dsp/filters.js";
import { applyPipelineSync } from "../js/dsp/pipeline.js";

function dbRatio(after, before) {
  return 10 * Math.log10((after + 1e-20) / (before + 1e-20));
}

describe("notch and spectral subtraction attenuation", () => {
  it("notch cascade attenuates 50 Hz while preserving 1 kHz", () => {
    const sr = 48000;
    const signal = synthTwoTone({ sampleRate: sr, duration: 1.4, fA: 50, fB: 1000, ampA: 0.35, ampB: 0.35 });
    const cleaned = applyNotchCascade(signal, sr, 50, 1, 30);
    const e50Before = bandEnergy(signal, sr, 50, 6);
    const e50After = bandEnergy(cleaned, sr, 50, 6);
    const e1kBefore = bandEnergy(signal, sr, 1000, 12);
    const e1kAfter = bandEnergy(cleaned, sr, 1000, 12);
    assert.ok(dbRatio(e50After, e50Before) < -20, `50 Hz drop ${dbRatio(e50After, e50Before)} dB`);
    assert.ok(Math.abs(dbRatio(e1kAfter, e1kBefore)) < 2.5, `1 kHz changed ${dbRatio(e1kAfter, e1kBefore)} dB`);
  });

  it("notch harmonics reduce 50 Hz family on the voice example", () => {
    const sr = 48000;
    const signal = synthVoiceHumHiss({
      sampleRate: sr,
      duration: 2.4,
      mainsHz: 50,
      hissAmp: 0.01,
      seed: 3,
    });
    const cleaned = applyNotchCascade(signal, sr, 50, 6, 28);
    const lead = Math.floor(0.65 * sr);
    const noiseBefore = signal.subarray(0, lead);
    const noiseAfter = cleaned.subarray(0, lead);
    const before = bandEnergy(noiseBefore, sr, 50, 5) + bandEnergy(noiseBefore, sr, 100, 5) + bandEnergy(noiseBefore, sr, 200, 5);
    const after = bandEnergy(noiseAfter, sr, 50, 5) + bandEnergy(noiseAfter, sr, 100, 5) + bandEnergy(noiseAfter, sr, 200, 5);
    assert.ok(dbRatio(after, before) < -12, `harmonic family drop ${dbRatio(after, before)} dB`);
  });

  it("spectral subtraction lowers broadband hiss learned from a noise-only region", () => {
    const sr = 48000;
    const duration = 2.0;
    const n = Math.floor(sr * duration);
    const lead = Math.floor(0.5 * sr);
    const rand = mulberry32(11);
    const noisy = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const hiss = 0.08 * (rand() * 2 - 1);
      const tone = i >= lead ? 0.35 * Math.sin((2 * Math.PI * 330 * i) / sr) : 0;
      noisy[i] = tone + hiss;
    }
    const profile = learnNoiseProfile(noisy, 0, lead, 2048, 512);
    const cleaned = spectralSubtract(noisy, profile, { fftSize: 2048, hop: 512, alpha: 1.8, beta: 0.02 });
    const noiseSlice = noisy.subarray(0, lead);
    const cleanSlice = cleaned.subarray(0, lead);
    const before = highBandEnergy(noiseSlice, sr, 2000);
    const after = highBandEnergy(cleanSlice, sr, 2000);
    assert.ok(dbRatio(after, before) < -6, `hiss drop ${dbRatio(after, before)} dB`);
    let peak = 0;
    for (const v of cleaned) peak = Math.max(peak, Math.abs(v));
    assert.ok(peak < 1.2, `spectral subtraction peak exploded: ${peak}`);
  });

  it("pipeline trims, notches and normalizes with measurable length change", () => {
    const sr = 48000;
    const signal = synthTwoTone({ sampleRate: sr, duration: 1.0, fA: 60, fB: 880 });
    const trimmed = trimChannels([signal], 1000, 1000 + 8000);
    assert.equal(trimmed[0].length, 8000);
    for (let i = 0; i < 8000; i++) {
      assert.equal(trimmed[0][i], signal[1000 + i]);
    }

    const { channels, log } = applyPipelineSync(
      [signal],
      sr,
      {
        notchEnabled: true,
        notchHz: 60,
        notchHarmonics: 4,
        notchQ: 26,
        spectralEnabled: false,
        hpEnabled: false,
        lpEnabled: false,
        normalizeEnabled: true,
        normalizeDb: -1,
      },
      null
    );
    assert.ok(log.some((s) => s.includes("陷波")));
    let peak = 0;
    for (const v of channels[0]) peak = Math.max(peak, Math.abs(v));
    const target = Math.pow(10, -1 / 20);
    assert.ok(Math.abs(peak - target) < 0.02);
  });
});

describe("audio trimming", () => {
  it("returns the selected sample span", () => {
    const src = Float32Array.from({ length: 100 }, (_, i) => i / 100);
    const [cut] = trimChannels([src], 10, 25);
    assert.equal(cut.length, 15);
    assert.equal(cut[0], src[10]);
    assert.equal(cut[14], src[24]);
  });

  it("clamps out-of-range bounds", () => {
    const src = new Float32Array(16).fill(0.2);
    const [cut] = trimChannels([src], -8, 99);
    assert.equal(cut.length, 16);
  });
});

describe("white noise fixture sanity", () => {
  it("has near-zero mean", () => {
    const noise = synthWhiteNoise({ duration: 0.4, seed: 5, amp: 0.3 });
    let mean = 0;
    for (const v of noise) mean += v;
    mean /= noise.length;
    assert.ok(Math.abs(mean) < 0.03);
  });
});
