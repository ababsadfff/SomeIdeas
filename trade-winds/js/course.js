import {
  DEG,
  KN_TO_MS,
  dist,
  segmentsIntersect,
  clamp,
} from "./math.js";
import {
  createBoat,
  stepBoat,
  applyControls,
  NO_GO_HALF,
} from "./physics.js";
import { LESSONS, RACES, FREE_SAIL, worldIslands, kn } from "./worlds.js";

export function markAim(mark) {
  if (mark.type === "gate") {
    return { x: (mark.x + mark.x2) / 2, y: (mark.y + mark.y2) / 2 };
  }
  return { x: mark.x, y: mark.y };
}

export function boatHitsBuoy(boat, mark) {
  if (mark.type === "gate") return false;
  return dist(boat.x, boat.y, mark.x, mark.y) <= mark.r;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return dist(px, py, ax + dx * t, ay + dy * t);
}

export function boatCrossedGate(prev, boat, mark) {
  if (mark.type !== "gate") return false;
  if (segmentsIntersect(prev.x, prev.y, boat.x, boat.y, mark.x, mark.y, mark.x2, mark.y2)) {
    return true;
  }
  return distToSegment(boat.x, boat.y, mark.x, mark.y, mark.x2, mark.y2) <= 16;
}

export function boatReachedMark(prev, boat, mark) {
  if (mark.type === "gate") return boatCrossedGate(prev, boat, mark);
  return boatHitsBuoy(boat, mark);
}

function cloneMarks(marks) {
  return marks.map((m) => ({ ...m }));
}

export function findLesson(id) {
  return LESSONS.find((l) => l.id === id) || LESSONS[0];
}

export function findRace(id) {
  return RACES.find((r) => r.id === id) || RACES[0];
}

export function createSession(mode, id, extras = {}) {
  let spec;
  if (mode === "lesson") spec = findLesson(id);
  else if (mode === "race") spec = findRace(id);
  else spec = { ...FREE_SAIL, ...extras };

  const windFrom = extras.windFrom ?? spec.windFrom;
  const windKn = extras.windKn ?? spec.windKn;
  const boat = createBoat({
    ...spec.start,
    windFrom,
    windSpeed: kn(windKn),
    autoTrim: extras.autoTrim ?? false,
  });

  const session = {
    mode,
    id: spec.id,
    title: spec.title,
    spec,
    boat,
    islands: worldIslands(spec.world),
    marks: cloneMarks(spec.marks || []),
    nextIndex: 0,
    time: 0,
    splits: [],
    running: mode !== "lesson" ? true : true,
    finished: false,
    complete: false,
    beamHold: 0,
    hint: spec.briefing || "自由航行：调整风向与风力，练习各种航向。",
    objectives: [],
    sea: extras.sea || "calm",
    gustPhase: 0,
    baseWindFrom: windFrom,
    baseWindSpeed: kn(windKn),
    message: "",
  };
  refreshLessonState(session);
  return session;
}

export function currentMark(session) {
  return session.marks[session.nextIndex] || null;
}

export function resetSession(session) {
  const extras = {
    windFrom: session.baseWindFrom,
    windKn: session.baseWindSpeed / KN_TO_MS,
    autoTrim: session.boat.autoTrim,
    sea: session.sea,
  };
  return createSession(session.mode, session.id, extras);
}

function lessonObjectives(session) {
  const b = session.boat;
  const absTwa = Math.abs(b.twa);
  if (session.id === "lesson-1") {
    return [
      { id: "trim", text: "将帆效提升到 70% 以上", done: b.efficiency >= 0.7 },
      {
        id: "beam",
        text: "保持横风航向（真风角 70°–110°）并航行 6 秒",
        done: session.beamHold >= 6,
      },
      { id: "mark", text: "抵达黄色浮标", done: session.nextIndex >= 1 },
    ];
  }
  if (session.id === "lesson-2") {
    return [
      { id: "tack", text: "完成至少一次迎风换舷（Tacking）", done: b.tackCount >= 1 },
      { id: "mark", text: "抵达上风浮标", done: session.nextIndex >= 1 },
    ];
  }
  if (session.id === "lesson-3") {
    return [
      { id: "jibe", text: "完成至少一次顺风换舷（Jibing）", done: b.jibeCount >= 1 },
      { id: "m1", text: "绕过第一座下风浮标", done: session.nextIndex >= 1 },
      { id: "m2", text: "绕过第二座浮标", done: session.nextIndex >= 2 },
    ];
  }
  if (session.id === "lesson-4") {
    return [
      { id: "w", text: "抵达上风标", done: session.nextIndex >= 1 },
      { id: "g", text: "抵达翼标", done: session.nextIndex >= 2 },
      { id: "f", text: "返回终点标", done: session.nextIndex >= 3 },
    ];
  }
  return [];
}

