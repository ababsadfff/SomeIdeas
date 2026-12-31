import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { generatePuzzle, generateDailyPuzzle } from "../js/generator.js";
import { countSolutions, isSolvedGrid, solvePuzzle } from "../js/solver.js";
import { getCombinations, analyzeRun, remainingCombinations } from "../js/combinations.js";
import { detectConflicts } from "../js/conflicts.js";
import { findHint, hintMatchesSolution } from "../js/hints.js";
import { emptyMarks, emptyValues } from "../js/board.js";
import { exportGame, importGame } from "../js/serialize.js";
import { dailySeed } from "../js/rng.js";

describe("组合表", () => {
  it("给出经典唯一组合", () => {
    assert.deepEqual(getCombinations(2, 3), [[1, 2]]);
    assert.deepEqual(getCombinations(2, 17), [[8, 9]]);
    assert.deepEqual(getCombinations(3, 24), [[7, 8, 9]]);
    assert.equal(getCombinations(2, 4).some((c) => c[0] === 2 && c[1] === 2), false);
  });

  it("能按已填数字排除组合", () => {
    const left = remainingCombinations(2, 16, [7]);
    assert.deepEqual(left, [[7, 9]]);
    const none = remainingCombinations(2, 16, [7, 8]);
    assert.equal(none.length, 0);
  });
});

describe("出题与唯一解", () => {
  for (const difficulty of ["beginner", "standard", "challenge"]) {
    it(`${difficulty} 生成的题目有且仅有一解`, () => {
      for (const seed of [`${difficulty}-alpha`, `${difficulty}-beta`]) {
        const puzzle = generatePuzzle({ difficulty, seed });
        assert.equal(puzzle.difficulty, difficulty);
        assert.equal(countSolutions(puzzle, 2), 1);
        assert.equal(isSolvedGrid(puzzle, puzzle.solution), true);
        const solved = solvePuzzle(puzzle);
        assert.deepEqual(solved, puzzle.solution);
        const again = generatePuzzle({ difficulty, seed });
        assert.deepEqual(again.clues, puzzle.clues);
        assert.deepEqual(again.kind, puzzle.kind);
      }
    });
  }

  it("每日一题按日期确定且可复现", () => {
    const a = generateDailyPuzzle("2026-12-31");
    const b = generateDailyPuzzle("2026-12-31");
    const c = generateDailyPuzzle("2027-01-01");
    assert.equal(a.dateKey, "2026-12-31");
    assert.equal(a.seed, dailySeed("2026-12-31"));
    assert.deepEqual(a.clues, b.clues);
    assert.deepEqual(a.kind, b.kind);
    assert.notDeepEqual(a.clues, c.clues);
    assert.equal(countSolutions(a, 2), 1);
  });
});

describe("拆解助手与冲突", () => {
  it("点击段落后列出组合并划掉不可能项", () => {
    const puzzle = generatePuzzle({ difficulty: "beginner", seed: "helper-seed" });
    const values = emptyValues(puzzle.size);
    const run = puzzle.runs.find((item) => item.length >= 2);
    const empty = analyzeRun(run, values);
    assert.equal(empty.combinations.length, getCombinations(run.length, run.sum).length);
    assert.equal(empty.remainingCount, empty.combinations.length);

    const digit = puzzle.solution[run.cells[0].r][run.cells[0].c];
    values[run.cells[0].r][run.cells[0].c] = digit;
    const filtered = analyzeRun(run, values);
    assert.ok(filtered.remainingCount < empty.remainingCount || empty.combinations.length === 1);
    for (const item of filtered.combinations) {
      if (!item.ruledOut) assert.ok(item.digits.includes(digit));
    }
  });

  it("检测段内重复与和值溢出", () => {
    const puzzle = generatePuzzle({ difficulty: "beginner", seed: "conflict-seed" });
    const values = emptyValues(puzzle.size);
    const run = puzzle.runs.find((item) => item.length >= 2);
    values[run.cells[0].r][run.cells[0].c] = 9;
    values[run.cells[1].r][run.cells[1].c] = 9;
    const dup = detectConflicts(puzzle, values);
    assert.ok(dup.conflictCount >= 2);
    assert.ok(dup.cells[run.cells[0].r][run.cells[0].c].includes("duplicate"));

    const overflowValues = emptyValues(puzzle.size);
    const small = puzzle.runs.find((item) => item.sum <= 10 && item.length >= 2) || run;
    overflowValues[small.cells[0].r][small.cells[0].c] = 9;
    if (small.cells[1]) overflowValues[small.cells[1].r][small.cells[1].c] = 8;
    const over = detectConflicts(puzzle, overflowValues);
    assert.ok(over.conflictCount >= 1);
  });
});

describe("提示与存档", () => {
  it("空盘提示给出的数字与唯一解一致", () => {
    for (const difficulty of ["beginner", "standard", "challenge"]) {
      const puzzle = generatePuzzle({ difficulty, seed: `hint-${difficulty}` });
      const hint = findHint(puzzle, emptyValues(puzzle.size));
      assert.ok(hint.digit >= 1 && hint.digit <= 9);
      assert.equal(hintMatchesSolution(puzzle, hint), true);
      assert.match(hint.reason, /[\u4e00-\u9fff]/);
    }
  });

  it("JSON 存档可往返恢复", () => {
    const puzzle = generatePuzzle({ difficulty: "standard", seed: "save-seed" });
    const values = emptyValues(puzzle.size);
    const marks = emptyMarks(puzzle.size);
    const cell = puzzle.whites[0];
    values[cell.r][cell.c] = puzzle.solution[cell.r][cell.c];
    marks[cell.r][cell.c] = (1 << 1) | (1 << 2);
    const packed = exportGame({
      puzzle,
      values,
      marks,
      elapsedMs: 43210,
      pencil: true,
      completed: false,
      hintsUsed: 2,
    });
    const restored = importGame(JSON.stringify(packed));
    assert.equal(restored.puzzle.size, puzzle.size);
    assert.deepEqual(restored.puzzle.clues, puzzle.clues);
    assert.deepEqual(restored.values, values);
    assert.deepEqual(restored.marks, marks);
    assert.equal(restored.elapsedMs, 43210);
    assert.equal(restored.pencil, true);
    assert.equal(countSolutions(restored.puzzle, 2), 1);
  });
});
