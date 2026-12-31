import {
  closePolygon,
  isDegenerateShape,
  rdpSimplify,
} from "./geometry.js";
import { packFlowers, typeLabel } from "./packing.js";
import { PALETTES, resolvePalette } from "./palette.js";
import { presetShape, shapeLabel } from "./shapes.js";
import { drawFlower } from "./flowers.js";
import { createHistory } from "./history.js";
import { loadLocal, saveLocal } from "./storage.js";
import {
  createDefaultDocument,
  parseDocument,
  serializeDocument,
  validateDocument,
} from "./serialize.js";
import { downloadBlob, exportPngFile, exportSvgFile } from "./export.js";

const LOGICAL = 920;
const history = createHistory();

const state = {
  doc: createDefaultDocument(),
  elements: [],
  packingMessage: "",
  mode: "view",
  drawing: [],
  playing: true,
  bloomClock: 0,
  lastTs: 0,
  dirtyPack: true,
};

const els = {};

function $(id) {
  return document.getElementById(id);
}

function canvasBox() {
  return { x: 0, y: 0, width: LOGICAL, height: LOGICAL };
}

function currentPalette() {
  return resolvePalette(state.doc.paletteId, state.doc.customColors);
}

function snapshot() {
  return JSON.parse(JSON.stringify(state.doc));
}

function pushHistory() {
  history.push(snapshot());
  refreshHistoryButtons();
}

function applyDoc(doc, { record = false } = {}) {
  const checked = validateDocument(doc);
  if (!checked.ok) {
    setStatus(checked.error, true);
    return false;
  }
  if (record) pushHistory();
  state.doc = checked.data;
  if (state.doc.shape.outer.length < 3 && state.doc.shape.kind !== "freehand") {
    const preset = presetShape(state.doc.shape.kind, canvasBox(), 46);
    state.doc.shape.outer = preset.outer;
    state.doc.shape.holes = preset.holes;
  }
  state.dirtyPack = true;
  persist();
  syncControls();
  return true;
}

function persist() {
  saveLocal(state.doc);
}

function setStatus(text, isError = false) {
  els.status.textContent = text;
  els.status.classList.toggle("error", isError);
}

function refreshHistoryButtons() {
  els.undo.disabled = !history.canUndo();
  els.redo.disabled = !history.canRedo();
}

function syncControls() {
  const d = state.doc;
  els.seed.value = String(d.seed);
  els.density.value = String(d.density);
  els.minSize.value = String(d.minSize);
  els.maxSize.value = String(d.maxSize);
  els.speed.value = String(d.animSpeed);
  els.outline.checked = d.showOutline;
  els.densityVal.textContent = d.density.toFixed(2);
  els.minSizeVal.textContent = String(Math.round(d.minSize));
  els.maxSizeVal.textContent = String(Math.round(d.maxSize));
  els.speedVal.textContent = d.animSpeed.toFixed(1);
  els.petal.value = d.customColors.petal;
  els.center.value = d.customColors.center;
  els.leaf.value = d.customColors.leaf;
  els.bg.value = d.customColors.bg;
  els.outlineColor.value = d.customColors.outline;
  document.querySelectorAll("[data-shape]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.shape === d.shape.kind);
  });
  document.querySelectorAll("[data-palette]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.palette === d.paletteId);
  });
  els.customPanel.hidden = d.paletteId !== "custom";
  els.play.textContent = state.playing ? "暂停" : "播放";
  els.modeHint.textContent =
    state.mode === "draw"
      ? "手绘外形：按住拖动，松开后闭合"
      : state.mode === "hole"
        ? "绘制孔洞：在外形内画出封闭区域"
        : `${shapeLabel(d.shape.kind)} · 孔洞 ${d.shape.holes.length} 个`;
  refreshHistoryButtons();
}

function regenerate() {
  if (state.doc.shape.kind !== "freehand" && state.doc.shape.outer.length < 3) {
    const preset = presetShape(state.doc.shape.kind, canvasBox(), 46);
    state.doc.shape.outer = preset.outer;
    state.doc.shape.holes = preset.holes;
  }
  const result = packFlowers(state.doc.shape, {
    seed: state.doc.seed,
    density: state.doc.density,
    minSize: state.doc.minSize,
    maxSize: state.doc.maxSize,
    padding: state.doc.padding,
  });
  state.elements = result.elements;
  state.packingMessage = result.message;
  state.dirtyPack = false;
  state.bloomClock = 0;
  state.playing = true;
  const counts = {};
  for (const el of state.elements) counts[el.type] = (counts[el.type] ?? 0) + 1;
  const summary = Object.entries(counts)
    .map(([k, v]) => `${typeLabel(k)} ${v}`)
    .join(" · ");
  els.stats.textContent = result.degenerate
    ? result.message
    : `共 ${state.elements.length} 枚花材${summary ? ` · ${summary}` : ""}`;
  if (result.message) setStatus(result.message, result.degenerate);
}

