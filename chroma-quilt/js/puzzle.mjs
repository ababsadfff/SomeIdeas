/**
 * Color-quilt puzzle engine: anchors, scramble, swap, undo/redo, win detection.
 */

import { generateQuiltGrid } from "./quilt.mjs";
import { shuffleInPlace } from "./rng.mjs";

export const ANCHOR_MODES = ["corners", "frame", "cross"];

export function isAnchorCell(x, y, size, mode) {
  if (mode === "corners") {
    return (x === 0 || x === size - 1) && (y === 0 || y === size - 1);
  }
  if (mode === "frame") {
    return x === 0 || y === 0 || x === size - 1 || y === size - 1;
  }
  if (mode === "cross") {
    const midA = Math.floor((size - 1) / 2);
    const midB = Math.ceil((size - 1) / 2);
    return x === midA || x === midB || y === midA || y === midB;
  }
  throw new Error(`未知锚定模式: ${mode}`);
}

export function collectAnchorIndices(size, mode) {
  const anchors = [];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (isAnchorCell(x, y, size, mode)) anchors.push(y * size + x);
    }
  }
  return anchors;
}

function cloneCell(cell) {
  return { ...cell, rgb: { ...cell.rgb } };
}

export function createSolvedBoard(size, corners, space = "oklab") {
  return generateQuiltGrid(size, corners, space).map((tile) => ({
    ...tile,
    anchored: false,
  }));
}

export function applyAnchors(board, size, mode) {
  return board.map((cell, index) => {
    const x = index % size;
    const y = Math.floor(index / size);
    return { ...cloneCell(cell), anchored: isAnchorCell(x, y, size, mode) };
  });
}

export function isSolved(board) {
  return board.every((cell, index) => cell.id === index);
}

export function misplacedCount(board) {
  return board.reduce((count, cell, index) => count + (cell.id === index ? 0 : 1), 0);
}

export function accuracyRatio(board) {
  if (!board.length) return 0;
  return (board.length - misplacedCount(board)) / board.length;
}

export function anchorsHold(board, size, mode) {
  return board.every((cell, index) => {
    const x = index % size;
    const y = Math.floor(index / size);
    if (!isAnchorCell(x, y, size, mode)) return true;
    return cell.id === index && cell.anchored === true;
  });
}

function movableIndices(board) {
  return board.map((cell, index) => (cell.anchored ? -1 : index)).filter((index) => index >= 0);
}

export function scrambleBoard(solvedBoard, size, mode, rng = Math.random) {
  const board = applyAnchors(solvedBoard, size, mode);
  const movable = movableIndices(board);
  if (movable.length < 2) {
    return board;
  }

  const minMisplaced = Math.max(2, Math.floor(movable.length * 0.5));
  let attempts = 0;
  do {
    const pool = movable.map((index) => cloneCell(board[index]));
    shuffleInPlace(pool, rng);
    movable.forEach((index, i) => {
      board[index] = { ...pool[i], anchored: false };
    });
    attempts += 1;
  } while ((isSolved(board) || misplacedCount(board) < minMisplaced) && attempts < 64);

  if (isSolved(board) || misplacedCount(board) < 2) {
    const a = movable[0];
    const b = movable[movable.length - 1];
    swapCells(board, a, b);
  }
  return board;
}

export function swapCells(board, from, to) {
  if (from === to) return false;
  if (from < 0 || to < 0 || from >= board.length || to >= board.length) return false;
  if (board[from].anchored || board[to].anchored) return false;
  const tmp = board[from];
  board[from] = board[to];
  board[to] = tmp;
  return true;
}

export function solveByPlacement(board) {
  const next = board.map(cloneCell);
  const size = next.length;
  for (let i = 0; i < size; i += 1) {
    if (next[i].id === i) continue;
    const j = next.findIndex((cell, index) => index > i && cell.id === i);
    if (j === -1) {
      throw new Error("拼图状态不可解：缺失目标色块");
    }
    if (next[i].anchored || next[j].anchored) {
      throw new Error("拼图状态不可解：锚定块被移动");
    }
    swapCells(next, i, j);
  }
  return next;
}

export function findHint(board) {
  const index = board.findIndex((cell, i) => !cell.anchored && cell.id !== i);
  if (index === -1) return null;
  const target = board.findIndex((cell) => cell.id === index);
  if (target === -1) return null;
  return { from: target, to: index, tileId: index };
}

export function createPuzzle({
  size = 5,
  corners,
  anchorMode = "corners",
  space = "oklab",
  rng = Math.random,
} = {}) {
  if (!ANCHOR_MODES.includes(anchorMode)) {
    throw new Error(`未知锚定模式: ${anchorMode}`);
  }
  const solved = createSolvedBoard(size, corners, space);
  const board = scrambleBoard(solved, size, anchorMode, rng);
  return {
    size,
    corners,
    anchorMode,
    space,
    board,
    moves: 0,
    history: [],
    future: [],
    startedAt: Date.now(),
  };
}

export function trySwap(puzzle, from, to) {
  const board = puzzle.board.map(cloneCell);
  if (!swapCells(board, from, to)) {
    return { ok: false, puzzle };
  }
  return {
    ok: true,
    puzzle: {
      ...puzzle,
      board,
      moves: puzzle.moves + 1,
      history: [...puzzle.history, { from, to }],
      future: [],
    },
  };
}

export function undo(puzzle) {
  if (!puzzle.history.length) return { ok: false, puzzle };
  const last = puzzle.history[puzzle.history.length - 1];
  const board = puzzle.board.map(cloneCell);
  swapCells(board, last.from, last.to);
  return {
    ok: true,
    puzzle: {
      ...puzzle,
      board,
      moves: Math.max(0, puzzle.moves - 1),
      history: puzzle.history.slice(0, -1),
      future: [...puzzle.future, last],
    },
  };
}

export function redo(puzzle) {
  if (!puzzle.future.length) return { ok: false, puzzle };
  const nextMove = puzzle.future[puzzle.future.length - 1];
  const board = puzzle.board.map(cloneCell);
  swapCells(board, nextMove.from, nextMove.to);
  return {
    ok: true,
    puzzle: {
      ...puzzle,
      board,
      moves: puzzle.moves + 1,
      history: [...puzzle.history, nextMove],
      future: puzzle.future.slice(0, -1),
    },
  };
}

export function puzzleStats(puzzle) {
  return {
    moves: puzzle.moves,
    misplaced: misplacedCount(puzzle.board),
    accuracy: accuracyRatio(puzzle.board),
    solved: isSolved(puzzle.board),
  };
}
