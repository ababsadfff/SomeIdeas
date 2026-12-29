import { TRAIT_BOUNDS, TRAIT_LABELS } from '../src/genetics.js';
import {
  PRESETS,
  SEASON_INFO,
  ZONE_FERTILE,
  ZONE_HARSH,
  createWorld,
} from '../src/world.js';
import { GardenRenderer } from './renderer.js';
import { TraitChart } from './charts.js';

const SLOT_PREFIX = 'primordial-garden-slot-';
const TOOL_HINTS = {
  inspect: '点击生物可打开基因面板 · 当前工具：观察选中',
  food: '点击或拖动投放食物 · 当前工具：投放食物',
  herbivore: '点击投放食草生物 · 当前工具：投放食草生物',
  predator: '点击投放捕食者 · 当前工具：投放捕食者',
  obstacle: '拖动画布绘制障碍岩壁 · 当前工具：绘制障碍',
  fertile: '拖动画布绘制肥沃沃土 · 当前工具：绘制肥沃区',
  harsh: '拖动画布绘制寒流/荒漠 · 当前工具：绘制恶劣区',
  erase: '拖动擦除地形与食物 · 当前工具：橡皮擦',
};

const garden = document.getElementById('garden');
const chartCanvas = document.getElementById('chart');
const inspectorEl = document.getElementById('inspector');
const hintEl = document.getElementById('canvasHint');
const saveStatus = document.getElementById('saveStatus');

const renderer = new GardenRenderer(garden);
const chart = new TraitChart(chartCanvas);

let world = createWorld({ preset: 'balanced' });
let playing = true;
let speed = 1;
let tool = 'inspect';
let selectedId = null;
let painting = false;
let lastPaint = 0;

function setStatus(text) {
  saveStatus.textContent = text;
}

function currentCreature() {
  return selectedId == null ? null : world.getCreature(selectedId);
}

function traitPercent(key, value) {
  if (key === 'hue') return (value / 360) * 100;
  const [lo, hi] = TRAIT_BOUNDS[key];
  return ((value - lo) / (hi - lo)) * 100;
}

