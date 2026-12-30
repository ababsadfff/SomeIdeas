import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadPlay, listPlays, validatePlay } from '../js/plays.mjs';
import { interpolateScene } from '../js/interpolate.mjs';
import { forwardKinematics } from '../js/kinematics.mjs';

describe('built-in short plays', () => {
  it('lists two original plays with Chinese titles', () => {
    const plays = listPlays();
    assert.equal(plays.length, 2);
    assert.deepEqual(plays.map((p) => p.title).sort(), ['月夜借灯', '竹林论剑'].sort());
  });

  it('validates 《月夜借灯》 as a complete multi-keyframe story', () => {
    const play = loadPlay('moonLantern');
    const result = validatePlay(play);
    assert.equal(result.ok, true, result.errors.join('; '));
    assert.ok(play.keyframes.length >= 6);
    assert.ok(play.puppets.some((p) => p.type === 'scholar'));
    assert.ok(play.puppets.some((p) => p.type === 'fairy'));
    assert.ok(play.keyframes.every((k) => /[\u4e00-\u9fff]/.test(k.subtitle)));
    const mid = interpolateScene(play, play.duration / 2);
    assert.ok(mid.subtitle.length > 0);
    const fk = forwardKinematics(mid.puppets[0]);
    assert.ok(Number.isFinite(fk.head.x));
  });

  it('validates 《竹林论剑》 as a complete multi-keyframe story', () => {
    const play = loadPlay('bambooSword');
    const result = validatePlay(play);
    assert.equal(result.ok, true, result.errors.join('; '));
    assert.ok(play.keyframes.length >= 6);
    assert.ok(play.puppets.some((p) => p.type === 'hero'));
    assert.ok(play.puppets.some((p) => p.type === 'fox'));
    assert.equal(play.backdrop, 'bambooMoon');
    const end = interpolateScene(play, play.duration);
    assert.match(end.subtitle, /竹林论剑/);
  });
});
