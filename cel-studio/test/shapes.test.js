import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PixelBuffer } from "../src/engine/buffer.js";
import { parseHex } from "../src/engine/color.js";
import { bresenhamLine, drawLine, drawRect, drawEllipse, ellipsePoints } from "../src/engine/raster.js";

const INK = parseHex("#1b1220");

describe("shape rasterization", () => {
  it("bresenham includes both endpoints", () => {
    const pts = bresenhamLine(0, 0, 4, 2);
    assert.deepEqual(pts[0], { x: 0, y: 0 });
    assert.deepEqual(pts[pts.length - 1], { x: 4, y: 2 });
    assert.ok(pts.length >= 5);
  });

  it("draws a horizontal line", () => {
    const buf = new PixelBuffer(8, 8);
    drawLine(buf, 1, 3, 6, 3, INK);
    for (let x = 1; x <= 6; x++) assert.deepEqual(buf.getPixel(x, 3), INK);
    assert.equal(buf.getPixel(0, 3)[3], 0);
  });

  it("draws a rectangle outline", () => {
    const buf = new PixelBuffer(8, 8);
    drawRect(buf, 1, 1, 5, 4, INK);
    assert.deepEqual(buf.getPixel(1, 1), INK);
    assert.deepEqual(buf.getPixel(5, 1), INK);
    assert.deepEqual(buf.getPixel(1, 4), INK);
    assert.deepEqual(buf.getPixel(5, 4), INK);
    assert.deepEqual(buf.getPixel(3, 1), INK);
    assert.equal(buf.getPixel(3, 2)[3], 0);
  });

  it("fills a rectangle when requested", () => {
    const buf = new PixelBuffer(6, 6);
    drawRect(buf, 1, 1, 3, 3, INK, { filled: true });
    assert.equal(buf.countOpaque(), 9);
  });

  it("rasterizes an ellipse that stays inside its bounds", () => {
    const { points, bounds } = ellipsePoints(1, 1, 10, 7);
    assert.ok(points.length > 8);
    for (const p of points) {
      assert.ok(p.x >= bounds.x - 1 && p.x <= bounds.right + 1);
      assert.ok(p.y >= bounds.y - 1 && p.y <= bounds.bottom + 1);
    }
    const buf = new PixelBuffer(12, 10);
    drawEllipse(buf, 1, 1, 10, 7, INK);
    assert.ok(buf.countOpaque() > 8);
  });
});
