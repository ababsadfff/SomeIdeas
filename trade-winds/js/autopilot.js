import { DEG, clamp, headingTo, wrapAngle, dist, headingVec } from "./math.js";
import { CLOSE_HAULED, NO_GO_HALF, optimalSheet, apparentWindAngle } from "./physics.js";
import { currentMark, markAim, updateSession } from "./course.js";

function absTwa(bearing, windFrom) {
  return Math.abs(wrapAngle(bearing - windFrom));
}

function sailableHeading(desired, windFrom, fallbackSide) {
  if (absTwa(desired, windFrom) >= CLOSE_HAULED - 1 * DEG) return desired;
  const side = fallbackSide || 1;
  return wrapAngle(windFrom + side * CLOSE_HAULED);
}

function avoidIslands(session, desired) {
  const boat = session.boat;
  let heading = desired;
  const look = 78;
  const probe = {
    x: boat.x + Math.sin(heading) * look,
    y: boat.y - Math.cos(heading) * look,
  };

  for (const isle of session.islands) {
    const danger = isle.r + 28;
    const dBoat = dist(boat.x, boat.y, isle.x, isle.y);
    const dLook = dist(probe.x, probe.y, isle.x, isle.y);
    if (dBoat < danger + 18 || dLook < danger) {
      const away = headingTo(isle.x, isle.y, boat.x, boat.y);
      const left = wrapAngle(away - 78 * DEG);
      const right = wrapAngle(away + 78 * DEG);
      const leftScore = Math.abs(wrapAngle(left - desired)) + (absTwa(left, boat.windFrom) < NO_GO_HALF ? 4 : 0);
      const rightScore = Math.abs(wrapAngle(right - desired)) + (absTwa(right, boat.windFrom) < NO_GO_HALF ? 4 : 0);
      heading = leftScore < rightScore ? left : right;
    }
  }
  return sailableHeading(heading, boat.windFrom, boat.twa >= 0 ? 1 : -1);
}

function crossTrack(boat, mark) {
  const cross = headingVec(boat.windFrom + Math.PI / 2);
  return (boat.x - mark.x) * cross.x + (boat.y - mark.y) * cross.y;
}

export function chooseHeading(session) {
  const boat = session.boat;
  const mark = currentMark(session);
  const aim = mark
    ? markAim(mark)
    : { x: boat.x + Math.sin(boat.heading) * 80, y: boat.y - Math.cos(boat.heading) * 80 };

  const bearing = headingTo(boat.x, boat.y, aim.x, aim.y);
  const windFrom = boat.windFrom;
  const twaTarget = absTwa(bearing, windFrom);
  const twaNow = Math.abs(boat.twa);
  const sideNow = boat.twa >= 0 ? 1 : -1;
  const range = dist(boat.x, boat.y, aim.x, aim.y);

  if (range < 78 && twaTarget >= CLOSE_HAULED - 1 * DEG) {
    return bearing;
  }

  let desired;
  if (twaTarget >= CLOSE_HAULED - 1 * DEG) {
    desired = bearing;
    if (twaTarget > 165 * DEG) {
      desired = wrapAngle(windFrom + Math.PI - sideNow * 16 * DEG);
    }
  } else {
    const xt = crossTrack(boat, aim);
    const corridor = 92;
    let side = sideNow;
    if (twaNow < NO_GO_HALF) {
      side = xt >= 0 ? -1 : 1;
    } else if (xt > corridor) {
      side = -1;
    } else if (xt < -corridor) {
      side = 1;
    }
    desired = wrapAngle(windFrom + side * CLOSE_HAULED);
  }

  return avoidIslands(session, desired);
}

export function autopilotControls(session) {
  const desired = chooseHeading(session);
  const err = wrapAngle(desired - session.boat.heading);
  const rudder = clamp(err * 2.2, -1, 1);
  const sheet = optimalSheet(Math.abs(apparentWindAngle(session.boat)));
  return { rudder, sheet, autoTrim: true };
}

export function runAutopilot(session, { maxTime = 280, dt = 1 / 20 } = {}) {
  const limit = Math.ceil(maxTime / dt);
  for (let i = 0; i < limit; i += 1) {
    if (session.complete || (session.mode === "race" && session.finished)) {
      return { ok: true, time: session.time, steps: i, session };
    }
    updateSession(session, dt, autopilotControls(session));
  }
  return {
    ok: Boolean(session.complete),
    time: session.time,
    steps: limit,
    session,
    nextIndex: session.nextIndex,
    x: session.boat.x,
    y: session.boat.y,
  };
}
