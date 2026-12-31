import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { clampParams, clampParam, DEFAULT_STATE } from "../js/params.js";

describe("效果参数钳制", () => {
  it("越界数值会被夹到合法区间", () => {
    assert.equal(clampParam("speed", 99), 2.8);
    assert.equal(clampParam("speed", -4), 0.15);
    assert.equal(clampParam("glow", 4), 1);
    assert.equal(clampParam("glow", -1), 0);
    assert.equal(clampParam("symmetry", 2.2), 3);
    assert.equal(clampParam("symmetry", 99), 16);
    assert.equal(clampParam("bpm", 12), 60);
    assert.equal(clampParam("bpm", 400), 180);
  });

  it("非法枚举回退到默认效果、调色板与曲目", () => {
    const clamped = clampParams({
      effect: "unknown",
      palette: "nope",
      track: "radio",
      speed: "fast",
      density: 0.5,
    });
    assert.equal(clamped.effect, DEFAULT_STATE.effect);
    assert.equal(clamped.palette, DEFAULT_STATE.palette);
    assert.equal(clamped.track, DEFAULT_STATE.track);
    assert.equal(clamped.speed, DEFAULT_STATE.speed);
    assert.equal(clamped.density, 0.5);
  });

  it("布尔字段被规范化", () => {
    const clamped = clampParams({ muted: 1, demoMode: 0, playing: "yes" });
    assert.equal(clamped.muted, true);
    assert.equal(clamped.demoMode, false);
    assert.equal(clamped.playing, true);
  });
});
