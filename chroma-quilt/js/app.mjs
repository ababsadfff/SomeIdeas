import { contrastInk, relativeLuminance, rgbToHex } from "./color.mjs";
import { CURATED_PALETTES, cloneCorners, validatePalette } from "./palettes.mjs";
import { GRID_SIZES } from "./quilt.mjs";
import {
  ANCHOR_MODES,
  createPuzzle,
  findHint,
  isSolved,
  puzzleStats,
  redo,
  trySwap,
  undo,
} from "./puzzle.mjs";
import {
  exportPaletteJson,
  importPaletteJson,
  loadBestRecords,
  loadCustomPalettes,
  loadSettings,
  recordKey,
  saveBestRecord,
  saveCustomPalette,
  saveSettings,
} from "./storage.mjs";
import {
  WALLPAPER_PRESETS,
  downloadCanvasPng,
  paintWallpaper,
  renderWallpaperCanvas,
} from "./wallpaper.mjs";

const ANCHOR_LABELS = {
  corners: "四角锚定",
  frame: "画框锚定",
  cross: "十字锚定",
};

const store = window.localStorage;

const state = {
  palette: CURATED_PALETTES[0],
  size: 5,
  anchorMode: "corners",
  space: "oklab",
  assistLuma: false,
  assistCoord: false,
  puzzle: null,
  selected: null,
  hint: null,
  previewOpen: false,
  customPalettes: [],
};

const els = {
  quilt: document.getElementById("quilt"),
  paletteGrid: document.getElementById("palette-grid"),
  sizeRow: document.getElementById("size-row"),
  anchorRow: document.getElementById("anchor-row"),
  plaqueTitle: document.getElementById("plaque-title"),
  plaqueCaption: document.getElementById("plaque-caption"),
  plaqueMeta: document.getElementById("plaque-meta"),
  plaqueBest: document.getElementById("plaque-best"),
  winBanner: document.getElementById("win-banner"),
  statMoves: document.getElementById("stat-moves"),
  statAccuracy: document.getElementById("stat-accuracy"),
  statLeft: document.getElementById("stat-left"),
  playStatus: document.getElementById("play-status"),
  customStatus: document.getElementById("custom-status"),
  customName: document.getElementById("custom-name"),
  assistLuma: document.getElementById("assist-luma"),
  assistCoord: document.getElementById("assist-coord"),
  previewMask: document.getElementById("preview-mask"),
  previewCanvas: document.getElementById("preview-canvas"),
  jsonFile: document.getElementById("json-file"),
  corners: {
    tl: document.getElementById("corner-tl"),
    tr: document.getElementById("corner-tr"),
    bl: document.getElementById("corner-bl"),
    br: document.getElementById("corner-br"),
  },
};

function currentCorners() {
  return cloneCorners(state.palette.corners);
}

function persistSettings() {
  saveSettings(store, {
    paletteId: state.palette.id,
    size: state.size,
    anchorMode: state.anchorMode,
    assistLuma: state.assistLuma,
    assistCoord: state.assistCoord,
    customCorners: currentCorners(),
    customName: state.palette.custom ? state.palette.name : els.customName.value,
  });
}

function setStatus(node, text, kind = "") {
  node.textContent = text;
  node.className = `status ${kind}`.trim();
}

function startPuzzle() {
  state.puzzle = createPuzzle({
    size: state.size,
    corners: currentCorners(),
    anchorMode: state.anchorMode,
    space: state.space,
  });
  state.selected = null;
  state.hint = null;
  persistSettings();
  renderAll();
}

function bestLabel() {
  const records = loadBestRecords(store);
  const best = records[recordKey({
    paletteId: state.palette.id,
    size: state.size,
    anchorMode: state.anchorMode,
  })];
  return best ? `最佳纪录：${best.moves} 步` : "最佳纪录：尚无";
}

function renderPalettes() {
  const palettes = [...CURATED_PALETTES, ...state.customPalettes];
  els.paletteGrid.innerHTML = "";
  for (const palette of palettes) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `palette-card${palette.id === state.palette.id ? " active" : ""}`;
    btn.dataset.paletteId = palette.id;
    const swatch = document.createElement("div");
    swatch.className = "swatch";
    for (const key of ["tl", "tr", "bl", "br"]) {
      const cell = document.createElement("i");
      cell.style.background = palette.corners[key];
      swatch.appendChild(cell);
    }
    const text = document.createElement("div");
    const name = document.createElement("span");
    name.textContent = palette.name;
    const caption = document.createElement("small");
    caption.textContent = palette.caption;
    text.append(name, caption);
    btn.append(swatch, text);
    btn.addEventListener("click", () => {
      state.palette = palette;
      syncCornerInputs();
      startPuzzle();
    });
    els.paletteGrid.appendChild(btn);
  }
}

