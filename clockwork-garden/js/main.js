import {
  GRID,
  CRANK_LEN,
  MACHINE_LABELS,
  dirLabel,
} from './constants.js';
import {
  solve,
  checkWin,
  snapPlacement,
  previewMeshState,
  cloneWorld,
  isDisk,
  diskRadius,
  allocId,
  partLayer,
} from './kinematics.js';
import {
  LEVELS,
  getLevel,
  levelWorld,
  inventoryCatalog,
  SANDBOX_INVENTORY,
} from './levels.js';
import { PRESETS, getPreset } from './presets.js';
import { exportSave, importSave } from './serialize.js';
import { loadProgress, markLevelComplete, rememberWorld } from './storage.js';
import { createRenderer } from './render.js';

const canvas = document.getElementById('stage');
const renderer = createRenderer(canvas);

const ui = {
  overlay: document.getElementById('overlay'),
  inventory: document.getElementById('inventory'),
  levelGrid: document.getElementById('level-grid'),
  goals: document.getElementById('goals'),
  readout: document.getElementById('readout'),
  hint: document.getElementById('hint'),
  goalTitle: document.getElementById('goal-title'),
  status: document.getElementById('status-line'),
  modeLabel: document.getElementById('mode-label'),
  toast: document.getElementById('toast'),
  win: document.getElementById('win-banner'),
  winText: document.getElementById('win-text'),
  sandboxBox: document.getElementById('sandbox-box'),
  presetList: document.getElementById('preset-list'),
  layerBtn: document.getElementById('btn-layer'),
  runBtn: document.getElementById('btn-run'),
};

const catalog = inventoryCatalog();

const app = {
  progress: loadProgress(),
  mode: 'menu',
  levelId: LEVELS[0].id,
  world: levelWorld(LEVELS[0]),
  inventory: { ...LEVELS[0].inventory },
  tool: 'select',
  placeKey: null,
  layer: 0,
  selectedId: null,
  pendingBelt: null,
  pendingRod: null,
  crossed: false,
  running: true,
  won: false,
  history: [],
  future: [],
  angles: {},
  time: 0,
  ghost: null,
  ghostMesh: false,
  ghostBad: false,
  hover: null,
  drag: null,
  analysis: solve(levelWorld(LEVELS[0])),
};

function toast(text) {
  ui.toast.textContent = text;
  ui.toast.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => ui.toast.classList.add('hidden'), 1800);
}

function snapshot() {
  app.history.push({
    world: cloneWorld(app.world),
    inventory: { ...app.inventory },
  });
  if (app.history.length > 80) app.history.shift();
  app.future = [];
}

function restore(entry) {
  app.world = cloneWorld(entry.world);
  app.inventory = { ...entry.inventory };
  app.selectedId = null;
  refresh();
}

function remainingInventory() {
  const inv = { ...app.inventory };
  return inv;
}

function refresh() {
  app.analysis = solve(app.world);
  persist();
  renderHud();
}

function persist() {
  if (app.mode === 'menu') return;
  rememberWorld(app.progress, app.mode, app.levelId, app.world);
}

function currentLevel() {
  return getLevel(app.levelId);
}

function startLevel(id) {
  const level = getLevel(id);
  if (!app.progress.unlocked.includes(level.id)) {
    toast('这一关尚未解锁');
    return;
  }
  app.mode = 'level';
  app.levelId = level.id;
  const saved = app.progress.levels?.[level.id];
  app.world = saved?.world ? cloneWorld(saved.world) : levelWorld(level);
  app.inventory = computeInventory(level.inventory, app.world, level);
  app.history = [];
  app.future = [];
  app.selectedId = null;
  app.won = false;
  app.running = true;
  ui.overlay.classList.add('hidden');
  ui.win.classList.add('hidden');
  ui.sandboxBox.classList.add('hidden');
  refresh();
}

