import {
  COLOR_LABEL,
  COLORS,
  PLAYER_TILES,
  SANDBOX_TILES,
  TILE,
  TILE_LABEL,
  countTiles,
  createWorld,
  mergeBoard,
  rotateTile,
  starRating,
  stepWorld,
} from './engine.js';
import { canRedo, canUndo, createHistory, pushHistory, redo, undo } from './history.js';
import { LEVELS, SANDBOX_LEVEL, getLevel, nextLevelId } from './levels.js';
import {
  downloadJson,
  loadProgress,
  parseLevelJson,
  saveProgress,
  serializeLevel,
} from './persist.js';
import { cellFromEvent, drawScene, fitBoard, quotaText } from './render.js';

const TICK_MS = 420;
const SPEEDS = [1, 2, 4];

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const banner = document.getElementById('banner');

const state = {
  progress: loadProgress(),
  mode: 'campaign',
  level: getLevel('01'),
  history: createHistory([]),
  world: null,
  running: false,
  speedIndex: 0,
  tool: 'belt',
  dir: 'E',
  color: 'red',
  erase: false,
  hover: null,
  dragging: false,
  lastPaint: null,
  view: { cell: 48 },
  anim: { progress: 1, moves: new Map() },
  acc: 0,
  lastTs: 0,
  errorFlashUntil: 0,
};

function placements() {
  return state.history.present;
}

function rebuildWorld() {
  state.world = createWorld(state.level, placements());
  state.anim = { progress: 1, moves: new Map() };
  state.acc = 0;
}

function currentGrid() {
  return mergeBoard(state.level, placements());
}

function isFixed(x, y) {
  return (state.level.tiles || []).some((tile) => tile.x === x && tile.y === y);
}

function allowedTools() {
  if (state.mode === 'sandbox' || state.level.id === 'custom') return SANDBOX_TILES;
  return (state.level.allowed || PLAYER_TILES).filter((type) => PLAYER_TILES.includes(type) || SANDBOX_TILES.includes(type));
}

function setBanner(text, kind) {
  if (!text) {
    banner.className = 'banner hidden';
    banner.textContent = '';
    return;
  }
  banner.className = `banner ${kind || ''}`;
  banner.textContent = text;
}

function starsGlyph(n) {
  return `${'★'.repeat(n)}${'☆'.repeat(3 - n)}`;
}

function persistSoon() {
  if (state.mode === 'sandbox') {
    state.progress.sandbox = serializeLevel(
      { ...state.level, tiles: [], allowed: SANDBOX_TILES },
      placements(),
    );
  } else if (state.level.id) {
    state.progress.layouts = state.progress.layouts || {};
    state.progress.layouts[state.level.id] = placements();
  }
  state.progress.lastLevel = state.level.id;
  saveProgress(state.progress);
}

function refreshHud() {
  const used = countTiles(placements());
  document.getElementById('level-title').textContent = state.level.name;
  document.getElementById('level-blurb').textContent = state.level.blurb || '';
  document.getElementById('stat-budget').textContent = `零件 ${used} / ${state.level.budget}`;
  const earned = state.progress.stars[state.level.id] || 0;
  document.getElementById('stat-stars').textContent = starsGlyph(earned);
  document.getElementById('stat-tick').textContent = `节拍 ${state.world ? state.world.tick : 0}`;
  document.getElementById('btn-run').textContent = state.running ? '暂停' : '运行';
  document.getElementById('btn-speed').textContent = `倍速 ×${SPEEDS[state.speedIndex]}`;
  document.getElementById('btn-undo').disabled = !canUndo(state.history);
  document.getElementById('btn-redo').disabled = !canRedo(state.history);
  document.getElementById('btn-campaign').classList.toggle('active', state.mode === 'campaign');
  document.getElementById('btn-sandbox').classList.toggle('active', state.mode === 'sandbox');
  document.getElementById('btn-erase').classList.toggle('active', state.erase);

  const quota = document.getElementById('quota-row');
  quota.innerHTML = '';
  const grid = currentGrid();
  for (let y = 0; y < state.level.height; y += 1) {
    for (let x = 0; x < state.level.width; x += 1) {
      const tile = grid[y][x];
      if (tile && tile.type === TILE.CHUTE) {
        const pill = document.createElement('span');
        pill.className = 'quota-pill';
        pill.textContent = quotaText(tile, state.world ? state.world.chuteCounts[`${x},${y}`] : 0);
        quota.appendChild(pill);
      }
    }
  }
}