function renderInspector() {
  const creature = currentCreature();
  if (!creature) {
    inspectorEl.className = 'inspector empty';
    inspectorEl.textContent = selectedId
      ? '该生物已消亡。请再选择一只仍在花园中的生灵。'
      : '尚未选中生物。使用「观察选中」点击画布上的生灵。';
    return;
  }
  const info = world.inspect(creature);
  inspectorEl.className = 'inspector';
  const rows = [
    ['物种/角色', `${info.species}（${info.role === 'predator' ? '捕食' : '食草'}）`],
    ['世代', String(info.generation)],
    ['年龄', `${info.age} 息`],
    ['能量', info.energy.toFixed(2)],
    ['后代数量', String(info.offspring)],
  ];
  const traitRows = Object.keys(TRAIT_LABELS).map((key) => {
    const value = info.traits[key];
    const shown = key === 'hue' ? `${value.toFixed(1)}°` : value.toFixed(3);
    return `<dt>${TRAIT_LABELS[key]}</dt><dd>${shown}<div class="trait-bar"><span style="width:${traitPercent(key, value).toFixed(1)}%"></span></div></dd>`;
  });
  inspectorEl.innerHTML = `<dl>${rows
    .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`)
    .join('')}${traitRows.join('')}</dl>`;
}

function updateHud() {
  const counts = world.counts();
  const season = SEASON_INFO[world.season];
  document.getElementById('pillSeason').textContent = `季节：${season.name}`;
  document.getElementById('pillTick').textContent = `纪元 ${world.tick}`;
  document.getElementById('pillPop').textContent =
    `食草 ${counts.herbivores} · 捕食 ${counts.predators} · 食物 ${counts.food}`;
  document.getElementById('mutationValue').textContent = world.mutationRate.toFixed(2);
  document.getElementById('mutationRate').value = String(world.mutationRate);
  document.getElementById('seasonToggle').checked = world.seasonEnabled;
  hintEl.textContent = TOOL_HINTS[tool];
}

function applyTool(x, y) {
  const radius = Number(document.getElementById('brushSize').value);
  if (tool === 'inspect') {
    const picked = world.pickCreature(x, y);
    selectedId = picked ? picked.id : null;
    renderInspector();
    return;
  }
  if (tool === 'food') {
    world.addFood(x, y);
    return;
  }
  if (tool === 'herbivore') {
    world.addHerbivore(x, y);
    return;
  }
  if (tool === 'predator') {
    world.addPredator(x, y);
    return;
  }
  if (tool === 'obstacle') {
    world.paintObstacle(x, y, radius);
    return;
  }
  if (tool === 'fertile') {
    world.paintZone(x, y, ZONE_FERTILE, radius);
    return;
  }
  if (tool === 'harsh') {
    world.paintZone(x, y, ZONE_HARSH, radius);
    return;
  }
  if (tool === 'erase') {
    world.eraseAt(x, y, radius);
  }
}

function download(filename, url) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
}

function exportJson() {
  const blob = new Blob([JSON.stringify(world.toJSON(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  download(`primordial-garden-${world.tick}.json`, url);
  URL.revokeObjectURL(url);
  setStatus('已导出 JSON 生态存档。');
}

function loadFromObject(data) {
  world.fromJSON(data);
  selectedId = null;
  renderer.trails.clear();
  document.getElementById('seasonToggle').checked = world.seasonEnabled;
  document.getElementById('mutationRate').value = String(world.mutationRate);
  renderInspector();
  updateHud();
}

function bindUi() {
  document.querySelectorAll('.tool').forEach((btn) => {
    btn.addEventListener('click', () => {
      tool = btn.dataset.tool;
      document.querySelectorAll('.tool').forEach((b) => b.classList.toggle('active', b === btn));
      updateHud();
    });
  });

  document.getElementById('btnPlay').addEventListener('click', () => {
    playing = !playing;
    document.getElementById('btnPlay').textContent = playing ? '暂停' : '播放';
  });

  document.getElementById('btnStep').addEventListener('click', () => {
    world.step();
    updateHud();
    renderInspector();
  });

  document.querySelectorAll('.rate').forEach((btn) => {
    btn.addEventListener('click', () => {
      speed = Number(btn.dataset.speed);
      document.querySelectorAll('.rate').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.getElementById('seasonToggle').addEventListener('change', (e) => {
    world.seasonEnabled = e.target.checked;
  });

  document.getElementById('mutationRate').addEventListener('input', (e) => {
    world.mutationRate = Number(e.target.value);
    document.getElementById('mutationValue').textContent = world.mutationRate.toFixed(2);
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      world = createWorld({ preset: btn.dataset.preset, seed: PRESETS[btn.dataset.preset].seed });
      world.applyPreset(btn.dataset.preset);
      selectedId = null;
      renderer.trails.clear();
      renderInspector();
      updateHud();
      setStatus(`已载入预设：${PRESETS[btn.dataset.preset].name}`);
    });
  });

  document.getElementById('btnExportJson').addEventListener('click', exportJson);
  document.getElementById('btnImportJson').addEventListener('click', () => {
    document.getElementById('fileImport').click();
  });
  document.getElementById('fileImport').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      loadFromObject(JSON.parse(text));
      setStatus('已从 JSON 文件恢复生态。');
    } catch (err) {
      setStatus(`导入失败：${err.message}`);
    }
    e.target.value = '';
  });

  document.querySelectorAll('[data-save]').forEach((btn) => {
    btn.addEventListener('click', () => {
      localStorage.setItem(SLOT_PREFIX + btn.dataset.save, JSON.stringify(world.toJSON()));
      setStatus(`已写入本地槽位 ${btn.dataset.save}。`);
    });
  });
  document.querySelectorAll('[data-load]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const raw = localStorage.getItem(SLOT_PREFIX + btn.dataset.load);
      if (!raw) {
        setStatus(`槽位 ${btn.dataset.load} 为空。`);
        return;
      }
      try {
        loadFromObject(JSON.parse(raw));
        setStatus(`已读取本地槽位 ${btn.dataset.load}。`);
      } catch (err) {
        setStatus(`读取失败：${err.message}`);
      }
    });
  });

  document.getElementById('btnExportPng').addEventListener('click', () => {
    download(`primordial-garden-${world.tick}.png`, renderer.exportPng());
    setStatus('已导出当前花园 PNG。');
  });

  const paintAt = (event) => {
    const { x, y } = renderer.canvasPoint(event);
    applyTool(x, y);
  };

  garden.addEventListener('pointerdown', (event) => {
    garden.setPointerCapture(event.pointerId);
    painting = true;
    paintAt(event);
  });
  garden.addEventListener('pointermove', (event) => {
    if (!painting) return;
    if (tool === 'inspect' || tool === 'herbivore' || tool === 'predator') return;
    const now = performance.now();
    if (now - lastPaint < 16) return;
    lastPaint = now;
    paintAt(event);
  });
  const stopPaint = () => {
    painting = false;
  };
  garden.addEventListener('pointerup', stopPaint);
  garden.addEventListener('pointercancel', stopPaint);

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space') {
      event.preventDefault();
      playing = !playing;
      document.getElementById('btnPlay').textContent = playing ? '暂停' : '播放';
    } else if (event.key === 's' || event.key === 'S') {
      world.step();
    }
  });

  window.addEventListener('resize', () => {
    renderer.resize();
    chart.resize();
  });
}

function frame() {
  if (playing) {
    for (let i = 0; i < speed; i += 1) world.step();
  }
  renderer.draw(world, selectedId);
  chart.draw(world.history);
  updateHud();
  if (selectedId != null) renderInspector();
  requestAnimationFrame(frame);
}

bindUi();
renderInspector();
updateHud();
requestAnimationFrame(frame);
