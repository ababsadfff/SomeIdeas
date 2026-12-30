import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PixelBuffer } from "../src/engine/buffer.js";
import { parseHex } from "../src/engine/color.js";
import { compositeLayers, mergeLayerDown, scaleNearest } from "../src/engine/composite.js";
import { createProject, addLayer, compositeFrame } from "../src/engine/project.js";

describe("layer compositing", () => {
  it("alpha-blends stacked layers and honors visibility", () => {
    const bottom = new PixelBuffer(2, 2);
    bottom.fill(parseHex("#ff0000"));
    const top = new PixelBuffer(2, 2);
    top.setPixel(0, 0, parseHex("#0000ff"));
    const hidden = new PixelBuffer(2, 2);
    hidden.fill(parseHex("#00ff00"));

    const out = compositeLayers(
      [
        { pixels: bottom, visible: true, opacity: 1 },
        { pixels: top, visible: true, opacity: 1 },
        { pixels: hidden, visible: false, opacity: 1 },
      ],
      2,
      2,
    );
    assert.deepEqual(out.getPixel(0, 0), parseHex("#0000ff"));
    assert.deepEqual(out.getPixel(1, 1), parseHex("#ff0000"));
  });

  it("applies layer opacity", () => {
    const bottom = new PixelBuffer(1, 1);
    bottom.fill(parseHex("#000000"));
    const top = new PixelBuffer(1, 1);
    top.fill(parseHex("#ffffff"));
    const out = compositeLayers(
      [
        { pixels: bottom, visible: true, opacity: 1 },
        { pixels: top, visible: true, opacity: 0.5 },
      ],
      1,
      1,
    );
    const px = out.getPixel(0, 0);
    assert.ok(px[0] > 100 && px[0] < 160);
  });

  it("merges a layer down into the one below", () => {
    const a = new PixelBuffer(2, 1);
    a.setPixel(0, 0, parseHex("#ff0000"));
    const b = new PixelBuffer(2, 1);
    b.setPixel(1, 0, parseHex("#0000ff"));
    const layers = [
      { name: "底", pixels: a, visible: true, opacity: 1 },
      { name: "顶", pixels: b, visible: true, opacity: 1 },
    ];
    mergeLayerDown(layers, 1);
    assert.equal(layers.length, 1);
    assert.deepEqual(layers[0].pixels.getPixel(0, 0), parseHex("#ff0000"));
    assert.deepEqual(layers[0].pixels.getPixel(1, 0), parseHex("#0000ff"));
  });

  it("composites the current project frame", () => {
    const project = createProject({ width: 4, height: 4 });
    addLayer(project, "上层");
    project.frames[0].layers[0].pixels.setPixel(1, 1, parseHex("#ff0000"));
    project.frames[0].layers[1].pixels.setPixel(1, 1, parseHex("#00ff00"));
    const flat = compositeFrame(project);
    assert.deepEqual(flat.getPixel(1, 1), parseHex("#00ff00"));
  });

  it("scales with nearest neighbor", () => {
    const buf = new PixelBuffer(1, 1);
    buf.setPixel(0, 0, parseHex("#abcdef"));
    const scaled = scaleNearest(buf, 4);
    assert.equal(scaled.width, 4);
    assert.equal(scaled.height, 4);
    assert.deepEqual(scaled.getPixel(3, 3), parseHex("#abcdef"));
  });
});
