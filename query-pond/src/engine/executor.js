import { fail, SqlError } from "./errors.js";
import { parseSql } from "./parser.js";
import { collectAggregates, exprHasAggregate, planQuery } from "./planner.js";

const AMBIGUOUS = Symbol("ambiguous");

function cloneTable(table) {
  return {
    name: table.name,
    columns: [...table.columns],
    rows: table.rows.map((row) => ({ ...row })),
  };
}

export function createDatabase(tables = {}) {
  const db = { tables: {} };
  for (const [name, table] of Object.entries(tables)) {
    addTable(db, name, table);
  }
  return db;
}

export function addTable(db, name, table) {
  const columns = table.columns?.length
    ? [...table.columns]
    : table.rows?.[0]
      ? Object.keys(table.rows[0])
      : [];
  db.tables[name] = {
    name,
    columns,
    rows: (table.rows ?? []).map((row) => {
      const obj = {};
      columns.forEach((col) => {
        obj[col] = row[col] ?? null;
      });
      return obj;
    }),
  };
  return db.tables[name];
}

function lookupTable(db, name, loc) {
  const keys = Object.keys(db.tables);
  const found = keys.find((key) => key === name) ?? keys.find((key) => key.toLowerCase() === name.toLowerCase());
  if (!found) fail(`找不到数据表 “${name}”`, loc);
  return cloneTable(db.tables[found]);
}

function bindSource(table, alias) {
  const names = [table.name];
  if (alias && alias !== table.name) names.push(alias);
  return table.rows.map((record) => {
    const sources = {};
    names.forEach((n) => {
      sources[n] = record;
    });
    return makeBoundRow(sources);
  });
}

function makeBoundRow(sources) {
  const row = { __sources: sources, __values: {} };
  const seen = new Map();
  for (const [tableName, record] of Object.entries(sources)) {
    if (!record) continue;
    for (const [col, value] of Object.entries(record)) {
      row.__values[`${tableName}.${col}`] = value;
      if (!seen.has(col)) seen.set(col, value);
      else if (seen.get(col) !== AMBIGUOUS) seen.set(col, AMBIGUOUS);
    }
  }
  for (const [col, value] of seen.entries()) {
    row.__values[col] = value;
  }
  return row;
}

function nullRecord(table) {
  const rec = {};
  table.columns.forEach((col) => {
    rec[col] = null;
  });
  return rec;
}

function mergeRows(left, rightTable, rightRecord, rightAlias) {
  const sources = { ...left.__sources };
  sources[rightTable.name] = rightRecord;
  if (rightAlias) sources[rightAlias] = rightRecord;
  return makeBoundRow(sources);
}

function resolveColumn(row, table, name, loc) {
  if (row.__group) {
    return resolveGroupColumn(row, table, name, loc);
  }
  if (table) {
    const key = `${table}.${name}`;
    if (!(key in row.__values) && !hasSource(row, table)) {
      fail(`找不到表或别名 “${table}”`, loc);
    }
    if (!(key in row.__values)) fail(`表 “${table}” 中没有列 “${name}”`, loc);
    return row.__values[key];
  }
  if (!(name in row.__values) && !(name in (row.__aliases ?? {}))) {
    fail(`找不到列 “${name}”`, loc);
  }
  if (row.__aliases && name in row.__aliases) return row.__aliases[name];
  const value = row.__values[name];
  if (value === AMBIGUOUS) fail(`列名 “${name}” 有歧义，请加上表名前缀`, loc);
  return value;
}

function hasSource(row, table) {
  return Object.keys(row.__sources ?? {}).some((key) => key.toLowerCase() === table.toLowerCase());
}

function resolveGroupColumn(row, table, name, loc) {
  const sample = row.__group[0];
  if (!sample) return null;
  return resolveColumn(sample, table, name, loc);
}

function isNull(value) {
  return value == null;
}

function toNumber(value, loc) {
  if (isNull(value)) return null;
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  const n = Number(value);
  if (Number.isNaN(n)) fail(`无法将 “${value}” 转换为数字`, loc);
  return n;
}