function renderLevels() {
  const list = document.getElementById('level-list');
  list.innerHTML = '';
  LEVELS.forEach((level, index) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'level-item';
    const locked = index + 1 > state.progress.unlocked;
    if (locked) btn.classList.add('locked');
    if (state.mode === 'campaign' && state.level.id === level.id) btn.classList.add('current');
    const stars = state.progress.stars[level.id] || 0;
    btn.innerHTML = `<span>${level.id} ${level.name}</span><span>${locked ? '锁定' : starsGlyph(stars)}</span>`;
    btn.addEventListener('click', () => {
      if (locked) return;
      loadCampaign(level.id);
    });
    li.appendChild(btn);
    list.appendChild(li);
  });
}

function renderTools() {
  const grid = document.getElementById('tool-grid');
  grid.innerHTML = '';
  for (const type of allowedTools()) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tool-btn';
    btn.dataset.tool = type;
    btn.textContent = TILE_LABEL[type];
    if (!state.erase && state.tool === type) btn.classList.add('active');
    btn.addEventListener('click', () => {
      state.tool = type;
      state.erase = false;
      renderTools();
      refreshHud();
    });
    grid.appendChild(btn);
  }
}

function makeTile(x, y, dir = state.dir) {
  const tile = { type: state.tool, x, y };
  if (state.tool === TILE.BELT || state.tool === TILE.SPAWNER) tile.dir = dir;
  if (state.tool === TILE.SPLITTER || state.tool === TILE.SORTER) {
    tile.dir = dir;
    tile.alt = dir === 'E' || dir === 'W' ? 'S' : 'E';
    if (state.tool === TILE.SORTER) tile.color = state.color;
  }
  if (state.tool === TILE.SPAWNER) {
    tile.color = state.color;
    tile.interval = 3;
    tile.limit = 6;
    tile.sequence = [state.color];
  }
  if (state.tool === TILE.CHUTE) {
    tile.color = state.color;
    tile.quota = 3;
  }
  return tile;
}

function commit(next) {
  pushHistory(state.history, next);
  state.running = false;
  rebuildWorld();
  persistSoon();
  refreshHud();
}

function paintCell(cell, dir) {
  if (!cell) return;
  if (isFixed(cell.x, cell.y) && state.mode !== 'sandbox') return;
  const next = placements().filter((tile) => !(tile.x === cell.x && tile.y === cell.y));
  if (state.erase) {
    if (next.length !== placements().length) commit(next);
    return;
  }
  if (next.length >= state.level.budget && !placements().some((tile) => tile.x === cell.x && tile.y === cell.y)) {
    setBanner('零件预算已用完，先拆除再放置。', 'bad');
    return;
  }
  const existing = placements().find((tile) => tile.x === cell.x && tile.y === cell.y);
  if (existing && existing.type === state.tool && !dir) {
    next.push(rotateTile(existing));
  } else {
    next.push(makeTile(cell.x, cell.y, dir || state.dir));
  }
  commit(next);
}

function dirBetween(a, b) {
  if (!a || !b) return state.dir;
  if (b.x > a.x) return 'E';
  if (b.x < a.x) return 'W';
  if (b.y > a.y) return 'S';
  if (b.y < a.y) return 'N';
  return state.dir;
}

function applyStep() {
  if (!state.world || state.world.status === 'won' || state.world.status === 'failed') return;
  const before = new Map(state.world.crates.map((crate) => [crate.id, { x: crate.x, y: crate.y }]));
  stepWorld(state.world);
  const moves = new Map();
  for (const event of state.world.events) {
    if (event.type === 'move' || event.type === 'deliver') {
      const prev = before.get(event.id) || { x: event.fromX ?? event.x, y: event.fromY ?? event.y };
      moves.set(event.id, {
        fromX: event.fromX ?? prev.x,
        fromY: event.fromY ?? prev.y,
        x: event.x,
        y: event.y,
      });
    }
  }
  state.anim = { progress: 0, moves };
  if (state.world.status === 'failed') {
    state.running = false;
    state.errorFlashUntil = performance.now() + 1400;
    setBanner(state.world.error?.message || '运转失败', 'bad');
  }
  if (state.world.status === 'won') {
    state.running = false;
    const used = countTiles(placements());
    const stars = starRating(state.level, used, true);
    if (state.mode === 'campaign') {
      const prev = state.progress.stars[state.level.id] || 0;
      state.progress.stars[state.level.id] = Math.max(prev, stars);
      const idx = LEVELS.findIndex((level) => level.id === state.level.id);
      state.progress.unlocked = Math.max(state.progress.unlocked, Math.min(10, idx + 2));
      saveProgress(state.progress);
      renderLevels();
    }
    setBanner(`投递完成！获得 ${starsGlyph(stars)}`, 'good');
  }
  refreshHud();
}

