import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createEmptyWalls,
  slide,
  wallsFromSegments,
  hasWall,
  isSolved,
} from "../js/engine.js";

function bots(positions) {
  const colors = ["red", "blue", "green", "yellow"];
  return colors.map((color, i) => ({ color, ...positions[i] }));
}

describe("sliding physics", () => {
  it("slides until the outer wall", () => {
    const walls = createEmptyWalls();
    const robots = bots([
      { x: 2, y: 0 },
      { x: 7, y: 7 },
      { x: 0, y: 7 },
      { x: 7, y: 3 },
    ]);
    const east = slide(walls, robots, 0, "E");
    assert.equal(east.to.x, 7);
    assert.equal(east.to.y, 0);
    const west = slide(walls, robots, 0, "W");
    assert.equal(west.to.x, 0);
    const blocked = slide(walls, robots, 0, "N");
    assert.equal(blocked, null);
  });

  it("stops in front of an interior wall", () => {
    const walls = wallsFromSegments([{ kind: "v", x: 4, y: 2 }]);
    const robots = bots([
      { x: 1, y: 2 },
      { x: 7, y: 7 },
      { x: 0, y: 7 },
      { x: 7, y: 0 },
    ]);
    assert.equal(hasWall(walls, 3, 2, "E"), true);
    const result = slide(walls, robots, 0, "E");
    assert.deepEqual(result.to, { x: 3, y: 2 });
    assert.equal(result.path.length, 3);
  });

  it("stops in front of another robot", () => {
    const walls = createEmptyWalls();
    const robots = bots([
      { x: 0, y: 4 },
      { x: 5, y: 4 },
      { x: 0, y: 7 },
      { x: 7, y: 0 },
    ]);
    const result = slide(walls, robots, 0, "E");
    assert.deepEqual(result.to, { x: 4, y: 4 });
    const bump = slide(walls, result.robots, 0, "E");
    assert.equal(bump, null);
  });

  it("does not treat a distant wall on another row as a stop", () => {
    const walls = wallsFromSegments([{ kind: "h", x: 1, y: 3 }]);
    const robots = bots([
      { x: 1, y: 1 },
      { x: 7, y: 7 },
      { x: 0, y: 7 },
      { x: 7, y: 0 },
    ]);
    const result = slide(walls, robots, 0, "S");
    assert.deepEqual(result.to, { x: 1, y: 2 });
  });

  it("detects a solved target landing", () => {
    const robots = bots([
      { x: 3, y: 3 },
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 2 },
    ]);
    assert.equal(isSolved(robots, { color: "red", x: 3, y: 3 }), true);
    assert.equal(isSolved(robots, { color: "blue", x: 3, y: 3 }), false);
  });
});
