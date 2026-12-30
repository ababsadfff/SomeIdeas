import {
  BODY_TYPES,
  G,
  addBody,
  applyCircularOrbit,
  createWorld,
  findBody,
  findOrbitAnchor,
  findPrimary,
  mostMassive,
  orbitalDiagnostics,
  predictTrajectory,
  removeBody,
  resetIds,
  stepWorld,
} from "./physics.js";
import { listPresets, loadPreset } from "./presets.js";
import {
  createChallengeWorld,
  evaluateChallenge,
  getChallenge,
  listChallenges,
  noteChallengeBodies,
} from "./challenges.js";
import { fromJSON, loadFromSlot, saveToSlot, toJSON } from "./save.js";
import { createBackdrop, drawScene, screenToWorld, worldToScreen } from "./render.js";

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");

const ui = {
  play: document.getElementById("btn-play"),
  step: document.getElementById("btn-step"),
  scale: document.getElementById("time-scale"),
  scaleLabel: document.getElementById("time-scale-label"),
  follow: document.getElementById("btn-follow"),
  resetCam: document.getElementById("btn-reset-cam"),
  seedPanel: document.getElementById("btn-seed-panel"),
  archivePanel: document.getElementById("btn-archive-panel"),
  left: document.getElementById("panel-left"),
  right: document.getElementById("panel-right"),
  mass: document.getElementById("mass"),
  radius: document.getElementById("radius"),
  speed: document.getElementById("speed"),
  massVal: document.getElementById("mass-val"),
  radiusVal: document.getElementById("radius-val"),
  speedVal: document.getElementById("speed-val"),
  select: document.getElementById("btn-select"),
  circular: document.getElementById("btn-circular"),
  del: document.getElementById("btn-delete"),
  tool: document.getElementById("tool-label"),
  inspector: document.getElementById("inspector"),
  presets: document.getElementById("preset-list"),
  challenges: document.getElementById("challenge-list"),
  challengeCard: document.getElementById("challenge-card"),
  status: document.getElementById("status-text"),
  clock: document.getElementById("clock-text"),
  exportBtn: document.getElementById("btn-export"),
  importFile: document.getElementById("import-file"),
};

const state = {
  world: createWorld(),
  camera: { x: 0, y: 0, zoom: 1.15 },
  selectedId: null,
  follow: false,
  paused: false,
  timeScale: 1,
  tool: "select",
  createType: "planet",
  challenge: null,
  presetId: null,
  aim: null,
  prediction: [],
  pointers: new Map(),
  pinch: null,
  dragging: null,
  width: 0,
  height: 0,
  backdrop: null,
  lastTs: 0,
  visualTime: 0,
};

