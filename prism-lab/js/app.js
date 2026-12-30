import { traceScene } from "./optics.js";
import {
  LEVELS,
  WORLD,
  getLevel,
  cloneLevelObjects,
  SANDBOX_PRESET,
} from "./levels.js";
import { drawScene, hitTest, rotateHandle } from "./render.js";

const PROGRESS_KEY = "prism-lab-progress-v1";
const canvas = document.getElementById("bench");
const ctx = canvas.getContext("2d");

const ui = {
  modeLevels: document.getElementById("btn-mode-levels"),
  modeSandbox: document.getElementById("btn-mode-sandbox"),
  panelLevels: document.getElementById("panel-levels"),
  panelSandbox: document.getElementById("panel-sandbox"),
  levelList: document.getElementById("level-list"),
  title: document.getElementById("stage-title"),
  topic: document.getElementById("stage-topic"),
  status: document.getElementById("stage-status"),
  hint: document.getElementById("hint-text"),
  hintBtn: document.getElementById("btn-hint"),
  inspector: document.getElementById("inspector"),
  readout: document.getElementById("angle-readout"),
  angles: document.getElementById("toggle-angles"),
  normals: document.getElementById("toggle-normals"),
  help: document.getElementById("btn-help"),
  dialog: document.getElementById("help-dialog"),
  win: document.getElementById("win-banner"),
  winTitle: document.getElementById("win-title"),
  winText: document.getElementById("win-text"),
  next: document.getElementById("btn-next-level"),
  toolbox: document.getElementById("toolbox"),
  resetSandbox: document.getElementById("btn-reset-sandbox"),
  clearSandbox: document.getElementById("btn-clear-sandbox"),
};

const state = {
  mode: "levels",
  levelId: 1,
  objects: [],
  selectedId: null,
  showAngles: true,
  showNormals: true,
  hintOpen: false,
  progress: loadProgress(),
  trace: { segments: [], interactions: [], targets: [], solved: false },
  drag: null,
  nextSerial: 20,
  wonLevels: new Set(),
};

function loadProgress() {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return { completed: [], lastLevel: 1 };
    const data = JSON.parse(raw);
    return {
      completed: Array.isArray(data.completed) ? data.completed : [],
      lastLevel: data.lastLevel || 1,
    };
  } catch {
    return { completed: [], lastLevel: 1 };
  }
}

function saveProgress() {
  localStorage.setItem(
    PROGRESS_KEY,
    JSON.stringify({
      completed: state.progress.completed,
      lastLevel: state.levelId,
    })
  );
}

function resizeCanvas() {
  const frame = canvas.parentElement;
  const rect = frame.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = Math.max(320, rect.width);
  const cssH = Math.max(240, rect.height);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
}

function viewTransform() {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / WORLD.width, rect.height / WORLD.height);
  const ox = (rect.width - WORLD.width * scale) / 2;
  const oy = (rect.height - WORLD.height * scale) / 2;
  return { rect, scale, ox, oy };
}

function worldFromEvent(ev) {
  const { rect, scale, ox, oy } = viewTransform();
  const x = (ev.clientX - rect.left - ox) / scale;
  const y = (ev.clientY - rect.top - oy) / scale;
  return { x, y };
}

function recompute() {
  state.trace = traceScene(
    {
      objects: state.objects,
      bounds: { minX: -40, minY: -40, maxX: WORLD.width + 40, maxY: WORLD.height + 40 },
    },
    { spectrum: true }
  );
  updateStatus();
  updateReadout();
  maybeWin();
}

function updateStatus() {
  if (state.mode === "sandbox") {
    ui.status.textContent = "自由沙盒 · 可随意布置光路";
    ui.status.classList.remove("is-solved");
    return;
  }
  if (state.trace.solved) {
    ui.status.textContent = "本关已接通";
    ui.status.classList.add("is-solved");
  } else {
    const done = state.trace.targets.filter((t) => t.satisfied).length;
    ui.status.textContent = `接收器 ${done} / ${state.trace.targets.length}`;
    ui.status.classList.remove("is-solved");
  }
}

