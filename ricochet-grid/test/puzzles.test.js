import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CURATED_PUZZLES } from "../js/puzzles.js";
import { solve, verifySolution } from "../js/solver.js";
import { createEmptyWalls, normalizePuzzle, validatePuzzleShape } from "../js/engine.js";

describe("curated puzzles", () => {
  it("keeps the default editor board solvable", () => {
    const puzzle = normalizePuzzle({
      walls: createEmptyWalls(),
      robots: [
        { color: "red", x: 0, y: 0 },
        { color: "blue", x: 7, y: 3 },
        { color: "green", x: 0, y: 7 },
        { color: "yellow", x: 7, y: 7 },
      ],
      target: { color: "red", x: 7, y: 0 },
    });
    const result = solve(puzzle.walls, puzzle.robots, puzzle.target);
    assert.equal(result.found, true);
    assert.equal(result.par, 1);
  });

  it("contains 12 progressive boards", () => {
    assert.equal(CURATED_PUZZLES.length, 12);
    const pars = CURATED_PUZZLES.map((p) => p.par);
    for (let i = 1; i < pars.length; i += 1) {
      assert.ok(pars[i] >= pars[i - 1], `puzzle ${i + 1} should not be easier than the previous par`);
    }
  });

  for (const puzzle of CURATED_PUZZLES) {
    it(`solves level ${puzzle.id} ${puzzle.name} at stored par`, () => {
      const shape = validatePuzzleShape(puzzle);
      assert.equal(shape.ok, true, shape.errors.join(", "));
      const result = solve(puzzle.walls, puzzle.robots, puzzle.target);
      assert.equal(result.found, true);
      assert.equal(result.par, puzzle.par);
      assert.equal(verifySolution(puzzle.walls, puzzle.robots, puzzle.target, result.moves).ok, true);
    });
  }
});
