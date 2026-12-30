import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { traceScene } from "../js/optics.js";
import { LEVELS, applyLevelSolution, cloneLevelObjects, WORLD } from "../js/levels.js";

describe("progressive levels", () => {
  it("contains at least eight teaching levels", () => {
    assert.ok(LEVELS.length >= 8);
    const topics = LEVELS.map((lv) => lv.topic).join(" ");
    for (const word of ["反射", "折射", "全反射", "透镜", "滤色", "色散"]) {
      assert.ok(topics.includes(word), `missing topic ${word}`);
    }
  });

  for (const level of LEVELS) {
    it(`level ${level.id} 「${level.title}」 starts unsolved and is solvable`, () => {
      const start = traceScene(
        { objects: cloneLevelObjects(level), bounds: { minX: -40, minY: -40, maxX: WORLD.width + 40, maxY: WORLD.height + 40 } },
        { spectrum: true }
      );
      assert.equal(start.solved, false, `level ${level.id} should not start solved`);

      const solved = traceScene(
        { objects: applyLevelSolution(level), bounds: { minX: -40, minY: -40, maxX: WORLD.width + 40, maxY: WORLD.height + 40 } },
        { spectrum: true }
      );
      assert.equal(
        solved.solved,
        true,
        `level ${level.id} solution failed: ${JSON.stringify(solved.targets)}`
      );
      assert.ok(level.hint && level.hint.length > 8);
    });
  }
});
