import test from "node:test";
import assert from "node:assert/strict";
import { CHALLENGES, createChallengeWorld, evaluateChallenge, simulateChallenge } from "../js/challenges.js";
import { addBody, applyCircularOrbit, findOrbitAnchor, stepWorld } from "../js/physics.js";

test("at least three guided challenges exist with Chinese goals", () => {
  assert.ok(CHALLENGES.length >= 3);
  for (const challenge of CHALLENGES) {
    assert.ok(challenge.goal.length > 8);
    assert.ok(challenge.hint.length > 8);
    const created = createChallengeWorld(challenge.id);
    assert.ok(created.world.bodies.length >= 1);
    assert.equal(created.state.status, "playing");
  }
});

test("scripted solutions prove every guided challenge is solvable", () => {
  for (const challenge of CHALLENGES) {
    const result = simulateChallenge(challenge.id, { dt: 0.035, maxTime: 160 });
    assert.equal(
      result.state.status,
      "won",
      `${challenge.id} was not solved: ${result.state.status} / ${result.state.message}`,
    );
  }
});

test("binary escort can be solved with the circular-orbit helper", () => {
  const { world, state } = createChallengeWorld("binary-escort");
  const moon = addBody(world, {
    type: "moon",
    name: "护航卫星",
    mass: 1.2,
    radius: 4.2,
    x: 510,
    y: 0,
  });
  const anchor = findOrbitAnchor(world, moon);
  assert.equal(anchor.name, "系统质心");
  applyCircularOrbit(moon, anchor, world.G, 1);
  state.candidateId = moon.id;
  state.placed = true;
  for (let i = 0; i < 2400; i++) {
    stepWorld(world, 0.035, 2);
    evaluateChallenge(world, state, 0.035);
    if (state.status !== "playing") break;
  }
  assert.equal(state.status, "won", state.message);
});

test("stable-orbit challenge fails if the planet is left unlaunched", () => {
  const { world, state } = createChallengeWorld("stable-orbit");
  for (let i = 0; i < 400; i++) {
    stepWorld(world, 0.04, 2);
    evaluateChallenge(world, state, 0.04);
    if (state.status !== "playing") break;
  }
  assert.equal(state.status, "lost");
});
