import test from "node:test";
import assert from "node:assert/strict";
import { generateDaily, generatePuzzle } from "../js/generator.js";
import { verifyLevel } from "../js/solver.js";

test("the same seed always builds the same puzzle", () => {
  const a = generatePuzzle("repeat-seed");
  const b = generatePuzzle("repeat-seed");
  assert.deepEqual(a.start, b.start);
  assert.deepEqual(a.target, b.target);
  assert.deepEqual(a.cards, b.cards);
  assert.equal(a.par, b.par);
});

test("seeded puzzles are solvable within par", () => {
  for (const seed of ["daily:2026-12-31", "alpha", "beta", "42", "时光"]) {
    const puzzle = generatePuzzle(seed);
    const result = verifyLevel(puzzle);
    assert.equal(result.solvable, true, `${seed} should be solvable`);
    assert.ok(result.optimal <= puzzle.par, `${seed} exceeds par`);
  }
});

test("daily generator uses the date seed", () => {
  const puzzle = generateDaily("2026-12-31");
  assert.equal(puzzle.seed, "daily:2026-12-31");
  assert.equal(verifyLevel(puzzle).solvable, true);
});
