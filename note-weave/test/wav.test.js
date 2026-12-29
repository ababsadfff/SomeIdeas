import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { encodeWav, decodeWavHeader, isValidPcmWav, renderProjectToWav, renderProjectToPcm } from '../js/wav.js';
import { projectFromNotation } from '../js/project.js';
import { PRESETS } from '../js/presets.js';

describe('WAV header and PCM encoding', () => {
  it('writes a valid 16-bit PCM RIFF/WAVE header', () => {
    const left = new Float32Array(100);
    const right = new Float32Array(100);
    left[0] = 0.5;
    right[0] = -0.5;
    const bytes = encodeWav([left, right], 44100);
    assert.equal(isValidPcmWav(bytes), true);
    const header = decodeWavHeader(bytes);
    assert.equal(header.riff, 'RIFF');
    assert.equal(header.wave, 'WAVE');
    assert.equal(header.audioFormat, 1);
    assert.equal(header.channels, 2);
    assert.equal(header.sampleRate, 44100);
    assert.equal(header.bitsPerSample, 16);
    assert.equal(header.dataSize, 100 * 2 * 2);
    assert.equal(bytes.byteLength, 44 + header.dataSize);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    assert.equal(view.getInt16(44, true) > 0, true);
    assert.equal(view.getInt16(46, true) < 0, true);
  });

  it('renders a preset to non-silent PCM and a valid WAV', () => {
    const loaded = projectFromNotation(PRESETS[1].notation);
    assert.equal(loaded.ok, true);
    const pcm = renderProjectToPcm(loaded.project, { sampleRate: 22050, bars: 1 });
    let energy = 0;
    for (let i = 0; i < pcm.left.length; i += 1) {
      energy += Math.abs(pcm.left[i]) + Math.abs(pcm.right[i]);
    }
    assert.ok(energy > 1, 'rendered audio should not be silent');
    const wav = renderProjectToWav(loaded.project, { sampleRate: 22050, bars: 1 });
    assert.equal(isValidPcmWav(wav), true);
    const header = decodeWavHeader(wav);
    assert.equal(header.sampleRate, 22050);
    assert.equal(header.bitsPerSample, 16);
  });
});
