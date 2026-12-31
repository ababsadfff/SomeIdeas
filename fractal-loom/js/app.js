import {
  FAMILIES,
  FAMILY_LABELS,
  cloneView,
  complexToScreen,
  defaultView,
  formatComplex,
  panByPixels,
  screenToComplex,
  zoomAt,
  zoomLevel,
} from "./math.js";
import { PALETTES, getPalette, paletteCssGradient } from "./palettes.js";
import {
  CURATED_BOOKMARKS,
  createCustomBookmark,
  loadCustomBookmarks,
  parseBookmarkJson,
  saveCustomBookmarks,
  serializeDocument,
} from "./bookmarks.js";
import { createHistory } from "./history.js";
import {
  createProgressiveRenderer,
  exportPng,
  renderJuliaPreview,
} from "./renderer.js";

const $ = (id) => document.getElementById(id);

const canvas = $("fractal-canvas");
const juliaCanvas = $("julia-canvas");
const weaveCanvas = $("weave-canvas");
const stage = $("stage");

const ui = {
  family: $("family-select"),
  iter: $("iter-range"),
  iterValue: $("iter-value"),
  palette: $("palette-select"),
  phase: $("phase-range"),
  phaseValue: $("phase-value"),
  juliaRe: $("julia-re"),
  juliaIm: $("julia-im"),
  juliaReadout: $("julia-readout"),
  promote: $("promote-julia"),
  undo: $("btn-undo"),
  redo: $("btn-redo"),
  reset: $("btn-reset"),
  zoomIn: $("btn-zoom-in"),
  zoomOut: $("btn-zoom-out"),
  exportPng: $("btn-export-png"),
  exportJson: $("btn-export-json"),
  importJson: $("import-json"),
  saveBookmark: $("btn-save-bookmark"),
  bookmarkName: $("bookmark-name"),
  curated: $("curated-list"),
  custom: $("custom-list"),
  status: $("status-line"),
  coords: $("coord-readout"),
  zoom: $("zoom-readout"),
  progress: $("progress-bar"),
  marker: $("c-marker"),
  panelToggle: $("btn-panel"),
  sidebar: $("sidebar"),
  help: $("help-text"),
};

let view = defaultView();
let customBookmarks = loadCustomBookmarks(window.localStorage);
let hoverC = { re: view.juliaRe, im: view.juliaIm };
let lockedC = { re: view.juliaRe, im: view.juliaIm };
let previewRaf = 0;
let interacting = false;
let pointers = new Map();
let pinchStart = null;
let drag = null;
let lastTap = 0;

const history = createHistory();
history.reset(view);

const renderer = createProgressiveRenderer(canvas, {
  onStatus(info) {
    const pct = Math.round((info.progress || 0) * 100);
    ui.progress.style.width = `${info.phase === "idle" ? 100 : pct}%`;
    if (info.phase === "preview") ui.status.textContent = "交互预览 · 低分辨率";
    else if (info.phase === "refine") ui.status.textContent = `精细编织中 ${pct}%`;
    else ui.status.textContent = "织纹已就绪";
  },
});

function persistCustom() {
  saveCustomBookmarks(window.localStorage, customBookmarks);
}

function syncControls() {
  ui.family.value = view.family;
  ui.iter.value = String(view.maxIter);
  ui.iterValue.textContent = String(view.maxIter);
  ui.palette.value = view.palette;
  ui.phase.value = String(view.phase);
  ui.phaseValue.textContent = view.phase.toFixed(2);
  ui.juliaRe.value = String(view.juliaRe);
  ui.juliaIm.value = String(view.juliaIm);
  ui.juliaReadout.textContent = formatComplex(lockedC.re, lockedC.im, 5);
  ui.undo.disabled = !history.canUndo();
  ui.redo.disabled = !history.canRedo();
  ui.zoom.textContent = `${zoomLevel(view.scale).toFixed(2)}×`;
  ui.coords.textContent = formatComplex(view.centerX, view.centerY, 6);
  const palette = getPalette(view.palette);
  $("palette-swatch").style.background = paletteCssGradient(palette);
  document.body.dataset.family = view.family;
  $("julia-panel").hidden = view.family !== FAMILIES.mandelbrot;
  $("julia-controls").hidden = view.family !== FAMILIES.julia;
  updateMarker();
}

