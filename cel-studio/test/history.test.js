import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { HistoryStack } from "../src/engine/history.js";
import { PixelBuffer } from "../src/engine/buffer.js";
import { parseHex } from "../src/engine/color.js";
import { stampBrush } from "../src/engine/raster.js";

describe("undo/redo history", () => {
  it("restores previous pixel snapshots", () => {
    const history = new HistoryStack();
    let buf = new PixelBuffer(4, 4);
    history.push(buf.clone());
    stampBrush(buf, 1, 1, parseHex("#ff0000"));
    history.push(buf.clone());
    stampBrush(buf, 2, 2, parseHex("#00ff00"));

    buf = history.undo(buf.clone());
    assert.equal(buf.getPixel(2, 2)[3], 0);
    assert.equal(buf.getPixel(1, 1)[0], 255);

    buf = history.undo(buf.clone());
    assert.equal(buf.countOpaque(), 0);

    buf = history.redo(buf.clone());
    assert.equal(buf.getPixel(1, 1)[0], 255);
    buf = history.redo(buf.clone());
    assert.equal(buf.getPixel(2, 2)[1], 255);
  });

  it("clears the redo stack after a new push", () => {
    const history = new HistoryStack();
    history.push("a");
    history.push("b");
    const afterUndo = history.undo("c");
    assert.equal(afterUndo, "b");
    assert.equal(history.canRedo, true);
    history.push("d");
    assert.equal(history.canRedo, false);
  });
});
