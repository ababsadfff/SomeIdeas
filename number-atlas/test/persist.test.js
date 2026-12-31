import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  defaultState,
  parseState,
  serializeState,
  validateState,
} from "../js/persist.js";

describe("JSON round-trip", () => {
  it("serializes and restores a full atlas snapshot", () => {
    const state = defaultState();
    state.tab = "twins";
    state.collatz.start = "97";
    state.collatz.targetT = 18;
    state.twins.spiral = "sacks";
    state.twins.modulus = 240;
    state.bookmarks = [
      {
        id: "bm-test-1",
        kind: "collatz",
        title: "起点 27",
        createdAt: 1_700_000_000_000,
        note: "冰雹轨迹",
        payload: { start: "27", stoppingTime: 111, peak: "9232" },
      },
      {
        id: "bm-test-2",
        kind: "twin",
        title: "孪生 101, 103",
        createdAt: 1_700_000_000_100,
        note: "",
        payload: { a: 101, b: 103 },
      },
    ];

    const text = serializeState(state);
    const parsed = parseState(text);
    assert.equal(parsed.ok, true);
    assert.deepEqual(parsed.state, validateState(state).state);
    assert.equal(parsed.state.bookmarks.length, 2);
    assert.equal(parsed.state.collatz.start, "97");
  });

  it("rejects foreign or damaged archives", () => {
    assert.equal(parseState("{").ok, false);
    assert.equal(parseState(JSON.stringify({ app: "other", version: 1 })).ok, false);
    const bad = defaultState();
    bad.bookmarks = [{ id: "x", kind: "nope", title: "坏", createdAt: 1, payload: {} }];
    assert.equal(validateState(bad).ok, false);
  });
});