function commit(next, { record = true, preview = false } = {}) {
  view = cloneView(next);
  if (record) history.push(view);
  syncControls();
  renderer.render(view, { preview });
  if (view.family === FAMILIES.mandelbrot) scheduleJuliaPreview();
}

function scheduleJuliaPreview() {
  if (previewRaf) cancelAnimationFrame(previewRaf);
  previewRaf = requestAnimationFrame(() => {
    previewRaf = 0;
    renderJuliaPreview(juliaCanvas, hoverC.re, hoverC.im, view);
    ui.juliaReadout.textContent = formatComplex(hoverC.re, hoverC.im, 5);
  });
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    px: event.clientX - rect.left,
    py: event.clientY - rect.top,
    width: rect.width,
    height: rect.height,
  };
}

function updateHoverFromEvent(event) {
  if (view.family !== FAMILIES.mandelbrot) return;
  const p = canvasPoint(event);
  const c = screenToComplex(p.px, p.py, p.width, p.height, view);
  hoverC = { re: c.x, im: c.y };
  ui.coords.textContent = formatComplex(c.x, c.y, 6);
  scheduleJuliaPreview();
}

function updateMarker() {
  if (view.family !== FAMILIES.mandelbrot) {
    ui.marker.hidden = true;
    return;
  }
  const rect = canvas.getBoundingClientRect();
  const s = complexToScreen(lockedC.re, lockedC.im, rect.width, rect.height, view);
  if (s.px < 0 || s.py < 0 || s.px > rect.width || s.py > rect.height) {
    ui.marker.hidden = true;
    return;
  }
  ui.marker.hidden = false;
  ui.marker.style.left = `${s.px}px`;
  ui.marker.style.top = `${s.py}px`;
}

function renderBookmarkLists() {
  ui.curated.innerHTML = "";
  for (const item of CURATED_BOOKMARKS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bookmark-chip";
    btn.textContent = item.name;
    btn.addEventListener("click", () => applyBookmark(item));
    ui.curated.appendChild(btn);
  }

  ui.custom.innerHTML = "";
  if (!customBookmarks.length) {
    const empty = document.createElement("p");
    empty.className = "empty-hint";
    empty.textContent = "尚无自定义书签。保存当前织纹，或导入 JSON。";
    ui.custom.appendChild(empty);
    return;
  }
  for (const item of customBookmarks) {
    const row = document.createElement("div");
    row.className = "custom-row";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bookmark-chip";
    btn.textContent = item.name;
    btn.addEventListener("click", () => applyBookmark(item));
    const del = document.createElement("button");
    del.type = "button";
    del.className = "icon-btn danger";
    del.setAttribute("aria-label", `删除 ${item.name}`);
    del.textContent = "删除";
    del.addEventListener("click", () => {
      customBookmarks = customBookmarks.filter((b) => b.id !== item.id);
      persistCustom();
      renderBookmarkLists();
    });
    row.append(btn, del);
    ui.custom.appendChild(row);
  }
}

function applyBookmark(item) {
  lockedC = { re: item.view.juliaRe, im: item.view.juliaIm };
  hoverC = { ...lockedC };
  commit(item.view, { record: true });
}

function fillPaletteSelect() {
  ui.palette.innerHTML = "";
  for (const p of PALETTES) {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.name;
    ui.palette.appendChild(opt);
  }
}

