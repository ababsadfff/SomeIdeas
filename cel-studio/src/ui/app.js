import { parseHex, toHex, cloneColor } from "../engine/color.js";
import { PixelBuffer } from "../engine/buffer.js";
import { stampBrush, drawPencilStroke, drawShape } from "../engine/raster.js";
import { floodFill, eyedrop } from "../engine/fill.js";
import { HistoryStack } from "../engine/history.js";
import { compositeLayers, onionSkinComposite, mergeLayerDown, scaleNearest } from "../engine/composite.js";
import { PALETTES, getPalette, clonePaletteColors } from "../engine/palette.js";
import { importAndQuantize } from "../engine/quantize.js";
import { blitFramesToSheet } from "../engine/spritesheet.js";
import {
  createProject,
  cloneProject,
  currentFrame,
  currentLayer,
  compositeFrame,
  addLayer,
  deleteLayer,
  reorderLayer,
  addFrame,
  deleteFrame,
  reorderFrame,
} from "../engine/project.js";
import { serializeProjectJson, deserializeProject } from "../engine/serialize.js";
import { SAMPLES, loadSample } from "../engine/samples.js";
import {
  normalizeSelection,
  liftSelection,
  stampFloating,
  selectionContains,
} from "../engine/selection.js";

const SLOT_KEY = "cel-studio-slots-v1";
const AUTOSAVE_KEY = "cel-studio-autosave-v1";

const state = {
  project: createProject({ name: "未命名作品", width: 32, height: 32 }),
  tool: "pencil",
  color: parseHex("#c45c6a"),
  brushSize: 1,
  mirrorH: false,
  mirrorV: false,
  shapeFill: false,
  showGrid: true,
  zoom: 16,
  panX: 0,
  panY: 0,
  onionPrev: true,
  onionNext: false,
  playing: true,
  previewIndex: 0,
  selection: null,
  spaceDown: false,
};

const history = new HistoryStack(100);
const ui = {};

function $(id) {
  return document.getElementById(id);
}

function brushOpts(extra = {}) {
  return {
    size: state.brushSize,
    horizontal: state.mirrorH,
    vertical: state.mirrorV,
    filled: state.shapeFill,
    ...extra,
  };
}

function snapshot() {
  return cloneProject(state.project);
}

function pushHistory() {
  history.push(snapshot());
  updateHistoryButtons();
}

function restore(project) {
  state.project = project;
  state.selection = null;
  clampCursor();
  syncChrome();
  renderAll();
}

function clampCursor() {
  const p = state.project;
  p.currentFrame = Math.max(0, Math.min(p.frames.length - 1, p.currentFrame));
  p.currentLayer = Math.max(0, Math.min(currentFrame(p).layers.length - 1, p.currentLayer));
}

function layerPixels() {
  return currentLayer(state.project).pixels;
}

function setColor(color) {
  state.color = cloneColor(color);
  if (state.color[3] === 0) state.color = parseHex("#c45c6a");
  ui.colorPicker.value = toHex(state.color);
  ui.colorHex.textContent = toHex(state.color);
  renderSwatches();
}

function downloadBlob(blob, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

function bufferToCanvas(buffer, scale = 1) {
  const scaled = scale === 1 ? buffer : scaleNearest(buffer, scale);
  const canvas = document.createElement("canvas");
  canvas.width = scaled.width;
  canvas.height = scaled.height;
  const ctx = canvas.getContext("2d");
  const img = new ImageData(new Uint8ClampedArray(scaled.data), scaled.width, scaled.height);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function canvasToBlob(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

function fitView() {
  const rect = ui.viewport.getBoundingClientRect();
  const pad = 32;
  const zx = (rect.width - pad) / state.project.width;
  const zy = (rect.height - pad) / state.project.height;
  state.zoom = Math.max(2, Math.min(32, Math.floor(Math.min(zx, zy))));
  state.panX = Math.round((rect.width - state.project.width * state.zoom) / 2);
  state.panY = Math.round((rect.height - state.project.height * state.zoom) / 2);
  ui.zoomLabel.textContent = `${state.zoom}×`;
}

function screenToPixel(ev) {
  const rect = ui.viewport.getBoundingClientRect();
  const x = Math.floor((ev.clientX - rect.left - state.panX) / state.zoom);
  const y = Math.floor((ev.clientY - rect.top - state.panY) / state.zoom);
  return { x, y };
}

function drawChecker(ctx, w, h, zoom) {
  const cell = Math.max(4, Math.floor(zoom / 2));
  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      ctx.fillStyle = ((x / cell + y / cell) & 1) === 0 ? "#3a3036" : "#2a2228";
      ctx.fillRect(x, y, cell, cell);
    }
  }
}

function putBuffer(ctx, buffer, dx, dy, zoom) {
  const tmp = bufferToCanvas(buffer, 1);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tmp, dx, dy, buffer.width * zoom, buffer.height * zoom);
}

