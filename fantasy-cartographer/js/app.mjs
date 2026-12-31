import {
  applyBrush,
  generateMap,
  listArchetypes,
  placeLandmark,
  refreshCoverFromElevation,
  traceRivers,
} from './generate.mjs';
import { HistoryStack } from './history.mjs';
import { generatePlaceName, LANDMARK_TYPES, listLandmarkTypes } from './names.mjs';
import {
  canvasToCell,
  computeLayout,
  hitTitle,
  renderMap,
  renderToCanvas,
} from './render.mjs';
import {
  deserializeMap,
  loadFromStorage,
  saveToStorage,
  serializeMap,
} from './serialize.mjs';
import { listStyles } from './styles.mjs';
import { exportSvg } from './svg.mjs';

const canvas = document.getElementById('map-canvas');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const seedInput = document.getElementById('seed-input');
const archetypeSelect = document.getElementById('archetype-select');
const styleSelect = document.getElementById('style-select');
const titleInput = document.getElementById('title-input');
const labelInput = document.getElementById('label-input');
const brushSize = document.getElementById('brush-size');
const fileInput = document.getElementById('file-input');

const history = new HistoryStack(50);
const state = {
  map: null,
  tool: 'raise',
  stamp: 'castle',
  drawing: false,
  draggingTitle: false,
  pointer: null,
  layout: null,
  dpr: 1,
};

function setStatus(text) {
  statusEl.textContent = text;
}

function currentSeed() {
  return seedInput.value.trim() || '中洲草稿';
}

function resizeCanvas() {
  const wrap = canvas.parentElement;
  const cssW = Math.max(320, wrap.clientWidth);
  const cssH = Math.max(280, wrap.clientHeight);
  state.dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(cssW * state.dpr);
  canvas.height = Math.round(cssH * state.dpr);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  draw();
}

function draw() {
  if (!state.map) return;
  const cssW = canvas.width / state.dpr;
  const cssH = canvas.height / state.dpr;
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  const preview = state.pointer && ['raise', 'lower', 'mountain', 'forest', 'eraseCover'].includes(state.tool)
    ? { x: state.pointer.x, y: state.pointer.y, radius: Number(brushSize.value) }
    : null;
  const view = document.createElement('canvas');
  view.width = canvas.width;
  view.height = canvas.height;
  const vctx = view.getContext('2d');
  const result = renderMap(vctx, state.map, { brushPreview: preview });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(view, 0, 0);
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  state.layout = computeLayout(cssW, cssH, state.map);
  void result;
}

function persist() {
  try {
    saveToStorage(state.map);
  } catch {
    /* ignore quota / private mode */
  }
}

function syncForm() {
  seedInput.value = state.map.seed;
  archetypeSelect.value = state.map.archetype;
  styleSelect.value = state.map.style;
  titleInput.value = state.map.title.text;
}

function commit(message) {
  persist();
  draw();
  if (message) setStatus(message);
}

function pushHistory() {
  history.push(state.map);
}

function rebuildRivers() {
  refreshCoverFromElevation(state.map);
  traceRivers(state.map);
}

function generateFresh() {
  pushHistory();
  state.map = generateMap({
    seed: currentSeed(),
    archetype: archetypeSelect.value,
    style: styleSelect.value,
  });
  syncForm();
  commit(`已生成「${state.map.title.text}」`);
}

function pointerPos(event) {
  const rect = canvas.getBoundingClientRect();
  const cssW = canvas.width / state.dpr;
  const cssH = canvas.height / state.dpr;
  const x = ((event.clientX - rect.left) / rect.width) * cssW;
  const y = ((event.clientY - rect.top) / rect.height) * cssH;
  return { x, y };
}

function applyToolAt(cell) {
  const radius = Number(brushSize.value);
  if (['raise', 'lower', 'mountain', 'forest', 'eraseCover'].includes(state.tool)) {
    applyBrush(state.map, state.tool, cell.x, cell.y, radius, 1);
    return true;
  }
  return false;
}

