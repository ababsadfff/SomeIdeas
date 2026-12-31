import { fail } from "./errors.js";
import { tokenize } from "./lexer.js";

const AGGREGATES = new Set(["COUNT", "SUM", "AVG", "MIN", "MAX"]);

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.i = 0;
  }

  peek(n = 0) {
    return this.tokens[this.i + n] ?? this.tokens[this.tokens.length - 1];
  }

  at(type, value) {
    const tok = this.peek();
    if (tok.type !== type) return false;
    if (value != null && tok.value !== value) return false;
    return true;
  }

  eat(type, value, message) {
    const tok = this.peek();
    if (!this.at(type, value)) {
      fail(message ?? `期望 ${value ?? type}，实际得到 ${describe(tok)}`, tok);
    }
    this.i += 1;
    return tok;
  }

  match(type, value) {
    if (this.at(type, value)) {
      const tok = this.peek();
      this.i += 1;
      return tok;
    }
    return null;
  }

  parseStatement() {
    if (this.at("EOF")) fail("SQL 语句为空", this.peek());
    const stmt = this.parseSelect();
    this.match("SEMI");
    if (!this.at("EOF")) {
      fail(`语句结束后仍有多余内容：${describe(this.peek())}`, this.peek());
    }
    return stmt;
  }

  parseSelect() {
    this.eat("KEYWORD", "SELECT", "查询必须以 SELECT 开头");
    const distinct = Boolean(this.match("KEYWORD", "DISTINCT"));
    const columns = this.parseSelectList();
    let from = null;
    const joins = [];
    if (this.match("KEYWORD", "FROM")) {
      from = this.parseTableRef();
      while (this.atJoin()) {
        joins.push(this.parseJoin());
      }
    }
    const where = this.match("KEYWORD", "WHERE") ? this.parseExpr() : null;
    const groupBy = [];
    if (this.match("KEYWORD", "GROUP")) {
      this.eat("KEYWORD", "BY", "GROUP 之后需要 BY");
      groupBy.push(this.parseExpr());
      while (this.match("COMMA")) groupBy.push(this.parseExpr());
    }
    const having = this.match("KEYWORD", "HAVING") ? this.parseExpr() : null;
    const orderBy = [];
    if (this.match("KEYWORD", "ORDER")) {
      this.eat("KEYWORD", "BY", "ORDER 之后需要 BY");
      orderBy.push(this.parseOrderItem());
      while (this.match("COMMA")) orderBy.push(this.parseOrderItem());
    }
    let limit = null;
    if (this.match("KEYWORD", "LIMIT")) {
      const tok = this.eat("NUMBER", null, "LIMIT 之后需要非负整数");
      if (!Number.isInteger(tok.value) || tok.value < 0) {
        fail("LIMIT 必须是非负整数", tok);
      }
      limit = tok.value;
    }
    if (!from && (joins.length || where || groupBy.length || having || orderBy.length)) {
      fail("缺少 FROM 子句", this.peek());
    }
    return {
      type: "Select",
      distinct,
      columns,
      from,
      joins,
      where,
      groupBy,
      having,
      orderBy,
      limit,
    };
  }

  parseSelectList() {
    const items = [this.parseSelectItem()];
    while (this.match("COMMA")) items.push(this.parseSelectItem());
    return items;
  }

  parseSelectItem() {
    if (this.at("STAR")) {
      const tok = this.eat("STAR");
      return { type: "Star", table: null, ...pickLoc(tok) };
    }
    if (this.at("IDENT") && this.peek(1).type === "DOT" && this.peek(2).type === "STAR") {
      const table = this.eat("IDENT").value;
      this.eat("DOT");
      const tok = this.eat("STAR");
      return { type: "Star", table, ...pickLoc(tok) };
    }
    const expr = this.parseExpr();
    let alias = null;
    if (this.match("KEYWORD", "AS")) {
      alias = this.parseAliasName();
    } else if (this.at("IDENT") && !this.atKeywordAhead()) {
      alias = this.eat("IDENT").value;
    }
    return { type: "SelectItem", expr, alias };
  }

  atKeywordAhead() {
    return this.at("KEYWORD");
  }

  parseAliasName() {
    if (this.at("IDENT")) return this.eat("IDENT").value;
    if (this.at("KEYWORD")) return this.eat("KEYWORD").raw ?? this.peek().value;
    fail("别名必须是标识符", this.peek());
  }

  parseTableRef() {
    const nameTok = this.eat("IDENT", null, "FROM 之后需要表名");
    const alias = this.parseOptionalAlias();
    return { table: nameTok.value, alias, ...pickLoc(nameTok) };
  }

  parseOptionalAlias() {
    if (this.match("KEYWORD", "AS")) return this.parseAliasName();
    if (this.at("IDENT")) return this.eat("IDENT").value;
    return null;
  }

  atJoin() {
    return (
      this.at("KEYWORD", "JOIN") ||
      this.at("KEYWORD", "INNER") ||
      this.at("KEYWORD", "LEFT")
    );
  }

  parseJoin() {
    let joinType = "INNER";
    if (this.match("KEYWORD", "INNER")) {
      this.eat("KEYWORD", "JOIN", "INNER 之后需要 JOIN");
    } else if (this.match("KEYWORD", "LEFT")) {
      this.match("KEYWORD", "OUTER");
      this.eat("KEYWORD", "JOIN", "LEFT 之后需要 JOIN");
      joinType = "LEFT";
    } else {
      this.eat("KEYWORD", "JOIN", "期望 JOIN");
    }
    const table = this.parseTableRef();
    this.eat("KEYWORD", "ON", "JOIN 之后需要 ON 条件");
    const on = this.parseExpr();
    return { type: joinType, table: table.table, alias: table.alias, on, ...pickLoc(table) };
  }

  parseOrderItem() {
    const expr = this.parseExpr();
    let dir = "ASC";
    if (this.match("KEYWORD", "DESC")) dir = "DESC";
    else this.match("KEYWORD", "ASC");
    return { expr, dir };
  }

  parseExpr() {
    return this.parseOr();
  }

  parseOr() {
    let left = this.parseAnd();
    while (this.match("KEYWORD", "OR")) {
      left = { type: "Binary", op: "OR", left, right: this.parseAnd() };
    }
    return left;
  }

  parseAnd() {
    let left = this.parseNot();
    while (this.match("KEYWORD", "AND")) {
      left = { type: "Binary", op: "AND", left, right: this.parseNot() };
    }
    return left;
  }

  parseNot() {
    if (this.match("KEYWORD", "NOT")) {
      return { type: "Unary", op: "NOT", expr: this.parseNot() };
    }
    return this.parsePredicate();
  }

  parsePredicate() {
    let left = this.parseAdd();
    if (this.match("KEYWORD", "IS")) {
      const not = Boolean(this.match("KEYWORD", "NOT"));
      this.eat("KEYWORD", "NULL", "IS 之后需要 NULL");
      return { type: "IsNull", expr: left, not };
    }
    let not = false;
    if (this.at("KEYWORD", "NOT") && ["LIKE", "IN", "BETWEEN"].includes(this.peek(1).value)) {
      this.eat("KEYWORD", "NOT");
      not = true;
    }
    if (this.match("KEYWORD", "LIKE")) {
      return { type: "Like", expr: left, pattern: this.parseAdd(), not };
    }
    if (this.match("KEYWORD", "IN")) {
      this.eat("LPAREN", null, "IN 之后需要括号列表");
      const list = [];
      if (!this.at("RPAREN")) {
        list.push(this.parseExpr());
        while (this.match("COMMA")) list.push(this.parseExpr());
      }
      this.eat("RPAREN", null, "IN 列表缺少右括号");
      return { type: "In", expr: left, list, not };
    }
    if (this.match("KEYWORD", "BETWEEN")) {
      const low = this.parseAdd();
      this.eat("KEYWORD", "AND", "BETWEEN 需要 AND 连接上下界");
      const high = this.parseAdd();
      return { type: "Between", expr: left, low, high, not };
    }
    const cmp = this.matchCmp();
    if (cmp) {
      return { type: "Binary", op: cmp, left, right: this.parseAdd() };
    }
    if (not) fail("NOT 之后需要 LIKE、IN 或 BETWEEN", this.peek());
    return left;
  }

  matchCmp() {
    const map = { EQ: "=", NEQ: "!=", LT: "<", LTE: "<=", GT: ">", GTE: ">=" };
    const tok = this.peek();
    if (map[tok.type]) {
      this.i += 1;
      return map[tok.type];
    }
    return null;
  }

  parseAdd() {
    let left = this.parseMul();
    while (this.at("PLUS") || this.at("MINUS")) {
      const op = this.eat(this.peek().type).value;
      left = { type: "Binary", op, left, right: this.parseMul() };
    }
    return left;
  }

  parseMul() {
    let left = this.parseUnary();
    while (this.at("STAR") || this.at("SLASH") || this.at("PERCENT")) {
      const op = this.eat(this.peek().type).value;
      left = { type: "Binary", op, left, right: this.parseUnary() };
    }
    return left;
  }

  parseUnary() {
    if (this.match("MINUS")) {
      return { type: "Unary", op: "-", expr: this.parseUnary() };
    }
    if (this.match("PLUS")) return this.parseUnary();
    return this.parsePrimary();
  }

  parsePrimary() {
    const tok = this.peek();
    if (this.match("NUMBER")) return { type: "Literal", value: tok.value, ...pickLoc(tok) };
    if (this.match("STRING")) return { type: "Literal", value: tok.value, ...pickLoc(tok) };
    if (this.match("KEYWORD", "NULL")) return { type: "Literal", value: null, ...pickLoc(tok) };
    if (this.match("KEYWORD", "TRUE")) return { type: "Literal", value: true, ...pickLoc(tok) };
    if (this.match("KEYWORD", "FALSE")) return { type: "Literal", value: false, ...pickLoc(tok) };
    if (this.match("STAR")) return { type: "Star", table: null, ...pickLoc(tok) };
    if (this.match("LPAREN")) {
      const expr = this.parseExpr();
      this.eat("RPAREN", null, "缺少右括号");
      return expr;
    }
    if (this.at("KEYWORD") && AGGREGATES.has(tok.value)) {
      return this.parseAggregate();
    }
    if (this.at("IDENT")) {
      const first = this.eat("IDENT");
      if (this.match("DOT")) {
        if (this.match("STAR")) return { type: "Star", table: first.value, ...pickLoc(first) };
        const col = this.eat("IDENT", null, "表名之后需要列名");
        return { type: "Column", table: first.value, name: col.value, ...pickLoc(first) };
      }
      if (this.at("LPAREN")) {
        fail(`未知函数 ${first.value}`, first);
      }
      return { type: "Column", table: null, name: first.value, ...pickLoc(first) };
    }
    fail(`意外的记号 ${describe(tok)}`, tok);
  }

  parseAggregate() {
    const tok = this.eat("KEYWORD");
    this.eat("LPAREN", null, `${tok.value} 之后需要左括号`);
    let distinct = false;
    let arg = null;
    let star = false;
    if (this.match("STAR")) {
      star = true;
      if (tok.value !== "COUNT") fail(`${tok.value} 不支持 *`, tok);
    } else {
      distinct = Boolean(this.match("KEYWORD", "DISTINCT"));
      arg = this.parseExpr();
    }
    this.eat("RPAREN", null, `${tok.value} 缺少右括号`);
    return { type: "Aggregate", name: tok.value, arg, star, distinct, ...pickLoc(tok) };
  }
}

function pickLoc(tok) {
  return { line: tok.line, column: tok.column, offset: tok.offset };
}

function describe(tok) {
  if (!tok || tok.type === "EOF") return "语句结束";
  if (tok.type === "STRING") return `字符串 '${tok.value}'`;
  if (tok.type === "KEYWORD") return `关键字 ${tok.value}`;
  if (tok.value !== "" && tok.value != null) return String(tok.raw ?? tok.value);
  return tok.type;
}

export function parseSql(sql) {
  const tokens = tokenize(sql);
  return new Parser(tokens).parseStatement();
}

export function parseSqlWithTokens(sql) {
  const tokens = tokenize(sql);
  return { tokens, ast: new Parser(tokens).parseStatement() };
}

export { AGGREGATES };