function renderChips() {
  els.sizeRow.innerHTML = "";
  for (const size of GRID_SIZES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip${state.size === size ? " active" : ""}`;
    btn.textContent = `${size}×${size}`;
    btn.addEventListener("click", () => {
      state.size = size;
      startPuzzle();
    });
    els.sizeRow.appendChild(btn);
  }

  els.anchorRow.innerHTML = "";
  for (const mode of ANCHOR_MODES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip${state.anchorMode === mode ? " active" : ""}`;
    btn.textContent = ANCHOR_LABELS[mode];
    btn.addEventListener("click", () => {
      state.anchorMode = mode;
      startPuzzle();
    });
    els.anchorRow.appendChild(btn);
  }
}

function tileLabel(cell, index) {
  const row = Math.floor(index / state.size) + 1;
  const col = (index % state.size) + 1;
  const luma = Math.round(relativeLuminance(cell.rgb) * 100);
  const bits = [`第${row}行第${col}列`];
  if (cell.anchored) bits.push("锚定");
  if (state.assistLuma) bits.push(`明度 ${luma}`);
  return bits.join("，");
}

function renderQuilt() {
  const { board, size } = state.puzzle;
  const solved = isSolved(board);
  els.quilt.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
  els.quilt.classList.toggle("solved", solved);
  els.quilt.innerHTML = "";

  board.forEach((cell, index) => {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "tile";
    tile.dataset.index = String(index);
    tile.style.background = cell.hex || rgbToHex(cell.rgb);
    tile.style.color = contrastInk(cell.rgb);
    if (cell.anchored) tile.classList.add("anchored");
    else tile.classList.add("movable");
    if (state.selected === index) tile.classList.add("selected");
    if (state.hint?.from === index) tile.classList.add("hint-from");
    if (state.hint?.to === index) tile.classList.add("hint-to");
    tile.setAttribute("aria-label", tileLabel(cell, index));
    tile.setAttribute("role", "gridcell");

    if (state.assistLuma || state.assistCoord) {
      const mark = document.createElement("span");
      mark.className = "mark";
      const left = document.createElement("span");
      const right = document.createElement("span");
      if (state.assistCoord) {
        const row = Math.floor(index / size) + 1;
        const col = (index % size) + 1;
        left.textContent = `${row}${String.fromCharCode(64 + col)}`;
      }
      if (state.assistLuma) {
        right.textContent = String(Math.round(relativeLuminance(cell.rgb) * 100));
      }
      mark.append(left, right);
      tile.appendChild(mark);
    }
    els.quilt.appendChild(tile);
  });
}

function renderHud() {
  const stats = puzzleStats(state.puzzle);
  els.statMoves.textContent = String(stats.moves);
  els.statAccuracy.textContent = `${Math.round(stats.accuracy * 100)}%`;
  els.statLeft.textContent = String(stats.misplaced);
  els.plaqueTitle.textContent = state.palette.name;
  els.plaqueCaption.textContent = state.palette.caption;
  els.plaqueMeta.textContent = `${state.size}×${state.size} · ${ANCHOR_LABELS[state.anchorMode]} · OKLab`;
  els.plaqueBest.textContent = bestLabel();
  els.winBanner.classList.toggle("show", stats.solved);

  const canExport = stats.solved || state.previewOpen;
  document.getElementById("btn-export-desktop").disabled = !canExport;
  document.getElementById("btn-export-mobile").disabled = !canExport;
  document.getElementById("btn-undo").disabled = state.puzzle.history.length === 0;
  document.getElementById("btn-redo").disabled = state.puzzle.future.length === 0;
  document.getElementById("btn-hint").disabled = stats.solved;
}

function renderAll() {
  renderPalettes();
  renderChips();
  renderQuilt();
  renderHud();
}

