import { DEG, formatTime, formatKn, wrap360, rad } from "./math.js";
import { LESSONS, RACES } from "./worlds.js";
import { createSession, updateSession, resetSession, setSessionWind, setSessionSea } from "./course.js";
import { createRenderer, drawCompass, drawMinimap } from "./renderer.js";
import { createControls } from "./controls.js";
import {
  loadProgress,
  markLessonComplete,
  recordBestTime,
  resetProgress,
  getBestTime,
} from "./persist.js";

const ocean = document.getElementById("ocean");
const compass = document.getElementById("compass");
const minimap = document.getElementById("minimap");
const renderer = createRenderer(ocean);
const controls = createControls();

const ui = {
  kicker: document.getElementById("panel-kicker"),
  title: document.getElementById("panel-title"),
  briefing: document.getElementById("panel-briefing"),
  objectives: document.getElementById("objectives"),
  hint: document.getElementById("live-hint"),
  lessonList: document.getElementById("lesson-list"),
  raceList: document.getElementById("race-list"),
  free: document.getElementById("free-controls"),
  speed: document.getElementById("hud-speed"),
  heading: document.getElementById("hud-heading"),
  point: document.getElementById("hud-point"),
  eff: document.getElementById("hud-eff"),
  effBar: document.getElementById("hud-eff-bar"),
  timer: document.getElementById("hud-timer"),
  banner: document.getElementById("banner"),
  autoBtn: document.getElementById("btn-autotrim"),
  sheetVal: document.getElementById("sheet-val"),
  windDir: document.getElementById("wind-dir"),
  windSpd: document.getElementById("wind-spd"),
  windDirVal: document.getElementById("wind-dir-val"),
  windSpdVal: document.getElementById("wind-spd-val"),
};

let mode = "lesson";
let currentId = LESSONS[0].id;
let session = createSession(mode, currentId);
let last = performance.now();
let progress = loadProgress();
let celebrated = false;

function showBanner(text) {
  ui.banner.textContent = text;
  ui.banner.classList.remove("hidden");
}

function hideBanner() {
  ui.banner.classList.add("hidden");
}

function renderLists() {
  ui.lessonList.innerHTML = LESSONS.map((lesson) => {
    const done = progress.lessonsCompleted[lesson.id] ? " · 已完成" : "";
    const active = mode === "lesson" && currentId === lesson.id ? "active" : "";
    return `<button type="button" class="lesson-card ${active}" data-lesson="${lesson.id}">
      <strong>${lesson.subtitle} ${lesson.title}</strong>
      <small>${done ? "已完成" : "点击开始本课"}</small>
    </button>`;
  }).join("");

  ui.raceList.innerHTML = RACES.map((race) => {
    const best = getBestTime(race.id);
    const bestText = best == null ? "尚无成绩" : `最佳 ${formatTime(best)}`;
    const active = mode === "race" && currentId === race.id ? "active" : "";
    return `<button type="button" class="race-card ${active}" data-race="${race.id}">
      <strong>${race.subtitle} ${race.title}</strong>
      <small>${bestText}</small>
    </button>`;
  }).join("");
}

function startMode(nextMode, id) {
  mode = nextMode;
  currentId = id || (mode === "lesson" ? LESSONS[0].id : mode === "race" ? RACES[0].id : "free");
  const extras = {
    sea: document.querySelector(".sea-btn.active")?.dataset.sea || "calm",
  };
  if (mode === "free") {
    extras.windFrom = rad(Number(ui.windDir.value));
    extras.windKn = Number(ui.windSpd.value);
  }
  session = createSession(mode, currentId, extras);
  controls.syncFromBoat(session.boat);
  celebrated = false;
  hideBanner();
  document.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === mode);
  });
  ui.lessonList.classList.toggle("hidden", mode !== "lesson");
  ui.raceList.classList.toggle("hidden", mode !== "race");
  ui.free.classList.toggle("hidden", mode !== "free");
  refreshPanel();
  renderLists();
}

