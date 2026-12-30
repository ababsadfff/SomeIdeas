import {
  clampAnnotation,
  createHistory,
  findAnnotationAt,
  moveAnnotation,
  nextCalloutNumber,
  pushHistory,
  redoHistory,
  undoHistory,
} from './annotations.js';
import { BACKGROUNDS } from './backgrounds.js';
import { FRAME_IDS, FRAME_LABELS } from './frames.js';
import { ASPECT_LABELS } from './geometry.js';
import {
  createDefaultStyle,
  exportPresetJson,
  importPresetJson,
  loadPresetsFromStorage,
  sanitizeStyle,
  savePresetsToStorage,
  upsertPreset,
} from './presets.js';
import { renderMockup } from './renderer.js';
import { SAMPLE_IDS, SAMPLE_LABELS, createSampleCanvas } from './samples.js';

const canvas = document.getElementById('stage');
const ctxStatus = document.getElementById('status');
const fileInput = document.getElementById('file-input');
const dropOverlay = document.getElementById('drop-overlay');

const state = {
  image: null,
  style: createDefaultStyle(),
  annotations: [],
  history: createHistory(),
  tool: 'select',
  selectedId: null,
  draft: null,
  drawStart: null,
  drag: null,
  exportScale: 2,
  presets: loadPresetsFromStorage(window.localStorage),
};

function setStatus(message) {
  ctxStatus.textContent = message;
}

function snapshotAnnotations() {
  return state.annotations.map((item) => ({ ...item }));
}

function commitAnnotations(next) {
  state.history = pushHistory(state.history, snapshotAnnotations());
  state.annotations = next;
  render();
}

function currentCanvasSize() {
  return { width: canvas.width, height: canvas.height };
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  const { width, height } = currentCanvasSize();
  return {
    x: ((event.clientX - rect.left) / rect.width) * width,
    y: ((event.clientY - rect.top) / rect.height) * height,
  };
}

function render() {
  if (!state.image) return;
  const logical = document.createElement('canvas');
  renderMockup(logical, state.image, state.style, withDraft(state.annotations), {
    exportScale: 1,
    previewChecker: true,
  });
  if (canvas.width !== logical.width || canvas.height !== logical.height) {
    state.annotations = state.annotations
      .map((item) => clampAnnotation(item, logical.width, logical.height))
      .filter(Boolean);
    renderMockup(logical, state.image, state.style, withDraft(state.annotations), {
      exportScale: 1,
      previewChecker: true,
    });
  }
  canvas.width = logical.width;
  canvas.height = logical.height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(logical, 0, 0);
  drawSelection(ctx);
  fitCanvasDisplay();
  syncChromeFields();
}

function withDraft(list) {
  return state.draft ? [...list, state.draft] : list;
}

