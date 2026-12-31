import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { canRedo, canUndo, createHistory, pushHistory, redo, undo } from '../js/history.js';

describe('undo/redo', () => {
  it('walks backward and forward through placement snapshots', () => {
    const history = createHistory([]);
    pushHistory(history, [{ type: 'belt', x: 1, y: 1, dir: 'E' }]);
    pushHistory(history, [
      { type: 'belt', x: 1, y: 1, dir: 'E' },
      { type: 'belt', x: 2, y: 1, dir: 'E' },
    ]);
    assert.equal(history.present.length, 2);
    assert.equal(canUndo(history), true);

    undo(history);
    assert.equal(history.present.length, 1);
    undo(history);
    assert.equal(history.present.length, 0);
    assert.equal(canUndo(history), false);
    assert.equal(canRedo(history), true);

    redo(history);
    assert.equal(history.present.length, 1);
    redo(history);
    assert.equal(history.present.length, 2);
    assert.equal(canRedo(history), false);
  });

  it('clears the redo stack after a new edit', () => {
    const history = createHistory([]);
    pushHistory(history, [{ type: 'belt', x: 0, y: 0, dir: 'N' }]);
    undo(history);
    pushHistory(history, [{ type: 'wall', x: 2, y: 2 }]);
    assert.equal(canRedo(history), false);
    assert.equal(history.present[0].type, 'wall');
  });
});