function onionBuffer(frameIndex, tint) {
  if (frameIndex < 0 || frameIndex >= state.project.frames.length) return null;
  const flat = compositeFrame(state.project, frameIndex);
  return flat;
}

function renderView() {
  const canvas = ui.view;
  const vp = ui.viewport.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.floor(vp.width * dpr));
  canvas.height = Math.max(1, Math.floor(vp.height * dpr));
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, vp.width, vp.height);

  const { width, height } = state.project;
  const z = state.zoom;
  const ox = state.panX;
  const oy = state.panY;

  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, width * z, height * z);
  ctx.clip();
  drawChecker(ctx, ox + width * z, oy + height * z, z);

  const onion = new PixelBuffer(width, height);
  if (state.onionPrev) {
    const prev = onionBuffer(state.project.currentFrame - 1);
    if (prev) onionSkinComposite(prev, null, onion, { prevOpacity: 0.4 });
  }
  if (state.onionNext) {
    const next = onionBuffer(state.project.currentFrame + 1);
    if (next) onionSkinComposite(null, next, onion, { nextOpacity: 0.32 });
  }
  if (state.onionPrev || state.onionNext) putBuffer(ctx, onion, ox, oy, z);

  const live = compositeFrame(state.project);
  if (state.floating && state.selection) {
    const preview = live.clone();
    stampFloating(preview, state.floating, state.selection.x, state.selection.y);
    putBuffer(ctx, preview, ox, oy, z);
  } else if (state.shapePreview) {
    const previewLayers = currentFrame(state.project).layers.map((layer, i) => {
      if (i !== state.project.currentLayer) return layer;
      return { ...layer, pixels: state.shapePreview };
    });
    putBuffer(ctx, compositeLayers(previewLayers, width, height), ox, oy, z);
  } else {
    putBuffer(ctx, live, ox, oy, z);
  }
  ctx.restore();

  if (state.showGrid && z >= 6) {
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= width; x++) {
      ctx.moveTo(ox + x * z + 0.5, oy);
      ctx.lineTo(ox + x * z + 0.5, oy + height * z);
    }
    for (let y = 0; y <= height; y++) {
      ctx.moveTo(ox, oy + y * z + 0.5);
      ctx.lineTo(ox + width * z, oy + y * z + 0.5);
    }
    ctx.stroke();
  }

  ctx.strokeStyle = "#f2c14e";
  ctx.lineWidth = 1;
  ctx.strokeRect(ox + 0.5, oy + 0.5, width * z - 1, height * z - 1);

  if (state.selection) {
    ctx.strokeStyle = "#7af0ff";
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(
      ox + state.selection.x * z + 0.5,
      oy + state.selection.y * z + 0.5,
      state.selection.w * z - 1,
      state.selection.h * z - 1,
    );
    ctx.setLineDash([]);
  }
}

function renderPreview() {
  const ctx = ui.preview.getContext("2d");
  ctx.clearRect(0, 0, ui.preview.width, ui.preview.height);
  const idx = state.playing ? state.previewIndex : state.project.currentFrame;
  const frame = compositeFrame(state.project, idx % state.project.frames.length);
  const scale = Math.floor(Math.min(ui.preview.width / frame.width, ui.preview.height / frame.height));
  const canvas = bufferToCanvas(frame, Math.max(1, scale));
  const dx = Math.floor((ui.preview.width - canvas.width) / 2);
  const dy = Math.floor((ui.preview.height - canvas.height) / 2);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, dx, dy);
}