function drawSelection(ctx) {
  const selected = state.annotations.find((item) => item.id === state.selectedId);
  if (!selected) return;
  ctx.save();
  ctx.strokeStyle = '#e8a54b';
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 1.5;
  if (selected.type === 'arrow') {
    ctx.strokeRect(
      Math.min(selected.x1, selected.x2) - 6,
      Math.min(selected.y1, selected.y2) - 6,
      Math.abs(selected.x2 - selected.x1) + 12,
      Math.abs(selected.y2 - selected.y1) + 12,
    );
  } else if (selected.type === 'callout') {
    ctx.beginPath();
    ctx.arc(selected.x, selected.y, 22, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.strokeRect(selected.x - 4, selected.y - 4, selected.w + 8, selected.h + 8);
  }
  ctx.restore();
}

function fitCanvasDisplay() {
  const wrap = document.getElementById('stage-wrap');
  const maxW = Math.max(240, wrap.clientWidth - 32);
  const maxH = Math.max(240, wrap.clientHeight - 32);
  const factor = Math.min(maxW / canvas.width, maxH / canvas.height, 1);
  canvas.style.width = `${Math.round(canvas.width * factor)}px`;
  canvas.style.height = `${Math.round(canvas.height * factor)}px`;
}

function syncChromeFields() {
  const titleField = document.getElementById('field-title');
  const urlField = document.getElementById('field-url');
  const frame = state.style.frame;
  titleField.hidden = !(frame === 'macos-light' || frame === 'macos-dark');
  urlField.hidden = frame !== 'browser';
}

function loadImageFromFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    setStatus('请选择图片文件');
    return;
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    state.image = img;
    state.annotations = [];
    state.history = createHistory();
    state.selectedId = null;
    render();
    setStatus(`已载入 ${file.name || '粘贴图片'}（${img.naturalWidth}×${img.naturalHeight}）`);
    URL.revokeObjectURL(url);
  };
  img.onerror = () => {
    setStatus('图片无法读取');
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

function loadSample(id) {
  const sample = createSampleCanvas(id);
  state.image = sample;
  state.annotations = [];
  state.history = createHistory();
  state.selectedId = null;
  render();
  setStatus(`已载入内置样例：${SAMPLE_LABELS[id]}`);
}

function bindControls() {
  document.getElementById('btn-pick').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) loadImageFromFile(file);
    fileInput.value = '';
  });

  const samples = document.getElementById('sample-list');
  SAMPLE_IDS.forEach((id) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.dataset.sample = id;
    btn.textContent = SAMPLE_LABELS[id];
    btn.addEventListener('click', () => loadSample(id));
    samples.appendChild(btn);
  });

  const frames = document.getElementById('frame-list');
  FRAME_IDS.forEach((id) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.dataset.frame = id;
    btn.textContent = FRAME_LABELS[id];
    btn.addEventListener('click', () => {
      state.style.frame = id;
      markFrameActive();
      render();
      setStatus(`已切换边框：${FRAME_LABELS[id]}`);
    });
    frames.appendChild(btn);
  });

  const aspects = document.getElementById('aspect-list');
  ['auto', '16:9', '4:3', '1:1', '3:4', 'twitter'].forEach((id) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.dataset.aspect = id;
    btn.textContent = ASPECT_LABELS[id];
    btn.addEventListener('click', () => {
      state.style.aspect = id;
      markAspectActive();
      clampAllAnnotations();
      render();
      setStatus(`已切换画幅：${ASPECT_LABELS[id]}`);
    });
    aspects.appendChild(btn);
  });

  const gallery = document.getElementById('bg-gallery');
  BACKGROUNDS.forEach((bg) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch';
    btn.dataset.bg = bg.id;
    btn.title = bg.name;
    btn.style.background = swatchCss(bg);
    btn.addEventListener('click', () => {
      state.style.backgroundMode = 'gallery';
      state.style.backgroundId = bg.id;
      markBackgroundActive();
      render();
      setStatus(`已切换背景：${bg.name}`);
    });
    gallery.appendChild(btn);
  });

  bindRange('padding', 'padding-val');
  bindRange('radius', 'radius-val');
  bindRange('shadow', 'shadow-val');
  bindRange('scale', 'scale-val', (v) => Number(v).toFixed(2));
  bindRange('tiltX', 'tiltx-val');
  bindRange('tiltY', 'tilty-val');

  document.getElementById('glass-bezel').addEventListener('change', (e) => {
    state.style.glassBezel = e.target.checked;
    render();
  });
  document.getElementById('isometric').addEventListener('change', (e) => {
    state.style.isometric = e.target.checked;
    render();
  });
  document.getElementById('window-title').addEventListener('input', (e) => {
    state.style.windowTitle = e.target.value;
    render();
  });
  document.getElementById('browser-url').addEventListener('input', (e) => {
    state.style.browserUrl = e.target.value;
    render();
  });
  document.getElementById('caption').addEventListener('input', (e) => {
    state.style.caption = e.target.value;
    clampAllAnnotations();
    render();
  });
  document.getElementById('watermark').addEventListener('input', (e) => {
    state.style.watermark = e.target.value;
    render();
  });
  document.getElementById('grad-from').addEventListener('input', onCustomGradient);
  document.getElementById('grad-to').addEventListener('input', onCustomGradient);
  document.getElementById('grad-angle').addEventListener('input', onCustomGradient);
  document.getElementById('solid-color').addEventListener('input', (e) => {
    state.style.backgroundMode = 'solid';
    state.style.solidColor = e.target.value;
    markBackgroundActive();
    render();
  });
  document.getElementById('btn-transparent').addEventListener('click', () => {
    state.style.backgroundMode = 'transparent';
    markBackgroundActive();
    render();
    setStatus('已切换为透明背景');
  });
  document.getElementById('btn-custom-grad').addEventListener('click', () => {
    state.style.backgroundMode = 'custom';
    markBackgroundActive();
    render();
    setStatus('已切换为自定义渐变');
  });

  document.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tool = btn.dataset.tool;
      document.querySelectorAll('[data-tool]').forEach((el) => el.classList.toggle('active', el === btn));
    });
  });

  document.getElementById('btn-undo').addEventListener('click', undo);
  document.getElementById('btn-redo').addEventListener('click', redo);
  document.getElementById('btn-clear').addEventListener('click', () => {
    if (!state.annotations.length) return;
    commitAnnotations([]);
    state.selectedId = null;
    setStatus('已清除全部标注');
  });
  document.getElementById('btn-delete').addEventListener('click', deleteSelected);

  document.querySelectorAll('[data-export]').forEach((btn) => {
    btn.addEventListener('click', () => exportPng(Number(btn.dataset.export)));
  });
  document.getElementById('btn-copy').addEventListener('click', copyPng);

  document.getElementById('btn-save-preset').addEventListener('click', savePreset);
  document.getElementById('btn-export-preset').addEventListener('click', downloadPreset);
  document.getElementById('btn-import-preset').addEventListener('click', () => {
    document.getElementById('preset-file').click();
  });
  document.getElementById('preset-file').addEventListener('change', importPresetFile);
  document.getElementById('preset-select').addEventListener('change', loadSelectedPreset);

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('resize', fitCanvasDisplay);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('paste', onPaste);

  ['dragenter', 'dragover'].forEach((name) => {
    window.addEventListener(name, (e) => {
      e.preventDefault();
      dropOverlay.hidden = false;
    });
  });
  ['dragleave', 'drop'].forEach((name) => {
    window.addEventListener(name, (e) => {
      e.preventDefault();
      if (name === 'drop') {
        dropOverlay.hidden = true;
        const file = [...(e.dataTransfer?.files || [])].find((item) => item.type.startsWith('image/'));
        if (file) loadImageFromFile(file);
      } else if (e.target === dropOverlay || e.target === document.documentElement) {
        dropOverlay.hidden = true;
      }
    });
  });
}

