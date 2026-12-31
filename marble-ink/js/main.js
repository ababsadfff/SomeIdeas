import { MarbleEngine, TRAY_SIZE } from "./engine.js";
import { EXAMPLES } from "./examples.js";
import { PALETTES, paletteById } from "./palettes.js";
import {
  downloadText,
  downloadUrl,
  drawTrayScene,
  exportPng,
  exportSvg,
  fitView,
  screenToTray,
} from "./render.js";
import { loadLocal, saveLocal } from "./storage.js";
import { TRANSFER_KINDS, drawTransferPreview, exportTransferPng } from "./transfer.js";

const engine = new MarbleEngine();
const tray = document.getElementById("tray");
const ctx = tray.getContext("2d");
const hint = document.getElementById("hint");
const toastEl = document.getElementById("toast");

const state = {
  tool: "drop",
  color: PALETTES[0].colors[0],
  paletteId: PALETTES[0].id,
  radius: 64,
  stylusLambda: 16,
  spacing: 36,
  vortexAlpha: 80,
  vortexLambda: 48,
  view: { scale: 1, ox: 0, oy: 0 },
  pointers: new Map(),
  drawing: false,
  panning: false,
  pinch: null,
  dropPreview: null,
  stroke: [],
  combStart: null,
  vortexCenter: null,
  lastPan: null,
  transferKind: "bookmark",
  spacePan: false,
};

const HINTS = {
  drop: "滴墨：在水面单击或拖出墨晕",
  stylus: "细针：按住拖曳，拉出流动墨线",
  comb: "平行梳：沿一个方向拖过水面",
  vortex: "漩涡：按下定心，拖动搅动水纹",
  pan: "平移：拖动画盘，滚轮缩放",
};

function $(id) {
  return document.getElementById(id);
}

function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toastEl._t);
  toastEl._t = setTimeout(() => toastEl.classList.remove("show"), 1800);
}

function persist() {
  try {
    saveLocal(engine);
  } catch {
    /* ignore quota */
  }
}

function resizeCanvas() {
  const wrap = tray.parentElement;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = wrap.clientWidth;
  const h = wrap.clientHeight;
  tray.width = Math.round(w * dpr);
  tray.height = Math.round(h * dpr);
  tray.style.width = `${w}px`;
  tray.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!state.viewFitted) {
    state.view = fitView(w, h);
    state.viewFitted = true;
  }
  paint();
}

function paint() {
  const extras = {};
  if (state.dropPreview) extras.previewDrop = state.dropPreview;
  if (state.tool === "comb" && state.combStart) {
    extras.combGuide = {
      ox: state.combStart.x,
      oy: state.combStart.y,
      dx: state.combStart.dx || 1,
      dy: state.combStart.dy || 0,
      spacing: state.spacing,
    };
  }
  if (state.vortexCenter) extras.vortexGuide = state.vortexCenter;
  drawTrayScene(ctx, engine, state.view, tray.clientWidth, tray.clientHeight, extras);
  $("btnUndo").disabled = !engine.canUndo();
  $("btnRedo").disabled = !engine.canRedo();
}

function setTool(tool) {
  state.tool = tool;
  document.querySelectorAll("[data-tool]").forEach((el) => {
    el.classList.toggle("active", el.dataset.tool === tool);
  });
  hint.textContent = HINTS[tool] || "";
}

function setColor(color) {
  state.color = color;
  $("colorPicker").value = color;
  document.querySelectorAll(".swatch").forEach((el) => {
    el.classList.toggle("active", el.dataset.color.toLowerCase() === color.toLowerCase());
  });
}

function renderPalettes() {
  const tabs = $("paletteTabs");
  tabs.innerHTML = "";
  for (const p of PALETTES) {
    const btn = document.createElement("button");
    btn.className = "chip" + (p.id === state.paletteId ? " active" : "");
    btn.type = "button";
    btn.textContent = p.name;
    btn.addEventListener("click", () => {
      state.paletteId = p.id;
      engine.paletteId = p.id;
      engine.setBath(p.bath);
      $("bathPicker").value = p.bath;
      setColor(p.colors[0]);
      renderPalettes();
      persist();
      paint();
    });
    tabs.appendChild(btn);
  }
  const sw = $("swatches");
  sw.innerHTML = "";
  for (const color of paletteById(state.paletteId).colors) {
    const b = document.createElement("button");
    b.className = "swatch" + (color.toLowerCase() === state.color.toLowerCase() ? " active" : "");
    b.type = "button";
    b.dataset.color = color;
    b.style.background = color;
    b.title = color;
    b.addEventListener("click", () => setColor(color));
    sw.appendChild(b);
  }
}

