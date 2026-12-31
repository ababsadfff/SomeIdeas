import { fail } from "./errors.js";

export function exprHasAggregate(expr) {
  if (!expr || typeof expr !== "object") return false;
  if (expr.type === "Aggregate") return true;
  if (expr.expr && exprHasAggregate(expr.expr)) return true;
  if (expr.left && exprHasAggregate(expr.left)) return true;
  if (expr.right && exprHasAggregate(expr.right)) return true;
  if (expr.pattern && exprHasAggregate(expr.pattern)) return true;
  if (expr.low && exprHasAggregate(expr.low)) return true;
  if (expr.high && exprHasAggregate(expr.high)) return true;
  if (Array.isArray(expr.list) && expr.list.some(exprHasAggregate)) return true;
  if (expr.arg && exprHasAggregate(expr.arg)) return true;
  return false;
}

export function collectAggregates(expr, out = []) {
  if (!expr || typeof expr !== "object") return out;
  if (expr.type === "Aggregate") {
    out.push(expr);
    if (expr.arg) collectAggregates(expr.arg, out);
    return out;
  }
  collectAggregates(expr.expr, out);
  collectAggregates(expr.left, out);
  collectAggregates(expr.right, out);
  collectAggregates(expr.pattern, out);
  collectAggregates(expr.low, out);
  collectAggregates(expr.high, out);
  if (Array.isArray(expr.list)) expr.list.forEach((item) => collectAggregates(item, out));
  collectAggregates(expr.arg, out);
  return out;
}

export function planQuery(ast) {
  if (!ast || ast.type !== "Select") fail("仅支持 SELECT 查询");

  const selectHasAgg = ast.columns.some((item) => item.expr && exprHasAggregate(item.expr));
  const havingHasAgg = exprHasAggregate(ast.having);
  const orderHasAgg = ast.orderBy.some((item) => exprHasAggregate(item.expr));
  const grouped = ast.groupBy.length > 0 || selectHasAgg || havingHasAgg || orderHasAgg;

  if (ast.having && !grouped) {
    fail("HAVING 需要配合 GROUP BY 或聚合函数使用", ast.having);
  }

  const stages = [];
  if (ast.from) {
    stages.push({
      id: "scan",
      kind: "scan",
      title: "表扫描 Scan",
      detail: ast.from.alias ? `${ast.from.table} AS ${ast.from.alias}` : ast.from.table,
    });
    ast.joins.forEach((join, index) => {
      stages.push({
        id: `join-${index}`,
        kind: "join",
        title: join.type === "LEFT" ? "左连接 Left Join" : "内连接 Join",
        detail: join.alias ? `${join.table} AS ${join.alias}` : join.table,
        joinType: join.type,
      });
    });
  } else {
    stages.push({
      id: "scan",
      kind: "scan",
      title: "常量扫描 Scan",
      detail: "无 FROM，生成单行结果",
    });
  }

  if (ast.where) {
    stages.push({
      id: "filter",
      kind: "filter",
      title: "过滤 Filter",
      detail: "WHERE 条件筛选",
    });
  }

  if (grouped) {
    stages.push({
      id: "aggregate",
      kind: "aggregate",
      title: "分组聚合 Aggregate",
      detail: ast.groupBy.length ? "GROUP BY 分组并计算聚合" : "对全部行计算聚合",
    });
  }

  if (ast.having) {
    stages.push({
      id: "having",
      kind: "having",
      title: "分组过滤 Having",
      detail: "HAVING 筛选分组结果",
    });
  }

  stages.push({
    id: "project",
    kind: "project",
    title: ast.distinct ? "投影去重 Project" : "投影 Project",
    detail: ast.distinct ? "SELECT DISTINCT 输出列" : "SELECT 输出列",
  });

  if (ast.orderBy.length) {
    stages.push({
      id: "sort",
      kind: "sort",
      title: "排序 Sort",
      detail: "ORDER BY 排序",
    });
  }

  if (ast.limit != null) {
    stages.push({
      id: "limit",
      kind: "limit",
      title: "截取 Limit",
      detail: `LIMIT ${ast.limit}`,
    });
  }

  return {
    ast,
    grouped,
    stages,
  };
}