function compareValues(a, b) {
  if (isNull(a) && isNull(b)) return 0;
  if (isNull(a)) return 1;
  if (isNull(b)) return -1;
  if (typeof a === "number" && typeof b === "number") return a === b ? 0 : a < b ? -1 : 1;
  const an = typeof a === "number" ? a : Number(a);
  const bn = typeof b === "number" ? b : Number(b);
  if (!Number.isNaN(an) && !Number.isNaN(bn) && String(a).trim() !== "" && String(b).trim() !== "") {
    if (typeof a === "number" || typeof b === "number") return an === bn ? 0 : an < bn ? -1 : 1;
  }
  const as = String(a);
  const bs = String(b);
  return as === bs ? 0 : as < bs ? -1 : 1;
}

function likeMatch(text, pattern) {
  let re = "^";
  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i];
    if (ch === "%") re += ".*";
    else if (ch === "_") re += ".";
    else re += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  re += "$";
  return new RegExp(re, "s").test(text);
}

function truthy(value) {
  return value === true;
}

function evalExpr(expr, row, locHint) {
  if (!expr) return null;
  switch (expr.type) {
    case "Literal":
      return expr.value;
    case "Column":
      return resolveColumn(row, expr.table, expr.name, expr);
    case "Star":
      fail("此处不能使用 *", expr);
      break;
    case "Unary": {
      if (expr.op === "NOT") {
        const v = evalExpr(expr.expr, row);
        if (isNull(v)) return null;
        return !truthy(v) && v !== 0 && v !== "0";
      }
      if (expr.op === "-") {
        const v = evalExpr(expr.expr, row);
        if (isNull(v)) return null;
        return -toNumber(v, expr);
      }
      fail(`不支持的一元运算 ${expr.op}`, expr);
      break;
    }
    case "Binary":
      return evalBinary(expr, row);
    case "IsNull": {
      const v = evalExpr(expr.expr, row);
      const result = isNull(v);
      return expr.not ? !result : result;
    }
    case "Like": {
      const v = evalExpr(expr.expr, row);
      const p = evalExpr(expr.pattern, row);
      if (isNull(v) || isNull(p)) return null;
      const matched = likeMatch(String(v), String(p));
      return expr.not ? !matched : matched;
    }
    case "In": {
      const v = evalExpr(expr.expr, row);
      if (isNull(v)) return null;
      let found = false;
      let sawNull = false;
      for (const item of expr.list) {
        const iv = evalExpr(item, row);
        if (isNull(iv)) {
          sawNull = true;
          continue;
        }
        if (compareValues(v, iv) === 0) {
          found = true;
          break;
        }
      }
      if (found) return expr.not ? false : true;
      if (sawNull) return null;
      return expr.not ? true : false;
    }
    case "Between": {
      const v = evalExpr(expr.expr, row);
      const low = evalExpr(expr.low, row);
      const high = evalExpr(expr.high, row);
      if (isNull(v) || isNull(low) || isNull(high)) return null;
      const ok = compareValues(v, low) >= 0 && compareValues(v, high) <= 0;
      return expr.not ? !ok : ok;
    }
    case "Aggregate":
      return evalAggregate(expr, row);
    default:
      fail(`无法计算的表达式`, locHint ?? expr);
  }
}

function evalBinary(expr, row) {
  const { op } = expr;
  if (op === "AND") {
    const l = evalExpr(expr.left, row);
    if (l === false) return false;
    const r = evalExpr(expr.right, row);
    if (r === false) return false;
    if (isNull(l) || isNull(r)) return null;
    return truthy(l) && truthy(r);
  }
  if (op === "OR") {
    const l = evalExpr(expr.left, row);
    if (truthy(l)) return true;
    const r = evalExpr(expr.right, row);
    if (truthy(r)) return true;
    if (isNull(l) || isNull(r)) return null;
    return false;
  }
  const l = evalExpr(expr.left, row);
  const r = evalExpr(expr.right, row);
  if (["=", "!=", "<", "<=", ">", ">="].includes(op)) {
    if (isNull(l) || isNull(r)) return null;
    const c = compareValues(l, r);
    if (op === "=") return c === 0;
    if (op === "!=") return c !== 0;
    if (op === "<") return c < 0;
    if (op === "<=") return c <= 0;
    if (op === ">") return c > 0;
    return c >= 0;
  }
  if (isNull(l) || isNull(r)) return null;
  const ln = toNumber(l, expr);
  const rn = toNumber(r, expr);
  if (op === "+") return ln + rn;
  if (op === "-") return ln - rn;
  if (op === "*") return ln * rn;
  if (op === "/") return rn === 0 ? null : ln / rn;
  if (op === "%") return rn === 0 ? null : ln % rn;
  fail(`不支持的运算符 ${op}`, expr);
}