function startSandbox(presetId) {
  app.mode = 'sandbox';
  const saved = app.progress.sandbox;
  if (presetId) {
    app.world = cloneWorld(getPreset(presetId).world);
  } else if (saved?.world) {
    app.world = cloneWorld(saved.world);
  } else {
    app.world = cloneWorld(getPreset('idler').world);
  }
  app.inventory = { ...SANDBOX_INVENTORY };
  app.history = [];
  app.future = [];
  app.selectedId = null;
  app.won = false;
  app.running = true;
  ui.overlay.classList.add('hidden');
  ui.win.classList.add('hidden');
  ui.sandboxBox.classList.remove('hidden');
  refresh();
}

function computeInventory(base, world, level) {
  const inv = { ...base };
  const fixedIds = new Set(level.fixed.map((p) => p.id));
  for (const part of world.parts) {
    if (fixedIds.has(part.id) || part.fixed) continue;
    const key = partKey(part);
    if (key && inv[key] != null) inv[key] -= 1;
  }
  return inv;
}

function partKey(part) {
  if (part.type === 'gear') return `gear${part.teeth}`;
  if (part.type === 'pulley') return `pulley${part.radius}`;
  if (['belt', 'crank', 'rod'].includes(part.type)) return part.type;
  return null;
}

function hitPart(x, y) {
  const disks = app.world.parts.filter(isDisk).slice().reverse();
  for (const part of disks) {
    if (Math.hypot(part.x - x, part.y - y) <= diskRadius(part) + 8) return part;
  }
  for (const crank of app.world.parts.filter((p) => p.type === 'crank')) {
    const mount = app.world.parts.find((p) => p.id === crank.mountId);
    if (!mount) continue;
    const ang = app.angles[mount.id] || 0;
    const px = mount.x + Math.cos(ang) * crank.length;
    const py = mount.y + Math.sin(ang) * crank.length;
    if (Math.hypot(px - x, py - y) < 12) return crank;
  }
  for (const belt of app.world.parts.filter((p) => p.type === 'belt' || p.type === 'rod')) {
    if (belt.type === 'belt') {
      const a = app.world.parts.find((p) => p.id === belt.a);
      const b = app.world.parts.find((p) => p.id === belt.b);
      if (a && b && distToSegment(x, y, a.x, a.y, b.x, b.y) < 10) return belt;
    }
  }
  return null;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function canStack(x, y, layer) {
  return app.world.parts.filter(isDisk).every((p) => {
    if (Math.hypot(p.x - x, p.y - y) > 1.2) return true;
    return partLayer(p) !== layer;
  });
}

function placeDisk(spec, x, y) {
  const ghost = { id: -1, ...spec, x, y, layer: app.layer };
  const snap = snapPlacement(app.world, ghost, x, y, GRID);
  if (!canStack(snap.x, snap.y, app.layer)) {
    const stacked = app.world.parts.find((p) => isDisk(p) && Math.hypot(p.x - snap.x, p.y - snap.y) <= 1.2);
    if (stacked) {
      app.layer = Math.min(3, partLayer(stacked) + 1);
    } else {
      toast('这里已经有零件了');
      return;
    }
  }
  if (!canStack(snap.x, snap.y, app.layer)) {
    toast('这一层已经占用');
    return;
  }
  const key = partKey({ ...spec });
  if ((app.inventory[key] || 0) <= 0) {
    toast('零件不够了');
    return;
  }
  snapshot();
  const id = allocId(app.world);
  app.world.parts.push({ id, ...spec, x: snap.x, y: snap.y, layer: app.layer });
  app.inventory[key] -= 1;
  app.selectedId = id;
  refresh();
}

function attachCrank(part) {
  if (!isDisk(part)) {
    toast('请点选一只齿轮、滑轮或机械轴');
    return;
  }
  if (app.world.parts.some((p) => p.type === 'crank' && p.mountId === part.id)) {
    toast('这根轴已经有曲柄');
    return;
  }
  if ((app.inventory.crank || 0) <= 0) {
    toast('曲柄不够了');
    return;
  }
  snapshot();
  const id = allocId(app.world);
  app.world.parts.push({
    id,
    type: 'crank',
    mountId: part.id,
    x: part.x,
    y: part.y,
    length: CRANK_LEN,
  });
  app.inventory.crank -= 1;
  refresh();
}

function connectBelt(part) {
  if (part.type !== 'pulley') {
    toast('皮带要连在滑轮上');
    return;
  }
  if (!app.pendingBelt) {
    app.pendingBelt = part.id;
    toast('再点另一只滑轮');
    return;
  }
  if (app.pendingBelt === part.id) return;
  if ((app.inventory.belt || 0) <= 0) {
    toast('皮带不够了');
    return;
  }
  snapshot();
  const id = allocId(app.world);
  app.world.parts.push({
    id,
    type: 'belt',
    a: app.pendingBelt,
    b: part.id,
    crossed: app.crossed,
  });
  app.inventory.belt -= 1;
  app.pendingBelt = null;
  refresh();
}

function connectRod(part) {
  const crank = part.type === 'crank' ? part : null;
  if (!crank) {
    toast('连杆要连在曲柄销上');
    return;
  }
  if (!app.pendingRod) {
    app.pendingRod = crank.id;
    toast('再点另一只曲柄');
    return;
  }
  if (app.pendingRod === crank.id) return;
  if ((app.inventory.rod || 0) <= 0) {
    toast('连杆不够了');
    return;
  }
  const a = app.world.parts.find((p) => p.id === app.pendingRod);
  const ma = app.world.parts.find((p) => p.id === a.mountId);
  const mb = app.world.parts.find((p) => p.id === crank.mountId);
  snapshot();
  const id = allocId(app.world);
  app.world.parts.push({
    id,
    type: 'rod',
    a: a.id,
    b: crank.id,
    crossed: app.crossed,
    length: Math.hypot(mb.x - ma.x, mb.y - ma.y),
  });
  app.inventory.rod -= 1;
  app.pendingRod = null;
  refresh();
}

function removePart(part) {
  if (!part) return;
  if (part.fixed && app.mode === 'level') {
    toast('关卡里的发条和机械不能拆除');
    return;
  }
  snapshot();
  const drop = new Set([part.id]);
  if (isDisk(part)) {
    for (const c of app.world.parts.filter((p) => p.type === 'crank' && p.mountId === part.id)) drop.add(c.id);
  }
  for (const p of app.world.parts) {
    if ((p.type === 'belt' || p.type === 'rod') && (drop.has(p.a) || drop.has(p.b))) drop.add(p.id);
    if (p.type === 'rod') {
      const ca = app.world.parts.find((c) => c.id === p.a);
      const cb = app.world.parts.find((c) => c.id === p.b);
      if ((ca && drop.has(ca.id)) || (cb && drop.has(cb.id))) drop.add(p.id);
    }
  }
  for (const id of drop) {
    const gone = app.world.parts.find((p) => p.id === id);
    const key = gone ? partKey(gone) : null;
    if (key && app.inventory[key] != null) app.inventory[key] += 1;
  }
  app.world.parts = app.world.parts.filter((p) => !drop.has(p.id));
  app.selectedId = null;
  refresh();
}

function renderHud() {
  const inv = remainingInventory();
  ui.inventory.innerHTML = '';
  const keys = app.mode === 'sandbox' ? Object.keys(SANDBOX_INVENTORY) : Object.keys(currentLevel().inventory);
  for (const key of keys) {
    const meta = catalog[key];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `inv${app.placeKey === key ? ' active' : ''}`;
    btn.disabled = (inv[key] || 0) <= 0;
    btn.innerHTML = `${meta.label}<small>剩余 ${inv[key] || 0}</small>`;
    btn.addEventListener('click', () => {
      app.placeKey = key;
      app.tool = meta.type === 'belt' || meta.type === 'rod' || meta.type === 'crank' ? meta.type : 'place';
      app.pendingBelt = null;
      app.pendingRod = null;
      syncTools();
      renderHud();
    });
    ui.inventory.appendChild(btn);
  }

  if (app.mode === 'level') {
    const level = currentLevel();
    ui.modeLabel.textContent = `第 ${level.index} 关 · ${level.title}`;
    ui.goalTitle.textContent = '关卡目标';
    ui.hint.textContent = level.hint;
  } else if (app.mode === 'sandbox') {
    ui.modeLabel.textContent = '自由沙盒';
    ui.goalTitle.textContent = '沙盒目标';
    ui.hint.textContent = '自由拼接传动。可载入预设，或导出 / 导入 JSON。机械仍会显示目标转速。';
  }

  ui.goals.innerHTML = '';
  for (const m of app.analysis.machines) {
    const li = document.createElement('li');
    li.className = m.satisfied ? 'ok' : 'bad';
    li.textContent = `${MACHINE_LABELS[m.kind]}：${m.rpm.toFixed(1)} 转 ${m.dir ? dirLabel(m.dir) : '静止'} / 目标 ${m.targetRpm} 转 ${dirLabel(m.targetDir)}`;
    ui.goals.appendChild(li);
  }

  if (app.analysis.jammed) {
    ui.status.textContent = '卡死冲突';
    ui.status.className = 'status jam';
  } else if (app.analysis.collisions.length) {
    ui.status.textContent = '零件互相卡住（碰撞）';
    ui.status.className = 'status jam';
  } else if (checkWin(app.world, app.analysis)) {
    ui.status.textContent = '传动吻合';
    ui.status.className = 'status ok';
  } else {
    ui.status.textContent = app.running ? '运转中' : '已暂停';
    ui.status.className = 'status';
  }

  ui.readout.innerHTML = '';
  if (app.analysis.conflicts[0]) {
    const li = document.createElement('li');
    li.textContent = app.analysis.conflicts[0].message;
    ui.readout.appendChild(li);
  }
  for (const mesh of app.analysis.meshes.slice(0, 6)) {
    const li = document.createElement('li');
    li.textContent = `咬合 #${mesh.a} ↔ #${mesh.b}`;
    ui.readout.appendChild(li);
  }

  ui.layerBtn.textContent = `层次 ${app.layer}`;
  ui.runBtn.textContent = app.running ? '暂停' : '运转';

  if (app.mode === 'level' && checkWin(app.world, app.analysis) && !app.won) {
    app.won = true;
    markLevelComplete(app.progress, app.levelId);
    ui.win.classList.remove('hidden');
    ui.winText.textContent = `${currentLevel().title} 完成。`;
    renderLevelGrid();
  }
}

function renderLevelGrid() {
  ui.levelGrid.innerHTML = '';
  for (const level of LEVELS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const locked = !app.progress.unlocked.includes(level.id);
    const done = app.progress.completed.includes(level.id);
    btn.className = `level-chip${locked ? ' locked' : ''}${done ? ' done' : ''}`;
    btn.innerHTML = `<strong>${level.index}. ${level.title}</strong><br><small>${done ? '已完成' : locked ? '未解锁' : '可挑战'}</small>`;
    btn.addEventListener('click', () => startLevel(level.id));
    ui.levelGrid.appendChild(btn);
  }
}

function renderPresets() {
  ui.presetList.innerHTML = '';
  for (const preset of PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.innerHTML = `<strong>${preset.title}</strong><br><small>${preset.blurb}</small>`;
    btn.addEventListener('click', () => startSandbox(preset.id));
    ui.presetList.appendChild(btn);
  }
}

function syncTools() {
  document.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === app.tool);
  });
}

