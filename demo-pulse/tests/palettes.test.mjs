import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  interpolatePalette,
  hexToRgb,
  lerpRgb,
  PALETTE_STOPS,
} from "../js/palettes.js";

describe("调色板插值", () => {
  it("t=0 与 t=1 分别落在首尾色标", () => {
    const start = interpolatePalette("cyber", 0);
    const end = interpolatePalette("cyber", 1);
    assert.deepEqual(start, hexToRgb(PALETTE_STOPS.cyber[0]));
    assert.deepEqual(end, hexToRgb(PALETTE_STOPS.cyber[PALETTE_STOPS.cyber.length - 1]));
  });

  it("中点颜色位于相邻色标之间", () => {
    const a = { r: 0, g: 0, b: 0 };
    const b = { r: 100, g: 50, b: 200 };
    const mid = lerpRgb(a, b, 0.5);
    assert.equal(mid.r, 50);
    assert.equal(mid.g, 25);
    assert.equal(mid.b, 100);
  });

  it("超出 0–1 的 t 会被钳制，未知调色板回退到赛博霓虹", () => {
    assert.deepEqual(interpolatePalette("amber", -2), interpolatePalette("amber", 0));
    assert.deepEqual(interpolatePalette("amber", 9), interpolatePalette("amber", 1));
    assert.deepEqual(interpolatePalette("missing", 0.3), interpolatePalette("cyber", 0.3));
  });

  it("四套指定调色板都可插值", () => {
    for (const id of ["cyber", "amber", "aurora", "sunset"]) {
      const c = interpolatePalette(id, 0.42);
      assert.ok(c.r >= 0 && c.r <= 255);
      assert.ok(c.g >= 0 && c.g <= 255);
      assert.ok(c.b >= 0 && c.b <= 255);
    }
  });
});