function refreshPanel() {
  if (mode === "lesson") {
    ui.kicker.textContent = session.spec.subtitle;
    ui.title.textContent = session.title;
    ui.briefing.textContent = session.spec.briefing;
  } else if (mode === "race") {
    ui.kicker.textContent = session.spec.subtitle;
    ui.title.textContent = session.title;
    ui.briefing.textContent = session.spec.briefing;
  } else {
    ui.kicker.textContent = "自由练习";
    ui.title.textContent = "自由航行";
    ui.briefing.textContent = "调整风向、风力与海况，练习迎风、横风、顺风、换舷与调帆。";
  }
  ui.objectives.innerHTML = (session.objectives || [])
    .map((o) => `<li class="${o.done ? "done" : ""}">${o.text}</li>`)
    .join("");
  ui.hint.textContent = session.hint;
}

function refreshHud() {
  const boat = session.boat;
  ui.speed.textContent = formatKn(boat.speed);
  ui.heading.textContent = `${String(Math.round(wrap360(boat.heading / DEG))).padStart(3, "0")}°`;
  ui.point.textContent = boat.pointOfSail;
  const pct = Math.round(boat.efficiency * 100);
  ui.eff.textContent = `${pct}%`;
  ui.effBar.style.width = `${pct}%`;
  ui.timer.textContent = formatTime(session.time);
  ui.autoBtn.textContent = `自动调帆：${boat.autoTrim ? "开" : "关"}`;
  ui.sheetVal.textContent = boat.sheet < 0.35 ? "收" : boat.sheet > 0.7 ? "放" : "中";
}

function handleCompletion() {
  if (!session.complete || celebrated) return;
  celebrated = true;
  if (mode === "lesson") {
    progress = markLessonComplete(session.id);
    showBanner(`课程完成：${session.title}`);
  } else if (mode === "race") {
    const result = recordBestTime(session.id, session.time);
    progress = result.progress;
    showBanner(
      result.improved
        ? `完赛 ${formatTime(session.time)} · 新的最佳成绩`
        : `完赛 ${formatTime(session.time)} · 最佳 ${formatTime(result.best)}`
    );
  }
  renderLists();
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const input = controls.sample(dt, session.boat);
  if (input.reset) {
    session = resetSession(session);
    controls.syncFromBoat(session.boat);
    celebrated = false;
    hideBanner();
  }
  updateSession(session, dt, input);
  handleCompletion();
  renderer.draw(session, now / 1000, dt);
  drawCompass(compass, session.boat);
  drawMinimap(minimap, session);
  refreshHud();
  refreshPanel();
  requestAnimationFrame(frame);
}

document.querySelectorAll(".mode-btn").forEach((btn) => {
  btn.addEventListener("click", () => startMode(btn.dataset.mode));
});
ui.lessonList.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-lesson]");
  if (btn) startMode("lesson", btn.dataset.lesson);
});
ui.raceList.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-race]");
  if (btn) startMode("race", btn.dataset.race);
});
document.getElementById("btn-restart").addEventListener("click", () => {
  session = resetSession(session);
  controls.syncFromBoat(session.boat);
  celebrated = false;
  hideBanner();
});
document.getElementById("btn-reset-progress").addEventListener("click", () => {
  progress = resetProgress();
  renderLists();
  showBanner("已清除课程进度与最佳成绩");
});
document.getElementById("btn-help").addEventListener("click", () => {
  document.getElementById("help-dialog").showModal();
});
document.getElementById("btn-close-help").addEventListener("click", () => {
  document.getElementById("help-dialog").close();
});

ui.windDir.addEventListener("input", () => {
  ui.windDirVal.textContent = `${ui.windDir.value}°`;
  if (mode === "free") setSessionWind(session, rad(Number(ui.windDir.value)), Number(ui.windSpd.value));
});
ui.windSpd.addEventListener("input", () => {
  ui.windSpdVal.textContent = `${ui.windSpd.value} 节`;
  if (mode === "free") setSessionWind(session, rad(Number(ui.windDir.value)), Number(ui.windSpd.value));
});
document.querySelectorAll(".sea-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".sea-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    if (mode === "free") setSessionSea(session, btn.dataset.sea);
  });
});

renderLists();
startMode("lesson", LESSONS[0].id);
requestAnimationFrame(frame);

window.TradeWinds = {
  getSession: () => session,
  startMode,
  completeLessonForDebug: () => {
    session.complete = true;
    handleCompletion();
  },
};