function pointerPos(ev) {
  const rect = canvas.getBoundingClientRect();
  return renderer.screenToWorld(ev.clientX - rect.left, ev.clientY - rect.top);
}

function onPointerDown(ev) {
  if (app.mode === 'menu') return;
  canvas.setPointerCapture(ev.pointerId);
  const p = pointerPos(ev);
  const hit = hitPart(p.x, p.y);

  if (app.tool === 'erase') {
    removePart(hit);
    return;
  }
  if (app.tool === 'belt') {
    if (hit) connectBelt(hit);
    return;
  }
  if (app.tool === 'crank') {
    if (hit) attachCrank(hit);
    return;
  }
  if (app.tool === 'rod') {
    if (hit) connectRod(hit);
    return;
  }
  if (app.tool === 'place' && app.placeKey) {
    const meta = catalog[app.placeKey];
    if (meta.type === 'gear') placeDisk({ type: 'gear', teeth: meta.teeth }, p.x, p.y);
    if (meta.type === 'pulley') placeDisk({ type: 'pulley', radius: meta.radius }, p.x, p.y);
    return;
  }

  if (hit) {
    app.selectedId = hit.id;
    if (isDisk(hit) && !hit.fixed) {
      app.drag = { id: hit.id, dx: hit.x - p.x, dy: hit.y - p.y, moved: false };
    }
    renderHud();
  } else {
    app.selectedId = null;
    renderHud();
  }
}

