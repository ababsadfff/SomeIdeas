import { QueryError } from "./errors.js";
import { readProp } from "./tree.js";

function isIdentStart(ch) {
  return /[A-Za-z_\u4e00-\u9fff$]/.test(ch);
}

function isIdentPart(ch) {
  return /[A-Za-z0-9_\u4e00-\u9fff.$-]/.test(ch);
}

class PredParser {
  constructor(source, offset) {
    this.source = source;
    this.offset = offset;
    this.i = 0;
  }

  peek() {
    return this.source[this.i] ?? "";
  }

  eof() {
    return this.i >= this.source.length;
  }

  fail(message) {
    throw new QueryError(message, this.offset + this.i);
  }

  skipSpace() {
    while (this.peek() === " " || this.peek() === "\t") this.i += 1;
  }

  match(text) {
    this.skipSpace();
    if (this.source.startsWith(text, this.i)) {
      this.i += text.length;
      return true;
    }
    return false;
  }

  parse() {
    const expr = this.parseOr();
    this.skipSpace();
    if (!this.eof()) this.fail(`谓词中有无法识别的内容「${this.source.slice(this.i)}」。`);
    return expr;
  }

  parseOr() {
    let left = this.parseAnd();
    while (this.match("||")) {
      const right = this.parseAnd();
      left = { type: "or", left, right };
    }
    return left;
  }

  parseAnd() {
    let left = this.parseUnary();
    while (this.match("&&")) {
      const right = this.parseUnary();
      left = { type: "and", left, right };
    }
    return left;
  }

  parseUnary() {
    this.skipSpace();
    if (this.match("!")) {
      return { type: "not", expr: this.parseUnary() };
    }
    return this.parsePrimary();
  }

  parsePrimary() {
    this.skipSpace();
    if (this.match("(")) {
      const expr = this.parseOr();
      if (!this.match(")")) this.fail("谓词缺少右括号。");
      return expr;
    }
    const left = this.parseValue();
    this.skipSpace();
    const op = this.parseOp();
    if (!op) return { type: "truthy", value: left };
    const right = this.parseValue();
    return { type: "cmp", op, left, right };
  }

  parseOp() {
    const ops = ["==", "!=", ">=", "<=", "~", "=", ">", "<"];
    for (const op of ops) {
      if (this.match(op)) return op;
    }
    return null;
  }

  parseValue() {
    this.skipSpace();
    const ch = this.peek();
    if (ch === '"' || ch === "'") return this.parseString(ch);
    if (ch === "-" || (ch >= "0" && ch <= "9")) return this.parseNumber();
    if (isIdentStart(ch)) return this.parseIdent();
    this.fail("谓词需要属性名、字符串或数字。");
  }

  parseString(quote) {
    this.i += 1;
    let out = "";
    while (!this.eof()) {
      const ch = this.peek();
      this.i += 1;
      if (ch === quote) return { type: "literal", value: out };
      if (ch === "\\") {
        const next = this.peek();
        this.i += 1;
        const map = { n: "\n", t: "\t", r: "\r", "\\": "\\", '"': '"', "'": "'" };
        out += map[next] ?? next;
      } else {
        out += ch;
      }
    }
    this.fail("字符串没有结束引号。");
  }

  parseNumber() {
    const start = this.i;
    if (this.peek() === "-") this.i += 1;
    if (!(this.peek() >= "0" && this.peek() <= "9")) this.fail("数字格式不正确。");
    while (this.peek() >= "0" && this.peek() <= "9") this.i += 1;
    if (this.peek() === ".") {
      this.i += 1;
      if (!(this.peek() >= "0" && this.peek() <= "9")) this.fail("数字格式不正确。");
      while (this.peek() >= "0" && this.peek() <= "9") this.i += 1;
    }
    return { type: "literal", value: Number(this.source.slice(start, this.i)) };
  }

  parseIdent() {
    const start = this.i;
    this.i += 1;
    while (isIdentPart(this.peek())) this.i += 1;
    const raw = this.source.slice(start, this.i);
    if (raw === "true") return { type: "literal", value: true };
    if (raw === "false") return { type: "literal", value: false };
    if (raw === "null") return { type: "literal", value: null };
    return { type: "prop", name: raw };
  }
}

function toComparable(value) {
  if (value === undefined) return undefined;
  if (typeof value === "number" || typeof value === "boolean" || value === null) return value;
  if (typeof value === "string" && value !== "" && !Number.isNaN(Number(value)) && /^-?\d+(\.\d+)?$/.test(value)) {
    return Number(value);
  }
  return value;
}

function resolveValue(node, expr) {
  if (expr.type === "literal") return expr.value;
  if (expr.type === "prop") return readProp(node, expr.name);
  return evaluatePredicate(node, expr);
}

function compare(op, left, right) {
  if (op === "~") {
    if (typeof right !== "string") return false;
    let re;
    try {
      re = new RegExp(right);
    } catch {
      return false;
    }
    return re.test(String(left ?? ""));
  }
  const a = toComparable(left);
  const b = toComparable(right);
  switch (op) {
    case "=":
    case "==":
      return a === b || String(left ?? "") === String(right ?? "");
    case "!=":
      return !(a === b || String(left ?? "") === String(right ?? ""));
    case ">":
      return a > b;
    case ">=":
      return a >= b;
    case "<":
      return a < b;
    case "<=":
      return a <= b;
    default:
      return false;
  }
}

export function evaluatePredicate(node, expr) {
  switch (expr.type) {
    case "or":
      return Boolean(evaluatePredicate(node, expr.left) || evaluatePredicate(node, expr.right));
    case "and":
      return Boolean(evaluatePredicate(node, expr.left) && evaluatePredicate(node, expr.right));
    case "not":
      return !evaluatePredicate(node, expr.expr);
    case "truthy": {
      const value = resolveValue(node, expr.value);
      return !(value === undefined || value === null || value === false || value === "" || value === 0);
    }
    case "cmp":
      return compare(expr.op, resolveValue(node, expr.left), resolveValue(node, expr.right));
    default:
      return false;
  }
}

export function parsePredicate(source, offset = 0) {
  if (!source.trim()) throw new QueryError("谓词不能为空。", offset);
  return new PredParser(source, offset).parse();
}

export function compileRegex(pattern, position) {
  if (pattern.length > 160) {
    throw new QueryError("正则过长，请缩短到 160 个字符以内。", position);
  }
  try {
    return new RegExp(pattern);
  } catch (error) {
    throw new QueryError(`正则无效：${error.message}`, position);
  }
}
