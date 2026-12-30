import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createHistory,
  pushHistory,
  undo,
  redo,
  canUndo,
  canRedo,
} from '../js/history.mjs';

describe('undo/redo stack', () => {
  it('restores the previous snapshot and supports redo', () => {
    const history = createHistory();
    const a = { title: '一', n: 1 };
    const b = { title: '二', n: 2 };
    const c = { title: '三', n: 3 };
    pushHistory(history, a);
    pushHistory(history, b);
    assert.equal(canUndo(history), true);
    const afterUndo = undo(history, c);
    assert.deepEqual(afterUndo, b);
    assert.equal(canRedo(history), true);
    const afterRedo = redo(history, afterUndo);
    assert.deepEqual(afterRedo, c);
  });

  it('clears the redo branch after a new edit', () => {
    const history = createHistory();
    pushHistory(history, { n: 1 });
    const current = undo(history, { n: 2 });
    assert.equal(current.n, 1);
    pushHistory(history, current);
    assert.equal(canRedo(history), false);
  });

  it('does not mutate stored snapshots when the live state changes', () => {
    const history = createHistory();
    const live = { puppets: [{ x: 1 }] };
    pushHistory(history, live);
    live.puppets[0].x = 99;
    const restored = undo(history, live);
    assert.equal(restored.puppets[0].x, 1);
  });

  it('respects the history limit', () => {
    const history = createHistory(2);
    pushHistory(history, { n: 1 });
    pushHistory(history, { n: 2 });
    pushHistory(history, { n: 3 });
    assert.equal(history.past.length, 2);
    assert.equal(history.past[0].n, 2);
  });
});
