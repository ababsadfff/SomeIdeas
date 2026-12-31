import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  displaceByComb,
  displaceByDrop,
  displaceByStylus,
  displaceByVortex,
  displacedRadius,
  distToNearestTooth,
  polygonArea,
  makeCircle,
} from "../js/math.js";

describe("ink-drop radial displacement", () => {
  it("matches P' = C + (P-C) * sqrt(1 + r^2 / |P-C|^2)", () => {
    const C = { x: 10, y: -4 };
    const P = { x: 16, y: 4 };
    const r = 5;
    const dx = P.x - C.x;
    const dy = P.y - C.y;
    const scale = Math.sqrt(1 + (r * r) / (dx * dx + dy * dy));
    const got = displaceByDrop(P.x, P.y, C.x, C.y, r);
    assert.equal(got.x, C.x + dx * scale);
    assert.equal(got.y, C.y + dy * scale);
  });

  it("moves a point at distance d to sqrt(d^2 + r^2)", () => {
    const r = 12;
    const d = 9;
    const got = displaceByDrop(d, 0, 0, 0, r);
    assert.ok(Math.abs(Math.hypot(got.x, got.y) - displacedRadius(d, r)) < 1e-12);
    assert.ok(Math.abs(got.x - Math.sqrt(d * d + r * r)) < 1e-12);
  });

  it("pushes the origin to radius r along +x", () => {
    const got = displaceByDrop(3, 3, 3, 3, 7);
    assert.equal(got.x, 10);
    assert.equal(got.y, 3);
  });

  it("preserves area of a disk that does not contain the drop center", () => {
    const ring = makeCircle(40, 0, 10, 180);
    const before = Math.abs(polygonArea(ring));
    const afterPts = ring.map((p) => displaceByDrop(p.x, p.y, 0, 0, 8));
    const after = Math.abs(polygonArea(afterPts));
    assert.ok(Math.abs(after - before) / before < 0.01);
  });
});

describe("stylus / comb / vortex deformations", () => {
  it("pulls a point on the stylus path by the full stroke", () => {
    const got = displaceByStylus(5, 0, 0, 0, 10, 0, 16);
    assert.ok(Math.abs(got.x - 15) < 1e-9);
    assert.ok(Math.abs(got.y - 0) < 1e-9);
  });

  it("barely moves a far stylus point", () => {
    const got = displaceByStylus(0, 400, 0, 0, 20, 0, 12);
    assert.ok(Math.abs(got.x) < 1);
  });

  it("moves tooth-near comb points farther than mid-gap points", () => {
    const spacing = 40;
    const near = displaceByComb(0, 0, 0, 0, 1, 0, spacing, 50, 10);
    const mid = displaceByComb(0, spacing / 2, 0, 0, 1, 0, spacing, 50, 10);
    assert.ok(near.x - 0 > mid.x - 0);
    assert.ok(Math.abs(distToNearestTooth(0, spacing)) < 1e-12);
    assert.ok(Math.abs(distToNearestTooth(spacing / 2, spacing) - spacing / 2) < 1e-12);
  });

  it("keeps the vortex center fixed and rotates a nearby point", () => {
    const c = displaceByVortex(100, 80, 100, 80, 40, 30);
    assert.equal(c.x, 100);
    assert.equal(c.y, 80);
    const p = displaceByVortex(130, 80, 100, 80, 40, 30);
    assert.ok(Math.abs(Math.hypot(p.x - 100, p.y - 80) - 30) < 1e-9);
    assert.ok(Math.abs(p.y - 80) > 1);
  });
});