function renderFrames() {
  ui.frameStrip.innerHTML = "";
  state.project.frames.forEach((frame, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "frame-thumb" + (i === state.project.currentFrame ? " active" : "");
    const c = document.createElement("canvas");
    c.width = state.project.width;
    c.height = state.project.height;
    const flat = compositeFrame(state.project, i);
    c.getContext("2d").putImageData(
      new ImageData(new Uint8ClampedArray(flat.data), flat.width, flat.height),
      0,
      0,
    );
    btn.append(c, document.createTextNode(`帧 ${i + 1}`));
    btn.addEventListener("click", () => {
      commitFloating();
      state.project.currentFrame = i;
      state.previewIndex = i;
      renderAll();
    });
    ui.frameStrip.append(btn);
  });
}

function renderLayers() {
  ui.layerList.innerHTML = "";
  const layers = currentFrame(state.project).layers;
  [...layers].reverse().forEach((layer) => {
    const index = layers.indexOf(layer);
    const li = document.createElement("li");
    li.className = "layer-item" + (index === state.project.currentLayer ? " active" : "");
    li.innerHTML = `
      <header>
        <button type="button" data-act="select">${layer.name}</button>
        <label><input type="checkbox" data-act="vis" ${layer.visible ? "checked" : ""}/> 显示</label>
      </header>
      <label>不透明度 <input type="range" min="0" max="100" value="${Math.round(layer.opacity * 100)}" data-act="opacity"/></label>
    `;
    li.querySelector("[data-act=select]").addEventListener("click", () => {
      commitFloating();
      state.project.currentLayer = index;
      renderAll();
    });
    li.querySelector("[data-act=vis]").addEventListener("change", (ev) => {
      pushHistory();
      layer.visible = ev.target.checked;
      renderAll();
    });
    li.querySelector("[data-act=opacity]").addEventListener("change", (ev) => {
      pushHistory();
      layer.opacity = Number(ev.target.value) / 100;
      renderAll();
    });
    ui.layerList.append(li);
  });
}

function renderSwatches() {
  ui.swatches.innerHTML = "";
  state.project.paletteColors.forEach((color) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "swatch" + (toHex(color) === toHex(state.color) ? " active" : "");
    btn.style.background = toHex(color);
    btn.title = toHex(color);
    btn.addEventListener("click", () => setColor(color));
    ui.swatches.append(btn);
  });
}

function renderPalettes() {
  ui.paletteSelect.innerHTML = PALETTES.map((p) => `<option value="${p.id}">${p.name}</option>`).join("");
  ui.paletteSelect.value = state.project.paletteId;
}

function renderSamples() {
  ui.sampleMenu.innerHTML = "";
  SAMPLES.forEach((sample) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = sample.name;
    btn.addEventListener("click", () => {
      pushHistory();
      state.project = loadSample(sample.id);
      state.selection = null;
      ui.sampleMenu.hidden = true;
      ui.fps.value = String(state.project.fps);
      setColor(state.project.paletteColors[4] || state.color);
      syncChrome();
      fitView();
      renderAll();
    });
    ui.sampleMenu.append(btn);
  });
}

