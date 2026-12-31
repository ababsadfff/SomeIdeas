import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { applyBrush, generateMap } from '../js/generate.mjs';
import { HistoryStack } from '../js/history.mjs';
import { serializeMap } from '../js/serialize.mjs';

describe('撤销与重做', () => {
  it('抬陆后可撤销并重做', () => {
    const history = new HistoryStack();
    let map = generateMap({ seed: '史册', archetype: 'continent', width: 40, height: 30 });
    const original = JSON.stringify(serializeMap(map));

    history.push(map);
    applyBrush(map, 'raise', 20, 15, 4, 1);
    const raised = JSON.stringify(serializeMap(map));
    assert.notEqual(raised, original);

    map = history.undo(map);
    assert.equal(JSON.stringify(serializeMap(map)), original);
    assert.equal(history.canRedo(), true);

    map = history.redo(map);
    assert.equal(JSON.stringify(serializeMap(map)), raised);
  });

  it('新的编辑会清空重做栈', () => {
    const history = new HistoryStack();
    let map = generateMap({ seed: '史册-2', width: 32, height: 24 });
    history.push(map);
    applyBrush(map, 'lower', 10, 10, 3, 1);
    map = history.undo(map);
    history.push(map);
    applyBrush(map, 'forest', 12, 12, 3, 1);
    assert.equal(history.canRedo(), false);
  });
});
