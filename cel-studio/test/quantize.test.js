import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PixelBuffer } from "../src/engine/buffer.js";
import { parseHex } from "../src/engine/color.js";
import { getPalette } from "../src/engine/palette.js";
import { nearestPaletteColor, quantizeBuffer, pixelateRgba, importAndQuantize } from "../src/engine/quantize.js";

describe("palette quantization", () => {
  it("snaps a color to the nearest palette entry", () => {
    const palette = [parseHex("#000000"), parseHex("#ff0000"), parseHex("#ffffff")];
    const snapped = nearestPaletteColor(parseHex("#f02020"), palette);
    assert.deepEqual(snapped.slice(0, 3), [255, 0, 0]);
  });

  it("keeps near-transparent pixels transparent", () => {
    const palette = getPalette("cel-anime").colors;
    const snapped = nearestPaletteColor([200, 10, 10, 8], palette);
    assert.equal(snapped[3], 0);
  });

  it("quantizes an entire buffer", () => {
    const buf = new PixelBuffer(2, 1);
    buf.setPixel(0, 0, parseHex("#12ff12"));
    buf.setPixel(1, 0, parseHex("#010101"));
    const palette = [parseHex("#000000"), parseHex("#00ff00")];
    const out = quantizeBuffer(buf, palette);
    assert.deepEqual(out.getPixel(0, 0).slice(0, 3), [0, 255, 0]);
    assert.deepEqual(out.getPixel(1, 0).slice(0, 3), [0, 0, 0]);
  });

  it("pixelates and quantizes imported RGBA data", () => {
    const src = {
      width: 4,
      height: 4,
      data: new Uint8ClampedArray(4 * 4 * 4),
    };
    for (let i = 0; i < src.data.length; i += 4) {
      src.data[i] = 250;
      src.data[i + 1] = 10;
      src.data[i + 2] = 10;
      src.data[i + 3] = 255;
    }
    const pixelated = pixelateRgba(src, 2, 2);
    assert.equal(pixelated.width, 2);
    const palette = [parseHex("#000000"), parseHex("#ff0000")];
    const imported = importAndQuantize(src, 2, 2, palette);
    assert.deepEqual(imported.getPixel(0, 0).slice(0, 3), [255, 0, 0]);
    assert.deepEqual(imported.getPixel(1, 1).slice(0, 3), [255, 0, 0]);
  });
});
