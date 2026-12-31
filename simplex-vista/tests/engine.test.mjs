import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeFeasibleRegion,
  solveSimplex,
  solveInteriorPoint,
  clipRegionToBox,
  objectiveValue,
} from "../src/engine.js";
import { getPreset, defaultProblem } from "../src/presets.js";
import { parseProblemJSON, serializeProblem, validateProblem } from "../src/persist.js";

function squareProblem() {
  return {
    version: 1,
    name: "单位正方形",
    sense: "max",
    objective: { x: 1, y: 1 },
    constraints: [
      { id: "a", a: 1, b: 0, c: 1, enabled: true, label: "x<=1" },
      { id: "b", a: 0, b: 1, c: 1, enabled: true, label: "y<=1" },
      { id: "c", a: -1, b: 0, c: 0, enabled: true, label: "x>=0" },
      { id: "d", a: 0, b: -1, c: 0, enabled: true, label: "y>=0" },
    ],
  };
}

test("feasible polygon of the unit square has four vertices", () => {
  const region = computeFeasibleRegion(squareProblem());
  assert.equal(region.feasible, true);
  assert.equal(region.unboundedRegion, false);
  assert.equal(region.vertices.length, 4);
  const keys = region.vertices.map((p) => `${p.x.toFixed(5)},${p.y.toFixed(5)}`).sort();
  assert.deepEqual(keys, ["0.00000,0.00000", "0.00000,1.00000", "1.00000,0.00000", "1.00000,1.00000"]);
});

test("production preset simplex reaches a vertex optimum", () => {
  const problem = defaultProblem();
  const result = solveSimplex(problem);
  assert.equal(result.status === "optimal" || result.status === "multiple", true);
  assert.ok(result.path.length >= 2);
  assert.ok(result.optimum);
  const region = computeFeasibleRegion(problem);
  const onVertex = region.vertices.some(
    (v) => Math.hypot(v.x - result.optimum.x, v.y - result.optimum.y) < 1e-6
  );
  assert.equal(onVertex, true);

  for (const v of region.vertices) {
    assert.ok(objectiveValue(problem, v) <= result.optimum.objective + 1e-7);
  }
});

test("simplex path objective is monotone for maximization", () => {
  const result = solveSimplex(getPreset("polygon"));
  assert.ok(result.path.length >= 2);
  for (let i = 1; i < result.path.length; i += 1) {
    assert.ok(result.path[i].objective + 1e-9 >= result.path[i - 1].objective);
  }
});

test("interior point converges to the same production optimum", () => {
  const problem = defaultProblem();
  const simplex = solveSimplex(problem);
  const interior = solveInteriorPoint(problem, { steps: 26, muEnd: 1e-7 });
  assert.equal(interior.status, "optimal");
  assert.ok(interior.path.length >= 8);
  assert.ok(interior.optimum);
  const dist = Math.hypot(interior.optimum.x - simplex.optimum.x, interior.optimum.y - simplex.optimum.y);
  assert.ok(dist < 0.05, `interior point too far from simplex optimum: ${dist}`);
  assert.ok(Math.abs(interior.optimum.objective - simplex.optimum.objective) < 0.08);
});

test("interior point matches simplex on the polygon preset", () => {
  const problem = getPreset("polygon");
  const simplex = solveSimplex(problem);
  const interior = solveInteriorPoint(problem, { steps: 26, muEnd: 1e-7 });
  const dist = Math.hypot(interior.optimum.x - simplex.optimum.x, interior.optimum.y - simplex.optimum.y);
  assert.ok(dist < 0.08, `distance ${dist}`);
});

test("infeasible preset is detected", () => {
  const problem = getPreset("infeasible");
  const region = computeFeasibleRegion(problem);
  const simplex = solveSimplex(problem);
  const interior = solveInteriorPoint(problem);
  assert.equal(region.feasible, false);
  assert.equal(region.status, "infeasible");
  assert.equal(simplex.status, "infeasible");
  assert.equal(interior.status, "infeasible");
});

test("unbounded preset is detected", () => {
  const problem = getPreset("unbounded");
  const region = computeFeasibleRegion(problem);
  const simplex = solveSimplex(problem);
  const interior = solveInteriorPoint(problem);
  assert.equal(region.feasible, true);
  assert.equal(region.unboundedRegion, true);
  assert.equal(region.unboundedObjective, true);
  assert.equal(simplex.status, "unbounded");
  assert.equal(interior.status, "unbounded");
});

test("multiple optima are reported on a parallel objective edge", () => {
  const problem = getPreset("degenerate");
  const result = solveSimplex(problem);
  assert.equal(result.status, "multiple");
  assert.ok(result.optimalVertices.length >= 2);
  const values = result.optimalVertices.map((v) => objectiveValue(problem, v));
  for (const v of values) {
    assert.ok(Math.abs(v - values[0]) < 1e-6);
  }
});

test("disabled constraints are ignored by the feasible region", () => {
  const problem = squareProblem();
  problem.constraints[0].enabled = false;
  const region = computeFeasibleRegion(problem);
  assert.equal(region.unboundedRegion, true);
  assert.equal(region.vertices.length, 2);
});

test("clipping an unbounded region to a box yields a polygon", () => {
  const poly = clipRegionToBox(getPreset("unbounded"), {
    minX: -1,
    maxX: 5,
    minY: -1,
    maxY: 5,
  });
  assert.ok(poly.length >= 3);
});

test("JSON round-trip preserves a validated problem", () => {
  const original = getPreset("polygon");
  const text = serializeProblem(original);
  const parsed = parseProblemJSON(text);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.problem.sense, original.sense);
  assert.equal(parsed.problem.objective.x, original.objective.x);
  assert.equal(parsed.problem.constraints.length, original.constraints.length);
  assert.deepEqual(
    parsed.problem.constraints.map((c) => [c.a, c.b, c.c, c.enabled]),
    original.constraints.map((c) => [c.a, c.b, c.c, c.enabled])
  );
});

test("JSON validation rejects malformed payloads", () => {
  assert.equal(parseProblemJSON("{").ok, false);
  assert.equal(validateProblem({ sense: "max" }).ok, false);
  assert.equal(
    validateProblem({
      sense: "max",
      objective: { x: 1, y: 2 },
      constraints: [{ a: 1, b: "nope", c: 3 }],
    }).ok,
    false
  );
});
