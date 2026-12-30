import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createGame,
  createLine,
  addStopToLine,
  addVehicle,
  applyUpkeep,
  collectFare,
  setSandbox,
  STARTING_CASH,
} from "../js/engine/index.js";

function openBusLine(game) {
  const roads = game.city.nodes.filter((n) => n.kind !== "pier");
  const line = createLine(game, { mode: "bus" }).line;
  let added = 0;
  for (const node of roads) {
    const res = addStopToLine(game, line.id, node.id);
    if (res.ok) added += 1;
    if (added >= 2) break;
  }
  assert.equal(added, 2);
  return line;
}

describe("budget revenue and upkeep", () => {
  it("deducts construction and vehicle costs from cash", () => {
    const game = createGame({ preset: "riverside", sandbox: false });
    assert.equal(game.cash, STARTING_CASH);
    const before = game.cash;
    const line = openBusLine(game);
    assert.ok(game.cash < before);
    const afterBuild = game.cash;
    const veh = addVehicle(game, line.id);
    assert.equal(veh.ok, true);
    assert.ok(game.cash < afterBuild);
    assert.ok(game.stats.expenses > 0);
  });

  it("adds ticket revenue and subtracts upkeep", () => {
    const game = createGame({ preset: "riverside", sandbox: false, cash: 9000 });
    const line = openBusLine(game);
    addVehicle(game, line.id);
    const cashAfterFleet = game.cash;
    collectFare(game, 12);
    assert.equal(game.cash, cashAfterFleet + 12);
    assert.equal(game.stats.revenue, 12);
    const upkeep = applyUpkeep(game, 1);
    assert.ok(upkeep > 0);
    assert.equal(game.cash, cashAfterFleet + 12 - upkeep);
  });

  it("does not reduce cash in sandbox mode", () => {
    const game = createGame({ preset: "riverside", sandbox: true, cash: 100 });
    setSandbox(game, true);
    const line = openBusLine(game);
    addVehicle(game, line.id);
    applyUpkeep(game, 3);
    assert.equal(game.cash, 100);
    collectFare(game, 5);
    assert.equal(game.cash, 105);
  });

  it("refuses construction when funds are insufficient", () => {
    const game = createGame({ preset: "riverside", sandbox: false, cash: 10 });
    const line = createLine(game, { mode: "tram" }).line;
    const road = game.city.nodes.find((n) => n.kind !== "pier");
    const res = addStopToLine(game, line.id, road.id);
    assert.equal(res.ok, false);
    assert.equal(game.cash, 10);
  });
});
