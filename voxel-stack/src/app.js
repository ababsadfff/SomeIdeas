import {
  PALETTES,
  STORAGE_KEY,
  addLayer,
  canRedo,
  canUndo,
  clearHistory,
  clearLayer,
  cloneVolume,
  countOccupied,
  createHistory,
  createVolume,
  deleteLayer,
  duplicateLayer,
  erasePixel,
  eyedrop,
  flipLayer,
  floodFill,
  getPalette,
  listPresets,
  loadPreset,
  paintPixel,
  paintStroke,
  parseProject,
  pushHistory,
  redo,
  serializeProject,
  shiftLayer,
  undo,
} from "./core/index.js";
import {
  createStudioState,
  downloadDataUrl,
  downloadText,
  exportSliceStripPng,
  exportTurntablePng,
  hitTestSlice,
  renderSliceEditor,
  renderTurntable,
} from "./renderer.js";

const TOOL_LABEL = {
  pencil: "铅笔",
  eraser: "橡皮",
  fill: "填充",
  eyedropper: "吸管",
};

const state = {
  name: "未命名堆叠",
  volume: createVolume(16, 16, 16),
  paletteId: "workshop",
  palette: [...getPalette("workshop").colors],
  layer: 0,
  color: 4,
  tool: "pencil",
  mirrorX: false,
  mirrorY: false,
  onion: true,
  grid: true,
  hover: null,
  history: createHistory(),
  studio: createStudioState(),
  drawing: false,
  lastPixel: null,
  rotating: false,
  lastPointer: null,
  sliceLayout: null,
};

const els = {
  slice: document.getElementById("slice-canvas"),
  turntable: document.getElementById("turntable-canvas"),
  logo: document.getElementById("logo"),
  swatches: document.getElementById("swatches"),
  paletteSelect: document.getElementById("palette-select"),
  presetList: document.getElementById("preset-list"),
  layerSlider: document.getElementById("layer-slider"),
  layerCaption: document.getElementById("layer-caption"),
  thumbs: document.getElementById("layer-thumbs"),
  colorLabel: document.getElementById("color-label"),
  statusTool: document.getElementById("status-tool"),
  statusPos: document.getElementById("status-pos"),
  statusSize: document.getElementById("status-size"),
  statusMsg: document.getElementById("status-msg"),
  newDialog: document.getElementById("new-dialog"),
};

function setStatus(message) {
  els.statusMsg.textContent = message;
}

function commit() {
  pushHistory(state.history, state.volume, state.layer);
}

function afterMutate(message) {
  persistLocal(false);
  refreshChrome();
  drawAll();
  if (message) setStatus(message);
}

function persistLocal(announce) {
  try {
    const payload = serializeProject(state);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    if (announce) setStatus("已保存到浏览器本地存储。");
  } catch {
    if (announce) setStatus("本地保存失败，请改用导出 JSON。");
  }
}

function richestLayer(volume) {
  let best = 0;
  let bestCount = -1;
  for (let z = 0; z < volume.height; z += 1) {
    let count = 0;
    for (let y = 0; y < volume.depth; y += 1) {
      for (let x = 0; x < volume.width; x += 1) {
        if (volume.data[z * volume.width * volume.depth + y * volume.width + x]) count += 1;
      }
    }
    if (count > bestCount) {
      bestCount = count;
      best = z;
    }
  }
  return best;
}

function applyProject(project, message) {
  state.name = project.name;
  state.volume = project.volume;
  state.palette = [...project.palette];
  state.paletteId = project.paletteId;
  const fallback = richestLayer(project.volume);
  state.layer = Math.max(0, Math.min(project.layer ?? fallback, project.volume.height - 1));
  state.color = Math.min(state.color, state.palette.length - 1) || 1;
  clearHistory(state.history);
  refreshChrome();
  drawAll();
  persistLocal(false);
  if (message) setStatus(message);
}

function newVolume(kind) {
  const spec = kind === 24 || kind === "24" ? [24, 24, 20] : [16, 16, 16];
  state.volume = createVolume(spec[0], spec[1], spec[2]);
  state.layer = 0;
  state.name = "未命名堆叠";
  clearHistory(state.history);
  afterMutate(`已新建 ${spec[0]}×${spec[1]}×${spec[2]} 空白堆叠。`);
}