function updateReadout() {
  const ranked = [...state.trace.interactions].reverse();
  const last =
    ranked.find((it) => it.tir) ||
    ranked.find((it) => it.type === "reflect") ||
    ranked.find((it) => it.type === "refract" && it.incidenceDeg > 0.5) ||
    ranked.find((it) => it.incidenceDeg != null && it.type !== "target");
  if (!last) {
    ui.readout.innerHTML = "<h3>最近一次界面</h3><p class=\"muted\">尚未发生反射或折射。</p>";
    return;
  }
  const rows = [`入射角 ${last.incidenceDeg.toFixed(2)}°`];
  if (last.reflectionDeg != null) rows.push(`反射角 ${last.reflectionDeg.toFixed(2)}°`);
  if (last.refractionDeg != null) rows.push(`折射角 ${last.refractionDeg.toFixed(2)}°`);
  if (last.tir) rows.push("状态：全反射");
  if (last.n1 != null) rows.push(`n₁ = ${last.n1.toFixed(3)}，n₂ = ${last.n2.toFixed(3)}`);
  ui.readout.innerHTML = `<h3>最近一次界面</h3><p>${rows.join("<br>")}</p>`;
}

function maybeWin() {
  if (state.mode !== "levels" || !state.trace.solved) {
    if (!state.trace.solved) ui.win.hidden = true;
    return;
  }
  if (!state.progress.completed.includes(state.levelId)) {
    state.progress.completed.push(state.levelId);
    saveProgress();
    renderLevelList();
  }
  const level = getLevel(state.levelId);
  ui.win.hidden = false;
  ui.winTitle.textContent = `第 ${level.id} 关完成`;
  ui.winText.textContent = level.teach;
  ui.next.textContent = state.levelId < LEVELS.length ? "下一关" : "回到第一关";
}

function renderLevelList() {
  ui.levelList.innerHTML = "";
  for (const level of LEVELS) {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.level = String(level.id);
    if (level.id === state.levelId && state.mode === "levels") btn.classList.add("is-active");
    if (state.progress.completed.includes(level.id)) btn.classList.add("is-done");
    btn.innerHTML = `<span class="lv-id">第 ${level.id} 关 · ${level.topic}</span><span class="lv-title">${level.title}</span>`;
    btn.addEventListener("click", () => loadLevel(level.id));
    li.appendChild(btn);
    ui.levelList.appendChild(li);
  }
}

function loadLevel(id) {
  const level = getLevel(id);
  state.mode = "levels";
  state.levelId = level.id;
  state.objects = cloneLevelObjects(level);
  state.selectedId = level.objects.find((o) => !o.locked)?.id || null;
  state.hintOpen = false;
  ui.modeLevels.classList.add("is-active");
  ui.modeSandbox.classList.remove("is-active");
  ui.panelLevels.hidden = false;
  ui.panelSandbox.hidden = true;
  ui.title.textContent = level.title;
  ui.topic.textContent = level.topic;
  ui.hint.textContent = "需要时再查看提示，先自己试试光路。";
  ui.win.hidden = true;
  saveProgress();
  renderLevelList();
  renderInspector();
  recompute();
}

function loadSandbox() {
  state.mode = "sandbox";
  state.objects = SANDBOX_PRESET.map((o) => ({ ...o }));
  state.selectedId = "p1";
  ui.modeLevels.classList.remove("is-active");
  ui.modeSandbox.classList.add("is-active");
  ui.panelLevels.hidden = true;
  ui.panelSandbox.hidden = false;
  ui.title.textContent = "自由沙盒";
  ui.topic.textContent = "任意光路";
  ui.hint.textContent = "从左侧器材匣添加元件。选中玻璃或棱镜后，可在右侧调节折射率 n。";
  ui.win.hidden = true;
  ui.status.textContent = "自由沙盒 · 可随意布置光路";
  renderInspector();
  recompute();
}

function selected() {
  return state.objects.find((o) => o.id === state.selectedId) || null;
}

