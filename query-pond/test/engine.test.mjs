import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { tokenize } from "../src/engine/lexer.js";
import { parseSql } from "../src/engine/parser.js";
import { planQuery } from "../src/engine/planner.js";
import { createDatabase, executeSql } from "../src/engine/executor.js";
import { parseCsv, parseJsonTable, toCsv } from "../src/engine/csv.js";
import { SqlError } from "../src/engine/errors.js";
import { cloneSampleDatabase } from "../src/data/samples.js";
import { runQuery } from "../src/engine/index.js";

function campusDb() {
  return createDatabase(cloneSampleDatabase("campus").tables);
}

function shopDb() {
  return createDatabase(cloneSampleDatabase("shop").tables);
}

describe("lexer / parser", () => {
  it("tokenizes keywords, identifiers, numbers and strings with positions", () => {
    const tokens = tokenize("SELECT name FROM students WHERE id = 1;");
    assert.equal(tokens[0].type, "KEYWORD");
    assert.equal(tokens[0].value, "SELECT");
    assert.equal(tokens[0].line, 1);
    assert.equal(tokens[0].column, 1);
    const from = tokens.find((t) => t.value === "FROM");
    assert.equal(from.column, 13);
    const strTokens = tokenize("SELECT '林晓'");
    assert.equal(strTokens[1].type, "STRING");
    assert.equal(strTokens[1].value, "林晓");
  });

  it("parses SELECT with join, where, group, having, order and limit", () => {
    const ast = parseSql(`
      SELECT s.major, COUNT(*) AS n
      FROM students AS s
      INNER JOIN enrollments e ON s.id = e.student_id
      WHERE e.score >= 60
      GROUP BY s.major
      HAVING COUNT(*) >= 2
      ORDER BY n DESC
      LIMIT 3
    `);
    assert.equal(ast.type, "Select");
    assert.equal(ast.from.table, "students");
    assert.equal(ast.from.alias, "s");
    assert.equal(ast.joins[0].type, "INNER");
    assert.equal(ast.joins[0].table, "enrollments");
    assert.equal(ast.groupBy.length, 1);
    assert.equal(ast.limit, 3);
    assert.equal(ast.orderBy[0].dir, "DESC");
  });

  it("parses LEFT JOIN, DISTINCT, LIKE, IN, BETWEEN and IS NULL", () => {
    const ast = parseSql(`
      SELECT DISTINCT city
      FROM students
      WHERE name LIKE '林%'
         OR grade IN (1, 2)
         OR id BETWEEN 3 AND 6
         OR city IS NOT NULL
    `);
    assert.equal(ast.distinct, true);
    assert.equal(ast.where.type, "Binary");
    const left = parseSql("SELECT * FROM students s LEFT OUTER JOIN enrollments e ON s.id = e.student_id");
    assert.equal(left.joins[0].type, "LEFT");
  });
});

describe("joins", () => {
  it("executes INNER JOIN across students and enrollments", () => {
    const result = executeSql(
      `SELECT s.name, e.course_id, e.score
       FROM students s
       INNER JOIN enrollments e ON s.id = e.student_id
       WHERE s.id = 1
       ORDER BY e.course_id`,
      campusDb(),
    );
    assert.equal(result.rows.length, 2);
    assert.equal(result.rows[0].name, "林晓");
    assert.equal(result.rows[0].course_id, 101);
  });

  it("keeps unmatched left rows for LEFT JOIN", () => {
    const db = createDatabase({
      directors: {
        columns: ["id", "name"],
        rows: [
          { id: 1, name: "甲" },
          { id: 2, name: "乙" },
        ],
      },
      movies: {
        columns: ["id", "director_id", "title"],
        rows: [{ id: 10, director_id: 1, title: "一片" }],
      },
    });
    const result = executeSql(
      `SELECT d.name, m.title
       FROM directors d
       LEFT JOIN movies m ON m.director_id = d.id
       ORDER BY d.id`,
      db,
    );
    assert.equal(result.rows.length, 2);
    assert.equal(result.rows[1].name, "乙");
    assert.equal(result.rows[1].title, null);
  });
});

