import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ruleOf500,
  npfSeconds,
  npfSecondsWithDec,
  ev100,
  photographyAdvice,
  starTrailPlan,
  SENSOR_PRESETS,
} from "../js/photo.mjs";

describe("摄影 500 法则与 NPF", () => {
  it("全画幅 24mm 的 500 法则约为 20.83 秒", () => {
    const t = ruleOf500(24, 1);
    assert.ok(Math.abs(t - 500 / 24) < 1e-12);
    assert.ok(Math.abs(t - 20.833333) < 1e-4);
  });

  it("APS-C 裁切会缩短 500 法则曝光", () => {
    const ff = ruleOf500(50, 1);
    const apsc = ruleOf500(50, 1.5);
    assert.ok(apsc < ff);
    assert.ok(Math.abs(apsc - 500 / 75) < 1e-12);
  });

  it("NPF 随光圈增大（数值变大）而变长，随焦距变长而变短", () => {
    const wideFast = npfSeconds({ aperture: 2.8, focalMm: 14, pixelPitchUm: 5.94 });
    const wideSlow = npfSeconds({ aperture: 5.6, focalMm: 14, pixelPitchUm: 5.94 });
    const tele = npfSeconds({ aperture: 2.8, focalMm: 50, pixelPitchUm: 5.94 });
    assert.ok(wideSlow > wideFast);
    assert.ok(tele < wideFast);
    const expected = (16.9 * 2.8 + 0.1 * 14 + 13.7 * 5.94) / 14;
    assert.ok(Math.abs(wideFast - expected) < 1e-12);
  });

  it("高赤纬目标允许更长的 NPF 曝光", () => {
    const eq = npfSecondsWithDec({ aperture: 2.8, focalMm: 24, pixelPitchUm: 5.94, decDeg: 0 });
    const high = npfSecondsWithDec({ aperture: 2.8, focalMm: 24, pixelPitchUm: 5.94, decDeg: 60 });
    assert.ok(high > eq);
  });

  it("EV 与综合建议可计算，传感器预设齐全", () => {
    const ev = ev100(2.8, 20);
    assert.ok(Math.abs(ev - Math.log2((2.8 * 2.8) / 20)) < 1e-12);
    const advice = photographyAdvice({
      focalMm: 24,
      cropFactor: 1,
      aperture: 2.8,
      iso: 1600,
      pixelPitchUm: 5.94,
      moonIllumination: 0.1,
    });
    assert.ok(advice.recommendedSeconds <= advice.rule500Seconds);
    assert.ok(advice.recommendedSeconds <= advice.npfSeconds + 1e-9);
    assert.ok(SENSOR_PRESETS.ff && SENSOR_PRESETS.apsc && SENSOR_PRESETS.m43 && SENSOR_PRESETS.phone);
  });

  it("夜空亮度指引会随 ISO 与光圈变化，而不是几乎恒为城市光污染", () => {
    const dark = photographyAdvice({
      focalMm: 14,
      cropFactor: 1.5,
      aperture: 2.0,
      iso: 3200,
      pixelPitchUm: 3.9,
    });
    const bright = photographyAdvice({
      focalMm: 24,
      cropFactor: 1,
      aperture: 8,
      iso: 100,
      pixelPitchUm: 5.94,
    });
    assert.equal(dark.brightness.scene, "乡村 / 暗空银河");
    assert.notEqual(bright.brightness.scene, dark.brightness.scene);
  });
});

describe("星轨规划", () => {
  it("2 小时赤道星轨弧长约 30°，并给出拍摄张数", () => {
    const plan = starTrailPlan({
      durationHours: 2,
      exposureSeconds: 30,
      intervalSeconds: 1,
      declinationDeg: 0,
    });
    assert.ok(Math.abs(plan.polarArcDeg - 30.082) < 1e-9);
    assert.ok(Math.abs(plan.arcDeg - 30.082) < 1e-9);
    assert.equal(plan.shotCount, Math.floor(7200 / 31));
  });

  it("高赤纬星轨弧长短于赤道", () => {
    const eq = starTrailPlan({ durationHours: 1, exposureSeconds: 20, declinationDeg: 0 });
    const polar = starTrailPlan({ durationHours: 1, exposureSeconds: 20, declinationDeg: 70 });
    assert.ok(polar.arcDeg < eq.arcDeg);
  });
});
