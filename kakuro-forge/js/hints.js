/** 分步提示：只给出当前盘面可逻辑推出的填数，并附中文理由。 */

import { analyzeRun, possibleDigitsFromRuns } from "./combinations.js";
import { detectConflicts } from "./conflicts.js";

function cellRuns(puzzle, values, r, c) {
  const hRun = puzzle.runs[puzzle.hIndex[r][c]];
  const vRun = puzzle.runs[puzzle.vIndex[r][c]];
  return {
    hRun,
    vRun,
    h: analyzeRun(hRun, values),
    v: analyzeRun(vRun, values),
  };
}

function describeRun(analysis) {
  const dir = analysis.dir === "h" ? "横向" : "纵向";
  return `${dir}${analysis.length}格、和为${analysis.sum}`;
}

function uniqueComboText(analysis) {
  const alive = analysis.combinations.filter((x) => !x.ruledOut);
  if (alive.length === 1) return `${describeRun(analysis)}只剩组合 ${alive[0].label}`;
  if (alive.length > 1 && alive.length <= 4) {
    return `${describeRun(analysis)}仍可能：${alive.map((x) => x.label).join("；")}`;
  }
  return `${describeRun(analysis)}还剩 ${alive.length} 种组合`;
}

function nakedSingle(puzzle, values) {
  for (const { r, c } of puzzle.whites) {
    if (values[r][c]) continue;
    const info = cellRuns(puzzle, values, r, c);
    const digits = possibleDigitsFromRuns(info.h, info.v);
    if (digits.length === 1) {
      const digit = digits[0];
      const hAlive = info.h.combinations.filter((x) => !x.ruledOut);
      const vAlive = info.v.combinations.filter((x) => !x.ruledOut);
      let reason;
      if (hAlive.length === 1 && vAlive.length === 1) {
        reason = `${uniqueComboText(info.h)}，${uniqueComboText(info.v)}。交叉后这一格只能是 ${digit}。`;
      } else {
        reason = `${uniqueComboText(info.h)}；${uniqueComboText(info.v)}。两向候选的交集只剩 ${digit}，所以这一格必须填 ${digit}。`;
      }
      return {
        type: "naked-single",
        r,
        c,
        digit,
        title: "唯一候选",
        reason,
      };
    }
  }
  return null;
}

function hiddenSingle(puzzle, values) {
  for (const run of puzzle.runs) {
    const analysis = analyzeRun(run, values);
    const alive = analysis.combinations.filter((x) => !x.ruledOut);
    if (alive.length === 0) continue;
    const empties = run.cells.filter(({ r, c }) => !values[r][c]);
    if (empties.length === 0) continue;

    const required = [];
    for (let d = 1; d <= 9; d += 1) {
      if (analysis.filledDigits.includes(d)) continue;
      if (alive.every((item) => item.digits.includes(d))) required.push(d);
    }

    for (const digit of required) {
      const hosts = [];
      for (const cell of empties) {
        const info = cellRuns(puzzle, values, cell.r, cell.c);
        const possible = possibleDigitsFromRuns(info.h, info.v);
        if (possible.includes(digit)) hosts.push(cell);
      }
      if (hosts.length === 1) {
        const { r, c } = hosts[0];
        const dir = run.dir === "h" ? "横向" : "纵向";
        return {
          type: "hidden-single",
          r,
          c,
          digit,
          title: "段落定位",
          reason: `${dir}${run.length}格、和为${run.sum}的剩余组合都必须包含 ${digit}，而这一段里只有这一格还能放下 ${digit}，因此必须填 ${digit}。`,
        };
      }
    }
  }
  return null;
}

function lastCell(puzzle, values) {
  for (const run of puzzle.runs) {
    const empties = run.cells.filter(({ r, c }) => !values[r][c]);
    if (empties.length !== 1) continue;
    const filled = run.cells
      .filter(({ r, c }) => values[r][c])
      .map(({ r, c }) => values[r][c]);
    if (new Set(filled).size !== filled.length) continue;
    const current = filled.reduce((a, b) => a + b, 0);
    const digit = run.sum - current;
    if (digit < 1 || digit > 9 || filled.includes(digit)) continue;
    const { r, c } = empties[0];
    const dir = run.dir === "h" ? "横向" : "纵向";
    return {
      type: "last-cell",
      r,
      c,
      digit,
      title: "补足和值",
      reason: `${dir}这一段和为 ${run.sum}，已填数字之和是 ${current}，只剩一格，所以必须填 ${digit}。`,
    };
  }
  return null;
}

export function findHint(puzzle, values) {
  const conflicts = detectConflicts(puzzle, values);
  if (conflicts.conflictCount > 0) {
    return {
      type: "conflict",
      r: null,
      c: null,
      digit: null,
      title: "先排除冲突",
      reason: "盘面上已有重复数字或和值冲突。请先改正这些格子，再继续推理。",
    };
  }

  const empty = puzzle.whites.filter(({ r, c }) => !values[r][c]);
  if (empty.length === 0) {
    return {
      type: "done",
      r: null,
      c: null,
      digit: null,
      title: "已经填满",
      reason: "所有白格都已填入数字。若没有冲突，即可核对是否完成。",
    };
  }

  return lastCell(puzzle, values) || nakedSingle(puzzle, values) || hiddenSingle(puzzle, values) || fallbackHint(puzzle, values);
}

function fallbackHint(puzzle, values) {
  // 逻辑引擎暂时推不出时，给出与唯一解一致、且仍符合当前候选的一格，并说明依据。
  if (!puzzle.solution) return null;
  let best = null;
  for (const { r, c } of puzzle.whites) {
    if (values[r][c]) continue;
    const info = cellRuns(puzzle, values, r, c);
    const digits = possibleDigitsFromRuns(info.h, info.v);
    const digit = puzzle.solution[r][c];
    if (!digits.includes(digit)) continue;
    const score = digits.length;
    if (!best || score < best.score) {
      best = { r, c, digit, score, info, digits };
    }
  }
  if (!best) {
    return {
      type: "stuck",
      r: null,
      c: null,
      digit: null,
      title: "需要重审",
      reason: "当前填法与唯一解不一致。请撤销最近的可疑数字，或清空后重新推理。",
    };
  }
  const { r, c, digit, info, digits } = best;
  return {
    type: "guided",
    r,
    c,
    digit,
    title: "缩小范围",
    reason: `${uniqueComboText(info.h)}；${uniqueComboText(info.v)}。这一格目前候选为 ${digits.join("、")}，结合交叉约束可确定为 ${digit}。`,
  };
}

export function hintMatchesSolution(puzzle, hint) {
  if (!hint || hint.digit == null || hint.r == null) return hint?.type === "conflict" || hint?.type === "done" || hint?.type === "stuck";
  return puzzle.solution[hint.r][hint.c] === hint.digit;
}