describe("where filters", () => {
  it("supports comparison, AND/OR/NOT, LIKE, IN, BETWEEN and IS NULL", () => {
    const db = campusDb();
    const andOr = executeSql(
      "SELECT name FROM students WHERE (city = '杭州' AND major = '计算机') OR name = '陈可' ORDER BY name",
      db,
    );
    assert.deepEqual(
      andOr.rows.map((r) => r.name).sort(),
      ["林晓", "顾言", "陈可"].sort(),
    );

    const like = executeSql("SELECT title FROM courses WHERE title LIKE '%数学%' ORDER BY id", db);
    assert.deepEqual(
      like.rows.map((r) => r.title),
      ["离散数学"],
    );

    const inn = executeSql("SELECT name FROM students WHERE grade IN (1, 4) ORDER BY id", db);
    assert.deepEqual(
      inn.rows.map((r) => r.name),
      ["陈可", "苏晚", "韩池"],
    );

    const between = executeSql("SELECT name FROM students WHERE id BETWEEN 2 AND 4 ORDER BY id", db);
    assert.equal(between.rows.length, 3);

    const isNull = executeSql("SELECT student_id, course_id FROM enrollments WHERE score IS NULL", db);
    assert.equal(isNull.rows.length, 1);
    assert.equal(isNull.rows[0].student_id, 4);

    const not = executeSql("SELECT name FROM students WHERE NOT city = '杭州' AND gender != '男' ORDER BY id", db);
    assert.ok(not.rows.every((r) => r.name !== "林晓"));
  });
});

describe("group by + aggregates + having", () => {
  it("computes COUNT SUM AVG MIN MAX and HAVING", () => {
    const result = executeSql(
      `SELECT s.major,
              COUNT(*) AS n,
              SUM(e.score) AS total,
              AVG(e.score) AS avg_score,
              MIN(e.score) AS min_score,
              MAX(e.score) AS max_score
       FROM students s
       INNER JOIN enrollments e ON s.id = e.student_id
       WHERE e.score IS NOT NULL
       GROUP BY s.major
       HAVING COUNT(*) >= 3
       ORDER BY n DESC`,
      campusDb(),
    );
    assert.ok(result.rows.length >= 2);
    const cs = result.rows.find((r) => r.major === "计算机");
    assert.ok(cs);
    assert.ok(cs.n >= 3);
    assert.ok(cs.total > 0);
    assert.ok(cs.avg_score > 0);
    assert.ok(cs.min_score <= cs.max_score);
  });

  it("aggregates without GROUP BY into a single row", () => {
    const result = executeSql("SELECT COUNT(*) AS n, AVG(price) AS avg_price FROM products", shopDb());
    assert.equal(result.rows.length, 1);
    assert.equal(result.rows[0].n, 6);
    assert.ok(result.rows[0].avg_price > 0);
  });
});

describe("order by + limit + distinct + arithmetic", () => {
  it("orders descending and applies LIMIT", () => {
    const result = executeSql(
      "SELECT name, price FROM products ORDER BY price DESC LIMIT 2",
      shopDb(),
    );
    assert.equal(result.rows.length, 2);
    assert.equal(result.rows[0].name, "手冲咖啡壶");
    assert.ok(result.rows[0].price >= result.rows[1].price);
  });

  it("supports DISTINCT and arithmetic aliases", () => {
    const emptyStar = executeSql("SELECT * FROM students WHERE id = 999", campusDb());
    assert.deepEqual(emptyStar.columns, ["id", "name", "gender", "grade", "major", "city"]);
    assert.equal(emptyStar.rows.length, 0);

    const distinct = executeSql("SELECT DISTINCT city FROM students ORDER BY city", campusDb());
    const cities = distinct.rows.map((r) => r.city);
    assert.equal(cities.length, new Set(cities).size);

    const arith = executeSql(
      "SELECT name, price * 2 AS double_price FROM products WHERE id = 11",
      shopDb(),
    );
    assert.equal(arith.rows[0].double_price, 136);
  });
});

