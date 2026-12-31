import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { circleInShape, dist2 } from "../js/geometry.js";
import { assertPackingInvariants, packFlowers, packingFingerprint } from "../js/packing.js";
import { presetShape } from "../js/shapes.js";

const box = { x: 0, y: 0, width: 640, height: 640 };

function heart() {
  return presetShape("heart", box, 36);
}

function holed() {
  return presetShape("polygon", box, 36);
}

describe("seeded floral packing", () => {
  it("is deterministic for the same seed and parameters", () => {
    const shape = heart();
    const opts = { seed: 424242, density: 0.6, minSize: 10, maxSize: 26, padding: 1.2 };
    const a = packFlowers(shape, opts);
    const b = packFlowers(shape, opts);
    assert.ok(a.elements.length > 8);
    assert.equal(packingFingerprint(a), packingFingerprint(b));
  });

  it("changes when the seed changes", () => {
    const shape = heart();
    const a = packFlowers(shape, { seed: 1, density: 0.55, minSize: 10, maxSize: 24 });
    const b = packFlowers(shape, { seed: 2, density: 0.55, minSize: 10, maxSize: 24 });
    assert.notEqual(packingFingerprint(a), packingFingerprint(b));
  });

  it("keeps every disk inside the outer boundary", () => {
    const shape = heart();
    const result = packFlowers(shape, { seed: 99, density: 0.7, minSize: 9, maxSize: 24, padding: 1 });
    assert.ok(result.elements.length > 0);
    for (const el of result.elements) {
      assert.equal(circleInShape(el.x, el.y, el.r, { outer: shape.outer, holes: [] }), true);
    }
  });

  it("excludes holes", () => {
    const shape = holed();
    const result = packFlowers(shape, { seed: 7, density: 0.72, minSize: 8, maxSize: 22, padding: 1 });
    assert.ok(result.elements.length > 0);
    for (const el of result.elements) {
      assert.equal(circleInShape(el.x, el.y, el.r, shape), true);
    }
  });

  it("never overlaps disks", () => {
    const shape = presetShape("star", box, 36);
    const padding = 1.15;
    const result = packFlowers(shape, { seed: 123, density: 0.66, minSize: 9, maxSize: 25, padding });
    const errors = assertPackingInvariants(shape, result, padding);
    assert.deepEqual(errors, []);
    for (let i = 0; i < result.elements.length; i += 1) {
      for (let j = i + 1; j < result.elements.length; j += 1) {
        const a = result.elements[i];
        const b = result.elements[j];
        const min = a.r + b.r + padding;
        assert.ok(dist2(a, b) + 1e-8 >= min * min);
      }
    }
  });

  it("returns no flowers for degenerate shapes", () => {
    const empty = packFlowers({ outer: [], holes: [] }, { seed: 1 });
    assert.equal(empty.degenerate, true);
    assert.equal(empty.elements.length, 0);

    const line = packFlowers(
      {
        outer: [
          { x: 0, y: 0 },
          { x: 40, y: 0 },
          { x: 80, y: 0 },
        ],
        holes: [],
      },
      { seed: 1 },
    );
    assert.equal(line.degenerate, true);
    assert.equal(line.elements.length, 0);

    const tiny = packFlowers(
      {
        outer: [
          { x: 0, y: 0 },
          { x: 3, y: 0 },
          { x: 0, y: 3 },
        ],
        holes: [],
      },
      { seed: 1, minSize: 10, maxSize: 16 },
    );
    assert.equal(tiny.elements.length, 0);
  });
});