function lessonHint(session) {
  const b = session.boat;
  const absTwa = Math.abs(b.twa);
  if (session.complete) return "本课完成！可以进入下一课，或继续自由练习。";
  if (absTwa < NO_GO_HALF) {
    return "你正对着风，船会进入顶风禁航区并失速。请转向左或右，落到迎风角。";
  }
  if (session.id === "lesson-1") {
    if (b.efficiency < 0.7) return "用 W/S 或右侧滑条调帆：帆效条升高、帆面不再乱抖，就接近最佳纵帆角。";
    if (session.beamHold < 6) return "保持船首大致朝东或朝西，让风向从正横吹来，这就是横风。";
    return "很好。对准黄色浮标前进，注意箭头指向下一标。";
  }
  if (session.id === "lesson-2") {
    if (b.tackCount < 1) return "上风标在正北。先保持一侧迎风，待浮标落到另一舷可及的航向时再转向过风。";
    return "换舷成功。继续之字迎风，直到抵达上风标。";
  }
  if (session.id === "lesson-3") {
    if (session.nextIndex < 1) return "先顺风驶向第一标。帆要放出，航向略偏一侧比正顺风更快。";
    if (b.jibeCount < 1) return "转向第二标时让船尾越过风向，完成顺风换舷。";
    return "绕过剩余浮标即可完成本课。";
  }
  if (session.id === "lesson-4") {
    const mark = currentMark(session);
    if (!mark) return "三角航线完成。";
    if (session.nextIndex === 0) return "第一段是迎风：必要时换舷，不要硬顶风。";
    if (session.nextIndex === 1) return "第二段接近横风，把帆调到中等开度。";
    return "最后一段顺风回终点，注意适时换舷。";
  }
  return session.spec.briefing;
}

export function refreshLessonState(session) {
  if (session.mode === "lesson") {
    session.objectives = lessonObjectives(session);
    session.hint = lessonHint(session);
    session.complete = session.objectives.length > 0 && session.objectives.every((o) => o.done);
    if (session.complete) session.finished = true;
  } else if (session.mode === "race") {
    session.complete = session.nextIndex >= session.marks.length;
    session.finished = session.complete;
    const mark = currentMark(session);
    session.hint = session.complete
      ? "完赛！成绩已记录，可查看最佳时间。"
      : mark
        ? `下一目标：${mark.label}。按顺序通过浮标或航门。`
        : session.spec.briefing;
    session.objectives = session.marks.map((m, i) => ({
      id: m.id,
      text: `通过 ${m.label}`,
      done: session.nextIndex > i,
    }));
  } else {
    session.objectives = [];
    session.hint = "自由航行：拖动风向与风力，或切换海况，练习迎风、横风与顺风。";
  }
}

function applySea(session, dt) {
  session.gustPhase += dt;
  if (session.sea === "calm") {
    session.boat.windFrom = session.baseWindFrom;
    session.boat.windSpeed = session.baseWindSpeed;
    return;
  }
  const gust = session.sea === "breezy" ? 1 : 0.45;
  const wobble = Math.sin(session.gustPhase * 0.7) * 8 * DEG * gust;
  const pulse = 1 + Math.sin(session.gustPhase * 1.3) * 0.12 * gust;
  session.boat.windFrom = session.baseWindFrom + wobble;
  session.boat.windSpeed = session.baseWindSpeed * pulse;
}

export function updateSession(session, dt, controls = {}) {
  if (session.finished && session.mode !== "free") {
    refreshLessonState(session);
    return session;
  }

  applyControls(session.boat, controls, dt);
  applySea(session, dt);

  const prev = { x: session.boat.x, y: session.boat.y };
  stepBoat(session.boat, dt, session.islands);

  if (session.mode === "lesson" && session.id === "lesson-1") {
    const absTwa = Math.abs(session.boat.twa);
    if (absTwa >= 70 * DEG && absTwa <= 110 * DEG && session.boat.efficiency >= 0.55) {
      session.beamHold += dt;
    }
  }

  const mark = currentMark(session);
  if (mark && boatReachedMark(prev, session.boat, mark)) {
    session.nextIndex += 1;
    session.splits.push({ id: mark.id, label: mark.label, time: session.time + dt });
    if (session.nextIndex >= session.marks.length && session.mode !== "free") {
      session.finished = true;
    }
    if (session.mode === "free") {
      session.nextIndex = session.nextIndex % session.marks.length;
    }
  }

  if (!session.finished || session.mode === "free") {
    session.time += dt;
  }

  refreshLessonState(session);
  return session;
}

export function setSessionWind(session, windFrom, windKn) {
  session.baseWindFrom = windFrom;
  session.baseWindSpeed = windKn * KN_TO_MS;
  session.boat.windFrom = session.baseWindFrom;
  session.boat.windSpeed = session.baseWindSpeed;
}

export function setSessionSea(session, sea) {
  session.sea = sea;
}

export { LESSONS, RACES, FREE_SAIL, clamp };
