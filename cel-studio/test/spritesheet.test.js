import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PixelBuffer } from "../src/engine/buffer.js";
import { parseHex } from "../src/engine/color.js";
import { spriteSheetLayout, blitFramesToSheet } from "../src/engine/spritesheet.js";

describe("sprite-sheet layout math", () => {
  it("places frames in a horizontal strip", () => {
    const layout = spriteSheetLayout(4, 32, 24, 1);
    assert.equal(layout.sheetWidth, 128);
    assert.equal(layout.sheetHeight, 24);
    assert.deepEqual(layout.frames[0], { index: 0, x: 0, y: 0, w: 32, h: 24 });
    assert.deepEqual(layout.frames[3], { index: 3, x: 96, y: 0, w: 32, h: 24 });
  });

  it("accounts for nearest-neighbor export scale", () => {
    const layout = spriteSheetLayout(3, 16, 16, 8);
    assert.equal(layout.sheetWidth, 384);
    assert.equal(layout.sheetHeight, 128);
    assert.equal(layout.frames[1].x, 128);
    assert.equal(layout.frameWidth, 128);
  });

  it("blits frame pixels into the sheet", () => {
    const a = new PixelBuffer(2, 2);
    a.setPixel(0, 0, parseHex("#ff0000"));
    const b = new PixelBuffer(2, 2);
    b.setPixel(1, 1, parseHex("#0000ff"));
    const { sheet, layout } = blitFramesToSheet([a, b], 1);
    assert.equal(sheet.width, 4);
    assert.equal(layout.frames[1].x, 2);
    assert.deepEqual(sheet.getPixel(0, 0), parseHex("#ff0000"));
    assert.deepEqual(sheet.getPixel(3, 1), parseHex("#0000ff"));
  });
});
