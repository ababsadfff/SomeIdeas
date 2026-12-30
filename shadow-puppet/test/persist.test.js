import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { serializeProject, deserializeProject, saveToSlot, loadFromSlot } from '../js/persist.mjs';
import { loadPlay } from '../js/plays.mjs';
import { createEmptyProject } from '../js/project.mjs';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
  };
}

describe('JSON save/load round-trip', () => {
  it('round-trips an empty project through JSON', () => {
    const project = createEmptyProject();
    const restored = deserializeProject(serializeProject(project));
    assert.equal(restored.title, project.title);
    assert.equal(restored.puppets.length, project.puppets.length);
    assert.equal(restored.keyframes.length, project.keyframes.length);
    assert.deepEqual(restored.puppets[0].joints, project.puppets[0].joints);
    assert.equal(restored.lighting.preset, project.lighting.preset);
  });

  it('round-trips a built-in play without losing subtitles or poses', () => {
    const play = loadPlay('moonLantern');
    const restored = deserializeProject(serializeProject(play));
    assert.equal(restored.title, '月夜借灯');
    assert.equal(restored.keyframes.length, play.keyframes.length);
    assert.equal(restored.keyframes[3].subtitle, play.keyframes[3].subtitle);
    assert.equal(restored.keyframes[3].puppets.scholar.x, play.keyframes[3].puppets.scholar.x);
    assert.equal(restored.puppets[1].type, 'fairy');
  });

  it('saves and loads a localStorage slot', () => {
    const storage = memoryStorage();
    const play = loadPlay('bambooSword');
    saveToSlot(2, play, storage);
    const restored = loadFromSlot(2, storage);
    assert.equal(restored.title, '竹林论剑');
    assert.equal(restored.keyframes[0].subtitle, play.keyframes[0].subtitle);
    assert.equal(loadFromSlot(1, storage), null);
  });

  it('rejects invalid JSON payloads', () => {
    assert.throws(() => deserializeProject({ title: '坏档' }), /缺少/);
  });
});