function renderExamples() {
  const box = $("exampleList");
  box.innerHTML = "";
  for (const ex of EXAMPLES) {
    const btn = document.createElement("button");
    btn.className = "example-btn";
    btn.type = "button";
    btn.textContent = ex.name;
    btn.addEventListener("click", () => {
      engine.loadExample(ex);
      state.paletteId = ex.paletteId;
      state.color = paletteById(ex.paletteId).colors[0];
      $("bathPicker").value = engine.bath;
      $("colorPicker").value = state.color;
      renderPalettes();
      persist();
      paint();
      toast(`已铺开范例「${ex.name}」`);
    });
    box.appendChild(btn);
  }
}

function canvasPoint(ev) {
  const rect = tray.getBoundingClientRect();
  return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
}

function trayPoint(ev) {
  const p = canvasPoint(ev);
  return screenToTray(p.x, p.y, state.view);
}

function clampTray(p) {
  return {
    x: Math.max(-80, Math.min(TRAY_SIZE + 80, p.x)),
    y: Math.max(-80, Math.min(TRAY_SIZE + 80, p.y)),
  };
}

function onPointerDown(ev) {
  tray.setPointerCapture(ev.pointerId);
  state.pointers.set(ev.pointerId, canvasPoint(ev));
  if (state.pointers.size === 2) {
    beginPinch();
    return;
  }
  const panMode = state.tool === "pan" || state.spacePan || ev.button === 1 || ev.button === 2;
  if (panMode) {
    state.panning = true;
    state.lastPan = canvasPoint(ev);
    return;
  }
  const p = clampTray(trayPoint(ev));
  state.drawing = true;
  if (state.tool === "drop") {
    state.dropPreview = { x: p.x, y: p.y, r: state.radius, color: state.color, ox: p.x, oy: p.y };
  } else if (state.tool === "stylus") {
    engine.beginLive();
    state.stroke = [[p.x, p.y]];
  } else if (state.tool === "comb") {
    engine.beginLive();
    state.combStart = { x: p.x, y: p.y, lx: p.x, ly: p.y, dx: 1, dy: 0, path: [[p.x, p.y]] };
  } else if (state.tool === "vortex") {
    engine.beginLive();
    state.vortexCenter = { x: p.x, y: p.y, lastAngle: null, accum: 0 };
  }
  paint();
}

function onPointerMove(ev) {
  if (state.pointers.has(ev.pointerId)) state.pointers.set(ev.pointerId, canvasPoint(ev));
  if (state.pinch && state.pointers.size >= 2) {
    updatePinch();
    return;
  }
  if (state.panning && state.lastPan) {
    const now = canvasPoint(ev);
    state.view.ox += now.x - state.lastPan.x;
    state.view.oy += now.y - state.lastPan.y;
    state.lastPan = now;
    paint();
    return;
  }
  if (!state.drawing) return;
  const p = clampTray(trayPoint(ev));
  if (state.tool === "drop" && state.dropPreview) {
    const r = Math.max(8, Math.hypot(p.x - state.dropPreview.ox, p.y - state.dropPreview.oy));
    state.dropPreview.r = Math.min(160, r < 10 ? state.radius : r);
    paint();
  } else if (state.tool === "stylus") {
    const last = state.stroke[state.stroke.length - 1];
    if (Math.hypot(p.x - last[0], p.y - last[1]) < 2.2) return;
    state.stroke.push([p.x, p.y]);
    engine.applyLive({
      type: "stylus",
      lambda: state.stylusLambda,
      points: [last, [p.x, p.y]],
    });
    paint();
  } else if (state.tool === "comb" && state.combStart) {
    const dx = p.x - state.combStart.lx;
    const dy = p.y - state.combStart.ly;
    const dist = Math.hypot(dx, dy);
    if (dist < 1.5) return;
    state.combStart.dx = dx;
    state.combStart.dy = dy;
    engine.applyLive({
      type: "comb",
      ox: state.combStart.x,
      oy: state.combStart.y,
      dx,
      dy,
      spacing: state.spacing,
      alpha: dist,
      lambda: 14,
    });
    state.combStart.lx = p.x;
    state.combStart.ly = p.y;
    state.combStart.path.push([p.x, p.y]);
    paint();
  } else if (state.tool === "vortex" && state.vortexCenter) {
    const c = state.vortexCenter;
    const ang = Math.atan2(p.y - c.y, p.x - c.x);
    if (c.lastAngle == null) {
      c.lastAngle = ang;
      return;
    }
    let delta = ang - c.lastAngle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    c.lastAngle = ang;
    const strength = (delta * state.vortexAlpha) / 1.2;
    if (Math.abs(strength) < 0.4) return;
    c.accum += strength;
    engine.applyLive({
      type: "vortex",
      x: c.x,
      y: c.y,
      alpha: strength,
      lambda: state.vortexLambda,
    });
    paint();
  }
}