function refreshChrome() {
  els.layerSlider.max = String(state.volume.height - 1);
  els.layerSlider.value = String(state.layer);
  els.layerCaption.textContent = `第 ${state.layer + 1} / ${state.volume.height} 层`;
  els.statusTool.textContent = `工具：${TOOL_LABEL[state.tool]}`;
  els.statusSize.textContent = `尺寸：${state.volume.width}×${state.volume.depth}×${state.volume.height}`;
  els.colorLabel.textContent = state.palette[state.color] || "透明";
  document.getElementById("btn-undo").disabled = !canUndo(state.history);
  document.getElementById("btn-redo").disabled = !canRedo(state.history);
  renderSwatches();
  renderThumbs();
}

function renderSwatches() {
  els.swatches.innerHTML = "";
  state.palette.forEach((hex, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `swatch${index === state.color ? " selected" : ""}${index === 0 ? " empty" : ""}`;
    btn.style.background = index === 0 ? "" : hex;
    btn.title = index === 0 ? "透明 / 橡皮色" : hex;
    btn.setAttribute("aria-label", btn.title);
    btn.addEventListener("click", () => {
      state.color = index;
      refreshChrome();
    });
    els.swatches.appendChild(btn);
  });
}

function renderThumbs() {
  els.thumbs.innerHTML = "";
  for (let z = 0; z < state.volume.height; z += 1) {
    const canvas = document.createElement("canvas");
    canvas.width = state.volume.width;
    canvas.height = state.volume.depth;
    canvas.className = `thumb${z === state.layer ? " active" : ""}`;
    canvas.title = `第 ${z + 1} 层`;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < state.volume.depth; y += 1) {
      for (let x = 0; x < state.volume.width; x += 1) {
        const color = state.volume.data[z * state.volume.width * state.volume.depth + y * state.volume.width + x];
        ctx.fillStyle = color === 0 ? "#1a201a" : state.palette[color];
        ctx.fillRect(x, y, 1, 1);
      }
    }
    canvas.addEventListener("click", () => {
      state.layer = z;
      refreshChrome();
      drawAll();
    });
    els.thumbs.appendChild(canvas);
  }
}

function drawLogo(t) {
  const ctx = els.logo.getContext("2d");
  ctx.clearRect(0, 0, 42, 42);
  ctx.fillStyle = "#1b221c";
  ctx.fillRect(0, 0, 42, 42);
  for (let i = 0; i < 4; i += 1) {
    ctx.save();
    ctx.translate(21, 24 - i * 5);
    ctx.rotate(t * 0.6);
    ctx.fillStyle = ["#8a5a32", "#c48a4a", "#e8c48a", "#f4ead4"][i];
    ctx.fillRect(-10 + i, -4, 20 - i * 2, 6);
    ctx.restore();
  }
}

function drawAll() {
  state.sliceLayout = renderSliceEditor(els.slice, state.volume, state.palette, state.layer, {
    onion: state.onion,
    grid: state.grid,
    mirrorX: state.mirrorX,
    mirrorY: state.mirrorY,
    hover: state.hover,
  });
  renderTurntable(els.turntable, state.volume, state.palette, state.studio);
}

function paintOptions() {
  return { mirrorX: state.mirrorX, mirrorY: state.mirrorY };
}

function inSlice(x, y) {
  return x >= 0 && y >= 0 && x < state.volume.width && y < state.volume.depth;
}

