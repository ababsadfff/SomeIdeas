import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeWorld, stepWorld } from "../js/physics.js";
import { PRESETS, listPresets, loadPreset } from "../js/presets.js";

test("at least four presets load cleanly and stay finite", () => {
  assert.ok(PRESETS.length >= 4);
  assert.equal(listPresets().length, PRESETS.length);
  for (const preset of PRESETS) {
    const world = loadPreset(preset.id);
    assert.ok(world.bodies.length >= 2, `${preset.id} should contain multiple bodies`);
    sanitizeWorld(world);
    for (let i = 0; i < 240; i++) stepWorld(world, 0.03, 2);
    sanitizeWorld(world);
    assert.ok(world.bodies.length >= 2, `${preset.id} collapsed too far`);
  }
});

test("named classic presets are present", () => {
  const ids = PRESETS.map((p) => p.id);
  for (const id of ["binary-waltz", "mini-solar", "moon-court", "gravity-assist"]) {
    assert.ok(ids.includes(id), `missing preset ${id}`);
  }
});