function bloomWindow() {
  const n = Math.max(1, state.elements.length);
  const total = Math.max(2.2, Math.min(4.4, 1.6 + n * 0.012));
  return { total, stagger: total * 0.7, grow: Math.max(0.28, total * 0.3) };
}

function bloomOf(el, clock) {
  const n = Math.max(1, state.elements.length - 1);
  const { stagger, grow } = bloomWindow();
  const start = (el.order / n) * stagger;
  return Math.max(0, Math.min(1, (clock - start) / grow));
}

function drawScene(ctx, { bloomClock = 99, exportMode = false } = {}) {
  const palette = currentPalette();
  const { outer, holes } = state.doc.shape;
  ctx.clearRect(0, 0, LOGICAL, LOGICAL);
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, LOGICAL, LOGICAL);

  paintPaper(ctx, palette);

  if (outer.length >= 3) {
    ctx.save();
    pathPolygon(ctx, outer);
    ctx.fillStyle = palette.paper;
    ctx.fill();
    ctx.clip();
    for (const hole of holes) {
      pathPolygon(ctx, hole);
      ctx.fillStyle = palette.bg;
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(outer[0].x, outer[0].y);
    for (let i = 1; i < outer.length; i += 1) ctx.lineTo(outer[i].x, outer[i].y);
    ctx.closePath();
    for (const hole of holes) {
      if (hole.length < 3) continue;
      ctx.moveTo(hole[0].x, hole[0].y);
      for (let i = 1; i < hole.length; i += 1) ctx.lineTo(hole[i].x, hole[i].y);
      ctx.closePath();
    }
    ctx.clip("evenodd");
    for (const el of state.elements) {
      const bloom = exportMode ? 1 : bloomOf(el, bloomClock);
      drawFlower(ctx, el, palette, bloom);
    }
    ctx.restore();

    if (state.doc.showOutline) {
      ctx.save();
      pathPolygon(ctx, outer);
      ctx.strokeStyle = palette.outline;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.setLineDash([6, 5]);
      for (const hole of holes) {
        pathPolygon(ctx, hole);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  if (!exportMode && state.drawing.length > 1) {
    ctx.save();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(state.drawing[0].x, state.drawing[0].y);
    for (let i = 1; i < state.drawing.length; i += 1) {
      ctx.lineTo(state.drawing[i].x, state.drawing[i].y);
    }
    ctx.stroke();
    ctx.restore();
  }
}

function pathPolygon(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
}

function paintPaper(ctx, palette) {
  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.strokeStyle = palette.outline;
  for (let i = 0; i < 18; i += 1) {
    ctx.beginPath();
    ctx.moveTo(0, 40 + i * 50);
    ctx.bezierCurveTo(220, 20 + i * 50, 640, 70 + i * 48, LOGICAL, 36 + i * 50);
    ctx.stroke();
  }
  ctx.restore();
}

function resizeCanvas() {
  const canvas = els.canvas;
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  canvas.width = Math.round(LOGICAL * dpr);
  canvas.height = Math.round(LOGICAL * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function pointerPos(ev) {
  const rect = els.canvas.getBoundingClientRect();
  return {
    x: ((ev.clientX - rect.left) / rect.width) * LOGICAL,
    y: ((ev.clientY - rect.top) / rect.height) * LOGICAL,
  };
}

function finishStroke() {
  if (state.drawing.length < 8) {
    state.drawing = [];
    setStatus("笔画太短，请重新绘制", true);
    return;
  }
  const simplified = closePolygon(rdpSimplify(state.drawing, 2.4));
  state.drawing = [];
  if (simplified.length < 3 || isDegenerateShape({ outer: simplified, holes: [] })) {
    setStatus("形状退化，请画出更大的封闭区域", true);
    return;
  }
  pushHistory();
  if (state.mode === "hole") {
    state.doc.shape.holes = [...state.doc.shape.holes, simplified];
    state.doc.shape.kind = state.doc.shape.kind === "freehand" ? "freehand" : state.doc.shape.kind;
    setStatus("已添加孔洞");
  } else {
    state.doc.shape = { kind: "freehand", outer: simplified, holes: [] };
    setStatus("已用手绘外形替换当前形状");
  }
  state.mode = "view";
  state.dirtyPack = true;
  persist();
  syncControls();
}

function bindCanvas() {
  const canvas = els.canvas;
  canvas.addEventListener("pointerdown", (ev) => {
    if (state.mode !== "draw" && state.mode !== "hole") return;
    canvas.setPointerCapture(ev.pointerId);
    state.drawing = [pointerPos(ev)];
    ev.preventDefault();
  });
  canvas.addEventListener("pointermove", (ev) => {
    if (!state.drawing.length) return;
    const p = pointerPos(ev);
    const last = state.drawing[state.drawing.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) >= 1.6) state.drawing.push(p);
    ev.preventDefault();
  });
  const end = (ev) => {
    if (!state.drawing.length) return;
    finishStroke();
    ev.preventDefault();
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
}

function mutate( partial, record = true) {
  if (record) pushHistory();
  Object.assign(state.doc, partial);
  const checked = validateDocument(state.doc);
  if (!checked.ok) {
    setStatus(checked.error, true);
    return;
  }
  state.doc = checked.data;
  state.dirtyPack = true;
  persist();
  syncControls();
}

function bindUi() {
  document.querySelectorAll("[data-shape]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const kind = btn.dataset.shape;
      if (kind === "freehand") {
        state.mode = "draw";
        syncControls();
        setStatus("请在画布上绘制外形");
        return;
      }
      const preset = presetShape(kind, canvasBox(), 46);
      applyDoc(
        {
          ...state.doc,
          shape: { kind, outer: preset.outer, holes: preset.holes },
        },
        { record: true },
      );
      state.mode = "view";
    });
  });

  els.drawHole.addEventListener("click", () => {
    state.mode = "hole";
    syncControls();
    setStatus("请在外形内部绘制孔洞");
  });
  els.clearHoles.addEventListener("click", () => {
    if (!state.doc.shape.holes.length) return;
    applyDoc({ ...state.doc, shape: { ...state.doc.shape, holes: [] } }, { record: true });
  });

  document.querySelectorAll("[data-palette]").forEach((btn) => {
    btn.addEventListener("click", () => {
      mutate({ paletteId: btn.dataset.palette });
    });
  });

  const colorMap = [
    ["petal", "petal"],
    ["center", "center"],
    ["leaf", "leaf"],
    ["bg", "bg"],
    ["outlineColor", "outline"],
  ];
  for (const [elKey, colorKey] of colorMap) {
    els[elKey].addEventListener("input", () => {
      const customColors = { ...state.doc.customColors, [colorKey]: els[elKey].value };
      mutate({ paletteId: "custom", customColors }, false);
    });
    els[elKey].addEventListener("change", () => pushHistory());
  }

  const live = [
    ["density", "density", Number],
    ["minSize", "minSize", Number],
    ["maxSize", "maxSize", Number],
    ["speed", "animSpeed", Number],
  ];
  for (const [elKey, docKey, cast] of live) {
    els[elKey].addEventListener("input", () => {
      mutate({ [docKey]: cast(els[elKey].value) }, false);
    });
    els[elKey].addEventListener("change", () => pushHistory());
  }

  els.seed.addEventListener("change", () => {
    const raw = els.seed.value.trim();
    const seed = /^-?\d+$/.test(raw) ? Number(raw) : raw;
    mutate({ seed });
  });
  els.randomSeed.addEventListener("click", () => {
    mutate({ seed: Math.floor(Math.random() * 1_000_000_000) });
  });
  els.outline.addEventListener("change", () => {
    mutate({ showOutline: els.outline.checked });
  });

  els.play.addEventListener("click", () => {
    state.playing = !state.playing;
    syncControls();
  });
  els.replay.addEventListener("click", () => {
    state.bloomClock = 0;
    state.playing = true;
    syncControls();
  });

  els.undo.addEventListener("click", () => {
    const prev = history.undo(snapshot());
    if (prev) applyDoc(prev);
  });
  els.redo.addEventListener("click", () => {
    const next = history.redo(snapshot());
    if (next) applyDoc(next);
  });

  els.exportPng.addEventListener("click", async () => {
    const off = document.createElement("canvas");
    off.width = LOGICAL * 2;
    off.height = LOGICAL * 2;
    const ctx = off.getContext("2d");
    ctx.scale(2, 2);
    drawScene(ctx, { exportMode: true });
    const ok = await exportPngFile(off);
    setStatus(ok ? "已导出 PNG" : "PNG 导出失败", !ok);
  });
  els.exportSvg.addEventListener("click", () => {
    exportSvgFile({
      width: LOGICAL,
      height: LOGICAL,
      shape: state.doc.shape,
      elements: state.elements,
      palette: currentPalette(),
      showOutline: state.doc.showOutline,
    });
    setStatus("已导出 SVG");
  });
  els.exportJson.addEventListener("click", () => {
    const text = serializeDocument(state.doc);
    downloadBlob(new Blob([text], { type: "application/json" }), "floral-atelier.json");
    setStatus("已导出 JSON");
  });
  els.importJson.addEventListener("click", () => els.file.click());
  els.file.addEventListener("change", async () => {
    const file = els.file.files?.[0];
    els.file.value = "";
    if (!file) return;
    const text = await file.text();
    const parsed = parseDocument(text);
    if (!parsed.ok) {
      setStatus(`导入失败：${parsed.error}`, true);
      return;
    }
    applyDoc(parsed.data, { record: true });
    setStatus("JSON 导入成功");
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.target.matches("input, textarea")) return;
    if (ev.code === "Space") {
      ev.preventDefault();
      state.playing = !state.playing;
      syncControls();
    }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
      ev.preventDefault();
      if (ev.shiftKey) els.redo.click();
      else els.undo.click();
    }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "y") {
      ev.preventDefault();
      els.redo.click();
    }
  });
}