function applySwap(from, to) {
  const result = trySwap(state.puzzle, from, to);
  if (!result.ok) {
    setStatus(els.playStatus, "锚定色块不可移动，请选择两块可移动的色块。", "err");
    return;
  }
  state.puzzle = result.puzzle;
  state.selected = null;
  state.hint = null;
  const stats = puzzleStats(state.puzzle);
  if (stats.solved) {
    const saved = saveBestRecord(
      store,
      { paletteId: state.palette.id, size: state.size, anchorMode: state.anchorMode },
      { moves: stats.moves, accuracy: stats.accuracy },
    );
    setStatus(
      els.playStatus,
      saved.updated ? `修复完成，新的最佳纪录：${stats.moves} 步。` : `修复完成，共用 ${stats.moves} 步。`,
      "ok",
    );
  } else {
    setStatus(els.playStatus, "已交换两块色块。继续让过渡重新变得平滑。");
  }
  renderQuilt();
  renderHud();
}

function onTileActivate(index) {
  const cell = state.puzzle.board[index];
  if (cell.anchored) {
    setStatus(els.playStatus, "这块是锚定色，请从可移动色块开始。", "err");
    return;
  }
  if (state.selected === null) {
    state.selected = index;
    setStatus(els.playStatus, "已选中一块，再点另一块即可交换。");
    renderQuilt();
    return;
  }
  if (state.selected === index) {
    state.selected = null;
    renderQuilt();
    return;
  }
  applySwap(state.selected, index);
}

function bindQuiltPointer() {
  let dragFrom = null;
  let startX = 0;
  let startY = 0;
  let dragged = false;

  els.quilt.addEventListener("pointerdown", (event) => {
    const tile = event.target.closest(".tile");
    if (!tile) return;
    dragFrom = Number(tile.dataset.index);
    startX = event.clientX;
    startY = event.clientY;
    dragged = false;
    tile.setPointerCapture?.(event.pointerId);
  });

  els.quilt.addEventListener("pointermove", (event) => {
    if (dragFrom === null) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (Math.hypot(dx, dy) > 8) dragged = true;
  });

  els.quilt.addEventListener("pointerup", (event) => {
    if (dragFrom === null) return;
    const from = dragFrom;
    dragFrom = null;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest(".tile");
    if (dragged && target) {
      const to = Number(target.dataset.index);
      if (from !== to) applySwap(from, to);
      return;
    }
    if (!dragged) onTileActivate(from);
  });

  els.quilt.addEventListener("pointercancel", () => {
    dragFrom = null;
    dragged = false;
  });
}

function syncCornerInputs() {
  const corners = currentCorners();
  for (const key of ["tl", "tr", "bl", "br"]) {
    els.corners[key].value = corners[key];
  }
  if (state.palette.custom) els.customName.value = state.palette.name;
}

function readCustomPalette() {
  return validatePalette({
    name: els.customName.value,
    corners: {
      tl: els.corners.tl.value,
      tr: els.corners.tr.value,
      bl: els.corners.bl.value,
      br: els.corners.br.value,
    },
  });
}

