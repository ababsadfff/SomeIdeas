import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { detectHum } from "../js/dsp/hum.js";
import { synthSine, synthVoiceHumHiss, synthTwoTone } from "../js/dsp/synth.js";

describe("50/60 Hz hum detection", () => {
  it("detects 50 Hz mains in the voice+hum example", () => {
    const sr = 48000;
    const signal = synthVoiceHumHiss({ sampleRate: sr, mainsHz: 50, duration: 3.2, seed: 1 });
    const result = detectHum(signal, sr);
    assert.equal(result.detected, true);
    assert.equal(result.mainsHz, 50);
    assert.ok(result.hits[50] >= 2);
    assert.ok(result.scores[50] > result.scores[60]);
  });

  it("detects 60 Hz mains in the voice+hum example", () => {
    const sr = 48000;
    const signal = synthVoiceHumHiss({ sampleRate: sr, mainsHz: 60, duration: 3.2, seed: 2 });
    const result = detectHum(signal, sr);
    assert.equal(result.detected, true);
    assert.equal(result.mainsHz, 60);
    assert.ok(result.scores[60] > result.scores[50]);
  });

  it("detects 50 Hz on a two-tone fixture", () => {
    const sr = 44100;
    const signal = synthTwoTone({ sampleRate: sr, duration: 1.5, fA: 50, fB: 1000, ampA: 0.3, ampB: 0.3 });
    const result = detectHum(signal, sr);
    assert.equal(result.mainsHz, 50);
  });

  it("does not claim hum on a clean 440 Hz tone", () => {
    const sr = 48000;
    const signal = synthSine({ sampleRate: sr, duration: 1.5, freq: 440, amp: 0.6 });
    const result = detectHum(signal, sr);
    assert.equal(result.detected, false);
  });
});
