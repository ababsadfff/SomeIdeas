import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createGame,
  createLine,
  addStopToLine,
  findRoute,
} from "../js/engine/index.js";

function tryAdd(game, lineId, nodeId) {
  return addStopToLine(game, lineId, nodeId).ok;
}

function buildTwoLineNetwork(game) {
  const hubs = game.city.nodes.filter((n) => n.kind === "hub");
  const roads = game.city.nodes.filter((n) => n.kind !== "pier");
  assert.ok(hubs.length >= 1);
  assert.ok(roads.length >= 6);

  for (const hub of hubs) {
    const others = roads.filter((n) => n.id !== hub.id);
    for (let i = 0; i < others.length; i++) {
      for (let j = i + 1; j < others.length; j++) {
        const a = others[i];
        const b = others[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) < 8) continue;

        const probe = createGame({ preset: game.preset, seed: game.seed, sandbox: true });
        const l1 = createLine(probe, { mode: "bus" }).line;
        const l2 = createLine(probe, { mode: "tram" }).line;
        if (!tryAdd(probe, l1.id, a.id)) continue;
        if (!tryAdd(probe, l1.id, hub.id)) continue;
        if (!tryAdd(probe, l2.id, hub.id)) continue;
        if (!tryAdd(probe, l2.id, b.id)) continue;

        const direct = findRoute(probe, a.id, b.id);
        if (direct && direct.usesTransit && direct.transfers >= 1) {
          return { probe, a, b, hub, l1, l2, route: direct };
        }
      }
    }
  }
  return null;
}

describe("passenger routing with multi-line transfers", () => {
  it("finds a shortest path that transfers between two lines at a shared hub", () => {
    const base = createGame({ preset: "riverside", seed: 1107, sandbox: true });
    const net = buildTwoLineNetwork(base);
    assert.ok(net, "should construct a two-line transfer network");
    assert.equal(net.route.usesTransit, true);
    assert.ok(net.route.transfers >= 1);
    const lineIds = new Set(net.route.legs.filter((l) => l.lineId).map((l) => l.lineId));
    assert.ok(lineIds.size >= 2);
    assert.ok(net.route.stations.includes(net.hub.id));
    assert.equal(net.route.fromId, net.a.id);
    assert.equal(net.route.toId, net.b.id);
  });

  it("returns no transit route when the network is empty", () => {
    const game = createGame({ preset: "riverside", sandbox: true });
    const nodes = game.city.nodes.filter((n) => n.kind !== "pier");
    const route = findRoute(game, nodes[0].id, nodes[nodes.length - 1].id);
    assert.equal(route, null);
  });
});
