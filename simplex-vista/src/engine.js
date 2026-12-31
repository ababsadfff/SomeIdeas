/** Pure 2D linear-programming engine. No DOM dependencies. */

export const EPS = 1e-9;
export const FEAS_EPS = 1e-8;
export const POINT_EPS = 1e-7;

export function uid(prefix = "c") {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export function cloneProblem(problem) {
  return {
    version: 1,
    name: problem.name || "未命名问题",
    sense: problem.sense === "min" ? "min" : "max",
    objective: {
      x: Number(problem.objective.x),
      y: Number(problem.objective.y),
    },
    constraints: problem.constraints.map((c, i) => ({
      id: c.id || `c${i + 1}`,
      a: Number(c.a),
      b: Number(c.b),
      c: Number(c.c),
      enabled: c.enabled !== false,
      label: c.label || `约束 ${i + 1}`,
    })),
  };
}

export function signedObjective(problem) {
  const sign = problem.sense === "min" ? -1 : 1;
  return { x: sign * problem.objective.x, y: sign * problem.objective.y };
}

export function objectiveValue(problem, point) {
  return problem.objective.x * point.x + problem.objective.y * point.y;
}

export function enabledConstraints(problem) {
  return problem.constraints.filter((c) => c.enabled !== false);
}

export function hypot2(x, y) {
  return Math.hypot(x, y);
}

export function dot(ax, ay, bx, by) {
  return ax * bx + ay * by;
}

export function slack(constraint, point) {
  return constraint.c - constraint.a * point.x - constraint.b * point.y;
}

export function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

export function nearlyEqual(a, b, eps = POINT_EPS) {
  return Math.abs(a - b) <= eps;
}

export function pointsClose(p, q, eps = POINT_EPS) {
  return Math.hypot(p.x - q.x, p.y - q.y) <= eps;
}

export function constraintNorm(constraint) {
  return Math.hypot(constraint.a, constraint.b);
}

export function isDegenerateConstraint(constraint) {
  return constraintNorm(constraint) <= EPS;
}

export function isFeasiblePoint(constraints, point, eps = FEAS_EPS) {
  for (const h of constraints) {
    if (isDegenerateConstraint(h)) {
      if (h.c < -eps) return false;
      continue;
    }
    if (slack(h, point) < -eps) return false;
  }
  return true;
}

export function isStrictlyFeasible(constraints, point, eps = 1e-10) {
  for (const h of constraints) {
    if (isDegenerateConstraint(h)) {
      if (h.c <= eps) return false;
      continue;
    }
    if (slack(h, point) <= eps) return false;
  }
  return constraints.length === 0 || true;
}

export function uniquePoints(points, eps = POINT_EPS) {
  const out = [];
  for (const p of points) {
    if (!out.some((q) => pointsClose(p, q, eps))) out.push({ x: p.x, y: p.y });
  }
  return out;
}

export function intersectConstraints(h1, h2) {
  const det = h1.a * h2.b - h2.a * h1.b;
  if (Math.abs(det) <= 1e-12) return null;
  return {
    x: (h1.c * h2.b - h2.c * h1.b) / det,
    y: (h1.a * h2.c - h2.a * h1.c) / det,
  };
}

export function linePointDirection(constraint) {
  const n = constraintNorm(constraint);
  if (n <= EPS) return null;
  const dx = -constraint.b / n;
  const dy = constraint.a / n;
  let px;
  let py;
  if (Math.abs(constraint.a) >= Math.abs(constraint.b)) {
    px = constraint.c / constraint.a;
    py = 0;
  } else {
    px = 0;
    py = constraint.c / constraint.b;
  }
  return { point: { x: px, y: py }, dir: { x: dx, y: dy } };
}

function feasibleOnLine(constraints, line) {
  const geom = linePointDirection(line);
  if (!geom) return null;
  let tMin = -Infinity;
  let tMax = Infinity;
  const { point, dir } = geom;

  for (const h of constraints) {
    const alpha = h.a * dir.x + h.b * dir.y;
    const beta = h.c - h.a * point.x - h.b * point.y;
    if (Math.abs(alpha) <= 1e-12) {
      if (beta < -FEAS_EPS) return null;
      continue;
    }
    const bound = beta / alpha;
    if (alpha > 0) tMax = Math.min(tMax, bound);
    else tMin = Math.max(tMin, bound);
    if (tMin > tMax + FEAS_EPS) return null;
  }

  let t;
  if (Number.isFinite(tMin) && Number.isFinite(tMax)) t = 0.5 * (tMin + tMax);
  else if (Number.isFinite(tMin)) t = tMin + 1;
  else if (Number.isFinite(tMax)) t = tMax - 1;
  else t = 0;

  return { x: point.x + t * dir.x, y: point.y + t * dir.y };
}

export function findFeasiblePoint(constraints) {
  for (const h of constraints) {
    if (isDegenerateConstraint(h) && h.c < -FEAS_EPS) return null;
  }

  const origin = { x: 0, y: 0 };
  if (isFeasiblePoint(constraints, origin)) return origin;

  const vertices = enumerateVertices(constraints);
  if (vertices.length) return vertices[0];

  for (const line of constraints) {
    if (isDegenerateConstraint(line)) continue;
    const p = feasibleOnLine(constraints, line);
    if (p && isFeasiblePoint(constraints, p)) return p;
  }

  const probes = [
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
    { x: 0, y: -1 },
    { x: 1, y: 1 },
    { x: -1, y: 1 },
    { x: 8, y: 8 },
    { x: -8, y: 3 },
  ];
  for (const p of probes) {
    if (isFeasiblePoint(constraints, p)) return p;
  }
  return null;
}

export function enumerateVertices(constraints) {
  const hs = constraints.filter((h) => !isDegenerateConstraint(h));
  const found = [];
  for (let i = 0; i < hs.length; i += 1) {
    for (let j = i + 1; j < hs.length; j += 1) {
      const p = intersectConstraints(hs[i], hs[j]);
      if (!p) continue;
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      if (isFeasiblePoint(constraints, p, 1e-7)) found.push(p);
    }
  }
  return uniquePoints(found, 1e-6);
}

export function recessionDirections(constraints) {
  const dirs = [];
  const candidates = [];
  for (const h of constraints) {
    if (isDegenerateConstraint(h)) continue;
    const n = constraintNorm(h);
    candidates.push({ x: -h.b / n, y: h.a / n });
    candidates.push({ x: h.b / n, y: -h.a / n });
  }
  candidates.push({ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 });

  for (const d of candidates) {
    const len = Math.hypot(d.x, d.y);
    if (len <= EPS) continue;
    const u = { x: d.x / len, y: d.y / len };
    let ok = true;
    for (const h of constraints) {
      if (h.a * u.x + h.b * u.y > 1e-9) {
        ok = false;
        break;
      }
    }
    if (ok && !dirs.some((e) => Math.hypot(e.x - u.x, e.y - u.y) < 1e-8)) {
      dirs.push(u);
    }
  }
  return dirs;
}

export function hasRecessionDirection(constraints) {
  if (constraints.filter((h) => !isDegenerateConstraint(h)).length === 0) {
    return true;
  }
  return recessionDirections(constraints).length > 0;
}

export function improvingRecession(problem, constraints) {
  const g = signedObjective(problem);
  const dirs = recessionDirections(constraints);
  let best = null;
  let bestGain = 1e-10;
  for (const d of dirs) {
    const gain = g.x * d.x + g.y * d.y;
    if (gain > bestGain) {
      bestGain = gain;
      best = d;
    }
  }
  return best;
}

export function polygonCentroid(vertices) {
  if (!vertices.length) return { x: 0, y: 0 };
  let x = 0;
  let y = 0;
  for (const p of vertices) {
    x += p.x;
    y += p.y;
  }
  return { x: x / vertices.length, y: y / vertices.length };
}

export function polygonArea(vertices) {
  if (vertices.length < 3) return 0;
  let a = 0;
  for (let i = 0; i < vertices.length; i += 1) {
    const p = vertices[i];
    const q = vertices[(i + 1) % vertices.length];
    a += p.x * q.y - q.x * p.y;
  }
  return 0.5 * a;
}

export function sortVerticesCCW(vertices) {
  if (vertices.length <= 2) return vertices.map((p) => ({ x: p.x, y: p.y }));
  const c = polygonCentroid(vertices);
  return vertices
    .map((p) => ({ x: p.x, y: p.y }))
    .sort((p, q) => Math.atan2(p.y - c.y, p.x - c.x) - Math.atan2(q.y - c.y, q.x - c.x));
}

export function activeConstraints(constraints, point, eps = 1e-6) {
  return constraints.filter((h) => !isDegenerateConstraint(h) && Math.abs(slack(h, point)) <= eps);
}

function feasibleDirectionFromVertex(constraints, vertex, dir) {
  const len = Math.hypot(dir.x, dir.y);
  if (len <= EPS) return false;
  const u = { x: dir.x / len, y: dir.y / len };
  for (const h of constraints) {
    if (isDegenerateConstraint(h)) continue;
    const tight = Math.abs(slack(h, vertex)) <= 1e-6;
    const adv = h.a * u.x + h.b * u.y;
    if (tight && adv > 1e-8) return false;
  }
  const probe = { x: vertex.x + 1e-5 * u.x, y: vertex.y + 1e-5 * u.y };
  return isFeasiblePoint(constraints, probe, 1e-6);
}

export function outgoingRays(constraints, vertex) {
  const rays = [];
  const active = activeConstraints(constraints, vertex, 1e-5);
  const dirs = [];
  for (const h of active) {
    const n = constraintNorm(h);
    dirs.push({ x: -h.b / n, y: h.a / n });
    dirs.push({ x: h.b / n, y: -h.a / n });
  }
  for (const d of dirs) {
    if (!feasibleDirectionFromVertex(constraints, vertex, d)) continue;
    const u = { x: d.x / Math.hypot(d.x, d.y), y: d.y / Math.hypot(d.x, d.y) };
    if (rays.some((r) => Math.hypot(r.x - u.x, r.y - u.y) < 1e-7)) continue;
    rays.push(u);
  }
  return rays;
}

export function walkRay(constraints, vertex, dir, vertices) {
  let bestT = Infinity;
  let hit = null;
  for (const h of constraints) {
    if (isDegenerateConstraint(h)) continue;
    const adv = h.a * dir.x + h.b * dir.y;
    if (adv <= 1e-12) continue;
    const t = slack(h, vertex) / adv;
    if (t > 1e-8 && t < bestT - 1e-10) {
      bestT = t;
      hit = h;
    }
  }
  if (!Number.isFinite(bestT) || !hit) {
    return { unbounded: true, next: null, t: Infinity };
  }
  const next = { x: vertex.x + bestT * dir.x, y: vertex.y + bestT * dir.y };
  const matched = vertices.find((p) => pointsClose(p, next, 1e-5)) || next;
  return { unbounded: false, next: matched, t: bestT };
}

export function neighborsOf(constraints, vertex, vertices) {
  const result = [];
  for (const dir of outgoingRays(constraints, vertex)) {
    const walk = walkRay(constraints, vertex, dir, vertices);
    result.push({ dir, ...walk });
  }
  return result;
}

export function computeFeasibleRegion(problem) {
  const constraints = enabledConstraints(problem);
  for (const h of constraints) {
    if (isDegenerateConstraint(h) && h.c < -FEAS_EPS) {
      return emptyRegion("infeasible");
    }
  }

  const vertices = sortVerticesCCW(enumerateVertices(constraints));
  const feasiblePoint = vertices[0] || findFeasiblePoint(constraints);
  if (!feasiblePoint) return emptyRegion("infeasible");

  const unboundedRegion = hasRecessionDirection(constraints);
  const improving = improvingRecession(problem, constraints);
  const area = Math.abs(polygonArea(vertices));
  const boundedPolygon = !unboundedRegion && vertices.length >= 3 && area > 1e-10;

  return {
    status: improving ? "unbounded" : "feasible",
    feasible: true,
    unboundedRegion,
    unboundedObjective: Boolean(improving),
    improvingDirection: improving,
    vertices,
    feasiblePoint,
    boundedPolygon,
    area,
    constraints,
  };
}

function emptyRegion(status) {
  return {
    status,
    feasible: false,
    unboundedRegion: false,
    unboundedObjective: false,
    improvingDirection: null,
    vertices: [],
    feasiblePoint: null,
    boundedPolygon: false,
    area: 0,
    constraints: [],
  };
}

function vertexKey(p) {
  return `${p.x.toFixed(8)},${p.y.toFixed(8)}`;
}

function chooseStartVertex(problem, vertices) {
  if (!vertices.length) return null;
  const origin = vertices.find((p) => pointsClose(p, { x: 0, y: 0 }, 1e-7));
  if (origin && isFeasiblePoint(enabledConstraints(problem), origin)) return origin;

  let worst = vertices[0];
  let worstVal = signedObjective(problem).x * worst.x + signedObjective(problem).y * worst.y;
  for (const v of vertices) {
    const val = signedObjective(problem).x * v.x + signedObjective(problem).y * v.y;
    if (val < worstVal - 1e-12) {
      worst = v;
      worstVal = val;
    }
  }
  return worst;
}

export function solveSimplex(problem) {
  const region = computeFeasibleRegion(problem);
  if (!region.feasible) {
    return {
      status: "infeasible",
      path: [],
      optimum: null,
      optimalVertices: [],
      message: "无可行解",
      region,
    };
  }

  const constraints = region.constraints;
  const g = signedObjective(problem);
  const vertices = region.vertices;
  const path = [];

  if (region.unboundedObjective && vertices.length === 0) {
    const start = region.feasiblePoint;
    const dir = region.improvingDirection;
    path.push(makeIterate(problem, start, 0, "可行点"));
    path.push(
      makeIterate(
        problem,
        { x: start.x + 8 * dir.x, y: start.y + 8 * dir.y },
        1,
        "无界射线"
      )
    );
    return {
      status: "unbounded",
      path,
      optimum: null,
      optimalVertices: [],
      message: "无界解",
      region,
    };
  }

  if (vertices.length === 0) {
    const start = region.feasiblePoint;
    const opt = optimizeWithoutVertices(problem, constraints, start);
    return opt;
  }

  let current = chooseStartVertex(problem, vertices);
  const seen = new Set();
  path.push(makeIterate(problem, current, 0, "初始顶点"));
  seen.add(vertexKey(current));

  for (let pivot = 1; pivot <= vertices.length + 3; pivot += 1) {
    const edges = neighborsOf(constraints, current, vertices);
    let improvingRay = null;
    let bestNeighbor = null;
    let bestGain = 1e-10;

    for (const edge of edges) {
      const gainDir = g.x * edge.dir.x + g.y * edge.dir.y;
      if (edge.unbounded && gainDir > 1e-10) {
        improvingRay = edge;
        break;
      }
      if (!edge.next) continue;
      const gain =
        g.x * (edge.next.x - current.x) + g.y * (edge.next.y - current.y);
      if (gain > bestGain) {
        bestGain = gain;
        bestNeighbor = edge.next;
      }
    }

    if (improvingRay) {
      const far = {
        x: current.x + 8 * improvingRay.dir.x,
        y: current.y + 8 * improvingRay.dir.y,
      };
      path.push(makeIterate(problem, far, pivot, "无界射线"));
      return {
        status: "unbounded",
        path,
        optimum: null,
        optimalVertices: [],
        message: "无界解",
        region,
      };
    }

    if (!bestNeighbor) break;
    const key = vertexKey(bestNeighbor);
    if (seen.has(key)) break;
    seen.add(key);
    current = bestNeighbor;
    path.push(makeIterate(problem, current, pivot, `枢轴 ${pivot}`));
  }

  const optVal = signedObjective(problem).x * current.x + signedObjective(problem).y * current.y;
  const optimalVertices = vertices.filter((v) => {
    const val = signedObjective(problem).x * v.x + signedObjective(problem).y * v.y;
    return Math.abs(val - optVal) <= 1e-7;
  });

  const status = optimalVertices.length > 1 ? "multiple" : "optimal";
  return {
    status,
    path,
    optimum: {
      x: current.x,
      y: current.y,
      objective: objectiveValue(problem, current),
    },
    optimalVertices,
    message: status === "multiple" ? "多重最优解" : "最优解",
    region,
  };
}

function optimizeWithoutVertices(problem, constraints, start) {
  const g = signedObjective(problem);
  if (regionIsAffineConstant(problem, constraints, start)) {
    return {
      status: "optimal",
      path: [makeIterate(problem, start, 0, "可行点")],
      optimum: { x: start.x, y: start.y, objective: objectiveValue(problem, start) },
      optimalVertices: [],
      message: "最优解",
      region: computeFeasibleRegion(problem),
    };
  }

  const dirs = recessionDirections(constraints);
  let bestDir = null;
  let bestGain = 0;
  for (const d of dirs) {
    const gain = g.x * d.x + g.y * d.y;
    if (Math.abs(gain) > Math.abs(bestGain)) {
      bestGain = gain;
      bestDir = d;
    }
  }

  if (bestDir && bestGain > 1e-10) {
    return {
      status: "unbounded",
      path: [
        makeIterate(problem, start, 0, "可行点"),
        makeIterate(
          problem,
          { x: start.x + 8 * bestDir.x, y: start.y + 8 * bestDir.y },
          1,
          "无界射线"
        ),
      ],
      optimum: null,
      optimalVertices: [],
      message: "无界解",
      region: computeFeasibleRegion(problem),
    };
  }

  // Bounded objective on a vertex-less set: search constraint lines.
  let best = start;
  let bestVal = g.x * start.x + g.y * start.y;
  for (const line of constraints) {
    const p = feasibleOnLine(constraints, line);
    if (!p) continue;
    // Sample along the feasible line interval by walking both ways until blocked.
    const geom = linePointDirection(line);
    if (!geom) continue;
    for (const sign of [1, -1]) {
      const dir = { x: sign * geom.dir.x, y: sign * geom.dir.y };
      const walk = walkRay(constraints, p, dir, []);
      const candidate = walk.unbounded
        ? { x: p.x + 12 * dir.x, y: p.y + 12 * dir.y }
        : walk.next || p;
      if (!isFeasiblePoint(constraints, candidate, 1e-6)) continue;
      const val = g.x * candidate.x + g.y * candidate.y;
      if (val > bestVal) {
        bestVal = val;
        best = candidate;
      }
    }
    const val = g.x * p.x + g.y * p.y;
    if (val > bestVal) {
      bestVal = val;
      best = p;
    }
  }

  return {
    status: "optimal",
    path: [makeIterate(problem, start, 0, "可行点"), makeIterate(problem, best, 1, "最优")],
    optimum: { x: best.x, y: best.y, objective: objectiveValue(problem, best) },
    optimalVertices: [],
    message: "最优解",
    region: computeFeasibleRegion(problem),
  };
}

function regionIsAffineConstant(problem, constraints, start) {
  const g = signedObjective(problem);
  if (Math.hypot(g.x, g.y) <= EPS) return true;
  return false;
}

function makeIterate(problem, point, pivot, label) {
  return {
    x: point.x,
    y: point.y,
    objective: objectiveValue(problem, point),
    pivot,
    label,
  };
}

function invert2(h11, h12, h22) {
  const det = h11 * h22 - h12 * h12;
  if (Math.abs(det) < 1e-18) return null;
  return {
    i11: h22 / det,
    i12: -h12 / det,
    i22: h11 / det,
  };
}

function barrierTerms(constraints, point, objective, mu) {
  let gx = -objective.x;
  let gy = -objective.y;
  let h11 = 1e-12;
  let h12 = 0;
  let h22 = 1e-12;
  let logSum = 0;
  for (const h of constraints) {
    if (isDegenerateConstraint(h)) continue;
    const s = slack(h, point);
    if (s <= 1e-14) return null;
    logSum += Math.log(s);
    const inv = 1 / s;
    gx += mu * h.a * inv;
    gy += mu * h.b * inv;
    const w = mu * inv * inv;
    h11 += w * h.a * h.a;
    h12 += w * h.a * h.b;
    h22 += w * h.b * h.b;
  }
  return { gx, gy, h11, h12, h22, logSum };
}

function barrierObjective(constraints, point, objective, mu) {
  let value = objective.x * point.x + objective.y * point.y;
  for (const h of constraints) {
    if (isDegenerateConstraint(h)) continue;
    const s = slack(h, point);
    if (s <= 0) return -Infinity;
    value += mu * Math.log(s);
  }
  return value;
}

function newtonMaximizeBarrier(constraints, start, objective, mu, maxIter = 40) {
  let x = { x: start.x, y: start.y };
  if (!isStrictlyFeasible(constraints, x, 1e-12)) return null;

  for (let iter = 0; iter < maxIter; iter += 1) {
    const terms = barrierTerms(constraints, x, objective, mu);
    if (!terms) return null;
    // Convert minimization gradient of -f to ascent of f: step solves H dx = grad_f
    const inv = invert2(terms.h11, terms.h12, terms.h22);
    let dx;
    let dy;
    if (!inv) {
      dx = -terms.gx;
      dy = -terms.gy;
    } else {
      // terms.gx/gy is gradient of ψ = -f, so Newton min step is -H^{-1} ∇ψ = H^{-1} ∇f
      dx = -(inv.i11 * terms.gx + inv.i12 * terms.gy);
      dy = -(inv.i12 * terms.gx + inv.i22 * terms.gy);
    }

    const gradNorm = Math.hypot(terms.gx, terms.gy);
    const stepNorm = Math.hypot(dx, dy);
    if (gradNorm < 1e-10 || stepNorm < 1e-12) break;

    let alpha = 1;
    const current = barrierObjective(constraints, x, objective, mu);
    let accepted = false;
    for (let ls = 0; ls < 24; ls += 1) {
      const trial = { x: x.x + alpha * dx, y: x.y + alpha * dy };
      if (isStrictlyFeasible(constraints, trial, 1e-14)) {
        const next = barrierObjective(constraints, trial, objective, mu);
        if (next >= current - 1e-14) {
          x = trial;
          accepted = true;
          break;
        }
      }
      alpha *= 0.5;
    }
    if (!accepted) break;
  }
  return x;
}

export function findStrictInteriorPoint(constraints, hint) {
  if (hint && isStrictlyFeasible(constraints, hint, 1e-9)) return { x: hint.x, y: hint.y };

  const vertices = enumerateVertices(constraints);
  if (vertices.length >= 3) {
    const c = polygonCentroid(vertices);
    if (isStrictlyFeasible(constraints, c, 1e-9)) return c;
  }

  let p = hint && isFeasiblePoint(constraints, hint) ? { ...hint } : findFeasiblePoint(constraints);
  if (!p) return null;
  if (isStrictlyFeasible(constraints, p, 1e-9)) return p;

  for (let k = 0; k < 28; k += 1) {
    let dx = 0;
    let dy = 0;
    for (const h of constraints) {
      if (isDegenerateConstraint(h)) continue;
      const n = constraintNorm(h);
      const s = slack(h, p);
      const w = 1 / Math.max(s, 1e-4);
      dx -= (h.a / n) * w;
      dy -= (h.b / n) * w;
    }
    const len = Math.hypot(dx, dy);
    if (len <= EPS) break;
    dx /= len;
    dy /= len;
    let step = 0.4 / (1 + k * 0.15);
    let moved = false;
    for (let t = 0; t < 12; t += 1) {
      const trial = { x: p.x + step * dx, y: p.y + step * dy };
      if (isFeasiblePoint(constraints, trial, 1e-10)) {
        p = trial;
        moved = true;
        break;
      }
      step *= 0.5;
    }
    if (!moved) break;
    if (isStrictlyFeasible(constraints, p, 1e-9)) return p;
  }

  if (isStrictlyFeasible(constraints, p, 1e-8)) return p;
  return isStrictlyFeasible(constraints, p, 1e-7) ? p : null;
}

export function analyticCenter(constraints, start) {
  const interior = start || findStrictInteriorPoint(constraints);
  if (!interior) return null;
  return newtonMaximizeBarrier(constraints, interior, { x: 0, y: 0 }, 1, 50);
}

export function solveInteriorPoint(problem, options = {}) {
  const region = computeFeasibleRegion(problem);
  if (!region.feasible) {
    return {
      status: "infeasible",
      path: [],
      optimum: null,
      message: "无可行解",
      region,
    };
  }

  if (region.unboundedObjective) {
    const start = findStrictInteriorPoint(region.constraints, region.feasiblePoint) || region.feasiblePoint;
    const dir = region.improvingDirection;
    const path = [];
    for (let i = 0; i < 12; i += 1) {
      const p = { x: start.x + i * 0.7 * dir.x, y: start.y + i * 0.7 * dir.y };
      path.push({
        x: p.x,
        y: p.y,
        objective: objectiveValue(problem, p),
        mu: 1 / (i + 1),
        iter: i,
        label: `内点 ${i}`,
      });
    }
    return {
      status: "unbounded",
      path,
      optimum: null,
      message: "无界解",
      region,
    };
  }

  const constraints = region.constraints;
  const g = signedObjective(problem);
  const steps = options.steps ?? 22;
  const muStart = options.muStart ?? 8;
  const muEnd = options.muEnd ?? 1e-6;

  let current = findStrictInteriorPoint(constraints, region.feasiblePoint);
  if (!current) {
    // Degenerate flat region: fall back to simplex samples.
    const simplex = solveSimplex(problem);
    return {
      status: simplex.status,
      path: simplex.path.map((p, i) => ({ ...p, mu: 0, iter: i })),
      optimum: simplex.optimum,
      message: simplex.message,
      region,
    };
  }

  const center = analyticCenter(constraints, current) || current;
  current = center;
  const path = [
    {
      x: current.x,
      y: current.y,
      objective: objectiveValue(problem, current),
      mu: muStart,
      iter: 0,
      label: "解析中心",
    },
  ];

  const log0 = Math.log(muStart);
  const log1 = Math.log(muEnd);
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const mu = Math.exp(log0 + (log1 - log0) * t);
    const next = newtonMaximizeBarrier(constraints, current, g, mu, 36);
    if (!next) break;
    current = next;
    path.push({
      x: current.x,
      y: current.y,
      objective: objectiveValue(problem, current),
      mu,
      iter: i,
      label: `μ=${mu.toExponential(2)}`,
    });
  }

  return {
    status: "optimal",
    path,
    optimum: {
      x: current.x,
      y: current.y,
      objective: objectiveValue(problem, current),
    },
    message: "内点法收敛",
    region,
  };
}

