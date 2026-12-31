import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createEmptyWalls, wallsFromSegments } from "../js/engine.js";
import { nextHint, solve, verifySolution } from "../js/solver.js";

describe("BFS solver", () => {
  it("finds a one-move solution on an open rank", () => {
    const walls = createEmptyWalls();
    const robots = [
      { color: "red", x: 0, y: 0 },
      { color: "blue", x: 7, y: 3 },
      { color: "green", x: 0, y: 7 },
      { color: "yellow", x: 7, y: 7 },
    ];
    const target = { color: "red", x: 7, y: 0 };
    const result = solve(walls, robots, target);
    assert.equal(result.found, true);
    assert.equal(result.par, 1);
    assert.equal(result.moves[0].dir, "E");
    assert.equal(verifySolution(walls, robots, target, result.moves).ok, true);
  });

  it("uses another robot as a bumper for an interior stop", () => {
    const walls = createEmptyWalls();
    const robots = [
      { color: "red", x: 0, y: 0 },
      { color: "blue", x: 4, y: 0 },
      { color: "green", x: 0, y: 7 },
      { color: "yellow", x: 7, y: 7 },
    ];
    const target = { color: "red", x: 3, y: 0 };
    const result = solve(walls, robots, target);
    assert.equal(result.par, 1);
    assert.equal(verifySolution(walls, robots, target, result.moves).ok, true);
  });

  it("returns a shortest path rather than a longer detour", () => {
    const walls = wallsFromSegments([
      { kind: "v", x: 2, y: 0 },
      { kind: "v", x: 2, y: 1 },
    ]);
    const robots = [
      { color: "red", x: 0, y: 0 },
      { color: "blue", x: 3, y: 0 },
      { color: "green", x: 0, y: 7 },
      { color: "yellow", x: 7, y: 7 },
    ];
    const target = { color: "red", x: 1, y: 0 };
    const result = solve(walls, robots, target);
    assert.equal(result.found, true);
    assert.ok(result.par <= 2);
    const hint = nextHint(walls, robots, target);
    assert.ok(hint);
    const replay = verifySolution(walls, robots, target, result.moves);
    assert.equal(replay.ok, true);
  });

  it("reports already-solved boards as par zero", () => {
    const walls = createEmptyWalls();
    const robots = [
      { color: "red", x: 4, y: 4 },
      { color: "blue", x: 0, y: 0 },
      { color: "green", x: 1, y: 1 },
      { color: "yellow", x: 2, y: 2 },
    ];
    const result = solve(walls, robots, { color: "red", x: 4, y: 4 });
    assert.equal(result.par, 0);
    assert.deepEqual(result.moves, []);
  });
});