function bindRange(id, labelId, format = (v) => v) {
  const input = document.getElementById(id);
  const label = document.getElementById(labelId);
  input.addEventListener('input', () => {
    const value = input.step && input.step !== '1' ? Number(input.value) : Number(input.value);
    state.style[id] = value;
    label.textContent = format(value);
    if (id === 'padding' || id === 'scale' || id === 'radius') clampAllAnnotations();
    render();
  });
}

function onCustomGradient() {
  state.style.backgroundMode = 'custom';
  state.style.customGradient = {
    from: document.getElementById('grad-from').value,
    to: document.getElementById('grad-to').value,
    angle: Number(document.getElementById('grad-angle').value),
  };
  markBackgroundActive();
  render();
}

function markFrameActive() {
  document.querySelectorAll('[data-frame]').forEach((el) => {
    el.classList.toggle('active', el.dataset.frame === state.style.frame);
  });
}

function markAspectActive() {
  document.querySelectorAll('[data-aspect]').forEach((el) => {
    el.classList.toggle('active', el.dataset.aspect === state.style.aspect);
  });
}

function markBackgroundActive() {
  document.querySelectorAll('[data-bg]').forEach((el) => {
    el.classList.toggle('active', state.style.backgroundMode === 'gallery' && el.dataset.bg === state.style.backgroundId);
  });
  document.getElementById('btn-transparent').classList.toggle('active', state.style.backgroundMode === 'transparent');
  document.getElementById('btn-custom-grad').classList.toggle('active', state.style.backgroundMode === 'custom');
}