export function clipPolygonToHalfplane(polygon, constraint) {
  if (!polygon.length) return [];
  const out = [];
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const sa = slack(constraint, a);
    const sb = slack(constraint, b);
    const aIn = sa >= -1e-10;
    const bIn = sb >= -1e-10;
    if (aIn && bIn) {
      out.push(b);
    } else if (aIn && !bIn) {
      const t = sa / (sa - sb);
      out.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
    } else if (!aIn && bIn) {
      const t = sa / (sa - sb);
      out.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
      out.push(b);
    }
  }
  return uniquePoints(out, 1e-9);
}

export function clipRegionToBox(problem, box) {
  const constraints = enabledConstraints(problem);
  let poly = [
    { x: box.minX, y: box.minY },
    { x: box.maxX, y: box.minY },
    { x: box.maxX, y: box.maxY },
    { x: box.minX, y: box.maxY },
  ];
  for (const h of constraints) {
    if (isDegenerateConstraint(h)) {
      if (h.c < -FEAS_EPS) return [];
      continue;
    }
    poly = clipPolygonToHalfplane(poly, h);
    if (!poly.length) return [];
  }
  return poly;
}

export function contourSegment(problem, value, box) {
  const { x: cx, y: cy } = problem.objective;
  const n = Math.hypot(cx, cy);
  if (n <= EPS) return null;
  // cx x + cy y = value, clipped to box via Liang-Barsky-like sampling of box edges.
  const line = { a: cx, b: cy, c: value };
  const hits = [];
  const edges = [
    [{ x: box.minX, y: box.minY }, { x: box.maxX, y: box.minY }],
    [{ x: box.maxX, y: box.minY }, { x: box.maxX, y: box.maxY }],
    [{ x: box.maxX, y: box.maxY }, { x: box.minX, y: box.maxY }],
    [{ x: box.minX, y: box.maxY }, { x: box.minX, y: box.minY }],
  ];
  for (const [p, q] of edges) {
    const sp = slack(line, p);
    const sq = slack(line, q);
    if (Math.abs(sp) <= 1e-9) hits.push(p);
    if (sp * sq < 0) {
      const t = sp / (sp - sq);
      hits.push({ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) });
    }
  }
  const uniq = uniquePoints(hits, 1e-7);
  if (uniq.length < 2) return null;
  return [uniq[0], uniq[1]];
}

export function formatNumber(value, digits = 3) {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs !== 0 && (abs >= 1e4 || abs < 1e-3)) return value.toExponential(2);
  const text = value.toFixed(digits);
  return text.replace(/\.?0+$/, "") || "0";
}

export function problemsEqual(a, b) {
  if (!a || !b) return false;
  if (a.sense !== b.sense) return false;
  if (a.objective.x !== b.objective.x || a.objective.y !== b.objective.y) return false;
  if (a.constraints.length !== b.constraints.length) return false;
  return a.constraints.every((c, i) => {
    const d = b.constraints[i];
    return (
      c.a === d.a &&
      c.b === d.b &&
      c.c === d.c &&
      Boolean(c.enabled) === Boolean(d.enabled) &&
      (c.label || "") === (d.label || "")
    );
  });
}
