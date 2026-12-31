import { QueryError } from "./errors.js";
import { parseQuery } from "./parser.js";
import { evaluatePredicate } from "./predicate.js";
import { descendants, readProp, serializeNode } from "./tree.js";

const UNBOUNDED_CAP = 16;

function uniqueHits(hits) {
  const seen = new Set();
  const out = [];
  for (const hit of hits) {
    if (seen.has(hit.node.id)) continue;
    seen.add(hit.node.id);
    out.push(hit);
  }
  return out;
}

function matchName(node, matcher) {
  if (matcher.type === "wildcard") return true;
  if (matcher.type === "name") return node.name === matcher.name;
  if (matcher.type === "regex") return matcher.regex.test(node.name);
  return false;
}

function passPredicate(node, predicate) {
  if (!predicate) return true;
  return evaluatePredicate(node, predicate.expr);
}

function collectAxis(hit, axis) {
  if (axis === "child") return hit.node.children;
  if (axis === "descendant") return descendants(hit.node, false);
  return [];
}

function followLinks(node, matcher) {
  if (matcher.type === "wildcard") return node.links;
  if (matcher.type === "link") return node.links.filter((link) => link.rel === matcher.rel);
  return [];
}

function applyOnce(hits, step, tree) {
  const next = [];
  for (const hit of hits) {
    if (step.axis === "link") {
      for (const link of followLinks(hit.node, step.matcher)) {
        const target = tree.byId.get(link.targetId);
        if (!target) continue;
        if (!passPredicate(target, step.predicate)) continue;
        next.push({
          node: target,
          trail: [...hit.trail, target],
          via: link.rel,
        });
      }
      continue;
    }

    for (const node of collectAxis(hit, step.axis)) {
      if (!matchName(node, step.matcher)) continue;
      if (!passPredicate(node, step.predicate)) continue;
      next.push({
        node,
        trail: [...hit.trail, node],
        via: step.axis,
      });
    }
  }
  return uniqueHits(next);
}

function applyQuantified(hits, step, tree) {
  const quant = step.quantifier;
  if (!quant) return applyOnce(hits, step, tree);

  const max = quant.max === Infinity ? UNBOUNDED_CAP : quant.max;
  const collected = [];
  let frontier = hits;
  if (quant.min === 0) collected.push(...hits);

  for (let count = 1; count <= max; count += 1) {
    frontier = applyOnce(frontier, step, tree);
    if (!frontier.length) break;
    if (count >= quant.min) collected.push(...frontier);
  }
  return uniqueHits(collected);
}

function describeStep(step) {
  const axisText =
    step.axis === "descendant" ? "递归后代" : step.axis === "link" ? "交叉链接" : "直接子节点";
  let matcherText = "任意名称";
  if (step.matcher.type === "name") matcherText = `名称 = ${step.matcher.name}`;
  if (step.matcher.type === "regex") matcherText = `名称匹配 /${step.matcher.pattern}/`;
  if (step.matcher.type === "link") matcherText = `关系 ${step.matcher.rel}`;
  const bits = [axisText, matcherText];
  if (step.predicate) bits.push(`谓词 [${step.predicate.source}]`);
  if (step.quantifier) {
    const { min, max } = step.quantifier;
    bits.push(max === Infinity ? `重复 ${min} 次以上` : min === max ? `重复 ${min} 次` : `重复 ${min}–${max} 次`);
  }
  return bits.join(" · ");
}

function projectHit(hit, projection) {
  if (!projection) return undefined;
  return readProp(hit.node, projection.prop);
}

export function executeQuery(tree, query, options = {}) {
  if (!tree || !tree.root) {
    throw new QueryError("查询需要一棵有效的树。");
  }
  const ast = typeof query === "string" ? parseQuery(query) : query;
  const captureLimit = options.traceLimit ?? 24;

  let hits = [{ node: tree.root, trail: [tree.root], via: "root" }];
  const trace = [
    {
      index: 0,
      source: "/",
      axis: "root",
      note: "从根节点出发",
      before: 0,
      after: 1,
      dropped: 0,
      survivors: [tree.root.path],
      matchedIds: [tree.root.id],
    },
  ];

  if (ast.rootOnly) {
    const matches = hits.map((hit) => formatMatch(hit, ast.projection));
    return buildResult(ast, matches, trace, hits);
  }

  ast.steps.forEach((step, offset) => {
    const beforeHits = hits;
    const before = beforeHits.length;
    hits = applyQuantified(beforeHits, step, tree);
    const after = hits.length;
    trace.push({
      index: offset + 1,
      source: step.source,
      axis: step.axis,
      matcher: step.matcher.type === "regex" ? `~${step.matcher.pattern}` : step.matcher.name || step.matcher.rel || "*",
      predicate: step.predicate ? step.predicate.source : null,
      quantifier: step.quantifier || null,
      note: describeStep(step),
      before,
      after,
      dropped: Math.max(0, before - after),
      survivors: hits.slice(0, captureLimit).map((hit) => hit.node.path),
      matchedIds: hits.map((hit) => hit.node.id),
    });
  });

  const matches = hits.map((hit) => formatMatch(hit, ast.projection));
  return buildResult(ast, matches, trace, hits);
}

function formatMatch(hit, projection) {
  return {
    id: hit.node.id,
    name: hit.node.name,
    path: hit.node.path,
    kind: hit.node.kind,
    value: hit.node.value,
    projected: projectHit(hit, projection),
    trail: hit.trail.map((node) => node.path),
    trailIds: hit.trail.map((node) => node.id),
    node: serializeNode(hit.node),
  };
}

function buildResult(ast, matches, trace, hits) {
  const matchedIds = [...new Set(hits.map((hit) => hit.node.id))];
  const pathIds = [...new Set(hits.flatMap((hit) => hit.trail.map((node) => node.id)))];
  return {
    ok: true,
    query: ast.source,
    projection: ast.projection,
    matchCount: matches.length,
    matches,
    matchedIds,
    pathIds,
    trace,
  };
}

export function runQuery(tree, query, options) {
  try {
    return executeQuery(tree, query, options);
  } catch (error) {
    if (error instanceof QueryError) {
      return {
        ok: false,
        query,
        error: error.message,
        position: error.position,
        matchCount: 0,
        matches: [],
        matchedIds: [],
        pathIds: [],
        trace: [],
      };
    }
    throw error;
  }
}

export { parseQuery };
