import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  TWIN_START_MOD30,
  allowedTwinStartResidues,
  buildSacksPoints,
  buildUlamPoints,
  primePiPrefix,
  residueClassReport,
  sieve,
  twinPairs,
  ulamCoord,
} from "../js/primes.js";

describe("sieve and known counts", () => {
  it("matches π(100)=25 and π(1000)=168", () => {
    const isPrime100 = sieve(100);
    const isPrime1000 = sieve(1000);
    assert.equal(primePiPrefix(isPrime100)[100], 25);
    assert.equal(primePiPrefix(isPrime1000)[1000], 168);
  });

  it("counts 35 twin-prime pairs with both members <= 1000", () => {
    const pairs = twinPairs(sieve(1000), { maxSecond: 1000 });
    assert.equal(pairs.length, 35);
    assert.deepEqual(pairs[0], [3, 5]);
    assert.deepEqual(pairs.at(-1), [881, 883]);
  });
});

describe("mod-30 residue class theorem", () => {
  it("allows only starts congruent to 11, 17 or 29", () => {
    assert.deepEqual(allowedTwinStartResidues(30), [...TWIN_START_MOD30]);
  });

  it("places every twin prime pair with p>5 into those residue classes", () => {
    const pairs = twinPairs(sieve(20_000), { maxSecond: 20_000 });
    const report = residueClassReport(pairs, 30);
    assert.equal(report.ok, true);
    assert.deepEqual(report.violations, []);
    for (const [p] of pairs) {
      if (p <= 5) continue;
      assert.ok(TWIN_START_MOD30.includes(p % 30), `${p} mod 30 = ${p % 30}`);
    }
  });

  it("keeps twin primes > 5 inside the admissible mod-240 channels", () => {
    const allowed = allowedTwinStartResidues(240);
    assert.ok(allowed.length > 0);
    const pairs = twinPairs(sieve(10_000), { maxSecond: 10_000 });
    const report = residueClassReport(pairs, 240);
    assert.equal(report.ok, true);
    for (const [p] of pairs) {
      if (p <= 5) continue;
      assert.ok(allowed.includes(p % 240));
    }
  });
});

describe("spiral coordinates", () => {
  it("places the Ulam origin and first steps", () => {
    assert.deepEqual(ulamCoord(1), { x: 0, y: 0 });
    const points = buildUlamPoints(10);
    assert.equal(points[1].x, 0);
    assert.equal(points[2].x, 1);
    assert.equal(points[2].y, 0);
  });

  it("builds Sacks points on an Archimedean spiral", () => {
    const points = buildSacksPoints(25, 8);
    assert.equal(points.length, 26);
    const r = Math.hypot(points[25].x, points[25].y);
    assert.ok(Math.abs(r - 8 * Math.sqrt(25)) < 1e-9);
  });
});