function onPointerMove(ev) {
  if (app.mode === 'menu') return;
  const p = pointerPos(ev);
  if (app.tool === 'place' && app.placeKey) {
    const meta = catalog[app.placeKey];
    const spec = meta.type === 'gear'
      ? { type: 'gear', teeth: meta.teeth, layer: app.layer }
      : meta.type === 'pulley'
        ? { type: 'pulley', radius: meta.radius, layer: app.layer }
        : null;
    if (spec) {
      const snap = snapPlacement(app.world, { id: -1, ...spec }, p.x, p.y, GRID);
      app.ghost = { id: -1, ...spec, x: snap.x, y: snap.y };
      const preview = previewMeshState(app.world, app.ghost);
      app.ghostMesh = preview.meshes.length > 0;
      app.ghostBad = preview.collisions.length > 0;
      app.hover = snap;
    }
  } else {
    app.ghost = null;
  }

  if (app.drag) {
    const part = app.world.parts.find((x) => x.id === app.drag.id);
    if (!part) return;
    if (!app.drag.moved) {
      snapshot();
      app.drag.moved = true;
    }
    const snap = snapPlacement(app.world, part, p.x + app.drag.dx, p.y + app.drag.dy, GRID);
    part.x = snap.x;
    part.y = snap.y;
    app.analysis = solve(app.world);
  }
}