function aggregateKey(expr) {
  return JSON.stringify(expr);
}

function evalAggregate(expr, row) {
  if (!row.__aggs) fail("此处不能使用聚合函数", expr);
  const key = aggregateKey(expr);
  if (!(key in row.__aggs)) fail("聚合结果缺失", expr);
  return row.__aggs[key];
}

function computeAggregate(expr, rows) {
  const values = [];
  if (expr.star) {
    return rows.length;
  }
  for (const row of rows) {
    const v = evalExpr(expr.arg, row);
    if (!isNull(v)) values.push(v);
  }
  const used = expr.distinct ? uniqueValues(values) : values;
  switch (expr.name) {
    case "COUNT":
      return used.length;
    case "SUM":
      return used.length ? used.reduce((a, b) => a + toNumber(b, expr), 0) : null;
    case "AVG":
      return used.length ? used.reduce((a, b) => a + toNumber(b, expr), 0) / used.length : null;
    case "MIN":
      return used.length ? used.reduce((a, b) => (compareValues(a, b) <= 0 ? a : b)) : null;
    case "MAX":
      return used.length ? used.reduce((a, b) => (compareValues(a, b) >= 0 ? a : b)) : null;
    default:
      fail(`不支持的聚合函数 ${expr.name}`, expr);
  }
}

function uniqueValues(values) {
  const out = [];
  for (const v of values) {
    if (!out.some((x) => compareValues(x, v) === 0)) out.push(v);
  }
  return out;
}

function joinTables(leftRows, rightTable, join, db) {
  const rightBound = bindSource(rightTable, join.alias);
  const out = [];
  for (const left of leftRows) {
    let matched = false;
    for (const right of rightBound) {
      const merged = mergeRows(left, rightTable, right.__sources[rightTable.name], join.alias);
      const ok = evalExpr(join.on, merged);
      if (truthy(ok)) {
        matched = true;
        out.push(merged);
      }
    }
    if (!matched && join.type === "LEFT") {
      out.push(mergeRows(left, rightTable, nullRecord(rightTable), join.alias));
    }
  }
  return out;
}

function groupRows(rows, groupBy) {
  if (groupBy.length === 0) return [rows];
  const map = new Map();
  const order = [];
  for (const row of rows) {
    const key = groupBy.map((expr) => stringifyKey(evalExpr(expr, row))).join("\u0001");
    if (!map.has(key)) {
      map.set(key, []);
      order.push(key);
    }
    map.get(key).push(row);
  }
  return order.map((key) => map.get(key));
}

function stringifyKey(value) {
  if (value == null) return "␀";
  return `${typeof value}:${String(value)}`;
}

function collectNeededAggregates(ast) {
  const list = [];
  ast.columns.forEach((item) => {
    if (item.expr) collectAggregates(item.expr, list);
  });
  collectAggregates(ast.having, list);
  ast.orderBy.forEach((item) => collectAggregates(item.expr, list));
  const uniq = [];
  const seen = new Set();
  for (const agg of list) {
    const key = aggregateKey(agg);
    if (!seen.has(key)) {
      seen.add(key);
      uniq.push(agg);
    }
  }
  return uniq;
}

function exprEquals(a, b) {
  return JSON.stringify(stripLoc(a)) === JSON.stringify(stripLoc(b));
}

function stripLoc(node) {
  if (!node || typeof node !== "object") return node;
  if (Array.isArray(node)) return node.map(stripLoc);
  const out = {};
  for (const [k, v] of Object.entries(node)) {
    if (k === "line" || k === "column" || k === "offset") continue;
    out[k] = stripLoc(v);
  }
  return out;
}

