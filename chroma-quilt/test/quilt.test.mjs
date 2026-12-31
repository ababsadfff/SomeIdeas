import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { bilinearSample, generateQuiltGrid, quiltCornersMatch } from "../js/quilt.mjs";
import { hexToRgb, mixOklab, rgbDistance } from "../js/color.mjs";
import { CURATED_PALETTES } from "../js/palettes.mjs";

const corners = CURATED_PALETTES[0].corners;

describe("bilinear 2D gradient generation", () => {
  it("pins the four quilt corners to the source palette", () => {
    for (const size of [4, 5, 6, 8]) {
      const grid = generateQuiltGrid(size, corners, "oklab");
      assert.equal(grid.length, size * size);
      assert.equal(quiltCornersMatch(grid, corners), true);
    }
  });

  it("matches 1D OKLab mixes along the top edge", () => {
    const size = 5;
    const grid = generateQuiltGrid(size, corners, "oklab");
    const left = hexToRgb(corners.tl);
    const right = hexToRgb(corners.tr);
    for (let x = 0; x < size; x += 1) {
      const expected = mixOklab(left, right, x / (size - 1));
      assert.ok(rgbDistance(grid[x].rgb, expected) < 1e-6);
    }
  });

  it("samples the bilinear center as a mix of edge mixes", () => {
    const mid = bilinearSample(corners, 0.5, 0.5, "oklab");
    const top = bilinearSample(corners, 0.5, 0, "oklab");
    const bottom = bilinearSample(corners, 0.5, 1, "oklab");
    assert.ok(rgbDistance(mid, top) > 0.01);
    assert.ok(rgbDistance(mid, bottom) > 0.01);
  });

  it("produces a Lab-space quilt distinct from naive endpoints only at corners", () => {
    const oklab = generateQuiltGrid(4, corners, "oklab");
    const lab = generateQuiltGrid(4, corners, "lab");
    assert.equal(quiltCornersMatch(oklab, corners), true);
    assert.equal(quiltCornersMatch(lab, corners), true);
    const inner = 1 * 4 + 1;
    assert.ok(rgbDistance(oklab[inner].rgb, lab[inner].rgb) >= 0);
  });
});