function loadSlots() {
  try {
    return JSON.parse(localStorage.getItem(SLOT_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveSlots(slots) {
  localStorage.setItem(SLOT_KEY, JSON.stringify(slots));
}

function renderSlots() {
  const slots = loadSlots();
  ui.slotList.innerHTML = "";
  for (let i = 1; i <= 3; i++) {
    const key = String(i);
    const row = document.createElement("div");
    row.className = "slot-row";
    const label = document.createElement("span");
    label.textContent = slots[key] ? `档位 ${i} · ${slots[key].name}` : `档位 ${i} · 空`;
    const save = document.createElement("button");
    save.type = "button";
    save.textContent = "保存";
    save.addEventListener("click", () => {
      const data = JSON.parse(serializeProjectJson(state.project));
      slots[key] = { name: state.project.name, savedAt: Date.now(), data };
      saveSlots(slots);
      renderSlots();
    });
    const load = document.createElement("button");
    load.type = "button";
    load.textContent = "读取";
    load.disabled = !slots[key];
    load.addEventListener("click", () => {
      if (!slots[key]) return;
      pushHistory();
      state.project = deserializeProject(slots[key].data);
      ui.slotsPanel.hidden = true;
      syncChrome();
      fitView();
      renderAll();
    });
    const del = document.createElement("button");
    del.type = "button";
    del.textContent = "清除";
    del.addEventListener("click", () => {
      delete slots[key];
      saveSlots(slots);
      renderSlots();
    });
    row.append(label, save, load, del);
    ui.slotList.append(row);
  }
}

function updateHistoryButtons() {
  ui.undo.disabled = !history.canUndo;
  ui.redo.disabled = !history.canRedo;
}

function syncChrome() {
  ui.projectName.textContent = state.project.name;
  ui.canvasMeta.textContent = `${state.project.width} × ${state.project.height}`;
  ui.fps.value = String(state.project.fps);
  ui.paletteSelect.value = state.project.paletteId;
  ui.zoomLabel.textContent = `${state.zoom}×`;
  ui.brushSizeVal.textContent = String(state.brushSize);
  document.querySelectorAll("#tool-grid [data-tool]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tool === state.tool);
  });
  updateHistoryButtons();
}

function renderAll() {
  renderView();
  renderPreview();
  renderFrames();
  renderLayers();
  renderSwatches();
  syncChrome();
}

function commitFloating() {
  if (!state.floating || !state.selection) {
    state.floating = null;
    return;
  }
  stampFloating(layerPixels(), state.floating, state.selection.x, state.selection.y);
  state.floating = null;
}

function applyToolAt(x, y, { erase = false } = {}) {
  const buf = layerPixels();
  if (state.tool === "pencil" || (state.tool === "eraser" && !erase)) {
    stampBrush(buf, x, y, state.color, brushOpts({ erase: state.tool === "eraser" || erase }));
  } else if (erase) {
    stampBrush(buf, x, y, state.color, brushOpts({ erase: true }));
  } else if (state.tool === "fill") {
    floodFill(buf, x, y, state.color, brushOpts({ erase }));
  } else if (state.tool === "eyedropper") {
    const c = eyedrop(compositeFrame(state.project), x, y);
    if (c[3] > 0) setColor(c);
  }
}

const pointer = {
  down: false,
  drawing: false,
  panning: false,
  last: null,
  start: null,
  originPan: null,
  moved: false,
  erase: false,
  selecting: false,
  movingSel: false,
  moveFrom: null,
};

function onPointerDown(ev) {
  ui.viewport.setPointerCapture(ev.pointerId);
  const pix = screenToPixel(ev);
  pointer.down = true;
  pointer.moved = false;
  pointer.last = pix;
  pointer.start = pix;
  pointer.erase = ev.button === 2 || state.tool === "eraser";

  if (ev.button === 1 || state.spaceDown) {
    pointer.panning = true;
    pointer.originPan = { x: state.panX, y: state.panY, cx: ev.clientX, cy: ev.clientY };
    return;
  }

  if (state.tool === "select") {
    if (selectionContains(state.selection, pix.x, pix.y)) {
      pushHistory();
      if (!state.floating) state.floating = liftSelection(layerPixels(), state.selection);
      pointer.movingSel = true;
      pointer.moveFrom = { ...pix, sx: state.selection.x, sy: state.selection.y };
    } else {
      commitFloating();
      pointer.selecting = true;
      state.selection = normalizeSelection(pix.x, pix.y, pix.x, pix.y, state.project.width, state.project.height);
    }
    renderView();
    return;
  }

  if (state.tool === "eyedropper") {
    applyToolAt(pix.x, pix.y);
    return;
  }

  pushHistory();
  pointer.drawing = true;
  if (state.tool === "pencil" || state.tool === "eraser" || pointer.erase) {
    applyToolAt(pix.x, pix.y, { erase: pointer.erase });
    renderView();
    renderPreview();
  } else if (state.tool === "fill") {
    applyToolAt(pix.x, pix.y, { erase: pointer.erase });
    pointer.drawing = false;
    renderAll();
  }
}

function onPointerMove(ev) {
  const pix = screenToPixel(ev);
  ui.cursorMeta.textContent = `x: ${pix.x}  y: ${pix.y}`;
  if (!pointer.down) return;
  pointer.moved = true;

  if (pointer.panning) {
    state.panX = pointer.originPan.x + (ev.clientX - pointer.originPan.cx);
    state.panY = pointer.originPan.y + (ev.clientY - pointer.originPan.cy);
    renderView();
    return;
  }

  if (pointer.selecting) {
    state.selection = normalizeSelection(
      pointer.start.x,
      pointer.start.y,
      pix.x,
      pix.y,
      state.project.width,
      state.project.height,
    );
    renderView();
    return;
  }

  if (pointer.movingSel && state.selection) {
    const dx = pix.x - pointer.moveFrom.x;
    const dy = pix.y - pointer.moveFrom.y;
    state.selection = {
      ...state.selection,
      x: pointer.moveFrom.sx + dx,
      y: pointer.moveFrom.sy + dy,
    };
    renderView();
    return;
  }

  if (!pointer.drawing) return;

  if (state.tool === "pencil" || state.tool === "eraser" || pointer.erase) {
    drawPencilStroke(layerPixels(), [pointer.last, pix], state.color, brushOpts({ erase: pointer.erase || state.tool === "eraser" }));
    pointer.last = pix;
    renderView();
    renderPreview();
    return;
  }

  if (state.tool === "line" || state.tool === "rect" || state.tool === "ellipse") {
    const preview = layerPixels().clone();
    drawShape(preview, state.tool, pointer.start.x, pointer.start.y, pix.x, pix.y, state.color, brushOpts());
    state.shapePreview = preview;
    renderView();
  }
}

function onPointerUp(ev) {
  if (!pointer.down) return;
  const pix = screenToPixel(ev);
  if (pointer.drawing && (state.tool === "line" || state.tool === "rect" || state.tool === "ellipse")) {
    drawShape(layerPixels(), state.tool, pointer.start.x, pointer.start.y, pix.x, pix.y, state.color, brushOpts());
  }
  if (pointer.movingSel) commitFloating();
  state.shapePreview = null;
  pointer.down = false;
  pointer.drawing = false;
  pointer.panning = false;
  pointer.selecting = false;
  pointer.movingSel = false;
  renderAll();
}

async function importImage(file) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const quantized = importAndQuantize(
    { width: image.width, height: image.height, data: image.data },
    state.project.width,
    state.project.height,
    state.project.paletteColors,
  );
  pushHistory();
  layerPixels().copyFrom(quantized);
  renderAll();
}

async function exportCurrentPng() {
  const scale = Number(ui.exportScale.value) || 1;
  const canvas = bufferToCanvas(compositeFrame(state.project), scale);
  const blob = await canvasToBlob(canvas);
  downloadBlob(blob, `${state.project.name || "cel"}-frame-${state.project.currentFrame + 1}-x${scale}.png`);
}

async function exportSheet() {
  const scale = Number(ui.exportScale.value) || 1;
  const frames = state.project.frames.map((_, i) => compositeFrame(state.project, i));
  const { sheet } = blitFramesToSheet(frames, scale);
  const canvas = bufferToCanvas(sheet, 1);
  const blob = await canvasToBlob(canvas);
  downloadBlob(blob, `${state.project.name || "cel"}-sheet-x${scale}.png`);
}

function saveJson() {
  const blob = new Blob([serializeProjectJson(state.project)], { type: "application/json" });
  downloadBlob(blob, `${state.project.name || "cel-studio"}.json`);
}

async function loadJsonFile(file) {
  const text = await file.text();
  pushHistory();
  state.project = deserializeProject(text);
  state.selection = null;
  syncChrome();
  fitView();
  renderAll();
}

function undo() {
  if (!history.canUndo) return;
  commitFloating();
  restore(history.undo(snapshot()));
}

function redo() {
  if (!history.canRedo) return;
  restore(history.redo(snapshot()));
}

function bind() {
  ui.view = $("view");
  ui.viewport = $("viewport");
  ui.preview = $("preview");
  ui.frameStrip = $("frame-strip");
  ui.layerList = $("layer-list");
  ui.swatches = $("swatches");
  ui.paletteSelect = $("palette-select");
  ui.sampleMenu = $("sample-menu");
  ui.slotsPanel = $("slots-panel");
  ui.slotList = $("slot-list");
  ui.colorPicker = $("color-picker");
  ui.colorHex = $("color-hex");
  ui.projectName = $("project-name");
  ui.canvasMeta = $("canvas-meta");
  ui.cursorMeta = $("cursor-meta");
  ui.zoomLabel = $("zoom-label");
  ui.brushSizeVal = $("brush-size-val");
  ui.fps = $("fps");
  ui.exportScale = $("export-scale");
  ui.undo = $("btn-undo");
  ui.redo = $("btn-redo");

  $("tool-grid").addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-tool]");
    if (!btn) return;
    commitFloating();
    state.tool = btn.dataset.tool;
    if (state.tool !== "select") state.selection = null;
    syncChrome();
    renderView();
  });

  $("brush-size").addEventListener("input", (ev) => {
    state.brushSize = Number(ev.target.value);
    ui.brushSizeVal.textContent = String(state.brushSize);
  });
  $("mirror-h").addEventListener("change", (ev) => { state.mirrorH = ev.target.checked; });
  $("mirror-v").addEventListener("change", (ev) => { state.mirrorV = ev.target.checked; });
  $("shape-fill").addEventListener("change", (ev) => { state.shapeFill = ev.target.checked; });
  $("show-grid").addEventListener("change", (ev) => { state.showGrid = ev.target.checked; renderView(); });
  $("onion-prev").addEventListener("change", (ev) => { state.onionPrev = ev.target.checked; renderView(); });
  $("onion-next").addEventListener("change", (ev) => { state.onionNext = ev.target.checked; renderView(); });
  $("zoom-in").addEventListener("click", () => { state.zoom = Math.min(32, state.zoom + 1); renderView(); syncChrome(); });
  $("zoom-out").addEventListener("click", () => { state.zoom = Math.max(2, state.zoom - 1); renderView(); syncChrome(); });
  $("zoom-fit").addEventListener("click", () => { fitView(); renderView(); });
  ui.undo.addEventListener("click", undo);
  ui.redo.addEventListener("click", redo);
  ui.colorPicker.addEventListener("input", (ev) => setColor(parseHex(ev.target.value)));
  ui.paletteSelect.addEventListener("change", (ev) => {
    pushHistory();
    const pal = getPalette(ev.target.value);
    state.project.paletteId = pal.id;
    state.project.paletteColors = clonePaletteColors(pal.colors);
    renderSwatches();
  });
  ui.fps.addEventListener("change", (ev) => {
    state.project.fps = Math.max(1, Math.min(24, Number(ev.target.value) || 8));
  });
  $("btn-play").addEventListener("click", (ev) => {
    state.playing = !state.playing;
    ev.target.textContent = state.playing ? "暂停" : "播放";
  });

  $("layer-add").addEventListener("click", () => { pushHistory(); addLayer(state.project); renderAll(); });
  $("layer-del").addEventListener("click", () => { pushHistory(); deleteLayer(state.project); renderAll(); });
  $("layer-up").addEventListener("click", () => {
    const i = state.project.currentLayer;
    if (i >= currentFrame(state.project).layers.length - 1) return;
    pushHistory();
    reorderLayer(state.project, i, i + 1);
    renderAll();
  });
  $("layer-down").addEventListener("click", () => {
    const i = state.project.currentLayer;
    if (i <= 0) return;
    pushHistory();
    reorderLayer(state.project, i, i - 1);
    renderAll();
  });
  $("layer-merge").addEventListener("click", () => {
    if (state.project.currentLayer <= 0) return;
    pushHistory();
    mergeLayerDown(currentFrame(state.project).layers, state.project.currentLayer);
    state.project.currentLayer -= 1;
    renderAll();
  });

  $("frame-add").addEventListener("click", () => { pushHistory(); addFrame(state.project); renderAll(); });
  $("frame-dup").addEventListener("click", () => { pushHistory(); addFrame(state.project, { duplicate: true }); renderAll(); });
  $("frame-del").addEventListener("click", () => { pushHistory(); deleteFrame(state.project); renderAll(); });
  $("frame-left").addEventListener("click", () => {
    const i = state.project.currentFrame;
    if (i <= 0) return;
    pushHistory();
    reorderFrame(state.project, i, i - 1);
    renderAll();
  });
  $("frame-right").addEventListener("click", () => {
    const i = state.project.currentFrame;
    if (i >= state.project.frames.length - 1) return;
    pushHistory();
    reorderFrame(state.project, i, i + 1);
    renderAll();
  });

  $("btn-new").addEventListener("click", () => $("new-dialog").showModal());
  $("new-form").addEventListener("submit", (ev) => {
    if (ev.submitter && ev.submitter.value === "cancel") return;
    const width = Math.max(8, Math.min(128, Number($("new-w").value) || 32));
    const height = Math.max(8, Math.min(128, Number($("new-h").value) || 32));
    pushHistory();
    state.project = createProject({
      name: $("new-name").value || "未命名作品",
      width,
      height,
      paletteId: state.project.paletteId,
    });
    state.selection = null;
    fitView();
    renderAll();
  });

  $("btn-samples").addEventListener("click", () => {
    ui.sampleMenu.hidden = !ui.sampleMenu.hidden;
    ui.slotsPanel.hidden = true;
  });
  $("btn-slots").addEventListener("click", () => {
    ui.slotsPanel.hidden = !ui.slotsPanel.hidden;
    ui.sampleMenu.hidden = true;
    renderSlots();
  });
  $("btn-import").addEventListener("click", () => $("file-image").click());
  $("file-image").addEventListener("change", async (ev) => {
    const file = ev.target.files[0];
    ev.target.value = "";
    if (file) await importImage(file);
  });
  $("btn-save-json").addEventListener("click", saveJson);
  $("btn-load-json").addEventListener("click", () => $("file-json").click());
  $("file-json").addEventListener("change", async (ev) => {
    const file = ev.target.files[0];
    ev.target.value = "";
    if (file) await loadJsonFile(file);
  });
  $("btn-export-png").addEventListener("click", exportCurrentPng);
  $("btn-export-sheet").addEventListener("click", exportSheet);

  ui.viewport.addEventListener("pointerdown", onPointerDown);
  ui.viewport.addEventListener("pointermove", onPointerMove);
  ui.viewport.addEventListener("pointerup", onPointerUp);
  ui.viewport.addEventListener("pointercancel", onPointerUp);
  ui.viewport.addEventListener("contextmenu", (ev) => ev.preventDefault());
  ui.viewport.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    const next = ev.deltaY < 0 ? state.zoom + 1 : state.zoom - 1;
    state.zoom = Math.max(2, Math.min(32, next));
    renderView();
    syncChrome();
  }, { passive: false });

  window.addEventListener("keydown", (ev) => {
    if (ev.code === "Space") {
      state.spaceDown = true;
      ev.preventDefault();
    }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
      ev.preventDefault();
      if (ev.shiftKey) redo();
      else undo();
    }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "y") {
      ev.preventDefault();
      redo();
    }
    const map = { b: "pencil", e: "eraser", g: "fill", i: "eyedropper", l: "line", r: "rect", o: "ellipse", m: "select" };
    if (!ev.ctrlKey && !ev.metaKey && map[ev.key.toLowerCase()]) {
      state.tool = map[ev.key.toLowerCase()];
      syncChrome();
    }
    if (ev.key === "Delete" && state.selection) {
      pushHistory();
      if (state.floating) state.floating = null;
      else layerPixels().clearRect(state.selection.x, state.selection.y, state.selection.w, state.selection.h);
      state.selection = null;
      renderAll();
    }
  });
  window.addEventListener("keyup", (ev) => {
    if (ev.code === "Space") state.spaceDown = false;
  });
  window.addEventListener("resize", () => { renderView(); });
  document.addEventListener("click", (ev) => {
    if (!ev.target.closest(".menu")) {
      ui.sampleMenu.hidden = true;
      ui.slotsPanel.hidden = true;
    }
  });
}

