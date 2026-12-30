import test from "node:test";
import assert from "node:assert/strict";
import { createWorld, stepWorld } from "../js/physics.js";
import { loadPreset } from "../js/presets.js";
import {
  fromJSON,
  listSlots,
  loadFromSlot,
  saveToSlot,
  serializeWorld,
  toJSON,
  worldsClose,
} from "../js/save.js";

function memoryStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

test("JSON save/load round-trip preserves the nursery", () => {
  const world = loadPreset("mini-solar");
  for (let i = 0; i < 40; i++) stepWorld(world, 0.03, 2);
  const json = toJSON(world, { camera: { x: 12, y: -4, zoom: 1.3 }, presetId: "mini-solar" });
  const loaded = fromJSON(json);
  assert.equal(loaded.presetId, "mini-solar");
  assert.equal(loaded.camera.zoom, 1.3);
  assert.ok(worldsClose(world, loaded.world, 1e-9));
  const again = fromJSON(JSON.stringify(serializeWorld(loaded.world)));
  assert.ok(worldsClose(loaded.world, again.world, 1e-9));
});

test("localStorage slots round-trip", () => {
  const storage = memoryStorage();
  const world = createWorld({
    bodies: [
      { id: 1, type: "star", mass: 1000, radius: 18, x: 1, y: 2, vx: 0.1, vy: -0.2 },
      { id: 2, type: "planet", mass: 9, radius: 6, x: 80, y: 0, vx: 0, vy: 12 },
    ],
  });
  saveToSlot(storage, 2, world, { presetId: "custom" });
  const slots = listSlots(storage);
  assert.equal(slots[1].empty, false);
  const loaded = loadFromSlot(storage, 2);
  assert.ok(worldsClose(world, loaded.world));
  assert.equal(loadFromSlot(storage, 1), null);
});
