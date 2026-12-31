import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  hexToRgb,
  labToSrgb,
  oklabToSrgb,
  rgbDistance,
  rgbToHex,
  srgbToLab,
  srgbToOklab,
} from "../js/color.mjs";

const SAMPLES = [
  "#000000",
  "#ffffff",
  "#ff0000",
  "#00ff00",
  "#0000ff",
  "#1f4f5a",
  "#e6d3a3",
  "#c45c26",
  "#5b4b8a",
  "#7eae7a",
];

describe("OKLab sRGB round-trip", () => {
  it("reconstructs curated sample colors within a tight tolerance", () => {
    for (const hex of SAMPLES) {
      const rgb = hexToRgb(hex);
      const back = oklabToSrgb(srgbToOklab(rgb));
      assert.ok(
        rgbDistance(rgb, back) < 1e-5,
        `${hex} round-trip drifted: ${rgbToHex(back)}`,
      );
    }
  });

  it("keeps 8-bit identity after quantization", () => {
    for (const hex of SAMPLES) {
      const back = rgbToHex(oklabToSrgb(srgbToOklab(hexToRgb(hex))));
      assert.equal(back, hex);
    }
  });
});

describe("CIE Lab sRGB round-trip", () => {
  it("reconstructs sample colors", () => {
    for (const hex of SAMPLES) {
      const rgb = hexToRgb(hex);
      const back = labToSrgb(srgbToLab(rgb));
      assert.ok(rgbDistance(rgb, back) < 2e-4, `${hex} Lab round-trip drifted`);
    }
  });
});