function drawLogo() {
  const c = $("logo");
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#1b1220";
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = "#c45c6a";
  ctx.fillRect(6, 8, 8, 8);
  ctx.fillStyle = "#f2c14e";
  ctx.fillRect(14, 8, 8, 8);
  ctx.fillStyle = "#4aa3c7";
  ctx.fillRect(10, 16, 8, 8);
  ctx.fillStyle = "#f7d7c4";
  ctx.fillRect(18, 16, 6, 6);
}

function tickPreview() {
  if (state.playing && state.project.frames.length) {
    state.previewIndex = (state.previewIndex + 1) % state.project.frames.length;
    renderPreview();
  }
  const delay = Math.max(40, Math.round(1000 / (state.project.fps || 8)));
  setTimeout(tickPreview, delay);
}

function autosave() {
  try {
    localStorage.setItem(AUTOSAVE_KEY, serializeProjectJson(state.project));
  } catch {
    /* quota or private mode */
  }
}

function boot() {
  bind();
  drawLogo();
  renderPalettes();
  renderSamples();
  try {
    const saved = localStorage.getItem(AUTOSAVE_KEY);
    if (saved) state.project = deserializeProject(saved);
  } catch {
    /* ignore broken autosave */
  }
  setColor(state.color);
  fitView();
  renderAll();
  tickPreview();
  setInterval(autosave, 4000);
}

boot();