function fillFamilySelect() {
  ui.family.innerHTML = "";
  for (const [id, label] of Object.entries(FAMILY_LABELS)) {
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = label;
    ui.family.appendChild(opt);
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function drawWeave() {
  const ctx = weaveCanvas.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = weaveCanvas.clientWidth;
  const h = weaveCanvas.clientHeight;
  weaveCanvas.width = Math.max(1, Math.round(w * dpr));
  weaveCanvas.height = Math.max(1, Math.round(h * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#120e0a";
  ctx.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 7) {
    const shade = 28 + ((x * 13) % 18);
    ctx.strokeStyle = `rgba(${shade + 40}, ${shade + 22}, ${shade}, 0.55)`;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 6) {
    ctx.strokeStyle = y % 12 === 0 ? "rgba(212, 168, 92, 0.28)" : "rgba(92, 64, 36, 0.35)";
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
    ctx.stroke();
  }
}

function onPointerDown(event) {
  canvas.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size === 1) {
    drag = {
      x: event.clientX,
      y: event.clientY,
      moved: false,
      view: cloneView(view),
    };
  } else if (pointers.size === 2) {
    const pts = [...pointers.values()];
    const dx = pts[0].x - pts[1].x;
    const dy = pts[0].y - pts[1].y;
    pinchStart = {
      dist: Math.hypot(dx, dy),
      view: cloneView(view),
      cx: (pts[0].x + pts[1].x) / 2,
      cy: (pts[0].y + pts[1].y) / 2,
    };
    drag = null;
  }
  interacting = true;
}

function onPointerMove(event) {
  if (!pointers.has(event.pointerId) && event.pointerType === "mouse") {
    updateHoverFromEvent(event);
    return;
  }
  if (!pointers.has(event.pointerId)) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

  if (pointers.size === 2 && pinchStart) {
    const pts = [...pointers.values()];
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    const factor = pinchStart.dist / Math.max(dist, 1);
    const rect = canvas.getBoundingClientRect();
    const px = pinchStart.cx - rect.left;
    const py = pinchStart.cy - rect.top;
    const next = zoomAt(pinchStart.view, px, py, rect.width, rect.height, factor);
    const midX = (pts[0].x + pts[1].x) / 2;
    const midY = (pts[0].y + pts[1].y) / 2;
    const panned = panByPixels(next, midX - pinchStart.cx, midY - pinchStart.cy, rect.width, rect.height);
    commit(panned, { record: false, preview: true });
    return;
  }

  if (drag && pointers.size === 1) {
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.hypot(dx, dy) > 3) drag.moved = true;
    if (drag.moved) {
      const rect = canvas.getBoundingClientRect();
      const next = panByPixels(drag.view, dx, dy, rect.width, rect.height);
      commit(next, { record: false, preview: true });
    } else {
      updateHoverFromEvent(event);
    }
  }
}

function onPointerUp(event) {
  if (pointers.has(event.pointerId)) pointers.delete(event.pointerId);
  if (pointers.size < 2) pinchStart = null;

  if (drag && pointers.size === 0) {
    const wasDrag = drag.moved;
    const start = drag;
    drag = null;
    interacting = false;
    if (wasDrag) {
      history.push(view);
      syncControls();
      renderer.render(view, { preview: false });
    } else {
      handleClick(event, start);
    }
  } else if (pointers.size === 0) {
    interacting = false;
    history.push(view);
    syncControls();
    renderer.render(view, { preview: false });
  }
}

function handleClick(event) {
  const now = performance.now();
  const p = canvasPoint(event);
  const c = screenToComplex(p.px, p.py, p.width, p.height, view);
  ui.coords.textContent = formatComplex(c.x, c.y, 6);

  if (now - lastTap < 320) {
    const next = zoomAt(view, p.px, p.py, p.width, p.height, 0.55);
    commit(next, { record: true });
    lastTap = 0;
    return;
  }
  lastTap = now;

  if (view.family === FAMILIES.mandelbrot) {
    lockedC = { re: c.x, im: c.y };
    hoverC = { ...lockedC };
    view = { ...view, juliaRe: c.x, juliaIm: c.y };
    history.push(view);
    syncControls();
    scheduleJuliaPreview();
    renderer.render(view, { preview: false });
    return;
  }

  const next = zoomAt(view, p.px, p.py, p.width, p.height, 0.72);
  commit(next, { record: true });
}

function onWheel(event) {
  event.preventDefault();
  const p = canvasPoint(event);
  const factor = event.deltaY > 0 ? 1.12 : 0.88;
  const next = zoomAt(view, p.px, p.py, p.width, p.height, factor);
  interacting = true;
  commit(next, { record: false, preview: true });
  clearTimeout(onWheel.timer);
  onWheel.timer = setTimeout(() => {
    interacting = false;
    history.push(view);
    syncControls();
    renderer.render(view, { preview: false });
  }, 140);
}

function bind() {
  fillFamilySelect();
  fillPaletteSelect();
  renderBookmarkLists();
  syncControls();

  ui.family.addEventListener("change", () => {
    const next = defaultView(ui.family.value);
    next.palette = view.palette;
    next.phase = view.phase;
    if (ui.family.value === FAMILIES.julia) {
      next.juliaRe = lockedC.re;
      next.juliaIm = lockedC.im;
    }
    commit(next, { record: true });
  });

  ui.iter.addEventListener("input", () => {
    const next = cloneView(view);
    next.maxIter = Number(ui.iter.value);
    ui.iterValue.textContent = String(next.maxIter);
    commit(next, { record: false, preview: true });
  });
  ui.iter.addEventListener("change", () => {
    history.push(view);
    syncControls();
    renderer.render(view, { preview: false });
  });

  ui.palette.addEventListener("change", () => {
    const next = cloneView(view);
    next.palette = ui.palette.value;
    commit(next, { record: true });
  });

  ui.phase.addEventListener("input", () => {
    const next = cloneView(view);
    next.phase = Number(ui.phase.value);
    ui.phaseValue.textContent = next.phase.toFixed(2);
    commit(next, { record: false, preview: true });
  });
  ui.phase.addEventListener("change", () => {
    history.push(view);
    syncControls();
    renderer.render(view, { preview: false });
  });

  const applyJuliaInputs = () => {
    const re = Number(ui.juliaRe.value);
    const im = Number(ui.juliaIm.value);
    if (!Number.isFinite(re) || !Number.isFinite(im)) return;
    lockedC = { re, im };
    hoverC = { ...lockedC };
    const next = cloneView(view);
    next.juliaRe = re;
    next.juliaIm = im;
    commit(next, { record: true });
  };
  ui.juliaRe.addEventListener("change", applyJuliaInputs);
  ui.juliaIm.addEventListener("change", applyJuliaInputs);

  ui.promote.addEventListener("click", () => {
    const next = defaultView(FAMILIES.julia);
    next.juliaRe = lockedC.re;
    next.juliaIm = lockedC.im;
    next.palette = view.palette;
    next.phase = view.phase;
    next.maxIter = view.maxIter;
    commit(next, { record: true });
  });

  ui.undo.addEventListener("click", () => {
    const prev = history.undo();
    if (!prev) return;
    view = prev;
    lockedC = { re: view.juliaRe, im: view.juliaIm };
    hoverC = { ...lockedC };
    syncControls();
    renderer.render(view, { preview: false });
    if (view.family === FAMILIES.mandelbrot) scheduleJuliaPreview();
  });
  ui.redo.addEventListener("click", () => {
    const nxt = history.redo();
    if (!nxt) return;
    view = nxt;
    lockedC = { re: view.juliaRe, im: view.juliaIm };
    hoverC = { ...lockedC };
    syncControls();
    renderer.render(view, { preview: false });
    if (view.family === FAMILIES.mandelbrot) scheduleJuliaPreview();
  });

  ui.reset.addEventListener("click", () => {
    const next = defaultView(view.family);
    lockedC = { re: next.juliaRe, im: next.juliaIm };
    hoverC = { ...lockedC };
    commit(next, { record: true });
  });

  const zoomCenter = (factor) => {
    const rect = canvas.getBoundingClientRect();
    commit(zoomAt(view, rect.width / 2, rect.height / 2, rect.width, rect.height, factor), {
      record: true,
    });
  };
  ui.zoomIn.addEventListener("click", () => zoomCenter(0.7));
  ui.zoomOut.addEventListener("click", () => zoomCenter(1.35));

  ui.exportPng.addEventListener("click", async () => {
    ui.status.textContent = "正在导出高清织纹…";
    const width = 1920;
    const height = 1080;
    const blob = await exportPng(view, width, height);
    downloadBlob(blob, `fractal-loom-${view.family}-1920x1080.png`);
    ui.status.textContent = "高清 PNG 已导出";
  });

  ui.exportJson.addEventListener("click", () => {
    const doc = serializeDocument(view, customBookmarks);
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" });
    downloadBlob(blob, "fractal-loom-bookmarks.json");
    ui.status.textContent = "书签 JSON 已导出";
  });

  ui.importJson.addEventListener("change", async () => {
    const file = ui.importJson.files && ui.importJson.files[0];
    ui.importJson.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const doc = parseBookmarkJson(text);
      customBookmarks = doc.bookmarks;
      persistCustom();
      renderBookmarkLists();
      if (doc.view) {
        lockedC = { re: doc.view.juliaRe, im: doc.view.juliaIm };
        hoverC = { ...lockedC };
        commit(doc.view, { record: true });
      }
      ui.status.textContent = `已导入 ${doc.bookmarks.length} 枚书签`;
    } catch (err) {
      ui.status.textContent = `导入失败：${err.message}`;
    }
  });

  ui.saveBookmark.addEventListener("click", () => {
    try {
      const item = createCustomBookmark(ui.bookmarkName.value || "未名织纹", view);
      customBookmarks = [item, ...customBookmarks];
      persistCustom();
      ui.bookmarkName.value = "";
      renderBookmarkLists();
      ui.status.textContent = `已保存书签「${item.name}」`;
    } catch (err) {
      ui.status.textContent = err.message;
    }
  });

  ui.panelToggle.addEventListener("click", () => {
    const open = ui.sidebar.classList.toggle("open");
    ui.panelToggle.setAttribute("aria-expanded", open ? "true" : "false");
    if (open && view.family === FAMILIES.mandelbrot) {
      hoverC = { ...lockedC };
      scheduleJuliaPreview();
    }
  });

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("pointerleave", (event) => {
    if (!pointers.size) updateHoverFromEvent(event);
  });
  canvas.addEventListener("wheel", onWheel, { passive: false });

  window.addEventListener("keydown", (event) => {
    if (event.target && ["INPUT", "SELECT", "TEXTAREA"].includes(event.target.tagName)) return;
    const rect = canvas.getBoundingClientRect();
    if (event.key === "z" && (event.metaKey || event.ctrlKey) && !event.shiftKey) {
      event.preventDefault();
      ui.undo.click();
    } else if ((event.key === "y" && (event.metaKey || event.ctrlKey)) || (event.key === "z" && event.shiftKey && (event.metaKey || event.ctrlKey))) {
      event.preventDefault();
      ui.redo.click();
    } else if (event.key === "+" || event.key === "=") {
      zoomCenter(0.7);
    } else if (event.key === "-" || event.key === "_") {
      zoomCenter(1.35);
    } else if (event.key === "r" || event.key === "R") {
      ui.reset.click();
    } else if (event.key === "ArrowLeft") {
      commit(panByPixels(view, 40, 0, rect.width, rect.height), { record: true });
    } else if (event.key === "ArrowRight") {
      commit(panByPixels(view, -40, 0, rect.width, rect.height), { record: true });
    } else if (event.key === "ArrowUp") {
      commit(panByPixels(view, 0, 40, rect.width, rect.height), { record: true });
    } else if (event.key === "ArrowDown") {
      commit(panByPixels(view, 0, -40, rect.width, rect.height), { record: true });
    }
  });

  const relayout = () => {
    hoverC = { ...lockedC };
    drawWeave();
    renderer.render(view, { preview: interacting });
    if (view.family === FAMILIES.mandelbrot) scheduleJuliaPreview();
    updateMarker();
    ui.coords.textContent = formatComplex(view.centerX, view.centerY, 6);
  };
  window.addEventListener("resize", relayout);

  drawWeave();
  renderer.render(view, { preview: false });
  scheduleJuliaPreview();
}

bind();
