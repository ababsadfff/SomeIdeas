import { RULES, VillageWorld, classifyCell } from './engine.mjs';
import { PRESETS, STAMPS, applyPreset } from './presets.mjs';
import {
  deserializeVillage,
  listStorageSlots,
  loadFromStorage,
  saveToStorage,
  serializeVillageJSON,
} from './serialize.mjs';
import { SEASONS, timePeriod, wrapHour } from './palette.mjs';
import { VillageRenderer } from './renderer.mjs';

const $ = (id) => document.getElementById(id);

const state = {
  world: new VillageWorld({ width: 42, height: 26, wrap: true, rule: 'cozy' }),
  playing: false,
  speed: 6,
  season: 'spring',
  timeOfDay: 10,
  autoCycle: true,
  brush: 1,
  erase: false,
  stamp: 'paint',
  hover: null,
  painting: false,
  lastPaint: null,
  acc: 0,
  lastTs: 0,
};

applyPreset(state.world, 'town');

const canvas = $('village');
const renderer = new VillageRenderer(canvas);

function setStatus(text) {
  $('status').textContent = text;
}

function updateHud() {
  $('stat-gen').textContent = String(state.world.generation);
  $('stat-pop').textContent = String(state.world.population());
  $('stat-season').textContent = SEASONS[state.season].name;
  $('stat-time').textContent = timePeriod(state.timeOfDay).name;
  $('btn-play').textContent = state.playing ? '暂停' : '播放';
  $('time-slider').value = String(state.timeOfDay);
  $('speed-slider').value = String(state.speed);
  $('speed-label').textContent = `${state.speed} 代/秒`;
  $('time-label').textContent = `${Math.floor(wrapHour(state.timeOfDay))} 时`;
}

function refreshSlots() {
  const slots = listStorageSlots(localStorage, 3);
  for (const info of slots) {
    const el = $(`slot-${info.slot}`);
    if (!el) continue;
    if (info.empty) el.textContent = `槽 ${info.slot}：空`;
    else if (info.corrupt) el.textContent = `槽 ${info.slot}：损坏`;
    else el.textContent = `槽 ${info.slot}：第 ${info.generation} 代 · ${info.population} 人`;
  }
}

function extras() {
  return {
    season: state.season,
    timeOfDay: state.timeOfDay,
    autoCycle: state.autoCycle,
    speed: state.speed,
  };
}

function applyLoaded(result) {
  state.world = result.world;
  state.season = result.season;
  state.timeOfDay = result.timeOfDay;
  state.autoCycle = result.autoCycle;
  state.speed = result.speed;
  $('season-select').value = state.season;
  $('rule-select').value = RULES[state.world.rule.id] ? state.world.rule.id : 'conway';
  $('wrap-select').value = state.world.wrap ? 'wrap' : 'bound';
  $('cycle-toggle').checked = state.autoCycle;
  renderer.villagers = [];
  updateHud();
}

function download(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function paintAt(tile, erase) {
  if (!tile) return;
  if (state.lastPaint && state.lastPaint.x === tile.x && state.lastPaint.y === tile.y) return;
  state.lastPaint = tile;
  if (state.stamp !== 'paint' && STAMPS[state.stamp]) {
    if (!erase) state.world.stamp(tile.x, tile.y, STAMPS[state.stamp].cells);
    else state.world.paint(tile.x, tile.y, false, state.brush);
  } else {
    state.world.paint(tile.x, tile.y, !erase, state.brush);
  }
  updateHud();
}

function bindCanvas() {
  const onPointer = (event, painting) => {
    const tile = renderer.tileFromEvent(state.world, event);
    state.hover = tile;
    if (!painting || !tile) return;
    const erase = state.erase || event.buttons === 2 || event.button === 2;
    paintAt(tile, erase);
  };

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    state.painting = true;
    state.lastPaint = null;
    onPointer(e, true);
  });
  canvas.addEventListener('pointermove', (e) => {
    onPointer(e, state.painting);
  });
  canvas.addEventListener('pointerup', () => {
    state.painting = false;
    state.lastPaint = null;
  });
  canvas.addEventListener('pointerleave', () => {
    state.hover = null;
    state.painting = false;
  });
}