function onPointerDown(event) {
  if (!state.map) return;
  canvas.setPointerCapture(event.pointerId);
  const pos = pointerPos(event);
  const layout = state.layout || computeLayout(canvas.width / state.dpr, canvas.height / state.dpr, state.map);
  const cell = canvasToCell(pos.x, pos.y, state.map, layout);
  state.pointer = cell;

  if (state.tool === 'title' || hitTitle(pos.x, pos.y, state.map, layout)) {
    pushHistory();
    state.draggingTitle = true;
    state.map.title.x = Math.min(0.92, Math.max(0.08, (pos.x - layout.ox) / layout.mw));
    state.map.title.y = Math.min(0.92, Math.max(0.06, (pos.y - layout.oy) / layout.mh));
    draw();
    return;
  }

  if (state.tool === 'stamp') {
    pushHistory();
    const label = labelInput.value.trim() || generatePlaceName(`${state.map.seed}:${Date.now()}`, state.stamp);
    const lm = placeLandmark(state.map, state.stamp, cell.x, cell.y, label);
    labelInput.value = lm.label;
    commit(`已钤印 ${LANDMARK_TYPES[state.stamp].label}「${lm.label}」`);
    return;
  }

  if (state.tool === 'label') {
    const hit = [...state.map.landmarks].reverse().find((lm) => Math.hypot(lm.x - cell.x, lm.y - cell.y) < 3.2);
    if (hit) {
      pushHistory();
      hit.label = labelInput.value.trim() || hit.label;
      commit(`已更新地名「${hit.label}」`);
    } else {
      setStatus('请点选附近的地标以改名');
    }
    return;
  }

  pushHistory();
  state.drawing = true;
  applyToolAt(cell);
  draw();
}

function onPointerMove(event) {
  if (!state.map) return;
  const pos = pointerPos(event);
  const layout = state.layout || computeLayout(canvas.width / state.dpr, canvas.height / state.dpr, state.map);
  const cell = canvasToCell(pos.x, pos.y, state.map, layout);
  state.pointer = cell;

  if (state.draggingTitle) {
    state.map.title.x = Math.min(0.92, Math.max(0.08, (pos.x - layout.ox) / layout.mw));
    state.map.title.y = Math.min(0.92, Math.max(0.06, (pos.y - layout.oy) / layout.mh));
    draw();
    return;
  }

  if (state.drawing) {
    applyToolAt(cell);
    draw();
    return;
  }
  draw();
}