function clampAllAnnotations() {
  const { width, height } = currentCanvasSize();
  if (!width || !height) return;
  state.annotations = state.annotations
    .map((item) => clampAnnotation(item, width, height))
    .filter(Boolean);
}

function onPointerDown(event) {
  if (!state.image) return;
  canvas.setPointerCapture?.(event.pointerId);
  const p = canvasPoint(event);
  if (state.tool === 'select') {
    const hit = findAnnotationAt(state.annotations, p.x, p.y);
    state.selectedId = hit?.id || null;
    if (hit) {
      state.drag = { id: hit.id, lastX: p.x, lastY: p.y, moved: false, before: snapshotAnnotations() };
    }
    render();
    return;
  }
  if (state.tool === 'callout') {
    const item = clampAnnotation(
      {
        id: crypto.randomUUID(),
        type: 'callout',
        color: '#c4452d',
        x: p.x,
        y: p.y,
        number: nextCalloutNumber(state.annotations),
      },
      canvas.width,
      canvas.height,
    );
    commitAnnotations([...state.annotations, item]);
    state.selectedId = item.id;
    setStatus(`已添加序号 ${item.number}`);
    return;
  }
  state.drawStart = p;
  state.draft = makeDraft(state.tool, p, p);
  render();
}

function onPointerMove(event) {
  if (state.drag) {
    const p = canvasPoint(event);
    const dx = p.x - state.drag.lastX;
    const dy = p.y - state.drag.lastY;
    state.drag.lastX = p.x;
    state.drag.lastY = p.y;
    state.drag.moved = true;
    state.annotations = state.annotations.map((item) =>
      item.id === state.drag.id ? moveAnnotation(item, dx, dy, canvas.width, canvas.height) : item,
    );
    render();
    return;
  }
  if (!state.draft || !state.drawStart) return;
  const p = canvasPoint(event);
  state.draft = makeDraft(state.tool, state.drawStart, p, state.draft);
  render();
}

function onPointerUp() {
  if (state.drag) {
    if (state.drag.moved) {
      state.history = pushHistory(state.history, state.drag.before);
    }
    state.drag = null;
    render();
    return;
  }
  if (!state.draft) return;
  const draft = state.draft;
  state.draft = null;
  state.drawStart = null;
  const usable =
    draft.type === 'arrow'
      ? Math.hypot(draft.x2 - draft.x1, draft.y2 - draft.y1) > 8
      : draft.w > 8 && draft.h > 8;
  if (usable) {
    commitAnnotations([...state.annotations, draft]);
    state.selectedId = draft.id;
    const labels = { arrow: '箭头标注', highlight: '高亮框', redact: '打码区域' };
    setStatus(`已添加${labels[draft.type] || '标注'}`);
  } else {
    render();
  }
}

