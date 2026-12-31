import { fail } from "./errors.js";

const KEYWORDS = new Set([
  "SELECT",
  "DISTINCT",
  "FROM",
  "WHERE",
  "AND",
  "OR",
  "NOT",
  "IN",
  "BETWEEN",
  "LIKE",
  "IS",
  "NULL",
  "INNER",
  "LEFT",
  "OUTER",
  "JOIN",
  "ON",
  "GROUP",
  "BY",
  "HAVING",
  "ORDER",
  "ASC",
  "DESC",
  "LIMIT",
  "AS",
  "COUNT",
  "SUM",
  "AVG",
  "MIN",
  "MAX",
  "TRUE",
  "FALSE",
]);

const TWO_CHAR = {
  "<=": "LTE",
  ">=": "GTE",
  "!=": "NEQ",
  "<>": "NEQ",
};

const ONE_CHAR = {
  "=": "EQ",
  "<": "LT",
  ">": "GT",
  "+": "PLUS",
  "-": "MINUS",
  "*": "STAR",
  "/": "SLASH",
  "%": "PERCENT",
  ",": "COMMA",
  ".": "DOT",
  "(": "LPAREN",
  ")": "RPAREN",
  ";": "SEMI",
};

function isIdentStart(ch) {
  return /[A-Za-z_\u4e00-\u9fff]/.test(ch);
}

function isIdentPart(ch) {
  return /[A-Za-z0-9_\u4e00-\u9fff]/.test(ch);
}

export function tokenize(sql) {
  const src = String(sql ?? "");
  const tokens = [];
  let i = 0;
  let line = 1;
  let column = 1;

  const peek = (n = 0) => src[i + n] ?? "";
  const loc = () => ({ line, column, offset: i });

  const advance = () => {
    const ch = src[i++] ?? "";
    if (ch === "\n") {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
    return ch;
  };

  while (i < src.length) {
    const start = loc();
    const ch = peek();

    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      advance();
      continue;
    }

    if (ch === "-" && peek(1) === "-") {
      while (i < src.length && peek() !== "\n") advance();
      continue;
    }

    if (ch === "/" && peek(1) === "*") {
      advance();
      advance();
      let closed = false;
      while (i < src.length) {
        if (peek() === "*" && peek(1) === "/") {
          advance();
          advance();
          closed = true;
          break;
        }
        advance();
      }
      if (!closed) fail("未结束的块注释", start);
      continue;
    }

    if (ch === "'" || ch === '"') {
      const quote = ch;
      advance();
      let value = "";
      let closed = false;
      while (i < src.length) {
        const cur = advance();
        if (cur === quote) {
          if (peek() === quote) {
            value += quote;
            advance();
            continue;
          }
          closed = true;
          break;
        }
        value += cur;
      }
      if (!closed) fail(quote === "'" ? "未结束的字符串" : "未结束的标识符", start);
      tokens.push({
        type: quote === "'" ? "STRING" : "IDENT",
        value,
        quoted: true,
        ...start,
      });
      continue;
    }

    if (ch === "`") {
      advance();
      let value = "";
      let closed = false;
      while (i < src.length) {
        const cur = advance();
        if (cur === "`") {
          closed = true;
          break;
        }
        value += cur;
      }
      if (!closed) fail("未结束的标识符", start);
      tokens.push({ type: "IDENT", value, quoted: true, ...start });
      continue;
    }

    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(peek(1)))) {
      let raw = "";
      while (/[0-9]/.test(peek())) raw += advance();
      if (peek() === "." && /[0-9]/.test(peek(1))) {
        raw += advance();
        while (/[0-9]/.test(peek())) raw += advance();
      }
      tokens.push({ type: "NUMBER", value: Number(raw), raw, ...start });
      continue;
    }

    const two = ch + peek(1);
    if (TWO_CHAR[two]) {
      advance();
      advance();
      tokens.push({ type: TWO_CHAR[two], value: two, ...start });
      continue;
    }

    if (ONE_CHAR[ch]) {
      advance();
      tokens.push({ type: ONE_CHAR[ch], value: ch, ...start });
      continue;
    }

    if (isIdentStart(ch)) {
      let raw = "";
      while (isIdentPart(peek())) raw += advance();
      const upper = raw.toUpperCase();
      if (KEYWORDS.has(upper)) {
        tokens.push({ type: "KEYWORD", value: upper, raw, ...start });
      } else {
        tokens.push({ type: "IDENT", value: raw, quoted: false, ...start });
      }
      continue;
    }

    fail(`无法识别的字符 “${ch}”`, start);
  }

  tokens.push({ type: "EOF", value: "", line, column, offset: i });
  return tokens;
}

export { KEYWORDS };
