import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { generatePuzzle, MAX_PAR, MIN_PAR } from "../js/generator.js";
import { puzzlesEqual, validatePuzzleShape } from "../js/engine.js";
import { solve, verifySolution } from "../js/solver.js";

describe("seeded generator", () => {
  it("is deterministic for the same seed", () => {
    const a = generatePuzzle("alpha-seed");
    const b = generatePuzzle("alpha-seed");
    assert.equal(puzzlesEqual(a, b), true);
    assert.equal(a.par, b.par);
  });

  it("produces different boards for different seeds", () => {
    const a = generatePuzzle("seed-one");
    const b = generatePuzzle("seed-two");
    assert.equal(puzzlesEqual(a, b), false);
  });

  it("always yields a BFS-solvable puzzle with par in 4..9", () => {
    for (const seed of ["ricochet", "42", "弹射", "north-wind", "zz-19"]) {
      const puzzle = generatePuzzle(seed);
      const shape = validatePuzzleShape(puzzle);
      assert.equal(shape.ok, true, shape.errors.join(", "));
      const result = solve(puzzle.walls, puzzle.robots, puzzle.target);
      assert.equal(result.found, true);
      assert.equal(result.par, puzzle.par);
      assert.ok(result.par >= MIN_PAR && result.par <= MAX_PAR);
      assert.equal(verifySolution(puzzle.walls, puzzle.robots, puzzle.target, result.moves).ok, true);
    }
  });
});