function makeDraft(tool, start, end, prev) {
  const id = prev?.id || crypto.randomUUID();
  if (tool === 'arrow') {
    return clampAnnotation(
      { id, type: 'arrow', color: '#e24b3b', x1: start.x, y1: start.y, x2: end.x, y2: end.y },
      canvas.width,
      canvas.height,
    );
  }
  const x = Math.min(start.x, end.x);
  const y = Math.min(start.y, end.y);
  const w = Math.abs(end.x - start.x);
  const h = Math.abs(end.y - start.y);
  if (tool === 'redact') {
    return clampAnnotation(
      { id, type: 'redact', color: '#1f1c18', x, y, w, h, mode: document.getElementById('redact-mode').value },
      canvas.width,
      canvas.height,
    );
  }
  return clampAnnotation(
    { id, type: 'highlight', color: '#e8a54b', x, y, w, h },
    canvas.width,
    canvas.height,
  );
}

function undo() {
  const result = undoHistory(state.history, snapshotAnnotations());
  if (!result.changed) return;
  state.history = result.history;
  state.annotations = result.snapshot;
  state.selectedId = null;
  render();
}

function redo() {
  const result = redoHistory(state.history, snapshotAnnotations());
  if (!result.changed) return;
  state.history = result.history;
  state.annotations = result.snapshot;
  state.selectedId = null;
  render();
}

function deleteSelected() {
  if (!state.selectedId) return;
  commitAnnotations(state.annotations.filter((item) => item.id !== state.selectedId));
  state.selectedId = null;
}

function onKeyDown(event) {
  const meta = event.metaKey || event.ctrlKey;
  if (meta && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
  } else if (meta && event.key.toLowerCase() === 'y') {
    event.preventDefault();
    redo();
  } else if (event.key === 'Delete' || event.key === 'Backspace') {
    if (event.target.matches('input, textarea')) return;
    event.preventDefault();
    deleteSelected();
  } else if (event.key === 'Escape') {
    state.selectedId = null;
    state.draft = null;
    state.drawStart = null;
    render();
  }
}

function onPaste(event) {
  const items = [...(event.clipboardData?.items || [])];
  const imageItem = items.find((item) => item.type.startsWith('image/'));
  if (!imageItem) return;
  event.preventDefault();
  const file = imageItem.getAsFile();
  if (file) loadImageFromFile(file);
}

async function renderExportCanvas(scale) {
  const out = document.createElement('canvas');
  renderMockup(out, state.image, state.style, state.annotations, {
    exportScale: scale,
    previewChecker: false,
  });
  return out;
}

function canvasToBlob(target) {
  return new Promise((resolve, reject) => {
    target.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG 导出失败'));
    }, 'image/png');
  });
}