function applyTool(x, y, continued) {
  if (!inSlice(x, y)) return;
  if (state.tool === "eyedropper") {
    const picked = eyedrop(state.volume, state.layer, x, y);
    state.color = picked;
    refreshChrome();
    setStatus(picked === 0 ? "吸取到透明。" : `吸取颜色 ${state.palette[picked]}`);
    return;
  }

  if (!continued) commit();

  if (state.tool === "fill") {
    floodFill(state.volume, state.layer, x, y, state.color, paintOptions());
    afterMutate("已填充当前连通区域。");
    return;
  }

  if (state.tool === "eraser") {
    if (continued && state.lastPixel) {
      paintStroke(state.volume, state.layer, state.lastPixel.x, state.lastPixel.y, x, y, 0, paintOptions());
    } else {
      erasePixel(state.volume, state.layer, x, y, paintOptions());
    }
  } else if (continued && state.lastPixel) {
    paintStroke(state.volume, state.layer, state.lastPixel.x, state.lastPixel.y, x, y, state.color, paintOptions());
  } else {
    paintPixel(state.volume, state.layer, x, y, state.color, paintOptions());
  }

  state.lastPixel = { x, y };
  persistLocal(false);
  refreshChrome();
  drawAll();
}

function bindSlice() {
  const canvas = els.slice;
  const locate = (event) => {
    if (!state.sliceLayout) return { x: -1, y: -1 };
    return hitTestSlice(state.sliceLayout, event.clientX, event.clientY, canvas);
  };

  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    const p = locate(event);
    state.drawing = true;
    state.lastPixel = null;
    applyTool(p.x, p.y, false);
  });
  canvas.addEventListener("pointermove", (event) => {
    const p = locate(event);
    state.hover = inSlice(p.x, p.y) ? p : null;
    els.statusPos.textContent = state.hover ? `坐标：${p.x}, ${p.y}` : "坐标：—";
    if (state.drawing && (state.tool === "pencil" || state.tool === "eraser")) {
      applyTool(p.x, p.y, true);
    } else {
      drawAll();
    }
  });
  const endDraw = () => {
    state.drawing = false;
    state.lastPixel = null;
  };
  canvas.addEventListener("pointerup", endDraw);
  canvas.addEventListener("pointercancel", endDraw);
  canvas.addEventListener("pointerleave", () => {
    state.hover = null;
  });
}

function bindTurntable() {
  const canvas = els.turntable;
  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    state.rotating = true;
    state.lastPointer = { x: event.clientX, y: event.clientY };
    state.studio.autoSpin = false;
    document.getElementById("auto-spin").checked = false;
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!state.rotating || !state.lastPointer) return;
    const dx = event.clientX - state.lastPointer.x;
    const dy = event.clientY - state.lastPointer.y;
    state.studio.yaw += dx * 0.01;
    const pitchDeg = (state.studio.pitch * 180) / Math.PI + dy * 0.25;
    const clamped = Math.max(20, Math.min(78, pitchDeg));
    state.studio.pitch = (clamped * Math.PI) / 180;
    document.getElementById("pitch").value = String(Math.round(clamped));
    state.lastPointer = { x: event.clientX, y: event.clientY };
    drawAll();
  });
  const stop = () => {
    state.rotating = false;
    state.lastPointer = null;
  };
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      state.studio.zoom = Math.max(0.55, Math.min(2.2, state.studio.zoom + (event.deltaY > 0 ? -0.08 : 0.08)));
      drawAll();
    },
    { passive: false },
  );
}