function setStatus(text) {
  ui.status.textContent = text;
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  state.width = window.innerWidth;
  state.height = window.innerHeight;
  canvas.width = Math.floor(state.width * dpr);
  canvas.height = Math.floor(state.height * dpr);
  canvas.style.width = `${state.width}px`;
  canvas.style.height = `${state.height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  state.backdrop = createBackdrop(state.width, state.height);
}

function selectedBody() {
  return state.selectedId == null ? null : findBody(state.world, state.selectedId);
}

function syncSliderLabels() {
  ui.massVal.textContent = Number(ui.mass.value).toFixed(1);
  ui.radiusVal.textContent = Number(ui.radius.value).toFixed(1);
  ui.speedVal.textContent = Number(ui.speed.value).toFixed(1);
  ui.scaleLabel.textContent = `${Number(ui.scale.value).toFixed(1)}×`;
}

function applyTypeDefaults(type) {
  const spec = BODY_TYPES[type];
  ui.mass.value = spec.mass;
  ui.radius.value = spec.radius;
  ui.speed.value = 0;
  syncSliderLabels();
}

function hitBody(wx, wy) {
  let best = null;
  let bestDist = Infinity;
  for (const body of state.world.bodies) {
    const d = Math.hypot(body.x - wx, body.y - wy);
    const reach = Math.max(body.radius + 6 / state.camera.zoom, 10 / state.camera.zoom);
    if (d <= reach && d < bestDist) {
      best = body;
      bestDist = d;
    }
  }
  return best;
}

function updateInspector() {
  const body = selectedBody();
  if (!body) {
    ui.inspector.textContent = "尚未选中天体";
    return;
  }
  const primary = findOrbitAnchor(state.world, body) || findPrimary(state.world, body);
  const diag = orbitalDiagnostics(body, primary, state.world.G || G);
  ui.inspector.innerHTML = `
    <div><strong>${body.name}</strong> · ${BODY_TYPES[body.type].label}</div>
    <div>质量 ${body.mass.toFixed(2)}　半径 ${body.radius.toFixed(2)}</div>
    <div>速率 ${diag.speed.toFixed(2)}　相对速度 ${diag.relativeSpeed.toFixed(2)}</div>
    <div>轨道能量 ${diag.specificEnergy.toFixed(2)}　${diag.bound ? "束缚轨道" : "逃逸轨道"}</div>
    <div>参照天体 ${primary ? primary.name : "无"}　距离 ${diag.distance.toFixed(1)}</div>
  `;
}

function updateChallengeCard() {
  if (!state.challenge) {
    ui.challengeCard.classList.add("hidden");
    ui.challengeCard.innerHTML = "";
    return;
  }
  const meta = getChallenge(state.challenge.id);
  const st = state.challenge;
  ui.challengeCard.classList.remove("hidden");
  ui.challengeCard.innerHTML = `
    <strong>${meta.name}</strong>
    <div>${meta.goal}</div>
    <div>提示：${meta.hint}</div>
    <div>状态：${st.status === "won" ? "通过" : st.status === "lost" ? "未通过" : "进行中"} · ${(st.progress * 100).toFixed(0)}%</div>
    <div>${st.message}</div>
  `;
}

function loadWorld(world, extras = {}) {
  state.world = world;
  state.selectedId = extras.selectedId ?? null;
  state.challenge = extras.challenge || null;
  state.presetId = extras.presetId || null;
  state.aim = null;
  state.prediction = [];
  if (extras.camera) state.camera = { ...extras.camera };
  updateInspector();
  updateChallengeCard();
}

function fitCamera(zoom = 1.0, x = 0, y = 0) {
  state.camera = { x, y, zoom };
  state.follow = false;
  ui.follow.classList.remove("active");
}

function startPreset(id) {
  const world = loadPreset(id);
  loadWorld(world, { presetId: id });
  fitCamera(id === "mini-solar" ? 0.78 : 1.05);
  state.paused = false;
  ui.play.textContent = "暂停";
  setStatus(`已载入预设「${listPresets().find((p) => p.id === id).name}」。`);
}

function startChallenge(id) {
  const { world, state: challenge } = createChallengeWorld(id);
  loadWorld(world, { challenge, selectedId: world.bodies[world.bodies.length - 1].id });
  if (id === "binary-escort") fitCamera(0.68);
  else if (id === "slingshot") fitCamera(0.78, -30, 10);
  else fitCamera(1.0);
  state.paused = true;
  ui.play.textContent = "继续";
  setStatus(`挑战「${getChallenge(id).name}」开始。先瞄准，再点继续。`);
}

function pointerPos(ev) {
  const rect = canvas.getBoundingClientRect();
  return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
}

function beginAim(body, worldPoint) {
  state.aim = { id: body.id, x: body.x, y: body.y, vx: body.vx, vy: body.vy };
  state.dragging = { mode: "aim", id: body.id, start: worldPoint };
}

function updateAim(worldPoint) {
  const body = findBody(state.world, state.dragging.id);
  if (!body || !state.aim) return;
  const vx = (worldPoint.x - body.x) * 0.18;
  const vy = (worldPoint.y - body.y) * 0.18;
  body.vx = vx;
  body.vy = vy;
  state.aim = { id: body.id, x: body.x, y: body.y, vx, vy };
  ui.speed.value = Math.min(48, Math.hypot(vx, vy));
  syncSliderLabels();
  state.prediction = predictTrajectory(state.world, body.id, { steps: 160, dt: 0.05 });
}

function onPointerDown(ev) {
  canvas.setPointerCapture(ev.pointerId);
  const p = pointerPos(ev);
  state.pointers.set(ev.pointerId, p);
  if (state.pointers.size === 2) {
    const pts = [...state.pointers.values()];
    state.pinch = {
      dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
      zoom: state.camera.zoom,
      cx: (pts[0].x + pts[1].x) / 2,
      cy: (pts[0].y + pts[1].y) / 2,
      camx: state.camera.x,
      camy: state.camera.y,
    };
    state.dragging = null;
    return;
  }
  const world = screenToWorld(state.camera, state.width, state.height, p.x, p.y);
  const hit = hitBody(world.x, world.y);

  if (state.tool === "create") {
    const body = addBody(state.world, {
      type: state.createType,
      mass: Number(ui.mass.value),
      radius: Number(ui.radius.value),
      x: world.x,
      y: world.y,
      vx: 0,
      vy: 0,
    });
    state.selectedId = body.id;
    state.paused = true;
    ui.play.textContent = "继续";
    if (state.challenge) noteChallengeBodies(state.world, state.challenge);
    beginAim(body, world);
    setStatus(`已播种${BODY_TYPES[body.type].label}「${body.name}」，拖出速度矢量后松手。`);
    return;
  }

  if (hit) {
    state.selectedId = hit.id;
    state.paused = true;
    ui.play.textContent = "继续";
    beginAim(hit, world);
    updateInspector();
    return;
  }

  state.dragging = { mode: "pan", x: p.x, y: p.y, camx: state.camera.x, camy: state.camera.y };
}

function onPointerMove(ev) {
  if (!state.pointers.has(ev.pointerId)) return;
  const p = pointerPos(ev);
  state.pointers.set(ev.pointerId, p);
  if (state.pointers.size === 2 && state.pinch) {
    const pts = [...state.pointers.values()];
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    const cx = (pts[0].x + pts[1].x) / 2;
    const cy = (pts[0].y + pts[1].y) / 2;
    state.camera.zoom = Math.max(0.25, Math.min(4.5, state.pinch.zoom * (dist / Math.max(state.pinch.dist, 1))));
    const before = screenToWorld(state.camera, state.width, state.height, state.pinch.cx, state.pinch.cy);
    state.camera.x = state.pinch.camx;
    state.camera.y = state.pinch.camy;
    const after = screenToWorld({ ...state.camera, zoom: state.pinch.zoom }, state.width, state.height, cx, cy);
    state.camera.x += before.x - after.x;
    state.camera.y += before.y - after.y;
    return;
  }
  if (!state.dragging) return;
  if (state.dragging.mode === "pan") {
    state.camera.x = state.dragging.camx - (p.x - state.dragging.x) / state.camera.zoom;
    state.camera.y = state.dragging.camy - (p.y - state.dragging.y) / state.camera.zoom;
    return;
  }
  if (state.dragging.mode === "aim") {
    const world = screenToWorld(state.camera, state.width, state.height, p.x, p.y);
    updateAim(world);
  }
}

function onPointerUp(ev) {
  state.pointers.delete(ev.pointerId);
  if (state.pointers.size < 2) state.pinch = null;
  if (state.dragging && state.dragging.mode === "aim") {
    const body = findBody(state.world, state.dragging.id);
    if (body) setStatus(`「${body.name}」速度已设为 ${Math.hypot(body.vx, body.vy).toFixed(2)}。`);
  }
  state.dragging = null;
  state.aim = null;
  state.prediction = [];
}

function onWheel(ev) {
  ev.preventDefault();
  const p = pointerPos(ev);
  const before = screenToWorld(state.camera, state.width, state.height, p.x, p.y);
  const factor = ev.deltaY < 0 ? 1.08 : 0.92;
  state.camera.zoom = Math.max(0.25, Math.min(4.5, state.camera.zoom * factor));
  const after = screenToWorld(state.camera, state.width, state.height, p.x, p.y);
  state.camera.x += before.x - after.x;
  state.camera.y += before.y - after.y;
}

function stepSim(dt) {
  const substeps = Math.max(3, Math.ceil(Math.abs(dt) / 0.028));
  const events = stepWorld(state.world, dt, substeps);
  if (events.length) {
    setStatus(`发生 ${events.length} 次动量守恒合并。`);
    if (state.selectedId && !findBody(state.world, state.selectedId)) {
      state.selectedId = state.world.bodies[0] ? state.world.bodies[0].id : null;
    }
  }
  if (state.challenge) {
    evaluateChallenge(state.world, state.challenge, dt);
    if (state.challenge.status === "won") setStatus(state.challenge.message);
    if (state.challenge.status === "lost") setStatus(state.challenge.message);
    updateChallengeCard();
  }
}

function frame(ts) {
  if (!state.lastTs) state.lastTs = ts;
  const raw = Math.min(0.05, (ts - state.lastTs) / 1000);
  state.lastTs = ts;
  state.visualTime += raw;
  if (!state.paused) {
    stepSim(raw * state.timeScale * 5);
  }
  if (state.follow) {
    const body = selectedBody() || mostMassive(state.world.bodies);
    if (body) {
      state.camera.x += (body.x - state.camera.x) * 0.08;
      state.camera.y += (body.y - state.camera.y) * 0.08;
    }
  }
  drawScene(ctx, {
    width: state.width,
    height: state.height,
    camera: state.camera,
    world: state.world,
    selectedId: state.selectedId,
    aim: state.aim,
    prediction: state.prediction,
    challenge: state.challenge,
    backdrop: state.backdrop,
    time: state.visualTime,
  });
  ui.clock.textContent = `t = ${state.world.time.toFixed(2)} · ${state.world.bodies.length} 天体`;
  updateInspector();
  requestAnimationFrame(frame);
}

function bindUi() {
  document.getElementById("type-grid").addEventListener("click", (ev) => {
    const btn = ev.target.closest("button[data-type]");
    if (!btn) return;
    state.createType = btn.dataset.type;
    state.tool = "create";
    ui.tool.textContent = `播种${BODY_TYPES[state.createType].label}`;
    [...document.querySelectorAll("#type-grid button")].forEach((b) => b.classList.toggle("active", b === btn));
    applyTypeDefaults(state.createType);
  });

  ui.select.addEventListener("click", () => {
    state.tool = "select";
    ui.tool.textContent = "选择天体";
  });

  ui.circular.addEventListener("click", () => {
    const body = selectedBody();
    if (!body) {
      setStatus("请先选中要进入圆轨道的天体。");
      return;
    }
    const primary = findOrbitAnchor(state.world, body);
    if (!primary) {
      setStatus("附近没有可作为中心的天体。");
      return;
    }
    const v = applyCircularOrbit(body, primary, state.world.G || G, 1);
    setStatus(`已为「${body.name}」设置绕「${primary.name}」的圆轨道速度 ${v.speed.toFixed(2)}。`);
    updateInspector();
  });

  ui.del.addEventListener("click", () => {
    if (state.selectedId == null) return;
    removeBody(state.world, state.selectedId);
    state.selectedId = null;
    setStatus("已删除选中天体。");
  });

  ui.play.addEventListener("click", () => {
    state.paused = !state.paused;
    ui.play.textContent = state.paused ? "继续" : "暂停";
  });
  ui.step.addEventListener("click", () => {
    state.paused = true;
    ui.play.textContent = "继续";
    stepSim(0.04);
  });
  ui.scale.addEventListener("input", () => {
    state.timeScale = Number(ui.scale.value);
    syncSliderLabels();
  });
  ui.follow.addEventListener("click", () => {
    state.follow = !state.follow;
    ui.follow.classList.toggle("active", state.follow);
  });
  ui.resetCam.addEventListener("click", () => {
    fitCamera(1.0);
  });
  ui.seedPanel.addEventListener("click", () => {
    const open = !ui.left.classList.contains("open");
    ui.left.classList.toggle("open", open);
    ui.right.classList.remove("open");
  });
  ui.archivePanel.addEventListener("click", () => {
    const open = !ui.right.classList.contains("open");
    ui.right.classList.toggle("open", open);
    ui.left.classList.remove("open");
  });

  for (const input of [ui.mass, ui.radius, ui.speed]) {
    input.addEventListener("input", () => {
      syncSliderLabels();
      const body = selectedBody();
      if (!body) return;
      if (input === ui.mass) body.mass = Number(ui.mass.value);
      if (input === ui.radius) body.radius = Number(ui.radius.value);
      if (input === ui.speed) {
        const current = Math.hypot(body.vx, body.vy) || 1;
        const scale = Number(ui.speed.value) / current;
        body.vx *= scale;
        body.vy *= scale;
      }
    });
  }

  listPresets().forEach((preset) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = preset.name;
    btn.title = preset.blurb;
    btn.addEventListener("click", () => startPreset(preset.id));
    ui.presets.appendChild(btn);
  });

  listChallenges().forEach((challenge) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = challenge.name;
    btn.addEventListener("click", () => startChallenge(challenge.id));
    ui.challenges.appendChild(btn);
  });

  document.querySelectorAll("[data-slot]").forEach((btn) => {
    btn.addEventListener("click", () => {
      saveToSlot(localStorage, Number(btn.dataset.slot), state.world, {
        camera: state.camera,
        challengeId: state.challenge ? state.challenge.id : null,
        presetId: state.presetId,
      });
      setStatus(`已保存到本地槽位 ${btn.dataset.slot}。`);
    });
  });
  document.querySelectorAll("[data-load]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const loaded = loadFromSlot(localStorage, Number(btn.dataset.load));
      if (!loaded) {
        setStatus(`槽位 ${btn.dataset.load} 还是空的。`);
        return;
      }
      let challenge = null;
      if (loaded.challengeId) {
        challenge = createChallengeWorld(loaded.challengeId).state;
        challenge.status = "playing";
      }
      loadWorld(loaded.world, {
        camera: loaded.camera,
        challenge,
        presetId: loaded.presetId,
      });
      setStatus(`已读取槽位 ${btn.dataset.load}。`);
    });
  });

  ui.exportBtn.addEventListener("click", () => {
    const blob = new Blob([toJSON(state.world, { camera: state.camera, challengeId: state.challenge?.id, presetId: state.presetId })], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "orbit-nursery-save.json";
    a.click();
    URL.revokeObjectURL(url);
    setStatus("已导出 JSON 存档。");
  });

  ui.importFile.addEventListener("change", async () => {
    const file = ui.importFile.files && ui.importFile.files[0];
    if (!file) return;
    try {
      const loaded = fromJSON(await file.text());
      loadWorld(loaded.world, { camera: loaded.camera, presetId: loaded.presetId });
      setStatus("已从 JSON 导入苗圃。");
    } catch (err) {
      setStatus(`导入失败：${err.message}`);
    }
    ui.importFile.value = "";
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.code === "Space") {
      ev.preventDefault();
      ui.play.click();
    } else if (ev.key === ".") {
      ui.step.click();
    } else if (ev.key === "f" || ev.key === "F") {
      ui.follow.click();
    } else if (ev.key === "Delete" || ev.key === "Backspace") {
      ui.del.click();
    } else if (ev.key === "Escape") {
      state.tool = "select";
      ui.tool.textContent = "选择天体";
      state.aim = null;
    } else if (ev.key === "+" || ev.key === "=") {
      ui.scale.value = Math.min(6, Number(ui.scale.value) + 0.2);
      ui.scale.dispatchEvent(new Event("input"));
    } else if (ev.key === "-" || ev.key === "_") {
      ui.scale.value = Math.max(0.1, Number(ui.scale.value) - 0.2);
      ui.scale.dispatchEvent(new Event("input"));
    }
  });
}

function boot() {
  resetIds(1);
  resize();
  bindUi();
  applyTypeDefaults("planet");
  syncSliderLabels();
  startPreset("mini-solar");
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("resize", resize);
  requestAnimationFrame(frame);
}

boot();

// Keep a tiny handle for automated browser checks.
window.__orbitNursery = {
  state,
  startPreset,
  startChallenge,
  stepSim,
  worldToScreen: (x, y) => worldToScreen(state.camera, state.width, state.height, x, y),
};