async function exportPng(scale) {
  try {
    const out = await renderExportCanvas(scale);
    const blob = await canvasToBlob(out);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shot-frame-${scale}x.png`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus(`已导出 ${out.width}×${out.height} PNG（${scale}x）`);
    window.__shotFrameLastExport = { width: out.width, height: out.height, size: blob.size, scale };
  } catch (err) {
    setStatus(err.message || '导出失败');
  }
}

async function copyPng() {
  try {
    const out = await renderExportCanvas(state.exportScale);
    const blob = await canvasToBlob(out);
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      setStatus('当前浏览器不支持复制图片，请改用导出 PNG');
      return;
    }
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    setStatus(`已复制 ${state.exportScale}x PNG 到剪贴板`);
  } catch {
    setStatus('无法写入剪贴板，请改用导出 PNG');
  }
}

function refreshPresetSelect() {
  const select = document.getElementById('preset-select');
  select.innerHTML = '';
  const empty = document.createElement('option');
  empty.value = '';
  empty.textContent = state.presets.length ? '选择已保存预设' : '暂无本地预设';
  select.appendChild(empty);
  state.presets.forEach((preset) => {
    const opt = document.createElement('option');
    opt.value = preset.name;
    opt.textContent = preset.name;
    select.appendChild(opt);
  });
}

function savePreset() {
  const name = document.getElementById('preset-name').value.trim() || '自定义预设';
  const result = upsertPreset(state.presets, {
    version: 1,
    name,
    style: state.style,
  });
  if (!result.ok) {
    setStatus(result.errors.join('；'));
    return;
  }
  state.presets = result.presets;
  savePresetsToStorage(window.localStorage, state.presets);
  refreshPresetSelect();
  setStatus(`已保存预设「${name}」`);
}

function loadSelectedPreset() {
  const name = document.getElementById('preset-select').value;
  const preset = state.presets.find((item) => item.name === name);
  if (!preset) return;
  applyStyle(preset.style);
  setStatus(`已载入预设「${preset.name}」`);
}

function downloadPreset() {
  const name = document.getElementById('preset-name').value.trim() || '自定义预设';
  const json = exportPresetJson(state.style, name);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.json`;
  a.click();
  URL.revokeObjectURL(url);
  setStatus('已导出预设 JSON');
}

async function importPresetFile(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  const text = await file.text();
  const result = importPresetJson(text);
  if (!result.ok) {
    setStatus(result.errors.join('；'));
    return;
  }
  const saved = upsertPreset(state.presets, result.preset);
  state.presets = saved.presets;
  savePresetsToStorage(window.localStorage, state.presets);
  applyStyle(result.preset.style);
  refreshPresetSelect();
  setStatus(`已导入预设「${result.preset.name}」`);
}

function applyStyle(style) {
  state.style = sanitizeStyle(style);
  syncFormFromStyle();
  clampAllAnnotations();
  render();
}

function syncFormFromStyle() {
  const s = state.style;
  document.getElementById('padding').value = s.padding;
  document.getElementById('padding-val').textContent = s.padding;
  document.getElementById('radius').value = s.radius;
  document.getElementById('radius-val').textContent = s.radius;
  document.getElementById('shadow').value = s.shadow;
  document.getElementById('shadow-val').textContent = s.shadow;
  document.getElementById('scale').value = s.scale;
  document.getElementById('scale-val').textContent = Number(s.scale).toFixed(2);
  document.getElementById('tiltX').value = s.tiltX;
  document.getElementById('tiltx-val').textContent = s.tiltX;
  document.getElementById('tiltY').value = s.tiltY;
  document.getElementById('tilty-val').textContent = s.tiltY;
  document.getElementById('glass-bezel').checked = s.glassBezel;
  document.getElementById('isometric').checked = s.isometric;
  document.getElementById('window-title').value = s.windowTitle;
  document.getElementById('browser-url').value = s.browserUrl;
  document.getElementById('caption').value = s.caption;
  document.getElementById('watermark').value = s.watermark;
  document.getElementById('grad-from').value = s.customGradient.from;
  document.getElementById('grad-to').value = s.customGradient.to;
  document.getElementById('grad-angle').value = s.customGradient.angle;
  document.getElementById('solid-color').value = s.solidColor;
  markFrameActive();
  markAspectActive();
  markBackgroundActive();
}

function swatchCss(bg) {
  if (bg.type === 'solid') return bg.color;
  if (bg.type === 'mesh') {
    const blobs = (bg.blobs || [])
      .map((b) => `radial-gradient(circle at ${b.x * 100}% ${b.y * 100}%, ${b.color}, transparent 70%)`)
      .join(', ');
    return `${blobs}, ${bg.base}`;
  }
  const stops = (bg.stops || []).map(([stop, color]) => `${color} ${stop * 100}%`).join(', ');
  return `linear-gradient(${bg.angle || 135}deg, ${stops})`;
}

function boot() {
  bindControls();
  syncFormFromStyle();
  refreshPresetSelect();
  loadSample('editor');
  window.__shotFrame = {
    getState: () => ({
      frame: state.style.frame,
      aspect: state.style.aspect,
      backgroundMode: state.style.backgroundMode,
      backgroundId: state.style.backgroundId,
      annotations: state.annotations.map((item) => ({ ...item })),
      canvas: { width: canvas.width, height: canvas.height },
    }),
    renderExport: (scale = 1) => renderExportCanvas(scale),
  };
}

boot();