function resetRun() {
  state.running = false;
  rebuildWorld();
  setBanner('');
  refreshHud();
}

function loadCampaign(id) {
  state.mode = 'campaign';
  state.level = getLevel(id);
  const saved = (state.progress.layouts && state.progress.layouts[id]) || [];
  state.history = createHistory(Array.isArray(saved) ? saved : []);
  state.tool = (state.level.allowed && state.level.allowed[0]) || 'belt';
  state.erase = false;
  resetRun();
  renderLevels();
  renderTools();
  resize();
  persistSoon();
}

function loadSandbox(custom) {
  state.mode = 'sandbox';
  if (custom) {
    state.level = {
      ...custom,
      id: custom.id || 'custom',
      allowed: SANDBOX_TILES,
      tiles: custom.tiles || [],
    };
    state.history = createHistory(custom.placements || []);
  } else if (state.progress.sandbox) {
    const saved = state.progress.sandbox;
    state.level = { ...SANDBOX_LEVEL, ...saved, tiles: saved.tiles || [], allowed: SANDBOX_TILES };
    state.history = createHistory(saved.placements || saved.tiles || []);
    if ((saved.tiles || []).length && !(saved.placements || []).length) {
      state.level = { ...state.level, tiles: [] };
      state.history = createHistory(saved.tiles);
    }
  } else {
    state.level = { ...SANDBOX_LEVEL, tiles: [] };
    state.history = createHistory(SANDBOX_LEVEL.tiles.map((tile) => ({ ...tile })));
  }
  state.tool = 'belt';
  state.erase = false;
  resetRun();
  renderLevels();
  renderTools();
  resize();
}

function resize() {
  state.view = fitBoard(canvas, state.level);
}

function draw(ts) {
  const errorFlash = ts < state.errorFlashUntil;
  drawScene(ctx, {
    level: state.level,
    grid: currentGrid(),
    world: state.world,
    cell: state.view.cell,
    time: ts,
    hover: state.hover,
    preview: null,
    errorFlash,
    anim: state.anim,
  });
}

function loop(ts) {
  if (!state.lastTs) state.lastTs = ts;
  const dt = ts - state.lastTs;
  state.lastTs = ts;
  if (state.running) {
    state.acc += dt * SPEEDS[state.speedIndex];
    while (state.acc >= TICK_MS && state.running) {
      applyStep();
      state.acc -= TICK_MS;
    }
    state.anim.progress = Math.min(1, state.acc / TICK_MS);
  } else if (state.anim.progress < 1) {
    state.anim.progress = Math.min(1, state.anim.progress + dt / TICK_MS);
  }
  draw(ts);
  requestAnimationFrame(loop);
}

