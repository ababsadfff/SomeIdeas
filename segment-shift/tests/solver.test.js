import test from "node:test";
import assert from "node:assert/strict";
import { solveLevel, nextHint } from "../js/solver.js";
import { createPlayState } from "../js/engine.js";

test("BFS finds a known optimal one-move solution", () => {
  const result = solveLevel({
    start: "0000",
    target: "8000",
    par: 3,
    allowMulti: false,
    cards: [{ id: "or-g", op: "OR", mask: 0x40, uses: 2 }],
  });
  assert.equal(result.solvable, true);
  assert.equal(result.optimal, 1);
  assert.equal(result.path[0].cardId, "or-g");
  assert.deepEqual(result.path[0].targets, [0]);
});

test("BFS prefers the shorter of two routes", () => {
  const result = solveLevel({
    start: "0000",
    target: "8000",
    par: 4,
    allowMulti: false,
    cards: [
      { id: "or-g", op: "OR", mask: 0x40, uses: 2 },
      { id: "or-all", op: "OR", mask: 0x7f, uses: 1 },
      { id: "and-0", op: "AND", mask: 0x3f, uses: 1 },
    ],
  });
  assert.equal(result.optimal, 1);
});

test("unsolvable puzzles are reported as such", () => {
  const result = solveLevel({
    start: "0000",
    target: "1111",
    par: 2,
    allowMulti: false,
    cards: [{ id: "or-g", op: "OR", mask: 0x40, uses: 2 }],
  });
  assert.equal(result.solvable, false);
});

test("hint returns the next optimal move from a live state", () => {
  const level = {
    start: "0000",
    target: "8008",
    par: 3,
    allowMulti: false,
    cards: [{ id: "or-g", op: "OR", mask: 0x40, uses: 2 }],
  };
  const hint = nextHint(level, createPlayState(level));
  assert.equal(hint.solvable, true);
  assert.equal(hint.hint.cardId, "or-g");
  assert.equal(hint.optimal, 2);
});
