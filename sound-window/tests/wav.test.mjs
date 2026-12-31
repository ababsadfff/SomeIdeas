import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { decodeWav, encodeWavPcm16 } from "../js/dsp/wav.js";
import { synthSine } from "../js/dsp/synth.js";

describe("WAV encode/decode", () => {
  it("round-trips 16-bit mono PCM", () => {
    const sampleRate = 44100;
    const src = synthSine({ sampleRate, duration: 0.25, freq: 440, amp: 0.7 });
    const encoded = encodeWavPcm16([src], sampleRate);
    const decoded = decodeWav(encoded);
    assert.equal(decoded.sampleRate, sampleRate);
    assert.equal(decoded.channels.length, 1);
    assert.equal(decoded.channels[0].length, src.length);
    assert.equal(decoded.bitDepth, 16);
    let maxErr = 0;
    for (let i = 0; i < src.length; i++) {
      maxErr = Math.max(maxErr, Math.abs(src[i] - decoded.channels[0][i]));
    }
    assert.ok(maxErr < 2 / 32767, `quantization error too large: ${maxErr}`);
  });

  it("round-trips stereo frames in interleaved order", () => {
    const left = Float32Array.from([0, 0.5, -0.5, 0.25]);
    const right = Float32Array.from([0.1, -0.2, 0.3, -0.4]);
    const decoded = decodeWav(encodeWavPcm16([left, right], 48000));
    assert.equal(decoded.channels.length, 2);
    for (let i = 0; i < left.length; i++) {
      assert.ok(Math.abs(decoded.channels[0][i] - left[i]) < 2 / 32767);
      assert.ok(Math.abs(decoded.channels[1][i] - right[i]) < 2 / 32767);
    }
  });

  it("rejects non-WAV payloads", () => {
    const junk = new TextEncoder().encode("not a wav file!!!!").buffer;
    assert.throws(() => decodeWav(junk), /WAV|RIFF/);
  });
});
