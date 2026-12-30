/**
 * Approachable 2D sailing physics.
 * True wind, apparent wind, no-go zone, sail trim, rudder, drag, leeway,
 * tacking and jibing. Pure ES module — no DOM.
 *
 * World: +x east, +y south (canvas-friendly). Heading 0 = north, clockwise.
 */

import {
  DEG,
  KN_TO_MS,
  clamp,
  headingVec,
  wrapAngle,
  lerp,
} from "./math.js";

export const NO_GO_HALF = 40 * DEG;
export const CLOSE_HAULED = 48 * DEG;
export const MAX_SAIL_ANGLE = 82 * DEG;
export const HULL_MAX_MS = 4.35;
export const BOAT_RADIUS = 7;

export const POINT_OF_SAIL = {
  IRONS: "顶风禁航",
  CLOSE: "迎风",
  BEAM: "横风",
  BROAD: "侧顺风",
  RUN: "顺风",
};

export function createBoat(partial = {}) {
  const heading = partial.heading ?? 90 * DEG;
  const windFrom = partial.windFrom ?? 0;
  const boat = {
    x: partial.x ?? 0,
    y: partial.y ?? 0,
    heading,
    speed: partial.speed ?? 0.4,
    rudder: 0,
    sheet: partial.sheet ?? 0.42,
    sailSide: 1,
    windFrom,
    windSpeed: partial.windSpeed ?? 12 * KN_TO_MS,
    autoTrim: Boolean(partial.autoTrim),
    lastTwa: 0,
    justTacked: false,
    justJibed: false,
    tackCount: 0,
    jibeCount: 0,
    luffing: false,
    efficiency: 0,
    twa: 0,
    awa: 0,
    pointOfSail: POINT_OF_SAIL.BEAM,
    leeway: 0,
    ...partial,
  };
  boat.lastTwa = trueWindAngle(boat);
  boat.sailSide = boat.lastTwa >= 0 ? 1 : -1;
  refreshDerived(boat);
  return boat;
}

export function trueWindAngle(boat) {
  return wrapAngle(boat.heading - boat.windFrom);
}

export function trueWindVelocity(boat) {
  const to = boat.windFrom + Math.PI;
  const v = headingVec(to);
  return { x: v.x * boat.windSpeed, y: v.y * boat.windSpeed };
}

export function boatVelocity(boat) {
  const v = headingVec(boat.heading);
  return { x: v.x * boat.speed, y: v.y * boat.speed };
}

export function apparentWindVelocity(boat) {
  const tw = trueWindVelocity(boat);
  const bv = boatVelocity(boat);
  return { x: tw.x - bv.x, y: tw.y - bv.y };
}

export function apparentWindFrom(boat) {
  const aw = apparentWindVelocity(boat);
  const going = Math.atan2(aw.x, -aw.y);
  return wrapAngle(going + Math.PI);
}

export function apparentWindAngle(boat) {
  return wrapAngle(boat.heading - apparentWindFrom(boat));
}

export function pointOfSail(absTwa) {
  const d = Math.abs(absTwa);
  if (d < NO_GO_HALF) return POINT_OF_SAIL.IRONS;
  if (d < 70 * DEG) return POINT_OF_SAIL.CLOSE;
  if (d < 110 * DEG) return POINT_OF_SAIL.BEAM;
  if (d < 155 * DEG) return POINT_OF_SAIL.BROAD;
  return POINT_OF_SAIL.RUN;
}

export function optimalSailAngle(absAwa) {
  const a = Math.abs(absAwa);
  return clamp(a * 0.52, 14 * DEG, MAX_SAIL_ANGLE);
}

export function optimalSheet(absAwa) {
  return clamp(optimalSailAngle(absAwa) / MAX_SAIL_ANGLE, 0.12, 1);
}

export function polarFactor(absTwa) {
  const d = Math.abs(absTwa) / DEG;
  if (d < 32) return 0.03;
  if (d < 40) return lerp(0.03, 0.22, (d - 32) / 8);
  if (d < 50) return lerp(0.22, 0.68, (d - 40) / 10);
  if (d < 70) return lerp(0.68, 0.86, (d - 50) / 20);
  if (d < 100) return lerp(0.86, 1.0, (d - 70) / 30);
  if (d < 140) return lerp(1.0, 0.9, (d - 100) / 40);
  if (d < 165) return lerp(0.9, 0.74, (d - 140) / 25);
  return lerp(0.74, 0.66, (d - 165) / 15);
}

export function sailEfficiency(boat) {
  const absTwa = Math.abs(trueWindAngle(boat));
  if (absTwa < NO_GO_HALF * 0.92) return 0.04;

  const absAwa = Math.abs(apparentWindAngle(boat));
  const opt = optimalSheet(absAwa);
  const err = Math.abs(boat.sheet - opt);
  let eff = clamp(1 - err * 1.55, 0, 1);

  if (boat.sheet + 0.02 < opt - 0.16) eff *= 0.5;
  if (boat.sheet > opt + 0.28) eff *= 0.68;

  const polar = polarFactor(absTwa);
  if (polar < 0.25) eff *= 0.45;
  return clamp(eff, 0, 1);
}

