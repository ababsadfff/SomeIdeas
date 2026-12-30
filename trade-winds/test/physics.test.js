import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DEG, KN_TO_MS } from "../js/math.js";
import {
  createBoat,
  stepBoat,
  trueWindAngle,
  polarFactor,
  NO_GO_HALF,
  sailEfficiency,
  optimalSheet,
  apparentWindAngle,
  pointOfSail,
  POINT_OF_SAIL,
} from "../js/physics.js";

function simulate(boat, seconds, dt, controls = {}) {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i += 1) {
    if (typeof controls.rudder === "number") boat.rudder = controls.rudder;
    if (typeof controls.sheet === "number") boat.sheet = controls.sheet;
    if (typeof controls.autoTrim === "boolean") boat.autoTrim = controls.autoTrim;
    if (typeof controls.heading === "number") boat.heading = controls.heading;
    stepBoat(boat, dt);
  }
  return boat;
}

describe("sailing physics", () => {
  it("stalls speed inside the no-go zone", () => {
    const boat = createBoat({
      heading: 0,
      windFrom: 0,
      windSpeed: 12 * KN_TO_MS,
      speed: 3.2,
      sheet: 0.2,
    });
    simulate(boat, 6, 1 / 30);
    assert.ok(Math.abs(trueWindAngle(boat)) < NO_GO_HALF);
    assert.ok(boat.speed < 0.7, `expected stall, speed=${boat.speed}`);
    assert.equal(pointOfSail(trueWindAngle(boat)), POINT_OF_SAIL.IRONS);
  });

  it("reaches high speed on a beam reach with proper trim", () => {
    const boat = createBoat({
      heading: 90 * DEG,
      windFrom: 0,
      windSpeed: 12 * KN_TO_MS,
      speed: 0.5,
      autoTrim: true,
    });
    simulate(boat, 8, 1 / 30, { autoTrim: true, heading: 90 * DEG });
    const good = boat.speed;
    const goodEff = sailEfficiency(boat);

    const poor = createBoat({
      heading: 90 * DEG,
      windFrom: 0,
      windSpeed: 12 * KN_TO_MS,
      speed: 0.5,
      sheet: 0.06,
    });
    simulate(poor, 8, 1 / 30, { heading: 90 * DEG, sheet: 0.06 });

    assert.ok(goodEff > 0.75, `efficiency ${goodEff}`);
    assert.ok(good > 2.6, `beam reach speed ${good}`);
    assert.ok(good > poor.speed + 0.6, `trim should matter: ${good} vs ${poor.speed}`);
    assert.ok(polarFactor(90 * DEG) > polarFactor(20 * DEG));
    assert.ok(polarFactor(90 * DEG) > polarFactor(175 * DEG));
  });

  it("detects a tack when the bow crosses the wind", () => {
    const boat = createBoat({
      heading: 50 * DEG,
      windFrom: 0,
      windSpeed: 12 * KN_TO_MS,
      speed: 2.4,
      autoTrim: true,
    });
    const startSide = boat.sailSide;
    boat.rudder = -1;
    let sawTack = false;
    let sideAfterTack = startSide;
    for (let i = 0; i < 180; i += 1) {
      stepBoat(boat, 1 / 30);
      if (boat.justTacked) {
        sawTack = true;
        sideAfterTack = boat.sailSide;
        boat.rudder = 0;
      }
    }
    assert.ok(sawTack, "expected a tack");
    assert.ok(boat.tackCount >= 1);
    assert.notEqual(sideAfterTack, startSide);
  });

  it("detects a jibe when the stern crosses the wind", () => {
    const boat = createBoat({
      heading: 160 * DEG,
      windFrom: 0,
      windSpeed: 12 * KN_TO_MS,
      speed: 2.6,
      autoTrim: true,
    });
    boat.rudder = 1;
    let sawJibe = false;
    for (let i = 0; i < 180; i += 1) {
      stepBoat(boat, 1 / 30);
      if (boat.justJibed) sawJibe = true;
    }
    assert.ok(sawJibe, "expected a jibe");
    assert.ok(boat.jibeCount >= 1);
  });

  it("computes optimal sheet from apparent wind", () => {
    const close = optimalSheet(40 * DEG);
    const beam = optimalSheet(90 * DEG);
    const run = optimalSheet(170 * DEG);
    assert.ok(close < beam);
    assert.ok(beam < run);
    const boat = createBoat({ heading: 90 * DEG, windFrom: 0, autoTrim: true });
    simulate(boat, 2, 1 / 30, { autoTrim: true });
    const opt = optimalSheet(Math.abs(apparentWindAngle(boat)));
    assert.ok(Math.abs(boat.sheet - opt) < 0.08);
  });
});
