/** 确定性数和出题：合法拓扑 → 填数 → 线索 → 唯一解校验。 */

import {
  BLACK,
  WHITE,
  attachIndex,
  cluesFromSolution,
  emptyValues,
  extractRuns,
  topologyIssues,
  whiteCells,
} from "./board.js";
import { getCombinations } from "./combinations.js";
import { createRng, dailySeed, formatDateKey } from "./rng.js";
import { countSolutions } from "./solver.js";

export const DIFFICULTIES = {
  beginner: { id: "beginner", label: "入门", size: 5, maxRun: 3, minWhite: 8, maxWhite: 14, attempts: 80 },
  standard: { id: "standard", label: "标准", size: 7, maxRun: 4, minWhite: 16, maxWhite: 28, attempts: 90 },
  challenge: { id: "challenge", label: "挑战", size: 9, maxRun: 5, minWhite: 28, maxWhite: 46, attempts: 100 },
};

function dummyClues(size) {
  return Array.from({ length: size }, () =>
    Array.from({ length: size }, () => ({ down: 0, right: 0 })),
  );
}

function cloneKind(kind) {
  return kind.map((row) => row.slice());
}

function listRuns(kind) {
  return extractRuns(kind, dummyClues(kind.length)).runs;
}

function scoreTopology(kind, spec) {
  const issues = topologyIssues(kind, spec.maxRun);
  let score = issues.length * 40;
  for (const run of listRuns(kind)) {
    if (run.length < 2) score += 80;
    if (run.length > spec.maxRun) score += 18 * (run.length - spec.maxRun);
  }
  const whites = whiteCells(kind).length;
  if (whites < spec.minWhite) score += (spec.minWhite - whites) * 12;
  if (whites > spec.maxWhite) score += (whites - spec.maxWhite) * 8;
  return score;
}

function makeTopology(rng, spec) {
  const size = spec.size;
  const kind = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => (r === 0 || c === 0 ? BLACK : WHITE)),
  );
  let best = cloneKind(kind);
  let bestScore = scoreTopology(kind, spec);
  let currentScore = bestScore;

  for (let step = 0; step < size * size * 40; step += 1) {
    const r = 1 + rng.int(size - 1);
    const c = 1 + rng.int(size - 1);
    kind[r][c] = kind[r][c] === WHITE ? BLACK : WHITE;
    const next = scoreTopology(kind, spec);
    const temp = Math.max(0.05, 1 - step / (size * size * 40));
    if (next <= currentScore || rng.next() < temp * 0.08) {
      currentScore = next;
      if (next < bestScore) {
        bestScore = next;
        best = cloneKind(kind);
      }
    } else {
      kind[r][c] = kind[r][c] === WHITE ? BLACK : WHITE;
    }
    if (bestScore === 0) break;
  }

  if (topologyIssues(best, spec.maxRun).length) return null;
  const whites = whiteCells(best).length;
  if (whites < spec.minWhite || whites > spec.maxWhite) return null;
  return best;
}

function fillByRuns(kind, rng, biasMagic) {
  const size = kind.length;
  const values = emptyValues(size);
  const { runs, hIndex, vIndex } = extractRuns(kind, dummyClues(size));
  const whites = whiteCells(kind);
  const used = Array(runs.length).fill(0);

  function candidates(r, c) {
    const mask = used[hIndex[r][c]] | used[vIndex[r][c]];
    const list = [];
    for (let d = 1; d <= 9; d += 1) {
      if ((mask & (1 << d)) === 0) list.push(d);
    }
    return list;
  }

  function orderDigits(r, c, digits) {
    const shuffled = rng.shuffle(digits);
    if (!biasMagic) return shuffled;
    return shuffled.sort((a, b) => magicDelta(r, c, b) - magicDelta(r, c, a));
  }

  function magicDelta(r, c, digit) {
    let score = 0;
    for (const id of [hIndex[r][c], vIndex[r][c]]) {
      const run = runs[id];
      const filled = [];
      let empty = 0;
      for (const cell of run.cells) {
        const v = cell.r === r && cell.c === c ? digit : values[cell.r][cell.c];
        if (v) filled.push(v);
        else empty += 1;
      }
      if (empty === 0) {
        const sum = filled.reduce((a, b) => a + b, 0);
        const n = getCombinations(run.length, sum).length;
        if (n === 1) score += 5;
        else if (n === 2) score += 2;
      }
    }
    return score;
  }

  function pickCell() {
    let best = null;
    let bestN = 10;
    for (const cell of whites) {
      if (values[cell.r][cell.c]) continue;
      const n = candidates(cell.r, cell.c).length;
      if (n < bestN) {
        best = cell;
        bestN = n;
        if (n <= 1) break;
      }
    }
    return bestN === 0 ? { fail: true } : best;
  }

  function dfs() {
    const cell = pickCell();
    if (!cell) return true;
    if (cell.fail) return false;
    for (const d of orderDigits(cell.r, cell.c, candidates(cell.r, cell.c))) {
      values[cell.r][cell.c] = d;
      used[hIndex[cell.r][cell.c]] |= 1 << d;
      used[vIndex[cell.r][cell.c]] |= 1 << d;
      if (dfs()) return true;
      values[cell.r][cell.c] = 0;
      used[hIndex[cell.r][cell.c]] &= ~(1 << d);
      used[vIndex[cell.r][cell.c]] &= ~(1 << d);
    }
    return false;
  }

  return dfs() ? values : null;
}

