import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  boatHitsBuoy,
  boatCrossedGate,
  boatReachedMark,
  createSession,
  updateSession,
} from "../js/course.js";

describe("buoy and gate detection", () => {
  it("detects buoy rounding by proximity", () => {
    const boat = { x: 10, y: 10 };
    const buoy = { type: "buoy", x: 18, y: 12, r: 16 };
    const far = { type: "buoy", x: 80, y: 80, r: 16 };
    assert.equal(boatHitsBuoy(boat, buoy), true);
    assert.equal(boatHitsBuoy(boat, far), false);
  });

  it("detects sequential gate crossing", () => {
    const gate = { type: "gate", x: 0, y: 0, x2: 40, y2: 0 };
    const prev = { x: 20, y: 12 };
    const boat = { x: 20, y: -12 };
    const missPrev = { x: 80, y: 12 };
    const miss = { x: 80, y: -12 };
    assert.equal(boatCrossedGate(prev, boat, gate), true);
    assert.equal(boatCrossedGate(missPrev, miss, gate), false);
    assert.equal(boatReachedMark(prev, boat, gate), true);
  });

  it("advances lesson marks only in order", () => {
    const session = createSession("lesson", "lesson-3");
    const first = session.marks[0];
    session.boat.x = first.x;
    session.boat.y = first.y;
    updateSession(session, 1 / 30, { autoTrim: true, rudder: 0 });
    assert.equal(session.nextIndex, 1);

    session.boat.x = session.marks[0].x;
    session.boat.y = session.marks[0].y;
    updateSession(session, 1 / 30, { autoTrim: true });
    assert.equal(session.nextIndex, 1, "already rounded mark should not skip ahead");
  });

  it("records race splits when marks are reached", () => {
    const session = createSession("race", "triangle");
    const mark = session.marks[0];
    session.boat.x = mark.x;
    session.boat.y = mark.y;
    updateSession(session, 0.05, { autoTrim: true });
    assert.equal(session.nextIndex, 1);
    assert.equal(session.splits.length, 1);
    assert.equal(session.splits[0].id, mark.id);
    assert.ok(session.time > 0);
  });
});
