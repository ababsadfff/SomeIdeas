import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  bresenhamLine,
  createVolume,
  erasePixel,
  eyedrop,
  floodFill,
  getVoxel,
  mirroredPoints,
  paintPixel,
  paintStroke,
  setVoxel,
} from "../src/core/index.js";

describe("slice drawing, fill and mirroring", () => {
  it("paints a single pixel on the current slice", () => {
    const volume = createVolume(8, 8, 4);
    const changed = paintPixel(volume, 1, 2, 3, 5);
    assert.equal(changed, 1);
    assert.equal(getVoxel(volume, 2, 3, 1), 5);
    assert.equal(getVoxel(volume, 2, 3, 0), 0);
  });

  it("mirrors paint across X and Y", () => {
    const volume = createVolume(8, 8, 2);
    paintPixel(volume, 0, 1, 2, 7, { mirrorX: true, mirrorY: true });
    assert.equal(getVoxel(volume, 1, 2, 0), 7);
    assert.equal(getVoxel(volume, 6, 2, 0), 7);
    assert.equal(getVoxel(volume, 1, 5, 0), 7);
    assert.equal(getVoxel(volume, 6, 5, 0), 7);
  });

  it("deduplicates mirrored points on the axis", () => {
    const volume = createVolume(8, 8, 1);
    const points = mirroredPoints(volume, 0, 0, { mirrorX: true });
    assert.equal(points.length, 2);
    const center = createVolume(7, 7, 1);
    const mid = mirroredPoints(center, 3, 3, { mirrorX: true, mirrorY: true });
    assert.equal(mid.length, 1);
  });

  it("erases mirrored pixels", () => {
    const volume = createVolume(8, 8, 1);
    paintPixel(volume, 0, 1, 1, 4, { mirrorX: true });
    erasePixel(volume, 0, 1, 1, { mirrorX: true });
    assert.equal(getVoxel(volume, 1, 1, 0), 0);
    assert.equal(getVoxel(volume, 6, 1, 0), 0);
  });

  it("flood fills a bounded region without leaking", () => {
    const volume = createVolume(8, 8, 1);
    for (let i = 1; i <= 5; i += 1) {
      setVoxel(volume, i, 1, 0, 3);
      setVoxel(volume, i, 5, 0, 3);
      setVoxel(volume, 1, i, 0, 3);
      setVoxel(volume, 5, i, 0, 3);
    }
    const changed = floodFill(volume, 0, 3, 3, 9);
    assert.ok(changed >= 9);
    assert.equal(getVoxel(volume, 3, 3, 0), 9);
    assert.equal(getVoxel(volume, 0, 0, 0), 0);
    assert.equal(getVoxel(volume, 1, 1, 0), 3);
  });

  it("applies mirroring after flood fill", () => {
    const volume = createVolume(8, 8, 1);
    floodFill(volume, 0, 0, 0, 2, { mirrorX: true });
    assert.equal(getVoxel(volume, 0, 0, 0), 2);
    assert.equal(getVoxel(volume, 7, 0, 0), 2);
    assert.equal(getVoxel(volume, 3, 3, 0), 2);
  });

  it("eyedropper reads the current slice color", () => {
    const volume = createVolume(8, 8, 2);
    setVoxel(volume, 4, 4, 1, 11);
    assert.equal(eyedrop(volume, 1, 4, 4), 11);
    assert.equal(eyedrop(volume, 0, 4, 4), 0);
  });

  it("paints a continuous Bresenham stroke", () => {
    const volume = createVolume(8, 8, 1);
    const line = bresenhamLine(0, 0, 3, 2);
    assert.equal(line[0].x, 0);
    assert.equal(line.at(-1).x, 3);
    paintStroke(volume, 0, 0, 0, 3, 2, 6);
    for (const p of line) {
      assert.equal(getVoxel(volume, p.x, p.y, 0), 6);
    }
  });
});