function buildPuzzle(kind, solution, meta) {
  return attachIndex({
    size: kind.length,
    kind: cloneKind(kind),
    clues: cluesFromSolution(kind, solution),
    solution: solution.map((row) => row.slice()),
    difficulty: meta.difficulty,
    seed: meta.seed,
    dateKey: meta.dateKey ?? null,
    id: `${meta.difficulty}:${meta.seed}`,
  });
}

function isUnique(puzzle) {
  return countSolutions(puzzle, 2, null, 150000) === 1;
}

function canPlaceBlack(kind, r, c, spec) {
  if (kind[r][c] !== WHITE) return false;
  const next = cloneKind(kind);
  next[r][c] = BLACK;
  if (topologyIssues(next, spec.maxRun).length) return false;
  return whiteCells(next).length >= spec.minWhite;
}

function refine(kind, solution, rng, spec, meta) {
  let currentKind = cloneKind(kind);
  let currentSol = solution.map((row) => row.slice());
  for (let step = 0; step < 16; step += 1) {
    const puzzle = buildPuzzle(currentKind, currentSol, meta);
    if (isUnique(puzzle)) return puzzle;
    const spots = [];
    for (let r = 1; r < spec.size; r += 1) {
      for (let c = 1; c < spec.size; c += 1) {
        if (canPlaceBlack(currentKind, r, c, spec)) spots.push({ r, c });
      }
    }
    if (!spots.length) {
      const refill = fillByRuns(currentKind, rng, true);
      if (!refill) break;
      currentSol = refill;
      continue;
    }
    const pick = rng.pick(spots);
    const nextKind = cloneKind(currentKind);
    nextKind[pick.r][pick.c] = BLACK;
    const filled = fillByRuns(nextKind, rng, true);
    if (!filled) continue;
    currentKind = nextKind;
    currentSol = filled;
  }
  const last = buildPuzzle(currentKind, currentSol, meta);
  return isUnique(last) ? last : null;
}

export function generatePuzzle(options = {}) {
  const difficulty = options.difficulty && DIFFICULTIES[options.difficulty] ? options.difficulty : "standard";
  const spec = DIFFICULTIES[difficulty];
  const seedText = options.seed == null ? `${difficulty}-${Date.now()}` : String(options.seed);
  const rng = createRng(seedText);
  const meta = { difficulty, seed: seedText, dateKey: options.dateKey ?? null };

  for (let attempt = 0; attempt < spec.attempts; attempt += 1) {
    const kind = makeTopology(rng, spec);
    if (!kind) continue;
    for (let fillTry = 0; fillTry < 10; fillTry += 1) {
      const solution = fillByRuns(kind, rng, fillTry > 2);
      if (!solution) continue;
      const puzzle = buildPuzzle(kind, solution, meta);
      if (isUnique(puzzle)) return puzzle;
      if (fillTry === 9) {
        const refined = refine(kind, solution, rng, spec, meta);
        if (refined) return refined;
      }
    }
  }
  throw new Error(`无法在限定次数内生成唯一解数和：${difficulty} / ${seedText}`);
}

export function generateDailyPuzzle(dateKey = formatDateKey()) {
  return generatePuzzle({
    difficulty: "standard",
    seed: dailySeed(dateKey),
    dateKey,
  });
}

export function generateByDifficulty(difficulty, seed) {
  return generatePuzzle({ difficulty, seed: seed ?? `${difficulty}-${Math.floor(Math.random() * 1e9)}` });
}