function bindUi() {
  document.querySelectorAll(".tool").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.tool = btn.dataset.tool;
      document.querySelectorAll(".tool").forEach((el) => el.classList.toggle("active", el === btn));
      refreshChrome();
    });
  });

  document.getElementById("mirror-x").addEventListener("change", (e) => {
    state.mirrorX = e.target.checked;
    drawAll();
  });
  document.getElementById("mirror-y").addEventListener("change", (e) => {
    state.mirrorY = e.target.checked;
    drawAll();
  });
  document.getElementById("onion").addEventListener("change", (e) => {
    state.onion = e.target.checked;
    drawAll();
  });
  document.getElementById("grid").addEventListener("change", (e) => {
    state.grid = e.target.checked;
    drawAll();
  });

  PALETTES.forEach((palette) => {
    const opt = document.createElement("option");
    opt.value = palette.id;
    opt.textContent = palette.name;
    els.paletteSelect.appendChild(opt);
  });
  els.paletteSelect.value = state.paletteId;
  els.paletteSelect.addEventListener("change", () => {
    const palette = getPalette(els.paletteSelect.value);
    state.paletteId = palette.id;
    state.palette = [...palette.colors];
    state.color = Math.min(state.color, state.palette.length - 1);
    persistLocal(false);
    refreshChrome();
    drawAll();
    setStatus(`已切换色板：${palette.name}`);
  });

  listPresets().forEach((preset) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = preset.name;
    btn.addEventListener("click", () => {
      const loaded = loadPreset(preset.id);
      if (!loaded) return;
      applyProject(
        {
          name: loaded.name,
          volume: loaded.volume,
          palette: loaded.palette,
          paletteId: loaded.paletteId,
          layer: richestLayer(loaded.volume),
        },
        `已载入预设「${loaded.name}」。`,
      );
    });
    els.presetList.appendChild(btn);
  });

  document.querySelectorAll("[data-size]").forEach((btn) => {
    btn.addEventListener("click", () => newVolume(btn.dataset.size.startsWith("24") ? 24 : 16));
  });

  els.layerSlider.addEventListener("input", () => {
    state.layer = Number(els.layerSlider.value);
    refreshChrome();
    drawAll();
  });
  document.getElementById("btn-layer-prev").addEventListener("click", () => {
    state.layer = Math.max(0, state.layer - 1);
    refreshChrome();
    drawAll();
  });
  document.getElementById("btn-layer-next").addEventListener("click", () => {
    state.layer = Math.min(state.volume.height - 1, state.layer + 1);
    refreshChrome();
    drawAll();
  });

  const layerAction = (fn, message) => {
    commit();
    const result = fn();
    state.volume = result.volume;
    state.layer = result.layer;
    afterMutate(result.changed ? message : "当前图层无法执行该操作。");
  };

  document.getElementById("btn-add-layer").addEventListener("click", () => {
    layerAction(() => addLayer(state.volume, state.layer + 1), "已在上方添加空层。");
  });
  document.getElementById("btn-dup-layer").addEventListener("click", () => {
    layerAction(() => duplicateLayer(state.volume, state.layer), "已复制当前层。");
  });
  document.getElementById("btn-del-layer").addEventListener("click", () => {
    layerAction(() => deleteLayer(state.volume, state.layer), "已删除当前层。");
  });
  document.getElementById("btn-shift-down").addEventListener("click", () => {
    layerAction(() => shiftLayer(state.volume, state.layer, -1), "已下移当前层。");
  });
  document.getElementById("btn-shift-up").addEventListener("click", () => {
    layerAction(() => shiftLayer(state.volume, state.layer, 1), "已上移当前层。");
  });
  document.getElementById("btn-flip-x").addEventListener("click", () => {
    layerAction(() => flipLayer(state.volume, state.layer, "x"), "已水平翻转当前层。");
  });
  document.getElementById("btn-flip-y").addEventListener("click", () => {
    layerAction(() => flipLayer(state.volume, state.layer, "y"), "已垂直翻转当前层。");
  });
  document.getElementById("btn-clear-layer").addEventListener("click", () => {
    layerAction(() => clearLayer(state.volume, state.layer), "已清空当前层。");
  });

  document.getElementById("btn-undo").addEventListener("click", () => {
    const result = undo(state.history, state.volume, state.layer);
    if (!result.changed) return;
    state.volume = result.volume;
    state.layer = result.layer;
    afterMutate("已撤销。");
  });
  document.getElementById("btn-redo").addEventListener("click", () => {
    const result = redo(state.history, state.volume, state.layer);
    if (!result.changed) return;
    state.volume = result.volume;
    state.layer = result.layer;
    afterMutate("已重做。");
  });

  document.getElementById("pitch").addEventListener("input", (e) => {
    state.studio.pitch = (Number(e.target.value) * Math.PI) / 180;
    drawAll();
  });
  document.getElementById("sun-az").addEventListener("input", (e) => {
    state.studio.sunAzimuth = Number(e.target.value);
    drawAll();
  });
  document.getElementById("sun-el").addEventListener("input", (e) => {
    state.studio.sunElevation = Number(e.target.value);
    drawAll();
  });
  document.getElementById("ambient").addEventListener("input", (e) => {
    state.studio.ambient = Number(e.target.value) / 100;
    drawAll();
  });
  document.getElementById("auto-spin").addEventListener("change", (e) => {
    state.studio.autoSpin = e.target.checked;
  });
  document.getElementById("shadow").addEventListener("change", (e) => {
    state.studio.showShadow = e.target.checked;
    drawAll();
  });

  document.getElementById("btn-new").addEventListener("click", () => els.newDialog.showModal());
  els.newDialog.addEventListener("close", () => {
    if (els.newDialog.returnValue === "16" || els.newDialog.returnValue === "24") {
      newVolume(els.newDialog.returnValue);
    }
  });

  document.getElementById("btn-save-local").addEventListener("click", () => persistLocal(true));
  document.getElementById("btn-load-local").addEventListener("click", () => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      setStatus("本地还没有存档。");
      return;
    }
    const parsed = parseProject(raw);
    if (!parsed.ok) {
      setStatus(`本地存档无效：${parsed.errors[0]}`);
      return;
    }
    applyProject(parsed.project, "已从本地存储读取。");
  });

  document.getElementById("btn-export-json").addEventListener("click", () => {
    downloadText(JSON.stringify(serializeProject(state), null, 2), "voxel-stack.json");
    setStatus("已导出 JSON。");
  });
  document.getElementById("file-json").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const text = await file.text();
    const parsed = parseProject(text);
    if (!parsed.ok) {
      setStatus(`导入失败：${parsed.errors[0]}`);
      return;
    }
    applyProject(parsed.project, `已导入「${parsed.project.name}」。`);
  });

  document.getElementById("btn-export-png").addEventListener("click", () => {
    renderTurntable(els.turntable, state.volume, state.palette, state.studio);
    downloadDataUrl(exportTurntablePng(els.turntable), "voxel-stack-turntable.png");
    setStatus("已导出转台快照 PNG。");
  });
  document.getElementById("btn-export-strip").addEventListener("click", () => {
    const strip = exportSliceStripPng(state.volume, state.palette);
    downloadDataUrl(strip.dataUrl, "voxel-stack-slices.png");
    setStatus(`已导出切片精灵表 ${strip.width}×${strip.height}。`);
  });

  window.addEventListener("keydown", (event) => {
    if (event.target.matches("input, select, textarea")) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && key === "z") {
      event.preventDefault();
      document.getElementById(event.shiftKey ? "btn-redo" : "btn-undo").click();
    } else if ((event.ctrlKey || event.metaKey) && key === "y") {
      event.preventDefault();
      document.getElementById("btn-redo").click();
    } else if (key === "b") document.querySelector('[data-tool="pencil"]').click();
    else if (key === "e") document.querySelector('[data-tool="eraser"]').click();
    else if (key === "g") document.querySelector('[data-tool="fill"]').click();
    else if (key === "i") document.querySelector('[data-tool="eyedropper"]').click();
    else if (key === "[") document.getElementById("btn-layer-prev").click();
    else if (key === "]") document.getElementById("btn-layer-next").click();
  });

  window.addEventListener("resize", () => drawAll());
}

function restoreIfAny() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    const preset = loadPreset("treehouse");
    applyProject(
      {
        name: preset.name,
        volume: preset.volume,
        palette: preset.palette,
        paletteId: preset.paletteId,
          layer: 10,
      },
      "欢迎来到堆叠像素引擎。已载入「像素小树屋」。",
    );
    return;
  }
  const parsed = parseProject(raw);
  if (parsed.ok) applyProject(parsed.project, "已恢复上次的本地作品。");
}

function tick(now) {
  if (state.studio.autoSpin && !state.rotating) {
    state.studio.yaw += 0.008 * state.studio.spinSpeed * 2.2;
    renderTurntable(els.turntable, state.volume, state.palette, state.studio);
  }
  drawLogo(now / 1000);
  requestAnimationFrame(tick);
}

state.studio.pitch = (53 * Math.PI) / 180;
bindSlice();
bindTurntable();
bindUi();
restoreIfAny();
refreshChrome();
drawAll();
requestAnimationFrame(tick);

window.VoxelStack = {
  state,
  countOccupied: () => countOccupied(state.volume),
  cloneVolume: () => cloneVolume(state.volume),
};