function onPointerUp() {
  if (app.drag) {
    app.drag = null;
    refresh();
  }
}

function undo() {
  const prev = app.history.pop();
  if (!prev) return;
  app.future.push({ world: cloneWorld(app.world), inventory: { ...app.inventory } });
  restore(prev);
}

function redo() {
  const next = app.future.pop();
  if (!next) return;
  app.history.push({ world: cloneWorld(app.world), inventory: { ...app.inventory } });
  restore(next);
}

function toggleSelectedCrossOrLayer() {
  const part = app.world.parts.find((p) => p.id === app.selectedId);
  if (!part) return;
  if (part.type === 'belt' || part.type === 'rod') {
    snapshot();
    part.crossed = !part.crossed;
    refresh();
  }
}

function cycleLayer() {
  const part = app.world.parts.find((p) => p.id === app.selectedId);
  if (part && isDisk(part) && !part.fixed) {
    snapshot();
    part.layer = (partLayer(part) + 1) % 4;
    app.layer = part.layer;
    refresh();
    return;
  }
  app.layer = (app.layer + 1) % 4;
  ui.layerBtn.textContent = `层次 ${app.layer}`;
}

function download(text, name) {
  const blob = new Blob([text], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

function bind() {
  document.getElementById('btn-start').addEventListener('click', () => startLevel(app.progress.lastLevelId || LEVELS[0].id));
  document.getElementById('btn-sandbox').addEventListener('click', () => startSandbox());
  document.getElementById('btn-menu').addEventListener('click', () => {
    app.mode = 'menu';
    ui.overlay.classList.remove('hidden');
    ui.win.classList.add('hidden');
    renderLevelGrid();
  });
  document.getElementById('btn-undo').addEventListener('click', undo);
  document.getElementById('btn-redo').addEventListener('click', redo);
  document.getElementById('btn-run').addEventListener('click', () => {
    app.running = !app.running;
    renderHud();
  });
  document.getElementById('btn-delete').addEventListener('click', () => {
    removePart(app.world.parts.find((p) => p.id === app.selectedId));
  });
  document.getElementById('btn-layer').addEventListener('click', cycleLayer);
  document.getElementById('btn-cross').addEventListener('click', () => {
    const part = app.world.parts.find((p) => p.id === app.selectedId);
    if (part && (part.type === 'belt' || part.type === 'rod')) toggleSelectedCrossOrLayer();
    else {
      app.crossed = !app.crossed;
      toast(app.crossed ? '接下来使用交叉连接' : '接下来使用开口连接');
    }
  });
  document.getElementById('btn-next').addEventListener('click', () => {
    const idx = LEVELS.findIndex((lv) => lv.id === app.levelId);
    const next = LEVELS[idx + 1];
    if (next) startLevel(next.id);
    else {
      ui.win.classList.add('hidden');
      toast('全部关卡完成，去沙盒继续玩吧');
    }
  });
  document.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.tool = btn.dataset.tool;
      app.placeKey = null;
      app.pendingBelt = null;
      app.pendingRod = null;
      syncTools();
    });
  });
  document.getElementById('btn-export').addEventListener('click', () => {
    try {
      download(exportSave({ mode: 'sandbox', world: app.world }), 'clockwork-garden.json');
    } catch (err) {
      toast(err.message);
    }
  });
  document.getElementById('btn-import').addEventListener('click', () => {
    document.getElementById('import-file').click();
  });
  document.getElementById('import-file').addEventListener('change', async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const loaded = importSave(text);
    if (!loaded.ok) {
      toast(loaded.error);
      return;
    }
    snapshot();
    app.world = cloneWorld(loaded.data.world);
    refresh();
    toast('导入成功');
    ev.target.value = '';
  });

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('resize', () => renderer.resize());
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'z' && (ev.ctrlKey || ev.metaKey) && !ev.shiftKey) {
      ev.preventDefault();
      undo();
    } else if ((ev.key === 'y' && (ev.ctrlKey || ev.metaKey)) || (ev.key === 'z' && ev.shiftKey && (ev.ctrlKey || ev.metaKey))) {
      ev.preventDefault();
      redo();
    } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
      removePart(app.world.parts.find((p) => p.id === app.selectedId));
    } else if (ev.key === ' ') {
      ev.preventDefault();
      app.running = !app.running;
      renderHud();
    }
  });
}

function tick(now) {
  const t = now / 1000;
  const dt = Math.min(0.05, t - (app.time || t));
  app.time = t;
  if (app.running && !app.analysis.jammed) {
    for (const part of app.world.parts.filter(isDisk)) {
      const st = app.analysis.partsState[part.id];
      const omega = st ? st.omega : 0;
      app.angles[part.id] = (app.angles[part.id] || 0) + omega * dt * (Math.PI / 30);
    }
  }
  renderer.draw({
    world: app.world,
    analysis: app.analysis,
    angles: app.angles,
    selectedId: app.selectedId,
    ghost: app.ghost,
    ghostMesh: app.ghostMesh,
    ghostBad: app.ghostBad,
    hover: app.hover,
    time: app.time,
  });
  requestAnimationFrame(tick);
}

bind();
renderLevelGrid();
renderPresets();
refresh();
requestAnimationFrame(tick);
