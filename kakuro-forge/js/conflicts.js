/** 实时冲突：段内重复、和值溢出、完成后和不符、剩余格无法补足。 */

import { WHITE } from "./board.js";
import { maxSum, minSum, remainingCombinations } from "./combinations.js";

export function detectConflicts(puzzle, values) {
  const size = puzzle.size;
  const cells = Array.from({ length: size }, () => Array(size).fill(null));
  const runs = [];

  const mark = (r, c, reason) => {
    if (!cells[r][c]) cells[r][c] = [];
    if (!cells[r][c].includes(reason)) cells[r][c].push(reason);
  };

  for (const run of puzzle.runs) {
    const filled = [];
    const positions = new Map();
    let empty = 0;
    for (const { r, c } of run.cells) {
      const v = values[r][c];
      if (v >= 1 && v <= 9) {
        filled.push(v);
        if (!positions.has(v)) positions.set(v, []);
        positions.get(v).push({ r, c });
      } else empty += 1;
    }
    const currentSum = filled.reduce((a, b) => a + b, 0);
    const reasons = [];

    for (const [digit, spots] of positions) {
      if (spots.length > 1) {
        reasons.push("duplicate");
        for (const { r, c } of spots) mark(r, c, "duplicate");
      }
    }

    if (currentSum > run.sum) {
      reasons.push("overflow");
      for (const { r, c } of run.cells) {
        if (values[r][c]) mark(r, c, "overflow");
      }
    }

    if (empty === 0 && currentSum !== run.sum) {
      reasons.push("sum-mismatch");
      for (const { r, c } of run.cells) mark(r, c, "sum-mismatch");
    }

    if (empty > 0) {
      const remain = run.sum - currentSum;
      if (remain < minSum(empty) || remain > maxSum(empty)) {
        reasons.push("impossible");
        for (const { r, c } of run.cells) mark(r, c, "impossible");
      } else {
        const uniqueFilled = [...new Set(filled)];
        if (uniqueFilled.length === filled.length) {
          const left = remainingCombinations(run.length, run.sum, uniqueFilled);
          if (left.length === 0) {
            reasons.push("no-combo");
            for (const { r, c } of run.cells) mark(r, c, "no-combo");
          }
        }
      }
    }

    if (reasons.length) {
      runs.push({ id: run.id, dir: run.dir, reasons, clue: run.clue });
    }
  }

  let conflictCount = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (puzzle.kind[r][c] === WHITE && cells[r][c]) conflictCount += 1;
    }
  }

  return { cells, runs, conflictCount };
}

export function isComplete(puzzle, values) {
  for (const { r, c } of puzzle.whites) {
    if (values[r][c] < 1 || values[r][c] > 9) return false;
  }
  return detectConflicts(puzzle, values).conflictCount === 0;
}
