import { QueryError } from "./errors.js";
import { compileRegex, parsePredicate } from "./predicate.js";

function isNameStart(ch) {
  return /[A-Za-z0-9_\u4e00-\u9fff$]/.test(ch);
}

function isNamePart(ch) {
  return /[A-Za-z0-9_\u4e00-\u9fff.$@-]/.test(ch);
}

class QueryParser {
  constructor(source) {
    this.source = source;
    this.i = 0;
  }

  peek() {
    return this.source[this.i] ?? "";
  }

  eof() {
    return this.i >= this.source.length;
  }

  fail(message) {
    throw new QueryError(message, this.i);
  }

  skipSpace() {
    while (this.peek() === " " || this.peek() === "\t") this.i += 1;
  }

  parse() {
    this.skipSpace();
    if (this.eof()) this.fail("查询不能为空。");

    const steps = [];
    let axis = "child";

    if (this.source.startsWith("//", this.i)) {
      axis = "descendant";
      this.i += 2;
    } else if (this.peek() === "/") {
      axis = "child";
      this.i += 1;
      if (this.eof() || this.peek() === ":") {
        const projection = this.parseProjection();
        this.skipSpace();
        if (!this.eof()) this.fail("查询末尾有多余内容。");
        return { source: this.source, steps, projection, rootOnly: true };
      }
    }

    steps.push(this.parseStep(axis));

    while (!this.eof()) {
      this.skipSpace();
      if (this.peek() === ":") break;
      if (this.source.startsWith("//", this.i)) {
        this.i += 2;
        steps.push(this.parseStep("descendant"));
        continue;
      }
      if (this.peek() === "/") {
        this.i += 1;
        steps.push(this.parseStep("child"));
        continue;
      }
      if (this.source.startsWith("->", this.i)) {
        this.i += 2;
        steps.push(this.parseLinkStep());
        continue;
      }
      this.fail(`无法解析「${this.source.slice(this.i)}」。`);
    }

    const projection = this.parseProjection();
    this.skipSpace();
    if (!this.eof()) this.fail("查询末尾有多余内容。");
    return { source: this.source, steps, projection, rootOnly: false };
  }

  parseProjection() {
    this.skipSpace();
    if (!this.source.startsWith("::", this.i)) return null;
    this.i += 2;
    this.skipSpace();
    if (this.eof()) return { prop: "value" };
    const start = this.i;
    if (this.peek() === ".") {
      this.i += 1;
      return { prop: "value" };
    }
    if (!isNameStart(this.peek()) && this.peek() !== "*") this.fail("投影需要属性名。");
    this.i += 1;
    while (isNamePart(this.peek())) this.i += 1;
    return { prop: this.source.slice(start, this.i) };
  }

  parseLinkStep() {
    this.skipSpace();
    const start = this.i;
    if (this.peek() === "*") {
      this.i += 1;
      const step = {
        axis: "link",
        matcher: { type: "wildcard" },
        predicate: null,
        quantifier: null,
        source: `->${this.source.slice(start, this.i)}`,
      };
      this.parseStepTail(step);
      return step;
    }
    if (!isNameStart(this.peek())) this.fail("交叉链接需要关系名，例如 ->manager。");
    this.i += 1;
    while (isNamePart(this.peek())) this.i += 1;
    const rel = this.source.slice(start, this.i);
    const step = {
      axis: "link",
      matcher: { type: "link", rel },
      predicate: null,
      quantifier: null,
      source: `->${rel}`,
    };
    this.parseStepTail(step);
    return step;
  }

  parseStep(axis) {
    this.skipSpace();
    if (this.eof() || this.peek() === "/" || this.peek() === ":") {
      this.fail("路径片段不完整。");
    }

    const start = this.i;
    let matcher;
    if (this.peek() === "{") {
      matcher = { type: "wildcard" };
    } else if (this.peek() === "*") {
      this.i += 1;
      matcher = { type: "wildcard" };
    } else if (this.peek() === "~") {
      matcher = this.parseRegexMatcher();
    } else if (this.peek() === "[" && !/^\[\d+\]/.test(this.source.slice(this.i))) {
      matcher = { type: "wildcard" };
    } else if (isNameStart(this.peek()) || this.peek() === "[") {
      matcher = this.parseNameMatcher();
    } else {
      this.fail(`无法识别的片段「${this.peek()}」。`);
    }

    const step = {
      axis,
      matcher,
      predicate: null,
      quantifier: null,
      source: "",
    };
    this.parseStepTail(step);
    step.source = `${axis === "descendant" ? "//" : "/"}${this.source.slice(start, this.i)}`;
    return step;
  }