function bindControls() {
  $('btn-play').addEventListener('click', () => {
    state.playing = !state.playing;
    updateHud();
  });
  $('btn-step').addEventListener('click', () => {
    state.world.step();
    updateHud();
  });
  $('btn-clear').addEventListener('click', () => {
    state.world.clear();
    renderer.villagers = [];
    updateHud();
    setStatus('村落已清空');
  });
  $('btn-random').addEventListener('click', () => {
    applyPreset(state.world, 'random');
    renderer.villagers = [];
    updateHud();
    setStatus('已生成随机村落');
  });
  $('speed-slider').addEventListener('input', (e) => {
    state.speed = Number(e.target.value);
    updateHud();
  });
  $('time-slider').addEventListener('input', (e) => {
    state.timeOfDay = Number(e.target.value);
    updateHud();
  });
  $('cycle-toggle').addEventListener('change', (e) => {
    state.autoCycle = e.target.checked;
  });
  $('rule-select').addEventListener('change', (e) => {
    state.world.setRule(e.target.value);
    setStatus(`规则已切换为 ${RULES[e.target.value].name}（${RULES[e.target.value].notation}）`);
  });
  $('season-select').addEventListener('change', (e) => {
    state.season = e.target.value;
    updateHud();
  });
  $('wrap-select').addEventListener('change', (e) => {
    state.world.setWrap(e.target.value === 'wrap');
  });
  $('preset-select').addEventListener('change', (e) => {
    applyPreset(state.world, e.target.value);
    renderer.villagers = [];
    updateHud();
    setStatus(`已载入预设：${PRESETS[e.target.value].name}`);
  });
  $('brush-select').addEventListener('change', (e) => {
    state.brush = Number(e.target.value);
  });
  $('stamp-select').addEventListener('change', (e) => {
    state.stamp = e.target.value;
  });
  $('erase-toggle').addEventListener('change', (e) => {
    state.erase = e.target.checked;
  });

  $('btn-export-json').addEventListener('click', () => {
    const json = serializeVillageJSON(state.world, extras(), true);
    download('lantern-village.json', new Blob([json], { type: 'application/json' }));
    setStatus('已导出 JSON 存档');
  });
  $('btn-import-json').addEventListener('click', () => $('file-json').click());
  $('file-json').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      applyLoaded(deserializeVillage(text));
      setStatus('已从 JSON 载入村落');
    } catch (err) {
      setStatus(`载入失败：${err.message}`);
    }
    e.target.value = '';
  });
  $('btn-export-png').addEventListener('click', () => {
    canvas.toBlob((blob) => {
      if (!blob) {
        setStatus('PNG 导出失败');
        return;
      }
      download('lantern-village.png', blob);
      setStatus('已导出 PNG');
    }, 'image/png');
  });

  for (let slot = 1; slot <= 3; slot++) {
    $(`btn-save-${slot}`).addEventListener('click', () => {
      saveToStorage(localStorage, slot, state.world, extras());
      refreshSlots();
      setStatus(`已保存到槽位 ${slot}`);
    });
    $(`btn-load-${slot}`).addEventListener('click', () => {
      try {
        applyLoaded(loadFromStorage(localStorage, slot));
        setStatus(`已读取槽位 ${slot}`);
      } catch (err) {
        setStatus(err.message);
      }
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.code === 'Space') {
      e.preventDefault();
      state.playing = !state.playing;
      updateHud();
    } else if (e.key === 'n' || e.key === 'N') {
      state.world.step();
      updateHud();
    } else if (e.key === 'c' || e.key === 'C') {
      state.world.clear();
      updateHud();
    }
  });
}

function fillSelects() {
  const ruleSel = $('rule-select');
  for (const rule of Object.values(RULES)) {
    const opt = document.createElement('option');
    opt.value = rule.id;
    opt.textContent = `${rule.name}（${rule.notation}）`;
    ruleSel.appendChild(opt);
  }
  ruleSel.value = state.world.rule.id;

  const presetSel = $('preset-select');
  for (const preset of Object.values(PRESETS)) {
    const opt = document.createElement('option');
    opt.value = preset.id;
    opt.textContent = preset.name;
    presetSel.appendChild(opt);
  }

  const stampSel = $('stamp-select');
  const paint = document.createElement('option');
  paint.value = 'paint';
  paint.textContent = '画笔';
  stampSel.appendChild(paint);
  for (const [id, stamp] of Object.entries(STAMPS)) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = `印章 · ${stamp.name}`;
    stampSel.appendChild(opt);
  }
}

function loop(ts) {
  if (!state.lastTs) state.lastTs = ts;
  const dt = Math.min(0.05, (ts - state.lastTs) / 1000);
  state.lastTs = ts;

  if (state.autoCycle) {
    state.timeOfDay = wrapHour(state.timeOfDay + dt * 0.35);
  }

  if (state.playing) {
    state.acc += dt * state.speed;
    while (state.acc >= 1) {
      state.world.step();
      state.acc -= 1;
    }
    updateHud();
  }

  renderer.syncLife(state.world, dt);
  renderer.draw(state.world, {
    season: state.season,
    timeOfDay: state.timeOfDay,
    hover: state.hover,
    brush: state.brush,
    erase: state.erase,
  });
  requestAnimationFrame(loop);
}

fillSelects();
bindCanvas();
bindControls();
refreshSlots();
updateHud();
setStatus('欢迎来到灯笼村。左键绘制，右键擦除。');
requestAnimationFrame(loop);

window.LanternVillage = {
  state,
  renderer,
  classifyCell,
};