function onPointerUp(ev) {
  state.pointers.delete(ev.pointerId);
  if (state.pinch && state.pointers.size < 2) state.pinch = null;
  if (state.panning) {
    state.panning = false;
    state.lastPan = null;
    return;
  }
  if (!state.drawing) return;
  state.drawing = false;
  if (state.tool === "drop" && state.dropPreview) {
    engine.commit({
      type: "drop",
      x: state.dropPreview.x,
      y: state.dropPreview.y,
      r: state.dropPreview.r,
      color: state.color,
    });
    state.dropPreview = null;
  } else if (state.tool === "stylus") {
    if (state.stroke.length >= 2) {
      engine.endLive({ type: "stylus", points: state.stroke, lambda: state.stylusLambda });
    } else {
      engine.cancelLive();
    }
    state.stroke = [];
  } else if (state.tool === "comb" && state.combStart) {
    const dx = state.combStart.lx - state.combStart.x;
    const dy = state.combStart.ly - state.combStart.y;
    const alpha = Math.hypot(dx, dy);
    if (alpha >= 4 && state.combStart.path.length >= 2) {
      engine.endLive({
        type: "comb",
        path: state.combStart.path,
        spacing: state.spacing,
        lambda: 14,
      });
    } else {
      engine.cancelLive();
    }
    state.combStart = null;
  } else if (state.tool === "vortex" && state.vortexCenter) {
    const c = state.vortexCenter;
    if (Math.abs(c.accum) >= 4) {
      engine.endLive({
        type: "vortex",
        x: c.x,
        y: c.y,
        alpha: c.accum,
        lambda: state.vortexLambda,
      });
    } else {
      engine.cancelLive();
    }
    state.vortexCenter = null;
  }
  persist();
  paint();
}

function beginPinch() {
  engine.cancelLive();
  state.drawing = false;
  state.dropPreview = null;
  state.stroke = [];
  state.combStart = null;
  state.vortexCenter = null;
  const pts = [...state.pointers.values()];
  state.pinch = {
    dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
    cx: (pts[0].x + pts[1].x) / 2,
    cy: (pts[0].y + pts[1].y) / 2,
    view: { ...state.view },
  };
}

function updatePinch() {
  const pts = [...state.pointers.values()];
  if (pts.length < 2 || !state.pinch) return;
  const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  const cx = (pts[0].x + pts[1].x) / 2;
  const cy = (pts[0].y + pts[1].y) / 2;
  const factor = dist / Math.max(state.pinch.dist, 1);
  const nextScale = Math.max(0.25, Math.min(8, state.pinch.view.scale * factor));
  const trayX = (state.pinch.cx - state.pinch.view.ox) / state.pinch.view.scale;
  const trayY = (state.pinch.cy - state.pinch.view.oy) / state.pinch.view.scale;
  state.view.scale = nextScale;
  state.view.ox = cx - trayX * nextScale;
  state.view.oy = cy - trayY * nextScale;
  paint();
}

function onWheel(ev) {
  ev.preventDefault();
  const p = canvasPoint(ev);
  const old = state.view.scale;
  const next = Math.max(0.25, Math.min(8, old * (ev.deltaY < 0 ? 1.08 : 0.92)));
  const tx = (p.x - state.view.ox) / old;
  const ty = (p.y - state.view.oy) / old;
  state.view.scale = next;
  state.view.ox = p.x - tx * next;
  state.view.oy = p.y - ty * next;
  paint();
}

function bindSlider(id, key, labelId) {
  const el = $(id);
  el.addEventListener("input", () => {
    state[key] = Number(el.value);
    $(labelId).textContent = el.value;
  });
}

function downloadJson() {
  downloadText("marble-ink.json", JSON.stringify(engine.toJSON(), null, 2), "application/json");
}

function openTransfer() {
  $("transferModal").classList.add("open");
  renderTransferTabs();
  requestAnimationFrame(() => drawTransferPreview($("transferCanvas"), engine, state.transferKind));
}

function renderTransferTabs() {
  const box = $("transferTabs");
  box.innerHTML = "";
  for (const kind of TRANSFER_KINDS) {
    const btn = document.createElement("button");
    btn.className = "chip" + (kind.id === state.transferKind ? " active" : "");
    btn.type = "button";
    btn.textContent = kind.name;
    btn.addEventListener("click", () => {
      state.transferKind = kind.id;
      renderTransferTabs();
      drawTransferPreview($("transferCanvas"), engine, state.transferKind);
    });
    box.appendChild(btn);
  }
}

