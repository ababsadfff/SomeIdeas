import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { LESSONS, RACES } from "../js/worlds.js";
import { createSession } from "../js/course.js";
import { runAutopilot } from "../js/autopilot.js";

describe("lesson and race completability", () => {
  for (const lesson of LESSONS) {
    it(`autopilot completes ${lesson.id} ${lesson.title}`, () => {
      const session = createSession("lesson", lesson.id, { autoTrim: true });
      const result = runAutopilot(session, { maxTime: 360, dt: 1 / 20 });
      assert.equal(
        result.ok,
        true,
        `${lesson.id} failed next=${session.nextIndex} tacks=${session.boat.tackCount} jibes=${session.boat.jibeCount} pos=${session.boat.x.toFixed(1)},${session.boat.y.toFixed(1)} beam=${session.beamHold.toFixed(1)} eff=${session.boat.efficiency.toFixed(2)}`
      );
      assert.equal(session.complete, true);
    });
  }

  for (const race of RACES) {
    it(`autopilot finishes race ${race.id} ${race.title}`, () => {
      const session = createSession("race", race.id, { autoTrim: true });
      const result = runAutopilot(session, { maxTime: 400, dt: 1 / 20 });
      assert.equal(
        result.ok,
        true,
        `${race.id} failed next=${session.nextIndex}/${session.marks.length} pos=${session.boat.x.toFixed(1)},${session.boat.y.toFixed(1)}`
      );
      assert.equal(session.nextIndex, session.marks.length);
      assert.ok(session.splits.length === session.marks.length);
      assert.ok(session.time > 5);
    });
  }
});
