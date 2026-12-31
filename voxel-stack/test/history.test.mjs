import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canRedo,
  canUndo,
  createHistory,
  createVolume,
  getVoxel,
  paintPixel,
  pushHistory,
  redo,
  undo,
  volumesEqual,
} from "../src/core/index.js";

describe("undo and redo", () => {
  it("restores the previous volume after undo", () => {
    const history = createHistory();
    let volume = createVolume(8, 8, 2);
    let layer = 0;
    pushHistory(history, volume, layer);
    volume = { ...volume, data: new Uint8Array(volume.data) };
    paintPixel(volume, 0, 2, 2, 6);
    assert.equal(getVoxel(volume, 2, 2, 0), 6);
    const undone = undo(history, volume, layer);
    assert.equal(undone.changed, true);
    assert.equal(getVoxel(undone.volume, 2, 2, 0), 0);
    assert.equal(canRedo(history), true);
  });

  it("reapplies an undone edit", () => {
    const history = createHistory();
    let volume = createVolume(8, 8, 2);
    const original = createVolume(8, 8, 2);
    pushHistory(history, volume, 0);
    volume = { width: 8, depth: 8, height: 2, data: new Uint8Array(volume.data) };
    paintPixel(volume, 1, 3, 3, 4);
    const undone = undo(history, volume, 1);
    const redone = redo(history, undone.volume, undone.layer);
    assert.equal(redone.changed, true);
    assert.equal(getVoxel(redone.volume, 3, 3, 1), 4);
    assert.equal(redone.layer, 1);
    assert.equal(volumesEqual(original, undone.volume), true);
  });

  it("clears the redo stack after a new edit", () => {
    const history = createHistory();
    let volume = createVolume(4, 4, 1);
    pushHistory(history, volume, 0);
    volume = { width: 4, depth: 4, height: 1, data: new Uint8Array(volume.data) };
    paintPixel(volume, 0, 0, 0, 2);
    const undone = undo(history, volume, 0);
    assert.equal(canRedo(history), true);
    pushHistory(history, undone.volume, 0);
    assert.equal(canRedo(history), false);
    assert.equal(canUndo(history), true);
  });

  it("does nothing when history is empty", () => {
    const history = createHistory();
    const volume = createVolume(4, 4, 1);
    const result = undo(history, volume, 0);
    assert.equal(result.changed, false);
    assert.equal(redo(history, volume, 0).changed, false);
  });
});
