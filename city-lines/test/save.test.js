import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createGame,
  createLine,
  addStopToLine,
  addVehicle,
  serializeGame,
  serializeGameJson,
  deserializeGame,
} from "../js/engine/index.js";

describe("JSON save/load round-trip", () => {
  it("restores preset, cash, clock, lines, and vehicles", () => {
    const game = createGame({ preset: "twoshore", seed: 2241, sandbox: false, cash: 6400 });
    game.minutes = 17 * 60 + 12;
    const roads = game.city.nodes.filter((n) => n.kind !== "pier");
    const line = createLine(game, { mode: "bus", name: "测试1路" }).line;
    let added = 0;
    for (const node of roads) {
      if (addStopToLine(game, line.id, node.id).ok) added += 1;
      if (added >= 3) break;
    }
    assert.ok(added >= 2);
    assert.equal(addVehicle(game, line.id).ok, true);
    game.stats.ridership = 17;
    game.stats.transfers = 4;

    const json = serializeGameJson(game);
    const parsed = JSON.parse(json);
    assert.equal(parsed.preset, "twoshore");
    assert.equal(parsed.lines.length, 1);

    const loaded = deserializeGame(json);
    assert.equal(loaded.preset, game.preset);
    assert.equal(loaded.seed, game.seed);
    assert.equal(loaded.cash, game.cash);
    assert.equal(loaded.minutes, game.minutes);
    assert.equal(loaded.sandbox, false);
    assert.equal(loaded.lines.length, 1);
    assert.equal(loaded.lines[0].name, "测试1路");
    assert.deepEqual(loaded.lines[0].stops, game.lines[0].stops);
    assert.equal(loaded.lines[0].vehicles.length, 1);
    assert.equal(loaded.stats.ridership, 17);
    assert.equal(loaded.stats.transfers, 4);
    assert.ok(loaded.lines[0].segments.length >= 1);
    assert.ok(loaded.city.nodes.length > 0);
  });

  it("round-trips sandbox flag and ferry-capable city data", () => {
    const game = createGame({ preset: "archipelago", sandbox: true });
    const snap = serializeGame(game);
    const loaded = deserializeGame(snap);
    assert.equal(loaded.sandbox, true);
    assert.equal(loaded.preset, "archipelago");
    assert.ok(loaded.city.nodes.some((n) => n.kind === "pier"));
  });
});