describe("execution pipeline stage counts", () => {
  it("records Scan -> Join -> Filter -> Aggregate -> Sort -> Limit counts", () => {
    const ast = parseSql(`
      SELECT s.major, COUNT(*) AS n
      FROM students s
      INNER JOIN enrollments e ON s.id = e.student_id
      WHERE e.score >= 80
      GROUP BY s.major
      ORDER BY n DESC
      LIMIT 2
    `);
    const plan = planQuery(ast);
    assert.deepEqual(
      plan.stages.map((s) => s.kind),
      ["scan", "join", "filter", "aggregate", "project", "sort", "limit"],
    );

    const result = executeSql(
      `SELECT s.major, COUNT(*) AS n
       FROM students s
       INNER JOIN enrollments e ON s.id = e.student_id
       WHERE e.score >= 80
       GROUP BY s.major
       ORDER BY n DESC
       LIMIT 2`,
      campusDb(),
    );
    const byKind = Object.fromEntries(result.pipeline.map((s) => [s.kind, s]));
    assert.equal(byKind.scan.rowCount, 8);
    assert.ok(byKind.join.rowCount > 0);
    assert.ok(byKind.filter.rowCount <= byKind.join.rowCount);
    assert.ok(byKind.filter.rowCount >= byKind.aggregate.rowCount);
    assert.equal(byKind.sort.rowCount, byKind.aggregate.rowCount);
    assert.equal(byKind.limit.rowCount, Math.min(2, byKind.sort.rowCount));
    assert.equal(result.rows.length, byKind.limit.rowCount);
    assert.ok(result.pipeline.every((stage) => typeof stage.rowCount === "number"));
  });
});

describe("CSV parsing", () => {
  it("parses quoted commas, escaped quotes and infers types", () => {
    const csv = 'name,score,note\n"林,晓",92,"说 ""好"""\n周衡,76,\n';
    const table = parseCsv(csv);
    assert.deepEqual(table.columns, ["name", "score", "note"]);
    assert.equal(table.rows.length, 2);
    assert.equal(table.rows[0].name, "林,晓");
    assert.equal(table.rows[0].score, 92);
    assert.equal(table.rows[0].note, '说 "好"');
    assert.equal(table.rows[1].note, null);
  });

  it("round-trips CSV export and parses JSON tables", () => {
    const csv = toCsv(["id", "name"], [{ id: 1, name: "安然" }]);
    const parsed = parseCsv(csv);
    assert.equal(parsed.rows[0].name, "安然");
    const json = parseJsonTable('[{"id":1,"city":"上海"},{"id":2,"city":"成都"}]');
    assert.deepEqual(json.columns, ["id", "city"]);
    assert.equal(json.rows[1].city, "成都");
  });
});

describe("invalid SQL error reporting", () => {
  it("reports Chinese syntax errors with line and column", () => {
    assert.throws(
      () => parseSql("SELECT FROM students"),
      (err) => {
        assert.ok(err instanceof SqlError);
        assert.match(err.format(), /第 \d+ 行第 \d+ 列/);
        assert.ok(err.line >= 1);
        assert.ok(err.column >= 1);
        return true;
      },
    );

    const failed = runQuery("SELECT name FROM missing_table", cloneSampleDatabase("campus").tables);
    assert.equal(failed.ok, false);
    assert.match(failed.error, /找不到数据表/);

    const bad = runQuery("SELEC name FROM students", cloneSampleDatabase("campus").tables);
    assert.equal(bad.ok, false);
    assert.match(bad.error, /第 1 行第 1 列/);
  });

  it("rejects unknown characters with position", () => {
    try {
      tokenize("SELECT @ FROM students");
      assert.fail("should throw");
    } catch (err) {
      assert.ok(err instanceof SqlError);
      assert.equal(err.line, 1);
      assert.equal(err.column, 8);
    }
  });
});