export function targetSpeed(boat) {
  const absTwa = Math.abs(trueWindAngle(boat));
  const polar = polarFactor(absTwa);
  const eff = sailEfficiency(boat);
  const windFactor = clamp(boat.windSpeed / (12 * KN_TO_MS), 0.12, 1.38);
  let target = polar * (0.18 + 0.82 * eff) * windFactor * HULL_MAX_MS;
  if (absTwa < NO_GO_HALF) {
    target *= 0.12 + 0.2 * (absTwa / NO_GO_HALF);
  }
  return target;
}

export function inIrons(boat) {
  return Math.abs(trueWindAngle(boat)) < NO_GO_HALF && boat.speed < 1.15;
}

function refreshDerived(boat) {
  boat.twa = trueWindAngle(boat);
  boat.awa = apparentWindAngle(boat);
  boat.efficiency = sailEfficiency(boat);
  boat.pointOfSail = pointOfSail(boat.twa);
  boat.luffing = boat.efficiency < 0.42 || Math.abs(boat.twa) < NO_GO_HALF;
}

export function applyControls(boat, controls, dt) {
  if (typeof controls.rudder === "number") {
    boat.rudder = clamp(controls.rudder, -1, 1);
  }
  if (typeof controls.autoTrim === "boolean") {
    boat.autoTrim = controls.autoTrim;
  }
  if (boat.autoTrim) {
    const opt = optimalSheet(Math.abs(apparentWindAngle(boat)));
    boat.sheet += (opt - boat.sheet) * (1 - Math.exp(-6 * dt));
  } else if (typeof controls.sheet === "number") {
    boat.sheet = clamp(controls.sheet, 0.05, 1);
  } else if (typeof controls.sheetDelta === "number") {
    boat.sheet = clamp(boat.sheet + controls.sheetDelta * dt, 0.05, 1);
  }
}

function detectManeuver(boat, prevTwa, nextTwa) {
  boat.justTacked = false;
  boat.justJibed = false;
  if (prevTwa * nextTwa < 0) {
    const bowCross = Math.abs(prevTwa) < Math.PI / 2 && Math.abs(nextTwa) < Math.PI / 2;
    const sternCross = Math.abs(prevTwa) > Math.PI / 2 && Math.abs(nextTwa) > Math.PI / 2;
    if (bowCross) {
      boat.justTacked = true;
      boat.tackCount += 1;
      boat.speed *= 0.58;
    } else if (sternCross) {
      boat.justJibed = true;
      boat.jibeCount += 1;
      boat.speed *= 0.78;
    }
  }
  boat.sailSide = nextTwa >= 0 ? 1 : -1;
}

export function resolveIslands(boat, islands) {
  if (!islands || !islands.length) return;
  for (const isle of islands) {
    const dx = boat.x - isle.x;
    const dy = boat.y - isle.y;
    const d = Math.hypot(dx, dy) || 0.0001;
    const minD = isle.r + BOAT_RADIUS;
    if (d < minD) {
      const push = (minD - d) / d;
      boat.x += dx * push;
      boat.y += dy * push;
      boat.speed *= 0.55;
    }
  }
}

export function stepBoat(boat, dt, islands = []) {
  const clampedDt = clamp(dt, 0, 0.08);
  const prevTwa = trueWindAngle(boat);

  if (boat.autoTrim) {
    const opt = optimalSheet(Math.abs(apparentWindAngle(boat)));
    boat.sheet += (opt - boat.sheet) * (1 - Math.exp(-7 * clampedDt));
  }

  const speedRatio = clamp(boat.speed / 3.1, 0, 1);
  const steerPower = 0.42 + 0.95 * speedRatio;
  boat.heading = wrapAngle(boat.heading + boat.rudder * 1.22 * steerPower * clampedDt);

  const nextTwa = trueWindAngle(boat);
  detectManeuver(boat, prevTwa, nextTwa);

  const target = targetSpeed(boat);
  const rate = target > boat.speed ? 0.62 : 1.05;
  boat.speed += (target - boat.speed) * (1 - Math.exp(-rate * clampedDt));
  boat.speed = Math.max(0, boat.speed);

  const absTwa = Math.abs(nextTwa);
  const windFactor = clamp(boat.windSpeed / (12 * KN_TO_MS), 0.2, 1.4);
  const leewayMag =
    Math.sin(absTwa) *
    (0.55 + 0.45 * (1 - sailEfficiency(boat))) *
    0.11 *
    windFactor *
    (1.15 - 0.5 * speedRatio);
  boat.leeway = -Math.sign(nextTwa || 1) * leewayMag;

  const course = wrapAngle(boat.heading + boat.leeway);
  const v = headingVec(course);
  boat.x += v.x * boat.speed * clampedDt;
  boat.y += v.y * boat.speed * clampedDt;

  resolveIslands(boat, islands);
  boat.lastTwa = nextTwa;
  refreshDerived(boat);
  return boat;
}

export function setWind(boat, windFrom, windSpeed) {
  boat.windFrom = windFrom;
  boat.windSpeed = windSpeed;
  refreshDerived(boat);
}

export function snapshotBoat(boat) {
  return {
    x: boat.x,
    y: boat.y,
    heading: boat.heading,
    speed: boat.speed,
    sheet: boat.sheet,
    twa: trueWindAngle(boat),
    awa: apparentWindAngle(boat),
    efficiency: sailEfficiency(boat),
    pointOfSail: pointOfSail(trueWindAngle(boat)),
    inIrons: inIrons(boat),
    tackCount: boat.tackCount,
    jibeCount: boat.jibeCount,
  };
}