function tick(ts) {
  if (!state.lastTs) state.lastTs = ts;
  const dt = Math.min(0.05, (ts - state.lastTs) / 1000);
  state.lastTs = ts;
  if (state.dirtyPack) regenerate();
  if (state.playing) {
    const { total } = bloomWindow();
    state.bloomClock += dt * state.doc.animSpeed;
    if (state.bloomClock >= total) {
      state.bloomClock = total;
      state.playing = false;
      syncControls();
    }
  }
  const ctx = els.canvas.getContext("2d");
  drawScene(ctx, { bloomClock: state.bloomClock });
  requestAnimationFrame(tick);
}

function cacheEls() {
  Object.assign(els, {
    canvas: $("stage"),
    seed: $("seed"),
    randomSeed: $("randomSeed"),
    density: $("density"),
    minSize: $("minSize"),
    maxSize: $("maxSize"),
    speed: $("speed"),
    densityVal: $("densityVal"),
    minSizeVal: $("minSizeVal"),
    maxSizeVal: $("maxSizeVal"),
    speedVal: $("speedVal"),
    outline: $("outline"),
    play: $("play"),
    replay: $("replay"),
    undo: $("undo"),
    redo: $("redo"),
    drawHole: $("drawHole"),
    clearHoles: $("clearHoles"),
    exportPng: $("exportPng"),
    exportSvg: $("exportSvg"),
    exportJson: $("exportJson"),
    importJson: $("importJson"),
    file: $("file"),
    status: $("status"),
    stats: $("stats"),
    modeHint: $("modeHint"),
    customPanel: $("customPanel"),
    petal: $("petal"),
    center: $("center"),
    leaf: $("leaf"),
    bg: $("bg"),
    outlineColor: $("outlineColor"),
  });
}