function renderInspector() {
  const obj = selected();
  if (!obj) {
    ui.inspector.innerHTML = "<p class=\"muted\">点选台面上的器材以查看参数。</p>";
    return;
  }
  const names = {
    source: "光源",
    mirror: "平面镜",
    glass: "玻璃砖",
    prism: "三棱镜",
    lens: obj.lensKind === "concave" ? "凹透镜" : "凸透镜",
    filter: "滤色片",
    blocker: "挡板",
    target: "接收器",
  };
  const locked = obj.locked ? "（本关锁定）" : "";
  let html = `<h3>${names[obj.type] || obj.type}${locked}</h3>`;
  html += `<label>旋转 <span class="value">${(((obj.rotation || 0) * 180) / Math.PI).toFixed(1)}°</span>
    <input id="ins-rot" type="range" min="-180" max="180" step="0.5" value="${(((obj.rotation || 0) * 180) / Math.PI).toFixed(1)}" ${obj.locked ? "disabled" : ""}></label>`;

  if (obj.type === "glass" || obj.type === "prism" || obj.type === "lens") {
    html += `<label>折射率 n <span class="value">${(obj.n ?? 1.52).toFixed(3)}</span>
      <input id="ins-n" type="range" min="1.05" max="2.40" step="0.01" value="${obj.n ?? 1.52}" ${obj.locked && state.mode === "levels" && obj.type === "lens" ? "" : ""}></label>`;
  }
  if (obj.type === "source") {
    html += `<label>光源颜色
      <select id="ins-color">
        <option value="white">白光</option>
        <option value="red">红光</option>
        <option value="green">绿光</option>
        <option value="blue">蓝光</option>
      </select></label>`;
  }
  if (obj.type === "filter") {
    html += `<label>滤色
      <select id="ins-filter">
        <option value="red">红</option>
        <option value="green">绿</option>
        <option value="blue">蓝</option>
        <option value="yellow">黄</option>
        <option value="cyan">青</option>
        <option value="magenta">品红</option>
      </select></label>`;
  }
  if (obj.type === "target") {
    html += `<label>接收颜色
      <select id="ins-require">
        <option value="any">任意可见光</option>
        <option value="red">红</option>
        <option value="green">绿</option>
        <option value="blue">蓝</option>
      </select></label>`;
  }
  if (state.mode === "sandbox") {
    html += `<button type="button" id="ins-delete">删除该器材</button>`;
  }
  ui.inspector.innerHTML = html;

  const rot = document.getElementById("ins-rot");
  if (rot) {
    rot.addEventListener("input", () => {
      if (obj.locked) return;
      obj.rotation = (Number(rot.value) * Math.PI) / 180;
      const label = rot.parentElement.querySelector(".value");
      if (label) label.textContent = `${Number(rot.value).toFixed(1)}°`;
      recompute();
    });
  }
  const n = document.getElementById("ins-n");
  if (n) {
    n.disabled = false;
    if (state.mode === "levels" && obj.locked && obj.type !== "glass" && obj.type !== "prism" && obj.type !== "lens") {
      n.disabled = true;
    }
    n.addEventListener("input", () => {
      obj.n = Number(n.value);
      const label = n.parentElement.querySelector(".value");
      if (label) label.textContent = obj.n.toFixed(3);
      recompute();
    });
  }
  const color = document.getElementById("ins-color");
  if (color) {
    color.value = obj.color || "white";
    color.disabled = Boolean(obj.locked) && state.mode === "levels";
    color.addEventListener("change", () => {
      obj.color = color.value;
      recompute();
    });
  }
  const filter = document.getElementById("ins-filter");
  if (filter) {
    filter.value = obj.filterColor || "red";
    filter.disabled = Boolean(obj.locked);
    filter.addEventListener("change", () => {
      obj.filterColor = filter.value;
      recompute();
    });
  }
  const require = document.getElementById("ins-require");
  if (require) {
    require.value = obj.require || "any";
    require.disabled = Boolean(obj.locked) && state.mode === "levels";
    require.addEventListener("change", () => {
      obj.require = require.value;
      recompute();
    });
  }
  const del = document.getElementById("ins-delete");
  if (del) {
    del.addEventListener("click", () => {
      state.objects = state.objects.filter((o) => o.id !== obj.id);
      state.selectedId = null;
      renderInspector();
      recompute();
    });
  }
}

function addObject(kind) {
  const id = `u${state.nextSerial++}`;
  const base = { id, x: 500, y: 340, rotation: 0 };
  const map = {
    source: { ...base, type: "source", color: "white", rotation: 0 },
    mirror: { ...base, type: "mirror", length: 120, rotation: Math.PI / 4 },
    glass: { ...base, type: "glass", w: 90, h: 160, n: 1.52, cauchyB: 0.014 },
    prism: { ...base, type: "prism", prismKind: "equilateral", size: 140, n: 1.55, cauchyB: 0.024, rotation: 0.2 },
    convex: { ...base, type: "lens", lensKind: "convex", length: 140, rotation: Math.PI / 2, n: 1.5, curvature: 96 },
    concave: { ...base, type: "lens", lensKind: "concave", length: 140, rotation: Math.PI / 2, n: 1.5, curvature: 96 },
    filter: { ...base, type: "filter", length: 90, rotation: Math.PI / 2, filterColor: "red" },
    blocker: { ...base, type: "blocker", length: 110, rotation: Math.PI / 2 },
    target: { ...base, type: "target", radius: 18, require: "any" },
  };
  state.objects.push(map[kind]);
  state.selectedId = id;
  renderInspector();
  recompute();
}

