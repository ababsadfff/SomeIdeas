import test from "node:test";
import assert from "node:assert/strict";
import {
  applyMove,
  applyOp,
  decodeMask,
  encodeChar,
  formatDisplay,
  parseDisplay,
  playCard,
  createPlayState,
} from "../js/engine.js";

test("digit encoding round-trips standard glyphs", () => {
  for (const ch of ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "A", "F", "-", " "]) {
    assert.equal(decodeMask(encodeChar(ch)), ch);
  }
  assert.deepEqual(parseDisplay("2026"), [0x5b, 0x3f, 0x5b, 0x7d]);
  assert.equal(formatDisplay(parseDisplay("FACE")), "FACE");
});

test("bitmask operations match 7-segment logic", () => {
  assert.equal(applyOp(0x3f, { op: "OR", mask: 0x40 }), 0x7f);
  assert.equal(applyOp(0x7f, { op: "AND", mask: 0x3f }), 0x3f);
  assert.equal(applyOp(0x3f, { op: "XOR", mask: 0x39 }), 0x06);
  assert.equal(applyOp(0x3f, { op: "NOT" }), 0x40);
  assert.equal(applyOp(0x7f, { op: "SHIFT", dir: "right" }), 0x3f);
  assert.equal(applyOp(0x06, { op: "SHIFT", dir: "left" }), 0x0c);
});

test("applyMove can update one or many digits", () => {
  const start = parseDisplay("0000");
  assert.deepEqual(applyMove(start, { op: "OR", mask: 0x40 }, [0], false), parseDisplay("8000"));
  assert.deepEqual(applyMove(start, { op: "OR", mask: 0x40 }, [0, 1, 2, 3], true), parseDisplay("8888"));
});

test("playCard consumes uses and respects the move budget", () => {
  const level = {
    start: "0000",
    target: "8000",
    par: 1,
    allowMulti: false,
    cards: [{ id: "or-g", op: "OR", mask: 0x40, uses: 1 }],
  };
  const start = createPlayState(level);
  const miss = playCard(start, level, "or-g", []);
  assert.equal(miss.ok, false);
  const hit = playCard(start, level, "or-g", [0]);
  assert.equal(hit.ok, true);
  assert.equal(hit.state.solved, true);
  assert.equal(hit.state.cards[0].remaining, 0);
});