function fillPaletteButtons() {
  const wrap = $("palettes");
  for (const p of PALETTES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.palette = p.id;
    btn.className = "chip";
    btn.innerHTML = `<span class="swatch" style="background:${p.petal}"></span>${p.name}`;
    wrap.appendChild(btn);
  }
  const custom = document.createElement("button");
  custom.type = "button";
  custom.dataset.palette = "custom";
  custom.className = "chip";
  custom.textContent = "自定义";
  wrap.appendChild(custom);
}

export function startApp() {
  cacheEls();
  fillPaletteButtons();
  resizeCanvas();
  bindCanvas();
  bindUi();
  const saved = loadLocal();
  const initial = saved ?? createDefaultDocument();
  if (!saved || initial.shape.outer.length < 3) {
    const preset = presetShape(initial.shape.kind === "freehand" ? "heart" : initial.shape.kind, canvasBox(), 46);
    initial.shape = {
      kind: initial.shape.kind === "freehand" && saved ? "freehand" : preset.kind,
      outer: saved && initial.shape.outer.length >= 3 ? initial.shape.outer : preset.outer,
      holes: saved && initial.shape.outer.length >= 3 ? initial.shape.holes : preset.holes,
    };
  }
  applyDoc(initial);
  requestAnimationFrame(tick);
}
