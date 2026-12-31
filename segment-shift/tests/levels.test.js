import test from "node:test";
import assert from "node:assert/strict";
import { LEVELS } from "../js/levels.js";
import { verifyLevel } from "../js/solver.js";

test("campaign contains 15 progressive levels", () => {
  assert.equal(LEVELS.length, 15);
  assert.deepEqual(
    LEVELS.map((level) => level.id),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  );
});

test("every built-in level is solvable within its move par", () => {
  for (const level of LEVELS) {
    const result = verifyLevel(level);
    assert.equal(result.solvable, true, `level ${level.id} should be solvable`);
    assert.ok(result.optimal <= level.par, `level ${level.id} optimal ${result.optimal} > par ${level.par}`);
    assert.ok(result.optimal >= 1, `level ${level.id} should not start solved`);
  }
});