function bindCanvas() {
  const pointerCell = (event) => cellFromEvent(canvas, state.level, event);

  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    const cell = pointerCell(event);
    state.hover = cell;
    state.dragging = true;
    state.lastPaint = cell;
    if (event.button === 2) {
      state.erase = true;
      paintCell(cell);
      state.erase = false;
      return;
    }
    paintCell(cell);
  });

  canvas.addEventListener('pointermove', (event) => {
    const cell = pointerCell(event);
    state.hover = cell;
    if (!state.dragging || !cell || !state.lastPaint) return;
    if (cell.x === state.lastPaint.x && cell.y === state.lastPaint.y) return;
    if (state.tool === TILE.BELT && !state.erase) {
      const dir = dirBetween(state.lastPaint, cell);
      paintCell(state.lastPaint, dir);
      paintCell(cell, dir);
    } else {
      paintCell(cell);
    }
    state.lastPaint = cell;
  });

  const endDrag = () => {
    state.dragging = false;
    state.lastPaint = null;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

function bindUi() {
  document.getElementById('btn-run').addEventListener('click', () => {
    if (state.world && (state.world.status === 'won' || state.world.status === 'failed')) resetRun();
    state.running = !state.running;
    refreshHud();
  });
  document.getElementById('btn-step').addEventListener('click', () => {
    state.running = false;
    applyStep();
  });
  document.getElementById('btn-speed').addEventListener('click', () => {
    state.speedIndex = (state.speedIndex + 1) % SPEEDS.length;
    refreshHud();
  });
  document.getElementById('btn-reset').addEventListener('click', resetRun);
  document.getElementById('btn-undo').addEventListener('click', () => {
    undo(state.history);
    resetRun();
  });
  document.getElementById('btn-redo').addEventListener('click', () => {
    redo(state.history);
    resetRun();
  });
  document.getElementById('btn-rotate').addEventListener('click', () => {
    const order = ['N', 'E', 'S', 'W'];
    state.dir = order[(order.indexOf(state.dir) + 1) % 4];
    setBanner(`当前朝向：${{ N: '北', E: '东', S: '南', W: '西' }[state.dir]}`);
  });
  document.getElementById('btn-erase').addEventListener('click', () => {
    state.erase = !state.erase;
    refreshHud();
  });
  document.getElementById('btn-color').addEventListener('click', () => {
    state.color = COLORS[(COLORS.indexOf(state.color) + 1) % COLORS.length];
    setBanner(`当前颜色：${COLOR_LABEL[state.color]}`);
  });
  document.getElementById('btn-campaign').addEventListener('click', () => {
    loadCampaign(state.progress.lastLevel && state.progress.lastLevel !== 'sandbox' ? state.progress.lastLevel : '01');
  });
  document.getElementById('btn-sandbox').addEventListener('click', () => loadSandbox());
  document.getElementById('btn-save').addEventListener('click', () => {
    const payload = serializeLevel(
      { ...state.level, tiles: state.mode === 'sandbox' ? [] : state.level.tiles },
      placements(),
    );
    downloadJson(`belt-works-${state.level.id}.json`, payload);
    setBanner('关卡 JSON 已导出。', 'good');
  });
  document.getElementById('file-load').addEventListener('change', async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;
    const text = await file.text();
    const parsed = parseLevelJson(text);
    if (!parsed.ok) {
      setBanner(parsed.error, 'bad');
      return;
    }
    loadSandbox(parsed.level);
    setBanner(`已载入关卡「${parsed.level.name}」。`, 'good');
  });
  document.getElementById('btn-toggle-levels').addEventListener('click', () => {
    const panel = document.getElementById('levels-panel');
    panel.classList.toggle('collapsed');
    const collapsed = panel.classList.contains('collapsed');
    document.getElementById('btn-toggle-levels').textContent = collapsed ? '展开' : '收起';
  });

  window.addEventListener('keydown', (event) => {
    if (event.target && ['INPUT', 'TEXTAREA'].includes(event.target.tagName)) return;
    if (event.code === 'Space') {
      event.preventDefault();
      document.getElementById('btn-run').click();
    } else if (event.key === '.') {
      document.getElementById('btn-step').click();
    } else if (event.key === 'r' || event.key === 'R') {
      document.getElementById('btn-rotate').click();
    } else if ((event.ctrlKey || event.metaKey) && event.key === 'z') {
      event.preventDefault();
      document.getElementById(event.shiftKey ? 'btn-redo' : 'btn-undo').click();
    } else if (event.key === 'z' || event.key === 'Z') {
      document.getElementById('btn-undo').click();
    } else if (event.key === 'y' || event.key === 'Y') {
      document.getElementById('btn-redo').click();
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      state.erase = true;
      if (state.hover) paintCell(state.hover);
      state.erase = false;
    }
  });

  window.addEventListener('resize', resize);
  if (window.matchMedia('(max-width: 980px)').matches) {
    document.getElementById('levels-panel').classList.add('collapsed');
    document.getElementById('btn-toggle-levels').textContent = '展开';
  }
}

function boot() {
  bindCanvas();
  bindUi();
  const last = state.progress.lastLevel;
  if (last === 'sandbox' || last === 'custom') loadSandbox();
  else loadCampaign(LEVELS.some((level) => level.id === last) ? last : '01');
  requestAnimationFrame(loop);
}

boot();

export { state, nextLevelId };