function spawnPetals() {
  const host = $("petals");
  for (let i = 0; i < 10; i += 1) {
    const p = document.createElement("span");
    p.className = "petal";
    p.style.left = `${8 + i * 9}%`;
    p.style.animationDelay = `${-i * 1.3}s`;
    p.style.animationDuration = `${12 + (i % 5)}s`;
    host.appendChild(p);
  }
}

function restoreIfAny() {
  try {
    const doc = loadLocal();
    if (doc && doc.operations.length) {
      engine.bath = doc.bath;
      engine.paletteId = doc.paletteId;
      engine.operations = doc.operations;
      engine.rebuild();
      state.paletteId = doc.paletteId;
      $("bathPicker").value = engine.bath;
    }
  } catch {
    /* ignore corrupt storage */
  }
}

function bind() {
  document.querySelectorAll("[data-tool]").forEach((el) => {
    el.addEventListener("click", () => setTool(el.dataset.tool));
  });
  bindSlider("radius", "radius", "radiusVal");
  bindSlider("stylusLambda", "stylusLambda", "stylusVal");
  bindSlider("spacing", "spacing", "spacingVal");
  bindSlider("vortexAlpha", "vortexAlpha", "vortexVal");
  bindSlider("vortexLambda", "vortexLambda", "vortexLamVal");

  $("colorPicker").addEventListener("input", (e) => setColor(e.target.value));
  $("bathPicker").addEventListener("input", (e) => {
    engine.setBath(e.target.value);
    persist();
    paint();
  });

  $("btnUndo").addEventListener("click", () => {
    engine.undo();
    persist();
    paint();
  });
  $("btnRedo").addEventListener("click", () => {
    engine.redo();
    persist();
    paint();
  });
  $("btnClear").addEventListener("click", () => {
    engine.clear();
    persist();
    paint();
    toast("水面已清空");
  });
  $("btnFit").addEventListener("click", () => {
    state.view = fitView(tray.clientWidth, tray.clientHeight);
    paint();
  });
  $("btnSave").addEventListener("click", () => {
    persist();
    toast("已保存到本地");
  });
  $("btnExportJson").addEventListener("click", downloadJson);
  $("fileImport").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      engine.loadDocument(text);
      state.paletteId = engine.paletteId;
      $("bathPicker").value = engine.bath;
      renderPalettes();
      persist();
      paint();
      toast("JSON 已导入");
    } catch (err) {
      toast(err.message || "导入失败");
    }
  });
  $("btnPng").addEventListener("click", () => {
    downloadUrl("marble-ink.png", exportPng(engine, 2400));
    toast("已导出 PNG");
  });
  $("btnSvg").addEventListener("click", () => {
    downloadText("marble-ink.svg", exportSvg(engine), "image/svg+xml");
    toast("已导出 SVG");
  });
  $("btnTransfer").addEventListener("click", openTransfer);
  $("btnTransferSide").addEventListener("click", openTransfer);
  $("btnCloseTransfer").addEventListener("click", () => $("transferModal").classList.remove("open"));
  $("btnExportTransfer").addEventListener("click", () => {
    downloadUrl(`marble-ink-${state.transferKind}.png`, exportTransferPng(engine, state.transferKind));
    toast("已导出拓印图");
  });

  tray.addEventListener("pointerdown", onPointerDown);
  tray.addEventListener("pointermove", onPointerMove);
  tray.addEventListener("pointerup", onPointerUp);
  tray.addEventListener("pointercancel", onPointerUp);
  tray.addEventListener("wheel", onWheel, { passive: false });
  tray.addEventListener("contextmenu", (e) => e.preventDefault());

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") state.spacePan = true;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) engine.redo();
      else engine.undo();
      persist();
      paint();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
      e.preventDefault();
      engine.redo();
      persist();
      paint();
    }
  });
  window.addEventListener("keyup", (e) => {
    if (e.code === "Space") state.spacePan = false;
  });
  window.addEventListener("resize", () => {
    state.viewFitted = false;
    resizeCanvas();
    if ($("transferModal").classList.contains("open")) {
      drawTransferPreview($("transferCanvas"), engine, state.transferKind);
    }
  });
}

function boot() {
  spawnPetals();
  restoreIfAny();
  $("bathPicker").value = engine.bath;
  renderPalettes();
  renderExamples();
  bind();
  setTool("drop");
  setColor(state.color);
  resizeCanvas();
}

boot();
