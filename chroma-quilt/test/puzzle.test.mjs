import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CURATED_PALETTES } from "../js/palettes.mjs";
import { mulberry32 } from "../js/rng.mjs";
import {
  anchorsHold,
  collectAnchorIndices,
  createPuzzle,
  isSolved,
  misplacedCount,
  redo,
  scrambleBoard,
  createSolvedBoard,
  solveByPlacement,
  trySwap,
  undo,
} from "../js/puzzle.mjs";

const corners = CURATED_PALETTES[3].corners;

describe("anchor pinning invariance", () => {
  for (const mode of ["corners", "frame", "cross"]) {
    it(`keeps ${mode} anchors fixed after scramble`, () => {
      const size = 6;
      const puzzle = createPuzzle({
        size,
        corners,
        anchorMode: mode,
        rng: mulberry32(42),
      });
      assert.equal(anchorsHold(puzzle.board, size, mode), true);
      for (const index of collectAnchorIndices(size, mode)) {
        assert.equal(puzzle.board[index].id, index);
        assert.equal(puzzle.board[index].anchored, true);
      }
    });
  }
});

describe("scramble solvability and win detection", () => {
  it("never leaves a trivial solved board and remains solvable", () => {
    for (const size of [4, 5, 8]) {
      const puzzle = createPuzzle({
        size,
        corners,
        anchorMode: "corners",
        rng: mulberry32(size * 99),
      });
      assert.equal(isSolved(puzzle.board), false);
      assert.ok(misplacedCount(puzzle.board) >= 2);
      const solved = solveByPlacement(puzzle.board);
      assert.equal(isSolved(solved), true);
    }
  });

  it("detects a win only when every tile is home", () => {
    const solved = createSolvedBoard(4, corners);
    assert.equal(isSolved(solved), true);
    const scrambled = scrambleBoard(solved, 4, "corners", mulberry32(7));
    assert.equal(isSolved(scrambled), false);
  });
});

describe("undo / redo", () => {
  it("restores and reapplies a swap", () => {
    const puzzle = createPuzzle({
      size: 4,
      corners,
      anchorMode: "corners",
      rng: mulberry32(11),
    });
    const movable = puzzle.board
      .map((cell, index) => (cell.anchored ? -1 : index))
      .filter((index) => index >= 0);
    const from = movable[0];
    const to = movable[1];
    const before = puzzle.board.map((cell) => cell.id);

    const swapped = trySwap(puzzle, from, to);
    assert.equal(swapped.ok, true);
    assert.equal(swapped.puzzle.moves, 1);
    assert.notDeepEqual(
      swapped.puzzle.board.map((cell) => cell.id),
      before,
    );

    const undone = undo(swapped.puzzle);
    assert.equal(undone.ok, true);
    assert.deepEqual(
      undone.puzzle.board.map((cell) => cell.id),
      before,
    );
    assert.equal(undone.puzzle.moves, 0);

    const redone = redo(undone.puzzle);
    assert.equal(redone.ok, true);
    assert.deepEqual(
      redone.puzzle.board.map((cell) => cell.id),
      swapped.puzzle.board.map((cell) => cell.id),
    );
    assert.equal(redone.puzzle.moves, 1);
  });

  it("refuses to move anchored tiles", () => {
    const puzzle = createPuzzle({
      size: 5,
      corners,
      anchorMode: "frame",
      rng: mulberry32(3),
    });
    const result = trySwap(puzzle, 0, 6);
    assert.equal(result.ok, false);
  });
});
