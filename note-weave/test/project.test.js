import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  serializeProject,
  parseProjectJson,
  projectFromNotation,
  applyScaleLock,
  createEmptyProject,
} from '../js/project.js';
import { PRESETS } from '../js/presets.js';

describe('JSON save and load', () => {
  it('round-trips a preset project through JSON', () => {
    const loaded = projectFromNotation(PRESETS[0].notation);
    assert.equal(loaded.ok, true);
    loaded.project.tracks[0].mute = true;
    loaded.project.master.delay = 0.4;
    const json = serializeProject(loaded.project);
    const parsed = parseProjectJson(json);
    assert.equal(parsed.ok, true, parsed.error);
    assert.equal(parsed.project.title, loaded.project.title);
    assert.equal(parsed.project.bpm, loaded.project.bpm);
    assert.equal(parsed.project.tracks[0].mute, true);
    assert.equal(parsed.project.master.delay, 0.4);
    assert.deepEqual(parsed.project.tracks[3].steps, loaded.project.tracks[3].steps);
  });

  it('rejects invalid JSON and incomplete objects', () => {
    const bad = parseProjectJson('{');
    assert.equal(bad.ok, false);
    const empty = parseProjectJson('{"title":"x"}');
    assert.equal(empty.ok, false);
  });

  it('does not copy mute or solo when previous is omitted', () => {
    const first = projectFromNotation(PRESETS[0].notation);
    first.project.tracks[0].mute = true;
    const fresh = projectFromNotation(PRESETS[1].notation);
    assert.equal(fresh.ok, true);
    assert.equal(fresh.project.tracks[0].mute, false);
    const kept = projectFromNotation(PRESETS[0].notation, first.project);
    assert.equal(kept.project.tracks[0].mute, true);
  });

  it('applies scale lock to synth notes', () => {
    const project = createEmptyProject();
    project.scale = 'C major';
    project.scaleLock = true;
    project.tracks.find((t) => t.id === 'lead').steps[0] = { type: 'notes', notes: ['C#4'] };
    const locked = applyScaleLock(project);
    assert.deepEqual(locked.tracks.find((t) => t.id === 'lead').steps[0].notes, ['C4']);
  });
});
