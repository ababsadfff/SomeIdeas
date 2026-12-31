import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { approxPi, buildPrimeAtlas, gapHistogram, recordGaps } from "../js/atlas.js";

describe("prime counting and gaps", () => {
  it("compares π(x) with x/ln(x) on a finished atlas", () => {
    const atlas = buildPrimeAtlas(1000);
    assert.equal(atlas.piN, 168);
    assert.ok(atlas.approx > 100);
    assert.ok(atlas.ratio > 0.8 && atlas.ratio < 1.4);
    assert.equal(approxPi(1), 0);
  });

  it("builds a gap histogram and records", () => {
    const atlas = buildPrimeAtlas(100);
    const hist = gapHistogram(atlas.gaps);
    assert.ok(hist.some((bin) => bin.gap === 2 && bin.count > 0));
    const records = recordGaps(atlas.gaps);
    assert.ok(records.length >= 3);
    assert.equal(records.at(-1).gap, atlas.maxGap.gap);
  });
});
