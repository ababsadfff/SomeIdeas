/** 盘面结构：黑格线索、白格填数、横向/纵向段落。 */

export const BLACK = 0;
export const WHITE = 1;

export function cloneGrid(grid) {
  return grid.map((row) => row.slice());
}

export function emptyValues(size) {
  return Array.from({ length: size }, () => Array(size).fill(0));
}

export function emptyMarks(size) {
  return Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
}

export function inBounds(size, r, c) {
  return r >= 0 && c >= 0 && r < size && c < size;
}

export function isWhite(puzzle, r, c) {
  return puzzle.kind[r][c] === WHITE;
}

export function extractRuns(kind, clues) {
  const size = kind.length;
  const runs = [];
  const hIndex = Array.from({ length: size }, () => Array(size).fill(-1));
  const vIndex = Array.from({ length: size }, () => Array(size).fill(-1));

  for (let r = 0; r < size; r += 1) {
    let c = 0;
    while (c < size) {
      if (kind[r][c] !== WHITE) {
        c += 1;
        continue;
      }
      const start = c;
      const cells = [];
      while (c < size && kind[r][c] === WHITE) {
        cells.push({ r, c });
        c += 1;
      }
      const clueC = start - 1;
      const sum = clueC >= 0 ? clues[r][clueC].right : 0;
      const id = runs.length;
      runs.push({
        id,
        dir: "h",
        length: cells.length,
        sum,
        clue: { r, c: clueC },
        cells,
      });
      for (const cell of cells) hIndex[cell.r][cell.c] = id;
    }
  }

  for (let c = 0; c < size; c += 1) {
    let r = 0;
    while (r < size) {
      if (kind[r][c] !== WHITE) {
        r += 1;
        continue;
      }
      const start = r;
      const cells = [];
      while (r < size && kind[r][c] === WHITE) {
        cells.push({ r, c });
        r += 1;
      }
      const clueR = start - 1;
      const sum = clueR >= 0 ? clues[clueR][c].down : 0;
      const id = runs.length;
      runs.push({
        id,
        dir: "v",
        length: cells.length,
        sum,
        clue: { r: clueR, c },
        cells,
      });
      for (const cell of cells) vIndex[cell.r][cell.c] = id;
    }
  }

  return { runs, hIndex, vIndex };
}

export function whiteCells(kind) {
  const cells = [];
  for (let r = 0; r < kind.length; r += 1) {
    for (let c = 0; c < kind.length; c += 1) {
      if (kind[r][c] === WHITE) cells.push({ r, c });
    }
  }
  return cells;
}

export function topologyIssues(kind, maxRun = 9) {
  const size = kind.length;
  const issues = [];
  const dummyClues = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => ({ down: 0, right: 0 })),
  );
  const { runs } = extractRuns(kind, dummyClues);
  if (whiteCells(kind).length === 0) issues.push("没有白格");
  for (const run of runs) {
    if (run.length < 2) issues.push(`长度为 1 的${run.dir === "h" ? "横" : "纵"}段`);
    if (run.length > maxRun) issues.push(`超过 ${maxRun} 的长段`);
    if (run.clue.r < 0 || run.clue.c < 0) issues.push("段落缺少线索格");
  }
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (kind[r][c] !== WHITE) continue;
      const h = runs.find((run) => run.dir === "h" && run.cells.some((cell) => cell.r === r && cell.c === c));
      const v = runs.find((run) => run.dir === "v" && run.cells.some((cell) => cell.r === r && cell.c === c));
      if (!h || h.length < 2) issues.push("白格缺少横向段");
      if (!v || v.length < 2) issues.push("白格缺少纵向段");
    }
  }
  return issues;
}

export function cluesFromSolution(kind, solution) {
  const size = kind.length;
  const clues = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => ({ down: 0, right: 0 })),
  );
  const dummy = clues;
  const { runs } = extractRuns(kind, dummy);
  for (const run of runs) {
    const sum = run.cells.reduce((acc, { r, c }) => acc + solution[r][c], 0);
    if (run.dir === "h") clues[run.clue.r][run.clue.c].right = sum;
    else clues[run.clue.r][run.clue.c].down = sum;
  }
  return clues;
}

export function attachIndex(puzzle) {
  const indexed = extractRuns(puzzle.kind, puzzle.clues);
  puzzle.runs = indexed.runs;
  puzzle.hIndex = indexed.hIndex;
  puzzle.vIndex = indexed.vIndex;
  puzzle.whites = whiteCells(puzzle.kind);
  return puzzle;
}

export function serializePuzzle(puzzle) {
  return {
    size: puzzle.size,
    kind: puzzle.kind,
    clues: puzzle.clues,
    solution: puzzle.solution,
    difficulty: puzzle.difficulty,
    seed: puzzle.seed,
    dateKey: puzzle.dateKey ?? null,
    id: puzzle.id,
  };
}

export function hydratePuzzle(raw) {
  const puzzle = {
    size: raw.size,
    kind: raw.kind,
    clues: raw.clues,
    solution: raw.solution,
    difficulty: raw.difficulty,
    seed: raw.seed,
    dateKey: raw.dateKey ?? null,
    id: raw.id,
  };
  return attachIndex(puzzle);
}
