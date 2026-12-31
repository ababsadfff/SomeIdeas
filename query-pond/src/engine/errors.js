export class SqlError extends Error {
  constructor(message, { line = 1, column = 1, offset = 0 } = {}) {
    super(message);
    this.name = "SqlError";
    this.line = line;
    this.column = column;
    this.offset = offset;
  }

  format() {
    return `第 ${this.line} 行第 ${this.column} 列：${this.message}`;
  }
}

export function fail(message, tokenOrPos) {
  if (!tokenOrPos) throw new SqlError(message);
  throw new SqlError(message, {
    line: tokenOrPos.line ?? 1,
    column: tokenOrPos.column ?? 1,
    offset: tokenOrPos.offset ?? 0,
  });
}
