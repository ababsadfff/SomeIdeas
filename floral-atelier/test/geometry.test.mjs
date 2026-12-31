import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  circleInShape,
  circleInsidePolygon,
  circleOutsideHole,
  circlesOverlap,
  isDegenerateShape,
  pointInPolygon,
  pointInShape,
} from "../js/geometry.js";

const square = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
];

const hole = [
  { x: 40, y: 40 },
  { x: 60, y: 40 },
  { x: 60, y: 60 },
  { x: 40, y: 60 },
];

describe("point and circle containment", () => {
  it("classifies interior, exterior, and boundary points", () => {
    assert.equal(pointInPolygon(50, 50, square), true);
    assert.equal(pointInPolygon(-1, 50, square), false);
    assert.equal(pointInPolygon(0, 50, square), true);
  });

  it("accepts a circle fully inside a polygon", () => {
    assert.equal(circleInsidePolygon(50, 50, 20, square), true);
    assert.equal(circleInsidePolygon(50, 50, 50, square), true);
    assert.equal(circleInsidePolygon(50, 50, 50.2, square), false);
    assert.equal(circleInsidePolygon(10, 10, 12, square), false);
  });

  it("keeps circles outside holes", () => {
    const shape = { outer: square, holes: [hole] };
    assert.equal(pointInShape(50, 50, shape), false);
    assert.equal(pointInShape(20, 20, shape), true);
    assert.equal(circleOutsideHole(20, 50, 10, hole), true);
    assert.equal(circleOutsideHole(30, 50, 12, hole), false);
    assert.equal(circleInShape(20, 50, 10, shape), true);
    assert.equal(circleInShape(50, 50, 4, shape), false);
    assert.equal(circleInShape(32, 50, 10, shape), false);
  });
});

describe("strict non-overlap", () => {
  it("detects overlapping and separated disks", () => {
    assert.equal(circlesOverlap({ x: 0, y: 0, r: 5 }, { x: 9, y: 0, r: 5 }), true);
    assert.equal(circlesOverlap({ x: 0, y: 0, r: 5 }, { x: 10, y: 0, r: 5 }), false);
    assert.equal(circlesOverlap({ x: 0, y: 0, r: 5 }, { x: 12, y: 0, r: 5 }, 2), false);
    assert.equal(circlesOverlap({ x: 0, y: 0, r: 5 }, { x: 11.5, y: 0, r: 5 }, 2), true);
  });
});

describe("degenerate shapes", () => {
  it("flags empty, undersized, and zero-area outlines", () => {
    assert.equal(isDegenerateShape({ outer: [], holes: [] }), true);
    assert.equal(isDegenerateShape({ outer: [{ x: 0, y: 0 }, { x: 1, y: 1 }], holes: [] }), true);
    assert.equal(
      isDegenerateShape({
        outer: [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: 20, y: 0 },
        ],
        holes: [],
      }),
      true,
    );
    assert.equal(isDegenerateShape({ outer: square, holes: [] }), false);
  });
});
