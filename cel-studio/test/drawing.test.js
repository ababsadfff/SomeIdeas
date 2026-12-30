import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PixelBuffer } from "../src/engine/buffer.js";
import { parseHex } from "../src/engine/color.js";
import { stampBrush, drawPencilStroke } from "../src/engine/raster.js";
import { floodFill, eyedrop } from "../src/engine/fill.js";
import { mirrorPoints } from "../src/engine/mirror.js";

const RED = parseHex("#ff0000");
const BLUE = parseHex("#0000ff");

describe("pixel drawing", () => {
  it("stamps a 1px pencil dot", () => {
    const buf = new PixelBuffer(8, 8);
    stampBrush(buf, 3, 4, RED);
    assert.deepEqual(buf.getPixel(3, 4), RED);
    assert.equal(buf.getPixel(2, 4)[3], 0);
  });

  it("draws a continuous pencil stroke", () => {
    const buf = new PixelBuffer(8, 8);
    drawPencilStroke(
      buf,
      [
        { x: 1, y: 1 },
        { x: 4, y: 1 },
        { x: 4, y: 3 },
      ],
      BLUE,
    );
    assert.deepEqual(buf.getPixel(1, 1), BLUE);
    assert.deepEqual(buf.getPixel(2, 1), BLUE);
    assert.deepEqual(buf.getPixel(4, 1), BLUE);
    assert.deepEqual(buf.getPixel(4, 2), BLUE);
    assert.deepEqual(buf.getPixel(4, 3), BLUE);
  });

  it("eraser clears pixels", () => {
    const buf = new PixelBuffer(4, 4);
    buf.fill(RED);
    stampBrush(buf, 1, 1, RED, { erase: true, size: 1 });
    assert.equal(buf.getPixel(1, 1)[3], 0);
    assert.deepEqual(buf.getPixel(0, 0), RED);
  });

  it("respects brush size", () => {
    const buf = new PixelBuffer(8, 8);
    stampBrush(buf, 4, 4, RED, { size: 3 });
    assert.equal(buf.countOpaque(), 9);
  });
});

describe("flood fill and eyedropper", () => {
  it("fills a bounded region without leaking", () => {
    const buf = new PixelBuffer(6, 6);
    for (let i = 1; i <= 4; i++) {
      buf.setPixel(i, 1, RED);
      buf.setPixel(i, 4, RED);
      buf.setPixel(1, i, RED);
      buf.setPixel(4, i, RED);
    }
    const painted = floodFill(buf, 2, 2, BLUE);
    assert.equal(painted, 4);
    assert.deepEqual(buf.getPixel(2, 2), BLUE);
    assert.deepEqual(buf.getPixel(3, 3), BLUE);
    assert.equal(buf.getPixel(0, 0)[3], 0);
    assert.deepEqual(buf.getPixel(1, 1), RED);
  });

  it("eyedropper reads the target pixel", () => {
    const buf = new PixelBuffer(3, 3);
    buf.setPixel(2, 1, RED);
    assert.deepEqual(eyedrop(buf, 2, 1), RED);
  });
});

describe("mirroring", () => {
  it("computes horizontal and vertical counterparts", () => {
    const pts = mirrorPoints(1, 2, 8, 8, { horizontal: true, vertical: true });
    const keys = pts.map((p) => `${p.x},${p.y}`).sort();
    assert.deepEqual(keys, ["1,2", "1,5", "6,2", "6,5"]);
  });

  it("paints mirrored pencil marks", () => {
    const buf = new PixelBuffer(8, 6);
    stampBrush(buf, 1, 1, RED, { horizontal: true, vertical: true });
    assert.deepEqual(buf.getPixel(1, 1), RED);
    assert.deepEqual(buf.getPixel(6, 1), RED);
    assert.deepEqual(buf.getPixel(1, 4), RED);
    assert.deepEqual(buf.getPixel(6, 4), RED);
  });

  it("flood-fills mirrored seeds", () => {
    const buf = new PixelBuffer(8, 4);
    floodFill(buf, 1, 1, BLUE, { horizontal: true });
    assert.deepEqual(buf.getPixel(1, 1), BLUE);
    assert.deepEqual(buf.getPixel(6, 1), BLUE);
  });
});