function onPointerDown(ev) {
  canvas.setPointerCapture(ev.pointerId);
  const p = worldFromEvent(ev);
  const obj = selected();
  if (obj && !obj.locked) {
    const h = rotateHandle(obj);
    if (Math.hypot(p.x - h.x, p.y - h.y) <= 16) {
      state.drag = { kind: "rotate", id: obj.id };
      canvas.classList.add("is-dragging");
      return;
    }
  }
  const hit = hitTest(state.objects, p.x, p.y);
  if (hit) {
    state.selectedId = hit.id;
    renderInspector();
    if (!hit.locked) {
      state.drag = { kind: "move", id: hit.id, dx: hit.x - p.x, dy: hit.y - p.y };
      canvas.classList.add("is-dragging");
    }
  } else {
    state.selectedId = null;
    renderInspector();
  }
}

function onPointerMove(ev) {
  if (!state.drag) return;
  const p = worldFromEvent(ev);
  const obj = state.objects.find((o) => o.id === state.drag.id);
  if (!obj || obj.locked) return;
  if (state.drag.kind === "move") {
    obj.x = Math.max(24, Math.min(WORLD.width - 24, p.x + state.drag.dx));
    obj.y = Math.max(24, Math.min(WORLD.height - 24, p.y + state.drag.dy));
  } else if (state.drag.kind === "rotate") {
    obj.rotation = Math.atan2(p.y - obj.y, p.x - obj.x) + Math.PI / 2;
  }
  renderInspector();
  recompute();
}

function onPointerUp() {
  state.drag = null;
  canvas.classList.remove("is-dragging");
}

function frame(now) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const { rect, scale, ox, oy } = viewTransform();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  drawScene(ctx, {
    objects: state.objects,
    trace: state.trace,
    selectedId: state.selectedId,
    showAngles: state.showAngles,
    showNormals: state.showNormals,
    time: now / 1000,
  });
  requestAnimationFrame(frame);
}

function bind() {
  ui.modeLevels.addEventListener("click", () => loadLevel(state.levelId || 1));
  ui.modeSandbox.addEventListener("click", loadSandbox);
  ui.hintBtn.addEventListener("click", () => {
    if (state.mode === "sandbox") {
      ui.hint.textContent = "拖动旋转手柄可改变朝向。打开角度读数后，界面旁会标出入射角、反射角与折射角。";
      return;
    }
    ui.hint.textContent = getLevel(state.levelId).hint;
  });
  ui.angles.addEventListener("change", () => {
    state.showAngles = ui.angles.checked;
  });
  ui.normals.addEventListener("change", () => {
    state.showNormals = ui.normals.checked;
  });
  ui.help.addEventListener("click", () => ui.dialog.showModal());
  ui.next.addEventListener("click", () => {
    const next = state.levelId < LEVELS.length ? state.levelId + 1 : 1;
    loadLevel(next);
  });
  ui.toolbox.addEventListener("click", (ev) => {
    const btn = ev.target.closest("button[data-add]");
    if (btn) addObject(btn.dataset.add);
  });
  ui.resetSandbox.addEventListener("click", loadSandbox);
  ui.clearSandbox.addEventListener("click", () => {
    state.objects = [];
    state.selectedId = null;
    renderInspector();
    recompute();
  });

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);

  window.addEventListener("keydown", (ev) => {
    const obj = selected();
    if (!obj || obj.locked) return;
    if (ev.key === "Delete" || ev.key === "Backspace") {
      if (state.mode === "sandbox") {
        state.objects = state.objects.filter((o) => o.id !== obj.id);
        state.selectedId = null;
        renderInspector();
        recompute();
      }
    }
    if (ev.key === "[") obj.rotation = (obj.rotation || 0) - 0.05;
    if (ev.key === "]") obj.rotation = (obj.rotation || 0) + 0.05;
    if (ev.key === "[" || ev.key === "]") {
      renderInspector();
      recompute();
    }
  });

  window.addEventListener("resize", resizeCanvas);
}

function boot() {
  bind();
  resizeCanvas();
  renderLevelList();
  const startId = state.progress.lastLevel || 1;
  loadLevel(startId);
  if (!localStorage.getItem("prism-lab-seen-help")) {
    ui.dialog.showModal();
    localStorage.setItem("prism-lab-seen-help", "1");
  }
  requestAnimationFrame(frame);
}

boot();
