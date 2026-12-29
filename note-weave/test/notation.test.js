import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseNotation, serializeNotation, parseStepToken } from '../js/notation.js';
import { PRESETS } from '../js/presets.js';
import { notationFromProject, projectFromNotation } from '../js/project.js';

const SAMPLE = `# demo
title: 测试曲
bpm: 96
scale: C major
swing: 0.1
steps: 8

kick | 底鼓 | drum | kick
x . . .  x . X .

snare | 军鼓 | drum | snare
. . . .  x . . .

lead | 主音 | synth | lead | square
C4 . E4 .  G4 . E4+G4 .
`;

describe('notation parse and serialize', () => {
  it('parses headers, drum hits, rests, notes and chords', () => {
    const parsed = parseNotation(SAMPLE);
    assert.equal(parsed.ok, true, parsed.errors.map((e) => e.message).join('\n'));
    assert.equal(parsed.meta.title, '测试曲');
    assert.equal(parsed.meta.bpm, 96);
    assert.equal(parsed.meta.scale, 'C major');
    assert.equal(parsed.meta.swing, 0.1);
    assert.equal(parsed.meta.steps, 8);
    assert.equal(parsed.tracks.length, 3);
    assert.equal(parsed.tracks[0].steps[0].type, 'hit');
    assert.equal(parsed.tracks[0].steps[6].accent, true);
    assert.equal(parsed.tracks[1].steps[4].type, 'hit');
    assert.deepEqual(parsed.tracks[2].steps[0].notes, ['C4']);
    assert.deepEqual(parsed.tracks[2].steps[6].notes, ['E4', 'G4']);
  });

  it('round-trips parse → serialize → parse', () => {
    const first = parseNotation(SAMPLE);
    assert.equal(first.ok, true);
    const text = serializeNotation(first);
    const second = parseNotation(text);
    assert.equal(second.ok, true, second.errors.map((e) => e.message).join('\n'));
    assert.equal(second.meta.bpm, first.meta.bpm);
    assert.equal(second.meta.scale, first.meta.scale);
    assert.equal(second.meta.swing, first.meta.swing);
    assert.equal(second.tracks.length, first.tracks.length);
    for (let t = 0; t < first.tracks.length; t += 1) {
      assert.equal(second.tracks[t].id, first.tracks[t].id);
      assert.deepEqual(second.tracks[t].steps, first.tracks[t].steps);
    }
  });

  it('round-trips every built-in preset', () => {
    for (const preset of PRESETS) {
      const parsed = parseNotation(preset.notation);
      assert.equal(parsed.ok, true, `${preset.id}: ${parsed.errors.map((e) => e.message).join('; ')}`);
      const again = parseNotation(serializeNotation(parsed));
      assert.equal(again.ok, true, preset.id);
      assert.equal(again.tracks.length, parsed.tracks.length);
      const bridged = projectFromNotation(preset.notation);
      assert.equal(bridged.ok, true);
      const text = notationFromProject(bridged.project);
      const back = projectFromNotation(text);
      assert.equal(back.ok, true);
      assert.equal(back.project.bpm, bridged.project.bpm);
    }
  });

  it('accepts rest aliases and accent hits', () => {
    assert.deepEqual(parseStepToken('.', 'drum'), { type: 'rest' });
    assert.deepEqual(parseStepToken('-', 'drum'), { type: 'rest' });
    assert.deepEqual(parseStepToken('x', 'drum'), { type: 'hit', accent: false });
    assert.deepEqual(parseStepToken('X', 'drum'), { type: 'hit', accent: true });
    assert.deepEqual(parseStepToken('C#4', 'synth').notes, ['C#4']);
    assert.deepEqual(parseStepToken('Bb3', 'synth').notes, ['Bb3']);
  });
});

describe('malformed notation', () => {
  it('reports errors without throwing', () => {
    const bad = `bpm: 999
scale: H weird
steps: 16

kick | 底鼓 | drum | kick
x . nope .  x . . .  x . . .  x . . .
`;
    let parsed;
    assert.doesNotThrow(() => {
      parsed = parseNotation(bad);
    });
    assert.equal(parsed.ok, false);
    assert.ok(parsed.errors.length >= 2);
    assert.ok(parsed.errors.some((e) => e.message.includes('BPM') || e.message.includes('速度')));
    assert.ok(parsed.errors.some((e) => /音阶|nope|无法识别/.test(e.message)));
  });

  it('reports missing step rows and wrong step counts', () => {
    const missing = `bpm: 100
scale: C major
steps: 8

kick | 底鼓 | drum | kick
`;
    const a = parseNotation(missing);
    assert.equal(a.ok, false);
    assert.ok(a.errors.some((e) => e.message.includes('缺少步进')));

    const short = `bpm: 100
scale: C major
steps: 8

hat | 踩镲 | drum | hat
x x x
`;
    const b = parseNotation(short);
    assert.equal(b.ok, false);
    assert.ok(b.errors.some((e) => e.message.includes('步进数量')));
  });

  it('rejects unknown melodic tokens and empty documents', () => {
    const empty = parseNotation('');
    assert.equal(empty.ok, false);
    const weird = parseNotation(`bpm: 100
scale: A minor
steps: 8
lead | 主音 | synth | lead | sawtooth
C4 . ?? .  G4 . . .
`);
    assert.equal(weird.ok, false);
    assert.ok(weird.errors.some((e) => e.message.includes('??')));
  });
});
