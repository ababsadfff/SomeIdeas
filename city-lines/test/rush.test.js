import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getDemandMultiplier,
  isRushHour,
  createGame,
  createLine,
  addStopToLine,
  addVehicle,
  tick,
} from "../js/engine/index.js";

function openServedBus(game) {
  const roads = game.city.nodes.filter((n) => n.kind !== "pier");
  const line = createLine(game, { mode: "bus" }).line;
  let added = 0;
  for (const node of roads) {
    if (addStopToLine(game, line.id, node.id).ok) added += 1;
    if (added >= 4) break;
  }
  addVehicle(game, line.id);
  return line;
}

describe("rush hour demand scaling", () => {
  it("raises demand during morning and evening peaks", () => {
    const morning = getDemandMultiplier(8);
    const evening = getDemandMultiplier(18);
    const midday = getDemandMultiplier(10.5);
    const night = getDemandMultiplier(2);
    assert.ok(morning > midday);
    assert.ok(evening > midday);
    assert.ok(morning > night);
    assert.ok(evening > 2);
    assert.equal(isRushHour(7.5), true);
    assert.equal(isRushHour(18.2), true);
    assert.equal(isRushHour(14), false);
  });

  it("spawns more passengers during rush hour than late night", () => {
    const rush = createGame({ preset: "riverside", seed: 42, sandbox: true });
    const night = createGame({ preset: "riverside", seed: 42, sandbox: true });
    openServedBus(rush);
    openServedBus(night);
    rush.minutes = 8 * 60;
    night.minutes = 2 * 60;
    rush.speed = 1;
    night.speed = 1;
    for (let i = 0; i < 120; i++) {
      tick(rush, 0.1);
      tick(night, 0.1);
    }
    assert.ok(rush.stats.spawned > night.stats.spawned);
    assert.ok(rush.stats.spawned > 0);
    assert.ok(getDemandMultiplier(8) > getDemandMultiplier(2));
  });
});
