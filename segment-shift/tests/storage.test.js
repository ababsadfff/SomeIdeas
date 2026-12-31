import test from "node:test";
import assert from "node:assert/strict";
import { LEVELS } from "../js/levels.js";
import { exportLevel, importLevel, roundTripLevel, validateLevel } from "../js/storage.js";
import { parseDisplay } from "../js/engine.js";

test("JSON export and import round-trip a built-in level", () => {
  const restored = roundTripLevel(LEVELS[0]);
  assert.equal(restored.name, LEVELS[0].name);
  assert.deepEqual(parseDisplay(restored.start), parseDisplay(LEVELS[0].start));
  assert.deepEqual(parseDisplay(restored.target), parseDisplay(LEVELS[0].target));
  assert.equal(restored.par, LEVELS[0].par);
  assert.equal(restored.cards[0].op, "OR");
});

test("invalid JSON is rejected", () => {
  const bad = importLevel("{not json");
  assert.equal(bad.ok, false);
  const missing = validateLevel({ start: "0000", target: "1111", par: 3, cards: [] });
  assert.equal(missing.ok, false);
});

test("exported payload stays parseable", () => {
  const text = exportLevel(LEVELS[14]);
  const parsed = JSON.parse(text);
  assert.equal(parsed.version, 1);
  assert.equal(importLevel(text).ok, true);
});
