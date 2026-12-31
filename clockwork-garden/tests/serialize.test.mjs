import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { exportSave, importSave, validateSave } from '../js/serialize.js';
import { applySolution, getLevel } from '../js/levels.js';

describe('validated JSON serialization', () => {
  it('round-trips a level solution', () => {
    const level = getLevel('lv1');
    const world = applySolution(level);
    const text = exportSave({ mode: 'level', levelId: level.id, world });
    const loaded = importSave(text);
    assert.equal(loaded.ok, true);
    assert.equal(loaded.data.levelId, 'lv1');
    assert.equal(loaded.data.world.parts.length, world.parts.length);
  });

  it('rejects malformed JSON and illegal parts', () => {
    assert.equal(importSave('{').ok, false);
    assert.equal(importSave('').ok, false);
    const bad = validateSave({
      version: 1,
      mode: 'sandbox',
      world: { nextId: 2, parts: [{ id: 1, type: 'gear', x: 10, y: 10, teeth: 7 }] },
    });
    assert.equal(bad.ok, false);
    const belt = validateSave({
      version: 1,
      mode: 'sandbox',
      world: {
        nextId: 3,
        parts: [
          { id: 1, type: 'pulley', x: 40, y: 40, radius: 40 },
          { id: 2, type: 'belt', a: 1, b: 9, crossed: false },
        ],
      },
    });
    assert.equal(belt.ok, false);
  });

  it('rejects unsupported versions', () => {
    const res = validateSave({ version: 99, mode: 'sandbox', world: { nextId: 1, parts: [] } });
    assert.equal(res.ok, false);
  });
});
