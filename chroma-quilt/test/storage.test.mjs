import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CURATED_PALETTES } from "../js/palettes.mjs";
import {
  createMemoryStore,
  exportPaletteJson,
  importPaletteJson,
  loadBestRecords,
  loadCustomPalettes,
  roundTripPalette,
  saveBestRecord,
  saveCustomPalette,
} from "../js/storage.mjs";

describe("JSON palette round-trip", () => {
  it("serializes and parses a curated palette without color drift", () => {
    const source = {
      ...CURATED_PALETTES[1],
      name: "京都秋枫",
    };
    const trip = roundTripPalette(source);
    assert.equal(trip.ok, true);
    assert.deepEqual(trip.palette.corners, source.corners);
    assert.equal(trip.palette.name, "京都秋枫");
  });

  it("rejects malformed JSON and invalid corner colors", () => {
    assert.equal(importPaletteJson("{").ok, false);
    assert.equal(importPaletteJson(JSON.stringify({ corners: { tl: "red" } })).ok, false);
    const badKind = importPaletteJson(
      JSON.stringify({ kind: "other", corners: CURATED_PALETTES[0].corners }),
    );
    assert.equal(badKind.ok, false);
  });

  it("persists custom palettes and best records in a store", () => {
    const store = createMemoryStore();
    const custom = {
      name: "自藏色谱",
      corners: { tl: "#112233", tr: "#445566", bl: "#778899", br: "#aabbcc" },
    };
    const saved = saveCustomPalette(store, custom);
    assert.equal(saved.ok, true);
    const loaded = loadCustomPalettes(store);
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].corners.tl, "#112233");

    const json = exportPaletteJson(loaded[0]);
    assert.equal(importPaletteJson(json).ok, true);

    const meta = { paletteId: loaded[0].id, size: 5, anchorMode: "corners" };
    saveBestRecord(store, meta, { moves: 18, accuracy: 1 });
    saveBestRecord(store, meta, { moves: 22, accuracy: 1 });
    const records = loadBestRecords(store);
    const key = `${loaded[0].id}|5|corners`;
    assert.equal(records[key].moves, 18);
    saveBestRecord(store, meta, { moves: 11, accuracy: 1 });
    assert.equal(loadBestRecords(store)[key].moves, 11);
  });
});
