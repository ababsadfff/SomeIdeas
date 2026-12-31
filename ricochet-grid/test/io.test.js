import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parsePuzzleJSON, puzzlesEqual, serializePuzzle } from "../js/engine.js";
import { CURATED_PUZZLES } from "../js/puzzles.js";
import { generatePuzzle } from "../js/generator.js";

describe("JSON import / export", () => {
  it("round-trips a curated puzzle", () => {
    const original = CURATED_PUZZLES[4];
    const text = JSON.stringify(serializePuzzle(original));
    const parsed = parsePuzzleJSON(text);
    assert.equal(parsed.ok, true, parsed.errors?.join(", "));
    assert.equal(puzzlesEqual(original, parsed.puzzle), true);
    assert.equal(parsed.puzzle.par, original.par);
  });

  it("round-trips a generated puzzle", () => {
    const original = generatePuzzle("round-trip");
    const parsed = parsePuzzleJSON(JSON.stringify(serializePuzzle(original)));
    assert.equal(parsed.ok, true);
    assert.equal(puzzlesEqual(original, parsed.puzzle), true);
  });

  it("rejects malformed or illegal boards", () => {
    assert.equal(parsePuzzleJSON("{").ok, false);
    assert.equal(parsePuzzleJSON(JSON.stringify({ format: "other" })).ok, false);
    const bad = serializePuzzle(CURATED_PUZZLES[0]);
    bad.robots[1] = { ...bad.robots[0] };
    const parsed = parsePuzzleJSON(JSON.stringify(bad));
    assert.equal(parsed.ok, false);
    assert.ok(parsed.errors.length > 0);
  });
});
