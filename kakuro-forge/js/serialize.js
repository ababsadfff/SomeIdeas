/** JSON 存档：题目、填数、笔记、计时与模式。 */

import { hydratePuzzle, serializePuzzle } from "./board.js";

export const SAVE_VERSION = 1;

export function exportGame(state) {
  return {
    version: SAVE_VERSION,
    app: "kakuro-forge",
    puzzle: serializePuzzle(state.puzzle),
    values: state.values,
    marks: state.marks,
    elapsedMs: state.elapsedMs,
    pencil: Boolean(state.pencil),
    completed: Boolean(state.completed),
    hintsUsed: state.hintsUsed ?? 0,
    savedAt: new Date().toISOString(),
  };
}

export function importGame(raw) {
  const data = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!data || data.app !== "kakuro-forge") {
    throw new Error("不是 Kakuro Forge 的存档文件");
  }
  if (!data.puzzle || !data.values) {
    throw new Error("存档缺少题目或填数");
  }
  const puzzle = hydratePuzzle(data.puzzle);
  const size = puzzle.size;
  if (!Array.isArray(data.values) || data.values.length !== size) {
    throw new Error("填数尺寸与题目不符");
  }
  return {
    puzzle,
    values: data.values.map((row) => row.slice()),
    marks: (data.marks || Array.from({ length: size }, () => Array(size).fill(0))).map((row) => row.slice()),
    elapsedMs: Number(data.elapsedMs) || 0,
    pencil: Boolean(data.pencil),
    completed: Boolean(data.completed),
    hintsUsed: Number(data.hintsUsed) || 0,
  };
}

export function roundTrip(state) {
  return importGame(JSON.stringify(exportGame(state)));
}
