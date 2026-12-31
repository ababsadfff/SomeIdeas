/** 精确回溯求解器：位掩码候选 + 段落组合过滤，可截断计数。 */

import { attachIndex, cloneGrid, emptyValues } from "./board.js";
import { getCombinationMasks, popcount } from "./combinations.js";

const DEFAULT_NODE_LIMIT = 250000;

function comboTable(run) {
  if (!run._masks) run._masks = getCombinationMasks(run.length, run.sum);
  return run._masks;
}

function scanRun(run, values) {
  let filledMask = 0;
  let empty = 0;
  let dup = false;
  for (const { r, c } of run.cells) {
    const v = values[r][c];
    if (!v) {
      empty += 1;
      continue;
    }
    const bit = 1 << v;
    if (filledMask & bit) dup = true;
    filledMask |= bit;
  }
  return { filledMask, empty, dup };
}

function unionRemaining(run, values) {
  const { filledMask, empty, dup } = scanRun(run, values);
  if (dup) return 0;
  let union = 0;
  let any = false;
  for (const mask of comboTable(run)) {
    if ((mask & filledMask) !== filledMask) continue;
    if (popcount(mask & ~filledMask) !== empty) continue;
    union |= mask;
    any = true;
  }
  return any ? union : 0;
}

function candidatesForCell(puzzle, values, r, c) {
  const hRun = puzzle.runs[puzzle.hIndex[r][c]];
  const vRun = puzzle.runs[puzzle.vIndex[r][c]];
  const hUnion = unionRemaining(hRun, values);
  const vUnion = unionRemaining(vRun, values);
  if (!hUnion || !vUnion) return 0;
  const hState = scanRun(hRun, values);
  const vState = scanRun(vRun, values);
  const used = hState.filledMask | vState.filledMask;
  return (hUnion & vUnion & ~used) & 0b1111111110;
}

function findBestCell(puzzle, values) {
  let best = null;
  let bestCount = 10;
  let bestMask = 0;
  for (const { r, c } of puzzle.whites) {
    if (values[r][c]) continue;
    const mask = candidatesForCell(puzzle, values, r, c);
    const count = popcount(mask);
    if (count === 0) return { r, c, mask: 0, count: 0 };
    if (count < bestCount) {
      best = { r, c };
      bestCount = count;
      bestMask = mask;
      if (count === 1) break;
    }
  }
  if (!best) return null;
  return { ...best, mask: bestMask, count: bestCount };
}

function search(puzzle, values, limit, bag, rng, nodeLimit) {
  if (bag.count >= limit || bag.nodes >= nodeLimit) return;
  bag.nodes += 1;
  const cell = findBestCell(puzzle, values);
  if (!cell) {
    bag.count += 1;
    if (!bag.first) bag.first = cloneGrid(values);
    return;
  }
  if (cell.count === 0) return;
  const digits = [];
  for (let d = 1; d <= 9; d += 1) {
    if (cell.mask & (1 << d)) digits.push(d);
  }
  const order = rng ? rng.shuffle(digits) : digits;
  for (const d of order) {
    values[cell.r][cell.c] = d;
    search(puzzle, values, limit, bag, rng, nodeLimit);
    values[cell.r][cell.c] = 0;
    if (bag.count >= limit || bag.nodes >= nodeLimit) return;
  }
}

function prepare(puzzle, values) {
  if (!puzzle.runs) attachIndex(puzzle);
  for (const run of puzzle.runs) comboTable(run);
  return values ? cloneGrid(values) : emptyValues(puzzle.size);
}

export function countSolutions(puzzle, limit = 2, values = null, nodeLimit = DEFAULT_NODE_LIMIT) {
  const grid = prepare(puzzle, values);
  const bag = { count: 0, first: null, nodes: 0 };
  search(puzzle, grid, limit, bag, null, nodeLimit);
  if (bag.nodes >= nodeLimit && bag.count < limit) return -1;
  return bag.count;
}

export function solvePuzzle(puzzle, values = null) {
  const grid = prepare(puzzle, values);
  const bag = { count: 0, first: null, nodes: 0 };
  search(puzzle, grid, 1, bag, null, DEFAULT_NODE_LIMIT * 4);
  return bag.first;
}

export function solveRandom(puzzle, rng) {
  const grid = prepare(puzzle, null);
  const bag = { count: 0, first: null, nodes: 0 };
  search(puzzle, grid, 1, bag, rng, DEFAULT_NODE_LIMIT * 4);
  return bag.first;
}

export function isSolvedGrid(puzzle, values) {
  if (!puzzle.runs) attachIndex(puzzle);
  for (const { r, c } of puzzle.whites) {
    const v = values[r][c];
    if (v < 1 || v > 9) return false;
    if (puzzle.solution && puzzle.solution[r][c] !== v) return false;
  }
  for (const run of puzzle.runs) {
    const seen = new Set();
    let sum = 0;
    for (const { r, c } of run.cells) {
      const v = values[r][c];
      if (seen.has(v)) return false;
      seen.add(v);
      sum += v;
    }
    if (sum !== run.sum) return false;
  }
  return true;
}

export function verifyUnique(puzzle) {
  return countSolutions(puzzle, 2) === 1;
}
