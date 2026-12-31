import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addLayer,
  clearLayer,
  createVolume,
  deleteLayer,
  duplicateLayer,
  extractLayer,
  flipLayer,
  getVoxel,
  setVoxel,
  shiftLayer,
} from "../src/core/index.js";

describe("layer operations", () => {
  it("adds an empty layer above the insertion index", () => {
    const volume = createVolume(4, 4, 2);
    setVoxel(volume, 1, 1, 0, 3);
    setVoxel(volume, 2, 2, 1, 4);
    const result = addLayer(volume, 1);
    assert.equal(result.changed, true);
    assert.equal(result.volume.height, 3);
    assert.equal(getVoxel(result.volume, 1, 1, 0), 3);
    assert.equal(getVoxel(result.volume, 0, 0, 1), 0);
    assert.equal(getVoxel(result.volume, 2, 2, 2), 4);
    assert.equal(result.layer, 1);
  });

  it("duplicates the current layer", () => {
    const volume = createVolume(4, 4, 2);
    setVoxel(volume, 0, 0, 1, 8);
    const result = duplicateLayer(volume, 1);
    assert.equal(result.volume.height, 3);
    assert.equal(getVoxel(result.volume, 0, 0, 1), 8);
    assert.equal(getVoxel(result.volume, 0, 0, 2), 8);
    assert.equal(result.layer, 2);
  });

  it("deletes a layer and keeps at least one", () => {
    const volume = createVolume(4, 4, 3);
    setVoxel(volume, 1, 1, 2, 5);
    const removed = deleteLayer(volume, 1);
    assert.equal(removed.volume.height, 2);
    assert.equal(getVoxel(removed.volume, 1, 1, 1), 5);
    const single = createVolume(4, 4, 1);
    const blocked = deleteLayer(single, 0);
    assert.equal(blocked.changed, false);
    assert.equal(blocked.volume.height, 1);
  });

  it("shifts a layer up by swapping with its neighbor", () => {
    const volume = createVolume(4, 4, 3);
    setVoxel(volume, 0, 0, 0, 1);
    setVoxel(volume, 0, 0, 1, 2);
    const result = shiftLayer(volume, 0, 1);
    assert.equal(result.layer, 1);
    assert.equal(getVoxel(result.volume, 0, 0, 0), 2);
    assert.equal(getVoxel(result.volume, 0, 0, 1), 1);
  });

  it("flips a layer horizontally and vertically", () => {
    const volume = createVolume(4, 4, 1);
    setVoxel(volume, 0, 1, 0, 9);
    const flippedX = flipLayer(volume, 0, "x");
    assert.equal(getVoxel(flippedX.volume, 3, 1, 0), 9);
    assert.equal(getVoxel(flippedX.volume, 0, 1, 0), 0);
    const flippedY = flipLayer(volume, 0, "y");
    assert.equal(getVoxel(flippedY.volume, 0, 2, 0), 9);
  });

  it("clears only the selected layer", () => {
    const volume = createVolume(4, 4, 2);
    setVoxel(volume, 1, 1, 0, 4);
    setVoxel(volume, 1, 1, 1, 5);
    const result = clearLayer(volume, 0);
    assert.equal(getVoxel(result.volume, 1, 1, 0), 0);
    assert.equal(getVoxel(result.volume, 1, 1, 1), 5);
  });

  it("extracts a slice buffer matching width times depth", () => {
    const volume = createVolume(4, 4, 2);
    setVoxel(volume, 2, 3, 1, 7);
    const slice = extractLayer(volume, 1);
    assert.equal(slice.length, 16);
    assert.equal(slice[3 * 4 + 2], 7);
  });
});