function assertGroupedSelect(ast) {
  if (!ast.groupBy.length && !ast.columns.some((c) => c.expr && exprHasAggregate(c.expr))) return;
  for (const item of ast.columns) {
    if (!item.expr || item.type === "Star" || item.expr.type === "Star") {
      if (ast.groupBy.length || ast.columns.some((c) => c.expr && exprHasAggregate(c.expr))) {
        fail("聚合查询不能使用 *，请列出分组列或聚合表达式", item.expr ?? item);
      }
      continue;
    }
    if (exprHasAggregate(item.expr)) continue;
    const grouped = ast.groupBy.some((g) => exprEquals(g, item.expr) || (item.expr.type === "Column" && g.type === "Column" && g.name === item.expr.name && (g.table ?? null) === (item.expr.table ?? null)));
    if (!grouped && ast.groupBy.length) {
      fail("SELECT 中的非聚合列必须出现在 GROUP BY 中", item.expr);
    }
    if (!grouped && !ast.groupBy.length && ast.columns.some((c) => c.expr && exprHasAggregate(c.expr))) {
      fail("聚合查询中不能直接选择非聚合列", item.expr);
    }
  }
}

function expandStar(item, rows, ast, schemas) {
  const wanted = item.table;
  const names = schemas.filter((n) => !wanted || n.table === wanted || n.alias === wanted);
  const sample = rows[0];
  const cols = [];
  const used = new Set();
  for (const n of names) {
    const sourceName = n.alias || n.table;
    const keys = n.columns;
    for (const col of keys) {
      const ambiguous = sample ? sample.__values[col] === AMBIGUOUS : names.length > 1;
      const label = item.table || !ambiguous ? col : `${sourceName}.${col}`;
      const unique = used.has(label) ? `${sourceName}.${col}` : label;
      used.add(unique);
      cols.push({
        name: unique,
        expr: { type: "Column", table: sourceName, name: col },
      });
    }
  }
  return cols;
}

function defaultName(item, index) {
  if (item.alias) return item.alias;
  const expr = item.expr;
  if (!expr) return `expr_${index + 1}`;
  if (expr.type === "Column") return expr.name;
  if (expr.type === "Aggregate") {
    if (expr.star) return `${expr.name}(*)`;
    if (expr.arg?.type === "Column") return `${expr.name}(${expr.arg.name})`;
    return expr.name;
  }
  return `expr_${index + 1}`;
}

function projectRows(ast, rows, schemas) {
  const columns = [];
  const specs = [];
  ast.columns.forEach((item, index) => {
    if (item.type === "Star" || item.expr?.type === "Star") {
      const expanded = expandStar(item.expr ?? item, rows, ast, schemas);
      if (expanded.length === 0 && rows.length === 0) {
        // keep going; schema will be filled later if possible
      }
      expanded.forEach((col) => {
        columns.push(col.name);
        specs.push(col.expr);
      });
      return;
    }
    columns.push(defaultName(item, index));
    specs.push(item.expr);
  });

  const projected = rows.map((row) => {
    const out = {};
    const aliases = {};
    columns.forEach((name, idx) => {
      const value = evalExpr(specs[idx], row);
      out[name] = value;
      aliases[name] = value;
    });
    out.__aliases = aliases;
    out.__source = row;
    return out;
  });

  return { columns, rows: projected };
}

