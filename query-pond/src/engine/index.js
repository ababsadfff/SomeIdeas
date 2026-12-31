export { SqlError } from "./errors.js";
export { tokenize } from "./lexer.js";
export { parseSql, parseSqlWithTokens } from "./parser.js";
export { planQuery } from "./planner.js";
export { createDatabase, addTable, executeAst, executeSql } from "./executor.js";
export { parseCsv, parseJsonTable, toCsv, toJson } from "./csv.js";

import { createDatabase } from "./executor.js";
import { executeSql } from "./executor.js";
import { SqlError } from "./errors.js";

export function runQuery(sql, tables) {
  const db = createDatabase(tables);
  try {
    return { ok: true, ...executeSql(sql, db) };
  } catch (err) {
    if (err instanceof SqlError) {
      return {
        ok: false,
        error: err.format(),
        message: err.message,
        line: err.line,
        column: err.column,
      };
    }
    return {
      ok: false,
      error: err.message || String(err),
      message: err.message || String(err),
      line: 1,
      column: 1,
    };
  }
}
