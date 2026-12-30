import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createGame,
  createLine,
  addStopToLine,
  addVehicle,
  validateStopForMode,
  MODES,
} from "../js/engine/index.js";

function firstNode(game, pred) {
  const node = game.city.nodes.find(pred);
  assert.ok(node, "expected a matching station node");
  return node;
}

function connectedRoadPair(game) {
  const roads = game.city.nodes.filter((n) => n.kind !== "pier");
  assert.ok(roads.length >= 2, "city should have road stations");
  for (let i = 0; i < roads.length; i++) {
    for (let j = i + 1; j < roads.length; j++) {
      const gameLine = createLine(game, { mode: "bus" });
      const a = addStopToLine(game, gameLine.line.id, roads[i].id);
      if (!a.ok) continue;
      const b = addStopToLine(game, gameLine.line.id, roads[j].id);
      if (b.ok) return { a: roads[i], b: roads[j], line: gameLine.line };
    }
  }
  throw new Error("no connected road pair");
}

describe("line creation and mode constraints", () => {
  it("creates a bus line on road stations", () => {
    const game = createGame({ preset: "riverside", sandbox: true });
    const pair = connectedRoadPair(game);
    assert.equal(pair.line.mode, "bus");
    assert.equal(pair.line.stops.length, 2);
    assert.ok(pair.line.segments.length === 1);
    assert.ok(pair.line.segments[0].path.length >= 2);
  });

  it("rejects ferry stops that are not piers", () => {
    const game = createGame({ preset: "riverside", sandbox: true });
    const road = firstNode(game, (n) => n.kind !== "pier");
    const check = validateStopForMode(game, "ferry", road.id);
    assert.equal(check.ok, false);
    const line = createLine(game, { mode: "ferry" }).line;
    const res = addStopToLine(game, line.id, road.id);
    assert.equal(res.ok, false);
    assert.match(res.error, /码头/);
    assert.equal(line.stops.length, 0);
  });

  it("allows a ferry line between two piers with a water path", () => {
    const game = createGame({ preset: "riverside", sandbox: true });
    const piers = game.city.nodes.filter((n) => n.kind === "pier");
    assert.ok(piers.length >= 2, "city should generate piers");
    const line = createLine(game, { mode: "ferry" }).line;
    let linked = false;
    for (let i = 0; i < piers.length && !linked; i++) {
      const first = addStopToLine(game, line.id, piers[i].id);
      if (!first.ok) continue;
      for (let j = 0; j < piers.length; j++) {
        if (i === j) continue;
        const second = addStopToLine(game, line.id, piers[j].id);
        if (second.ok) {
          linked = true;
          break;
        }
      }
      if (!linked) {
        line.stops.length = 0;
        line.segments.length = 0;
      }
    }
    assert.equal(linked, true);
    assert.equal(line.stops.length, 2);
    assert.ok(line.segments[0].path.length >= 2);
  });

  it("makes tram construction more expensive than bus", () => {
    assert.ok(MODES.tram.stopCost > MODES.bus.stopCost);
    assert.ok(MODES.tram.vehicleCost > MODES.bus.vehicleCost);
    assert.ok(MODES.tram.capacity > MODES.bus.capacity);
    assert.ok(MODES.tram.speed > MODES.bus.speed);

    const busGame = createGame({ preset: "riverside", sandbox: false, cash: 20000 });
    const tramGame = createGame({ preset: "riverside", sandbox: false, cash: 20000 });
    const roads = busGame.city.nodes.filter((n) => n.kind !== "pier");
    const a = roads[0];
    const b = roads.find((n) => n.id !== a.id);
    const bus = createLine(busGame, { mode: "bus" }).line;
    const tram = createLine(tramGame, { mode: "tram" }).line;
    assert.equal(addStopToLine(busGame, bus.id, a.id).ok, true);
    assert.equal(addStopToLine(tramGame, tram.id, a.id).ok, true);
    assert.ok(tramGame.cash < busGame.cash);
  });

  it("requires two stops before a vehicle can be added", () => {
    const game = createGame({ preset: "riverside", sandbox: true });
    const line = createLine(game, { mode: "bus" }).line;
    const road = firstNode(game, (n) => n.kind !== "pier");
    addStopToLine(game, line.id, road.id);
    const res = addVehicle(game, line.id);
    assert.equal(res.ok, false);
  });
});