  parseStepTail(step) {
    let sawPred = false;
    let sawQuant = false;
    while (!this.eof()) {
      this.skipSpace();
      if (this.peek() === "[" && !sawPred) {
        step.predicate = this.parsePredicate();
        sawPred = true;
        continue;
      }
      if (this.peek() === "{" && !sawQuant) {
        step.quantifier = this.parseQuantifier();
        sawQuant = true;
        continue;
      }
      if ((this.peek() === "+" || this.peek() === "?" ) && !sawQuant) {
        const ch = this.peek();
        this.i += 1;
        step.quantifier = ch === "+" ? { min: 1, max: Infinity } : { min: 0, max: 1 };
        sawQuant = true;
        continue;
      }
      break;
    }
  }

  parseNameMatcher() {
    if (this.peek() === "[") {
      const start = this.i;
      this.i += 1;
      while (!this.eof() && this.peek() !== "]") this.i += 1;
      if (this.peek() !== "]") this.fail("数组下标缺少右方括号。");
      this.i += 1;
      return { type: "name", name: this.source.slice(start, this.i) };
    }
    const start = this.i;
    this.i += 1;
    while (isNamePart(this.peek()) && !this.source.startsWith("->", this.i)) this.i += 1;
    const name = this.source.slice(start, this.i);
    if (!name) this.fail("缺少节点名称。");
    return { type: "name", name };
  }

  parseRegexMatcher() {
    const start = this.i;
    this.i += 1;
    const quote = this.peek();
    let pattern = "";
    if (quote === '"' || quote === "'") {
      this.i += 1;
      while (!this.eof() && this.peek() !== quote) {
        if (this.peek() === "\\") {
          pattern += this.peek();
          this.i += 1;
          if (this.eof()) this.fail("正则字符串没有结束。");
        }
        pattern += this.peek();
        this.i += 1;
      }
      if (this.peek() !== quote) this.fail("正则字符串缺少结束引号。");
      this.i += 1;
    } else {
      while (!this.eof()) {
        const ch = this.peek();
        if (ch === "/" || ch === "[" || ch === ":") break;
        if (ch === "{" && /[0-9]/.test(this.source[this.i + 1] || "")) break;
        pattern += ch;
        this.i += 1;
      }
      pattern = pattern.trim();
    }
    if (!pattern) this.fail("正则片段不能为空。");
    return { type: "regex", pattern, regex: compileRegex(pattern, start) };
  }

  parsePredicate() {
    const start = this.i;
    this.i += 1;
    let depth = 1;
    let quote = null;
    while (!this.eof() && depth > 0) {
      const ch = this.peek();
      this.i += 1;
      if (quote) {
        if (ch === "\\") this.i += 1;
        else if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === "[") depth += 1;
      else if (ch === "]") depth -= 1;
    }
    if (depth !== 0) this.fail("谓词缺少右方括号。");
    const inner = this.source.slice(start + 1, this.i - 1);
    return {
      source: inner,
      expr: parsePredicate(inner, start + 1),
    };
  }

  parseQuantifier() {
    const start = this.i;
    this.i += 1;
    const close = this.source.indexOf("}", this.i);
    if (close < 0) this.fail("量词缺少右花括号。");
    const body = this.source.slice(this.i, close).trim();
    this.i = close + 1;
    if (!body) this.fail("量词不能为空。");
    const parts = body.split(",").map((part) => part.trim());
    if (parts.length > 2) this.fail("量词格式应为 {n}、{n,m} 或 {n,}。");
    const min = Number(parts[0]);
    if (!Number.isInteger(min) || min < 0) this.fail("量词下限必须是非负整数。");
    let max = min;
    if (parts.length === 2) {
      if (parts[1] === "") max = Infinity;
      else {
        max = Number(parts[1]);
        if (!Number.isInteger(max) || max < min) this.fail("量词上限必须是不小于下限的整数。");
      }
    }
    if (max !== Infinity && max > 32) this.fail("量词上限不能超过 32。");
    if (min > 32) this.fail("量词下限不能超过 32。");
    return { min, max, source: this.source.slice(start, this.i) };
  }
}

export function parseQuery(source) {
  if (typeof source !== "string") {
    throw new QueryError("查询必须是字符串。", 0);
  }
  return new QueryParser(source.trim()).parse();
}
