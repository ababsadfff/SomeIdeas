import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parsePitch,
  parseScale,
  quantizeMidi,
  quantizeNoteName,
  isInScale,
  midiToName,
} from '../js/scales.js';

describe('scale parsing and quantization', () => {
  it('parses named scales including Chinese aliases', () => {
    assert.equal(parseScale('C major').mode, 'major');
    assert.equal(parseScale('A minor').root, 'A');
    assert.equal(parseScale('C pentatonic').mode, 'pentatonic');
    assert.equal(parseScale('D dorian').mode, 'dorian');
    assert.equal(parseScale('C 大调').mode, 'major');
    assert.equal(parseScale('A 小调').rootPc, 9);
  });

  it('parses note names to MIDI', () => {
    assert.equal(parsePitch('C4').midi, 60);
    assert.equal(parsePitch('A4').midi, 69);
    assert.equal(parsePitch('C#4').midi, 61);
    assert.equal(parsePitch('Db4').midi, 61);
  });

  it('quantizes chromatic notes onto C major', () => {
    assert.equal(isInScale(60, 'C major'), true);
    assert.equal(isInScale(61, 'C major'), false);
    assert.equal(quantizeMidi(61, 'C major'), 60);
    assert.equal(quantizeNoteName('C#4', 'C major'), 'C4');
    assert.equal(quantizeNoteName('F#4', 'C major'), 'F4');
  });

  it('quantizes onto A minor, pentatonic and dorian', () => {
    assert.equal(isInScale(parsePitch('C4').midi, 'A minor'), true);
    assert.equal(quantizeNoteName('C#4', 'A minor'), 'C4');
    assert.equal(isInScale(parsePitch('F4').midi, 'C pentatonic'), false);
    assert.equal(quantizeMidi(parsePitch('F4').midi, 'C pentatonic'), parsePitch('E4').midi);
    assert.equal(isInScale(parsePitch('B4').midi, 'D dorian'), true);
    assert.equal(midiToName(62), 'D4');
  });
});
