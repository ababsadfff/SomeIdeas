import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  resetHistory,
  undoHistory,
} from "../js/history.js";

const start = [
  { color: "red", x: 0, y: 0 },
  { color: "blue", x: 1, y: 0 },
  { color: "green", x: 2, y: 0 },
  { color: "yellow", x: 3, y: 0 },
];

describe("undo / redo history", () => {
  it("walks backward and forward through robot snapshots", () => {
    const history = createHistory(start);
    assert.equal(canUndo(history), false);
    const step1 = start.map((r, i) => (i === 0 ? { ...r, x: 7 } : { ...r }));
    const step2 = step1.map((r, i) => (i === 1 ? { ...r, y: 5 } : { ...r }));
    pushHistory(history, step1);
    pushHistory(history, step2);
    assert.equal(canUndo(history), true);

    const undone = undoHistory(history);
    assert.equal(undone[0].x, 7);
    assert.equal(undone[1].y, 0);
    assert.equal(canRedo(history), true);

    const redone = redoHistory(history);
    assert.equal(redone[1].y, 5);

    const reset = resetHistory(history, start);
    assert.equal(reset[0].x, 0);
    assert.equal(canUndo(history), false);
    assert.equal(canRedo(history), false);
  });

  it("clears the redo stack after a new move", () => {
    const history = createHistory(start);
    pushHistory(history, start.map((r, i) => (i === 0 ? { ...r, x: 4 } : { ...r })));
    undoHistory(history);
    assert.equal(canRedo(history), true);
    pushHistory(history, start.map((r, i) => (i === 2 ? { ...r, y: 6 } : { ...r })));
    assert.equal(canRedo(history), false);
  });
});