function distinctRows(columns, rows) {
  const seen = new Set();
  const out = [];
  for (const row of rows) {
    const key = columns.map((col) => stringifyKey(row[col])).join("\u0001");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

function sortRows(rows, orderBy) {
  const decorated = rows.map((row, index) => ({ row, index }));
  decorated.sort((a, b) => {
    for (const item of orderBy) {
      const av = evalOrder(item.expr, a.row);
      const bv = evalOrder(item.expr, b.row);
      const c = compareValues(av, bv);
      if (c !== 0) return item.dir === "DESC" ? -c : c;
    }
    return a.index - b.index;
  });
  return decorated.map((d) => d.row);
}

function evalOrder(expr, projected) {
  if (expr.type === "Column" && !expr.table && projected.__aliases && expr.name in projected.__aliases) {
    return projected.__aliases[expr.name];
  }
  const source = projected.__source ?? projected;
  try {
    return evalExpr(expr, source);
  } catch (err) {
    if (projected.__aliases && expr.type === "Column" && expr.name in projected.__aliases) {
      return projected.__aliases[expr.name];
    }
    throw err;
  }
}

function stripInternal(columns, rows) {
  return rows.map((row) => {
    const obj = {};
    columns.forEach((col) => {
      obj[col] = row[col] ?? null;
    });
    return obj;
  });
}

function recordStage(pipeline, spec, inputRows, outputRows) {
  pipeline.push({
    ...spec,
    inputRows,
    outputRows,
    rowCount: outputRows,
  });
}

export function executeAst(ast, db) {
  const started = Date.now();
  const plan = planQuery(ast);
  assertGroupedSelect(ast);
  const pipeline = [];
  let rows = [];
  const schemas = [];

  if (!ast.from) {
    rows = [makeBoundRow({})];
    recordStage(pipeline, plan.stages.find((s) => s.kind === "scan"), 0, rows.length);
  } else {
    const first = lookupTable(db, ast.from.table, ast.from);
    schemas.push({ table: first.name, alias: ast.from.alias, columns: first.columns });
    rows = bindSource(first, ast.from.alias);
    recordStage(pipeline, plan.stages.find((s) => s.kind === "scan"), first.rows.length, rows.length);

    ast.joins.forEach((join, index) => {
      const right = lookupTable(db, join.table, join);
      schemas.push({ table: right.name, alias: join.alias, columns: right.columns });
      const input = rows.length;
      rows = joinTables(rows, right, join, db);
      recordStage(pipeline, plan.stages.find((s) => s.id === `join-${index}`), input, rows.length);
    });
  }

  if (ast.where) {
    const input = rows.length;
    rows = rows.filter((row) => truthy(evalExpr(ast.where, row)));
    recordStage(pipeline, plan.stages.find((s) => s.kind === "filter"), input, rows.length);
  }

  if (plan.grouped) {
    const input = rows.length;
    const groups = groupRows(rows, ast.groupBy);
    const aggs = collectNeededAggregates(ast);
    rows = groups.map((group) => {
      const base = group[0] ? { ...group[0], __sources: group[0].__sources, __values: { ...group[0].__values } } : makeBoundRow({});
      const aggMap = {};
      aggs.forEach((agg) => {
        aggMap[aggregateKey(agg)] = computeAggregate(agg, group);
      });
      return {
        ...base,
        __group: group,
        __aggs: aggMap,
      };
    });
    if (rows.length === 0 && ast.groupBy.length === 0) {
      const aggMap = {};
      aggs.forEach((agg) => {
        aggMap[aggregateKey(agg)] = computeAggregate(agg, []);
      });
      rows = [{ ...makeBoundRow({}), __group: [], __aggs: aggMap }];
    }
    recordStage(pipeline, plan.stages.find((s) => s.kind === "aggregate"), input, rows.length);
  }

  if (ast.having) {
    const input = rows.length;
    rows = rows.filter((row) => truthy(evalExpr(ast.having, row)));
    recordStage(pipeline, plan.stages.find((s) => s.kind === "having"), input, rows.length);
  }

  const projected = projectRows(ast, rows, schemas);
  let outRows = projected.rows;
  let columns = projected.columns;
  recordStage(pipeline, plan.stages.find((s) => s.kind === "project"), rows.length, outRows.length);

  if (ast.distinct) {
    const input = outRows.length;
    outRows = distinctRows(columns, outRows);
    const projectStage = pipeline.find((s) => s.kind === "project");
    if (projectStage) {
      projectStage.outputRows = outRows.length;
      projectStage.rowCount = outRows.length;
      projectStage.detail = `SELECT DISTINCT，去重前 ${input} 行`;
    }
  }

  if (ast.orderBy.length) {
    const input = outRows.length;
    outRows = sortRows(outRows, ast.orderBy);
    recordStage(pipeline, plan.stages.find((s) => s.kind === "sort"), input, outRows.length);
  }

  if (ast.limit != null) {
    const input = outRows.length;
    outRows = outRows.slice(0, ast.limit);
    recordStage(pipeline, plan.stages.find((s) => s.kind === "limit"), input, outRows.length);
  }

  return {
    columns,
    rows: stripInternal(columns, outRows),
    pipeline,
    plan,
    elapsedMs: Date.now() - started,
  };
}

export function executeSql(sql, db) {
  try {
    const ast = parseSql(sql);
    return executeAst(ast, db);
  } catch (err) {
    if (err instanceof SqlError) throw err;
    throw err;
  }
}