function onPointerUp() {
  if (state.draggingTitle) {
    state.draggingTitle = false;
    persist();
    setStatus('标题横幅已移动');
    return;
  }
  if (state.drawing) {
    state.drawing = false;
    rebuildRivers();
    commit('地形已更新，河流重新顺流而下');
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function exportPng() {
  const hi = renderToCanvas(state.map, 2400, 1800);
  hi.toBlob((blob) => {
    if (!blob) return;
    downloadBlob(blob, `${state.map.title.text || 'fantasy-map'}.png`);
    setStatus('已导出高分辨率 PNG');
  }, 'image/png');
}

function exportSvgFile() {
  const svg = exportSvg(state.map, 2000, 1500);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  downloadBlob(blob, `${state.map.title.text || 'fantasy-map'}.svg`);
  setStatus('已导出 SVG 海图');
}

function saveJson() {
  const blob = new Blob([JSON.stringify(serializeMap(state.map), null, 2)], { type: 'application/json' });
  downloadBlob(blob, `${state.map.title.text || 'fantasy-map'}.json`);
  persist();
  setStatus('已保存 JSON 舆图');
}

async function loadJsonFile(file) {
  const text = await file.text();
  try {
    const map = deserializeMap(text);
    pushHistory();
    state.map = map;
    syncForm();
    commit('已载入 JSON 舆图');
  } catch (err) {
    setStatus(`载入失败：${err.message}`);
  }
}

function fillSelects() {
  for (const item of listArchetypes()) {
    const opt = document.createElement('option');
    opt.value = item.id;
    opt.textContent = item.label;
    archetypeSelect.appendChild(opt);
  }
  for (const item of listStyles()) {
    const opt = document.createElement('option');
    opt.value = item.id;
    opt.textContent = item.label;
    styleSelect.appendChild(opt);
  }
  const stampRow = document.getElementById('stamp-row');
  for (const item of listLandmarkTypes()) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'stamp-btn';
    btn.dataset.stamp = item.id;
    btn.textContent = item.label;
    btn.addEventListener('click', () => {
      state.stamp = item.id;
      state.tool = 'stamp';
      document.querySelectorAll('[data-tool]').forEach((el) => el.classList.toggle('active', el.dataset.tool === 'stamp'));
      document.querySelectorAll('.stamp-btn').forEach((el) => el.classList.toggle('active', el.dataset.stamp === item.id));
      setStatus(`地标图章：${item.label}`);
    });
    stampRow.appendChild(btn);
  }
}

function bindTools() {
  document.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tool = btn.dataset.tool;
      document.querySelectorAll('[data-tool]').forEach((el) => el.classList.toggle('active', el === btn));
      setStatus(`当前工具：${btn.textContent.trim()}`);
    });
  });
}

function bindUi() {
  document.getElementById('btn-generate').addEventListener('click', generateFresh);
  document.getElementById('btn-undo').addEventListener('click', () => {
    if (!history.canUndo()) return setStatus('没有可撤销的步骤');
    state.map = history.undo(state.map);
    syncForm();
    commit('已撤销');
  });
  document.getElementById('btn-redo').addEventListener('click', () => {
    if (!history.canRedo()) return setStatus('没有可重做的步骤');
    state.map = history.redo(state.map);
    syncForm();
    commit('已重做');
  });
  document.getElementById('btn-save').addEventListener('click', saveJson);
  document.getElementById('btn-load').addEventListener('click', () => fileInput.click());
  document.getElementById('btn-png').addEventListener('click', exportPng);
  document.getElementById('btn-svg').addEventListener('click', exportSvgFile);
  document.getElementById('btn-name').addEventListener('click', () => {
    const name = generatePlaceName(`${currentSeed()}:${Date.now()}`, state.stamp);
    labelInput.value = name;
    setStatus(`地名生成：${name}`);
  });
  document.getElementById('btn-apply-title').addEventListener('click', () => {
    pushHistory();
    state.map.title.text = titleInput.value.trim() || state.map.title.text;
    commit('标题已更新');
  });
  styleSelect.addEventListener('change', () => {
    pushHistory();
    state.map.style = styleSelect.value;
    commit(`画风：${styleSelect.selectedOptions[0].textContent}`);
  });
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) loadJsonFile(file);
    fileInput.value = '';
  });

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', () => {
    if (!state.drawing && !state.draggingTitle) {
      state.pointer = null;
      draw();
    }
  });

  window.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) document.getElementById('btn-redo').click();
      else document.getElementById('btn-undo').click();
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      document.getElementById('btn-redo').click();
    }
  });

  window.addEventListener('resize', resizeCanvas);
}

function boot() {
  fillSelects();
  bindTools();
  bindUi();

  let restored = null;
  try {
    restored = loadFromStorage();
  } catch {
    restored = null;
  }

  if (restored) {
    state.map = restored;
    setStatus('已从本地书匣恢复上次舆图');
  } else {
    state.map = generateMap({
      seed: currentSeed(),
      archetype: archetypeSelect.value || 'continent',
      style: 'parchment',
    });
    setStatus('欢迎来到奇幻手绘地图社');
  }
  syncForm();
  persist();
  resizeCanvas();
}

boot();
