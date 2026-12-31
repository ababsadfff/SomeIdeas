import test from "node:test";
import assert from "node:assert/strict";
import { createPlayState, playCard } from "../js/engine.js";
import { History } from "../js/history.js";

test("undo and redo restore play states", () => {
  const level = {
    start: "0000",
    target: "8008",
    par: 3,
    allowMulti: false,
    cards: [{ id: "or-g", op: "OR", mask: 0x40, uses: 2 }],
  };
  const history = new History(createPlayState(level));
  const first = playCard(history.current(), level, "or-g", [0]).state;
  history.push(first);
  const second = playCard(history.current(), level, "or-g", [3]).state;
  history.push(second);

  assert.equal(history.current().solved, true);
  const undone = history.undo();
  assert.equal(undone.moves, 1);
  assert.equal(undone.solved, false);
  const redone = history.redo();
  assert.equal(redone.moves, 2);
  assert.equal(redone.solved, true);
  assert.equal(history.undo().moves, 1);
  assert.equal(history.canRedo(), true);
});