function downloadText(filename, text) {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

async function exportWallpaper(preset) {
  const stats = puzzleStats(state.puzzle);
  if (!stats.solved && !state.previewOpen) {
    setStatus(els.playStatus, "请先完成拼图，或打开完成稿预览后再导出。", "err");
    return;
  }
  const canvas = renderWallpaperCanvas(currentCorners(), preset, state.space);
  const spec = WALLPAPER_PRESETS[preset];
  const filename = `chroma-quilt-${state.palette.id}-${spec.width}x${spec.height}.png`;
  await downloadCanvasPng(canvas, filename);
  setStatus(els.playStatus, `已导出 ${spec.label} 壁纸。`, "ok");
}

function openPreview() {
  state.previewOpen = true;
  const canvas = els.previewCanvas;
  const mobile = window.matchMedia("(max-width: 720px)").matches;
  canvas.width = mobile ? 540 : 960;
  canvas.height = mobile ? 960 : 540;
  const ctx = canvas.getContext("2d");
  paintWallpaper(ctx, canvas.width, canvas.height, currentCorners(), state.space);
  els.previewMask.classList.add("show");
  renderHud();
}

function closePreview() {
  state.previewOpen = false;
  els.previewMask.classList.remove("show");
  renderHud();
}

function restoreSettings() {
  const settings = loadSettings(store);
  state.customPalettes = loadCustomPalettes(store);
  const all = [...CURATED_PALETTES, ...state.customPalettes];
  if (settings.paletteId) {
    state.palette = all.find((item) => item.id === settings.paletteId) ?? state.palette;
  }
  if (GRID_SIZES.includes(settings.size)) state.size = settings.size;
  if (ANCHOR_MODES.includes(settings.anchorMode)) state.anchorMode = settings.anchorMode;
  state.assistLuma = Boolean(settings.assistLuma);
  state.assistCoord = Boolean(settings.assistCoord);
  els.assistLuma.checked = state.assistLuma;
  els.assistCoord.checked = state.assistCoord;
}

function bindUi() {
  bindQuiltPointer();

  document.getElementById("btn-undo").addEventListener("click", () => {
    const result = undo(state.puzzle);
    if (!result.ok) return;
    state.puzzle = result.puzzle;
    state.selected = null;
    setStatus(els.playStatus, "已撤销上一步。");
    renderQuilt();
    renderHud();
  });

  document.getElementById("btn-redo").addEventListener("click", () => {
    const result = redo(state.puzzle);
    if (!result.ok) return;
    state.puzzle = result.puzzle;
    state.selected = null;
    setStatus(els.playStatus, "已重做一步。");
    renderQuilt();
    renderHud();
  });

  document.getElementById("btn-hint").addEventListener("click", () => {
    const hint = findHint(state.puzzle.board);
    if (!hint) {
      setStatus(els.playStatus, "画面已经完整，无需提示。", "ok");
      return;
    }
    state.hint = hint;
    state.selected = null;
    setStatus(els.playStatus, "提示：将高亮的两块对调，可让其中一块归位。");
    renderQuilt();
  });

  document.getElementById("btn-scramble").addEventListener("click", () => {
    startPuzzle();
    setStatus(els.playStatus, "已重新打乱可移动色块。");
  });

  document.getElementById("btn-preview").addEventListener("click", openPreview);
  document.getElementById("btn-close-preview").addEventListener("click", closePreview);
  els.previewMask.addEventListener("click", (event) => {
    if (event.target === els.previewMask) closePreview();
  });

  document.getElementById("btn-export-desktop").addEventListener("click", () => {
    exportWallpaper("desktop").catch((error) => setStatus(els.playStatus, error.message, "err"));
  });
  document.getElementById("btn-export-mobile").addEventListener("click", () => {
    exportWallpaper("mobile").catch((error) => setStatus(els.playStatus, error.message, "err"));
  });

  els.assistLuma.addEventListener("change", () => {
    state.assistLuma = els.assistLuma.checked;
    persistSettings();
    renderQuilt();
  });
  els.assistCoord.addEventListener("change", () => {
    state.assistCoord = els.assistCoord.checked;
    persistSettings();
    renderQuilt();
  });

  document.getElementById("btn-apply-custom").addEventListener("click", () => {
    const checked = readCustomPalette();
    if (!checked.ok) {
      setStatus(els.customStatus, checked.error, "err");
      return;
    }
    const saved = saveCustomPalette(store, checked.palette);
    state.customPalettes = saved.palettes;
    state.palette = saved.palette;
    startPuzzle();
    setStatus(els.customStatus, "已应用并保存自定义四角色谱。", "ok");
  });

  document.getElementById("btn-save-json").addEventListener("click", () => {
    const checked = readCustomPalette();
    if (!checked.ok) {
      setStatus(els.customStatus, checked.error, "err");
      return;
    }
    downloadText("chroma-quilt-palette.json", exportPaletteJson(checked.palette));
    setStatus(els.customStatus, "已导出调色板 JSON。", "ok");
  });

  document.getElementById("btn-load-json").addEventListener("click", () => {
    els.jsonFile.click();
  });

  els.jsonFile.addEventListener("change", async () => {
    const file = els.jsonFile.files?.[0];
    els.jsonFile.value = "";
    if (!file) return;
    const text = await file.text();
    const parsed = importPaletteJson(text);
    if (!parsed.ok) {
      setStatus(els.customStatus, parsed.error, "err");
      return;
    }
    const saved = saveCustomPalette(store, parsed.palette);
    state.customPalettes = saved.palettes;
    state.palette = saved.palette;
    syncCornerInputs();
    startPuzzle();
    setStatus(els.customStatus, `已载入「${saved.palette.name}」。`, "ok");
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.previewOpen) closePreview();
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      document.getElementById(event.shiftKey ? "btn-redo" : "btn-undo").click();
    }
  });
}

restoreSettings();
syncCornerInputs();
bindUi();
startPuzzle();
