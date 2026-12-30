import test from "node:test";
import assert from "node:assert/strict";
import {
  G,
  applyCircularOrbit,
  createWorld,
  mergePair,
  setTwoBodyCircular,
  stepWorld,
  totalMomentum,
  volumeConservingRadius,
} from "../js/physics.js";

test("circular orbit remains stable over many periods", () => {
  const world = createWorld({
    bodies: [
      { id: 1, type: "star", mass: 1200, radius: 20, x: 0, y: 0 },
      { id: 2, type: "planet", mass: 10, radius: 7.5, x: 170, y: 0 },
    ],
  });
  setTwoBodyCircular(world.bodies[0], world.bodies[1], G, 1);
  const r0 = 170;
  let minR = Infinity;
  let maxR = 0;
  const period = (2 * Math.PI * r0) / Math.sqrt((G * 1210) / r0);
  const steps = Math.ceil((period * 6) / 0.02);
  for (let i = 0; i < steps; i++) {
    stepWorld(world, 0.02, 2);
    const r = Math.hypot(world.bodies[1].x - world.bodies[0].x, world.bodies[1].y - world.bodies[0].y);
    minR = Math.min(minR, r);
    maxR = Math.max(maxR, r);
  }
  assert.equal(world.bodies.length, 2);
  assert.ok(maxR - minR < r0 * 0.02, `radius drifted too much: ${minR} .. ${maxR}`);
  assert.ok(Math.abs((minR + maxR) / 2 - r0) < r0 * 0.02);
});

test("one-click circular helper produces a bound orbit", () => {
  const world = createWorld({
    bodies: [
      { id: 1, type: "star", mass: 1200, radius: 20, x: 0, y: 0 },
      { id: 2, type: "planet", mass: 10, radius: 7.5, x: 160, y: 0 },
    ],
  });
  applyCircularOrbit(world.bodies[1], world.bodies[0], G, 1);
  let minR = Infinity;
  let maxR = 0;
  for (let i = 0; i < 1800; i++) {
    stepWorld(world, 0.025, 2);
    const r = Math.hypot(world.bodies[1].x - world.bodies[0].x, world.bodies[1].y - world.bodies[0].y);
    minR = Math.min(minR, r);
    maxR = Math.max(maxR, r);
  }
  assert.ok(minR > 140 && maxR < 180, `helper orbit left the stable band: ${minR} .. ${maxR}`);
});

test("inelastic collision merge conserves mass and momentum", () => {
  const a = { id: 1, type: "planet", name: "甲", mass: 8, radius: 6, x: 0, y: 0, vx: 4, vy: -1, color: "#fff", style: "ocean", trail: [], alive: true };
  const b = { id: 2, type: "moon", name: "乙", mass: 2, radius: 3, x: 4, y: 0, vx: -3, vy: 5, color: "#fff", style: "luna", trail: [], alive: true };
  const before = totalMomentum([a, b]);
  const merged = mergePair(a, b);
  const after = totalMomentum([merged]);
  assert.equal(merged.mass, 10);
  assert.ok(Math.abs(after.px - before.px) < 1e-12);
  assert.ok(Math.abs(after.py - before.py) < 1e-12);
  assert.ok(Math.abs(merged.vx - (8 * 4 + 2 * -3) / 10) < 1e-12);
  assert.ok(Math.abs(merged.vy - (8 * -1 + 2 * 5) / 10) < 1e-12);
  assert.ok(Math.abs(merged.radius - volumeConservingRadius(6, 3)) < 1e-12);

  const world = createWorld({
    bodies: [
      { id: 1, type: "planet", mass: 8, radius: 6, x: 0, y: 0, vx: 4, vy: -1 },
      { id: 2, type: "moon", mass: 2, radius: 3, x: 4, y: 0, vx: -3, vy: 5 },
    ],
  });
  const momentum = totalMomentum(world.bodies);
  stepWorld(world, 0.001, 1);
  assert.equal(world.bodies.length, 1);
  const mergedWorld = totalMomentum(world.bodies);
  assert.ok(Math.abs(mergedWorld.px - momentum.px) < 1e-6);
  assert.ok(Math.abs(mergedWorld.py - momentum.py) < 1e-6);
  assert.equal(world.bodies[0].mass, 10);
});
