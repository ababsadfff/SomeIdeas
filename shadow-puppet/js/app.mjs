import {
  JOINT_IDS,
  JOINT_LABELS,
  forwardKinematics,
  hitTestJoint,
  angleFromPointer,
  puppetBounds,
} from './kinematics.mjs';
import { PUPPET_TYPES } from './puppets.mjs';
import { LIGHT_PRESETS, BACKDROPS, applyLightPreset } from './lighting.mjs';
import { interpolateScene, sortKeyframes } from './interpolate.mjs';
import {
  cloneProject,
  addPuppetToProject,
  removePuppetFromProject,
  upsertKeyframeAtTime,
  deleteKeyframe,
  nearestKeyframe,
  writeLivePoseIntoKeyframe,
  syncLiveFromTimeline,
} from './project.mjs';
import { loadPlay } from './plays.mjs';
import { serializeProject, deserializeProject, saveToSlot, loadFromSlot } from './persist.mjs';
import { createHistory, pushHistory, undo, redo, canUndo, canRedo } from './history.mjs';
import { renderStage, canvasPoint, hitLight, STAGE_WIDTH, STAGE_HEIGHT } from './renderer.mjs';
import { createAudioEngine } from './audio.mjs';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const audio = createAudioEngine();

const ui = {
  puppetList: document.getElementById('puppet-list'),
  jointSliders: document.getElementById('joint-sliders'),
  status: document.getElementById('status-line'),
  title: document.getElementById('title-input'),
  subtitle: document.getElementById('subtitle-input'),
  ease: document.getElementById('ease-select'),
  scale: document.getElementById('puppet-scale'),
  intensity: document.getElementById('light-intensity'),
  vignette: document.getElementById('light-vignette'),
  playBtn: document.getElementById('btn-play'),
  loopBtn: document.getElementById('btn-loop'),
  muteBtn: document.getElementById('btn-mute'),
  timeReadout: document.getElementById('time-readout'),
  track: document.getElementById('timeline-track'),
  fill: document.getElementById('timeline-fill'),
  playhead: document.getElementById('playhead'),
  keys: document.getElementById('key-marks'),
};

const state = {
  project: loadPlay('moonLantern'),
  history: createHistory(),
  selectedId: null,
  selectedJoint: 'head',
  playing: false,
  lastTs: 0,
  lastSoundKey: null,
  drag: null,
};

state.selectedId = state.project.puppets[0]?.id || null;

function setStatus(text) {
  ui.status.textContent = text;
}

function selectedPuppet() {
  return state.project.puppets.find((p) => p.id === state.selectedId) || null;
}

function snapshot() {
  return cloneProject(state.project);
}

function commit() {
  pushHistory(state.history, snapshot());
}

function restore(project) {
  state.project = project;
  if (!state.project.puppets.some((p) => p.id === state.selectedId)) {
    state.selectedId = state.project.puppets[0]?.id || null;
  }
  refreshUi();
}

function currentScene() {
  if (state.playing) return interpolateScene(state.project, state.project.time);
  return {
    puppets: state.project.puppets,
    lighting: state.project.lighting,
    backdrop: state.project.backdrop,
    subtitle: state.project.subtitle,
  };
}

function maybeWriteKeyframe() {
  writeLivePoseIntoKeyframe(state.project, state.project.time);
}

function refreshPuppetList() {
  ui.puppetList.innerHTML = '';
  for (const puppet of state.project.puppets) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = `${puppet.name} · ${PUPPET_TYPES[puppet.type]?.name || puppet.type}`;
    if (puppet.id === state.selectedId) btn.classList.add('active');
    btn.addEventListener('click', () => {
      state.selectedId = puppet.id;
      refreshUi();
    });
    li.appendChild(btn);
    ui.puppetList.appendChild(li);
  }
}

function refreshJointSliders() {
  const puppet = selectedPuppet();
  ui.jointSliders.innerHTML = '';
  if (!puppet) return;
  const ids = JOINT_IDS.filter((id) => id !== 'tail' || puppet.type === 'fox');
  for (const id of ids) {
    const label = document.createElement('label');
    label.textContent = JOINT_LABELS[id];
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '-3.14';
    input.max = '3.14';
    input.step = '0.01';
    input.value = String(puppet.joints[id] || 0);
    input.addEventListener('pointerdown', () => commit());
    input.addEventListener('input', () => {
      puppet.joints[id] = Number(input.value);
      state.selectedJoint = id;
      maybeWriteKeyframe();
    });
    label.appendChild(input);
    ui.jointSliders.appendChild(label);
  }
}

function refreshTimeline() {
  const duration = state.project.duration || 1;
  const t = state.project.time || 0;
  const pct = `${(t / duration) * 100}%`;
  ui.fill.style.width = pct;
  ui.playhead.style.left = pct;
  ui.timeReadout.textContent = `${t.toFixed(2)} / ${duration.toFixed(2)}`;
  ui.keys.innerHTML = '';
  for (const key of sortKeyframes(state.project.keyframes)) {
    const mark = document.createElement('button');
    mark.type = 'button';
    mark.className = 'key-mark';
    mark.style.left = `${(key.time / duration) * 100}%`;
    mark.title = `${key.time.toFixed(2)}s ${key.subtitle || ''}`;
    if (Math.abs(key.time - t) < 0.05) mark.classList.add('active');
    mark.addEventListener('click', (event) => {
      event.stopPropagation();
      pause();
      state.project.time = key.time;
      syncLiveFromTimeline(state.project, key.time);
      refreshUi();
    });
    ui.keys.appendChild(mark);
  }
}

function refreshChips() {
  document.querySelectorAll('[data-backdrop]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.backdrop === state.project.backdrop);
  });
  document.querySelectorAll('[data-light]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.light === state.project.lighting.preset);
  });
}

function refreshUi() {
  const puppet = selectedPuppet();
  ui.title.value = state.project.title || '';
  ui.subtitle.value = state.project.subtitle || '';
  ui.ease.value = state.project.ease || 'ease';
  ui.scale.value = String(puppet?.scale ?? 1);
  ui.intensity.value = String(state.project.lighting.intensity);
  ui.vignette.value = String(state.project.lighting.vignette);
  ui.playBtn.textContent = state.playing ? '暂停' : '播放';
  ui.loopBtn.textContent = state.project.loop ? '循环：开' : '循环：关';
  ui.muteBtn.textContent = audio.isMuted() ? '声音：关' : '声音：开';
  document.getElementById('btn-undo').disabled = !canUndo(state.history);
  document.getElementById('btn-redo').disabled = !canRedo(state.history);
  refreshPuppetList();
  refreshJointSliders();
  refreshTimeline();
  refreshChips();
}

function fitCanvas() {
  const wrap = canvas.closest('.stage-wrap') || canvas.parentElement;
  const rect = wrap.getBoundingClientRect();
  const availW = Math.max(160, rect.width - 72);
  const availH = Math.max(120, rect.height - 12);
  const scale = Math.max(0.2, Math.min(availW / STAGE_WIDTH, availH / STAGE_HEIGHT));
  canvas.style.width = `${Math.floor(STAGE_WIDTH * scale)}px`;
  canvas.style.height = `${Math.floor(STAGE_HEIGHT * scale)}px`;
}

function draw() {
  const scene = currentScene();
  renderStage(ctx, scene, {
    selectedId: state.selectedId,
    showLightHandle: !state.playing,
  });
}

function pause() {
  state.playing = false;
  ui.playBtn.textContent = '播放';
  syncLiveFromTimeline(state.project, state.project.time);
  refreshUi();
}

function play() {
  audio.unlock();
  state.playing = true;
  state.lastTs = 0;
  ui.playBtn.textContent = '暂停';
}

function tick(ts) {
  if (state.playing) {
    if (!state.lastTs) state.lastTs = ts;
    const dt = Math.min(0.05, (ts - state.lastTs) / 1000);
    state.lastTs = ts;
    let next = state.project.time + dt;
    if (next >= state.project.duration) {
      if (state.project.loop) next = 0;
      else {
        next = state.project.duration;
        pause();
      }
    }
    const prevKeys = sortKeyframes(state.project.keyframes);
    const crossed = prevKeys.find((k) => k.time > state.project.time && k.time <= next + 1e-4);
    state.project.time = next;
    const scene = interpolateScene(state.project, next);
    state.project.subtitle = scene.subtitle;
    if (crossed?.sound && state.lastSoundKey !== crossed.id) {
      audio.playCue(crossed.sound);
      state.lastSoundKey = crossed.id;
    }
    if (next === 0) state.lastSoundKey = null;
    refreshTimeline();
    ui.subtitle.value = state.project.subtitle || '';
  }
  draw();
  requestAnimationFrame(tick);
}

function pickPuppet(x, y) {
  const ordered = [...state.project.puppets].sort((a, b) => (b.layer || 0) - (a.layer || 0));
  for (const puppet of ordered) {
    const fk = forwardKinematics(puppet);
    const box = puppetBounds(fk);
    if (x >= box.minX - 16 && x <= box.maxX + 16 && y >= box.minY - 16 && y <= box.maxY + 16) {
      return puppet;
    }
  }
  return null;
}

function onPointerDown(event) {
  canvas.setPointerCapture(event.pointerId);
  audio.unlock();
  const { x, y } = canvasPoint(canvas, event);
  if (state.playing) pause();

  if (hitLight(state.project.lighting, x, y)) {
    commit();
    state.drag = { type: 'light' };
    return;
  }

  const current = selectedPuppet();
  if (current) {
    const fk = forwardKinematics(current);
    const joint = hitTestJoint(fk, x, y, 16);
    if (joint) {
      commit();
      state.selectedJoint = joint;
      state.drag = { type: 'joint', id: current.id, joint };
      return;
    }
  }

  const hit = pickPuppet(x, y);
  if (hit) {
    commit();
    state.selectedId = hit.id;
    state.drag = { type: 'move', id: hit.id, dx: hit.x - x, dy: hit.y - y };
    refreshUi();
    return;
  }

  state.drag = null;
}

function onPointerMove(event) {
  if (!state.drag) return;
  const { x, y } = canvasPoint(canvas, event);
  if (state.drag.type === 'light') {
    state.project.lighting.x = Math.min(1, Math.max(0, x / STAGE_WIDTH));
    state.project.lighting.y = Math.min(1, Math.max(0, y / STAGE_HEIGHT));
    maybeWriteKeyframe();
    return;
  }
  const puppet = state.project.puppets.find((p) => p.id === state.drag.id);
  if (!puppet) return;
  if (state.drag.type === 'move') {
    puppet.x = x + state.drag.dx;
    puppet.y = y + state.drag.dy;
    maybeWriteKeyframe();
    return;
  }
  if (state.drag.type === 'joint') {
    const fk = forwardKinematics(puppet);
    puppet.joints[state.drag.joint] = angleFromPointer(puppet, fk, state.drag.joint, x, y);
    maybeWriteKeyframe();
    refreshJointSliders();
  }
}

function onPointerUp() {
  state.drag = null;
}

function seekFromEvent(event) {
  const rect = ui.track.getBoundingClientRect();
  const clientX = event.clientX ?? event.touches?.[0]?.clientX ?? 0;
  const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  pause();
  state.project.time = ratio * state.project.duration;
  syncLiveFromTimeline(state.project, state.project.time);
  refreshUi();
}

function loadProject(project, message) {
  pause();
  state.project = project;
  state.selectedId = project.puppets[0]?.id || null;
  state.history = createHistory();
  state.lastSoundKey = null;
  syncLiveFromTimeline(state.project, 0);
  setStatus(message);
  refreshUi();
}

function bind() {
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);

  document.querySelectorAll('[data-play]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const playData = loadPlay(btn.dataset.play);
      loadProject(playData, `已载入《${playData.title}》。`);
    });
  });

  document.querySelectorAll('[data-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      commit();
      const puppet = addPuppetToProject(state.project, btn.dataset.add, {
        x: 360 + state.project.puppets.length * 40,
        y: 368,
      });
      state.selectedId = puppet.id;
      maybeWriteKeyframe();
      setStatus(`已请出${puppet.name}。`);
      refreshUi();
    });
  });

  document.getElementById('btn-flip').addEventListener('click', () => {
    const puppet = selectedPuppet();
    if (!puppet) return;
    commit();
    puppet.facing = puppet.facing < 0 ? 1 : -1;
    maybeWriteKeyframe();
    refreshUi();
  });

  document.getElementById('btn-delete-puppet').addEventListener('click', () => {
    if (!state.selectedId || state.project.puppets.length <= 1) {
      setStatus('台上至少留一位角色。');
      return;
    }
    commit();
    removePuppetFromProject(state.project, state.selectedId);
    state.selectedId = state.project.puppets[0]?.id || null;
    refreshUi();
  });

  document.getElementById('btn-undo').addEventListener('click', () => {
    if (!canUndo(state.history)) return;
    restore(undo(state.history, snapshot()));
    setStatus('已撤销。');
  });
  document.getElementById('btn-redo').addEventListener('click', () => {
    if (!canRedo(state.history)) return;
    restore(redo(state.history, snapshot()));
    setStatus('已重做。');
  });

  document.getElementById('btn-export').addEventListener('click', () => {
    const blob = new Blob([serializeProject(state.project)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${state.project.title || '皮影小剧'}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setStatus('已导出 JSON 剧本。');
  });

  document.getElementById('file-import').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      loadProject(deserializeProject(text), `已导入《${JSON.parse(text).title || '剧本'}》。`);
    } catch (err) {
      setStatus(`导入失败：${err.message}`);
    }
    event.target.value = '';
  });

  document.querySelectorAll('[data-save-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      saveToSlot(btn.dataset.saveSlot, state.project);
      setStatus(`已存入匣${btn.dataset.saveSlot}。`);
    });
  });
  document.querySelectorAll('[data-load-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      try {
        const loaded = loadFromSlot(btn.dataset.loadSlot);
        if (!loaded) {
          setStatus(`匣${btn.dataset.loadSlot}还是空的。`);
          return;
        }
        loadProject(loaded, `已取出匣${btn.dataset.loadSlot}。`);
      } catch (err) {
        setStatus(`读档失败：${err.message}`);
      }
    });
  });

  ui.title.addEventListener('change', () => {
    commit();
    state.project.title = ui.title.value.trim() || '未名小剧';
  });
  ui.subtitle.addEventListener('input', () => {
    state.project.subtitle = ui.subtitle.value;
    maybeWriteKeyframe();
  });
  ui.subtitle.addEventListener('focus', () => commit());
  ui.ease.addEventListener('change', () => {
    commit();
    state.project.ease = ui.ease.value;
  });
  ui.scale.addEventListener('pointerdown', () => commit());
  ui.scale.addEventListener('input', () => {
    const puppet = selectedPuppet();
    if (!puppet) return;
    const next = Number(ui.scale.value);
    const feet = puppet.y + 64 * puppet.scale;
    puppet.scale = next;
    puppet.y = Math.min(500, feet - 64 * next);
    maybeWriteKeyframe();
  });
  ui.intensity.addEventListener('pointerdown', () => commit());
  ui.intensity.addEventListener('input', () => {
    state.project.lighting.intensity = Number(ui.intensity.value);
    maybeWriteKeyframe();
  });
  ui.vignette.addEventListener('pointerdown', () => commit());
  ui.vignette.addEventListener('input', () => {
    state.project.lighting.vignette = Number(ui.vignette.value);
    maybeWriteKeyframe();
  });

  document.querySelectorAll('[data-backdrop]').forEach((btn) => {
    btn.addEventListener('click', () => {
      commit();
      state.project.backdrop = btn.dataset.backdrop;
      maybeWriteKeyframe();
      setStatus(`背景换成${BACKDROPS[btn.dataset.backdrop].name}。`);
      refreshUi();
    });
  });
  document.querySelectorAll('[data-light]').forEach((btn) => {
    btn.addEventListener('click', () => {
      commit();
      state.project.lighting = applyLightPreset(state.project.lighting, btn.dataset.light);
      maybeWriteKeyframe();
      setStatus(`灯光换成${LIGHT_PRESETS[btn.dataset.light].name}。`);
      refreshUi();
    });
  });

  document.getElementById('btn-layer-up').addEventListener('click', () => {
    const puppet = selectedPuppet();
    if (!puppet) return;
    commit();
    puppet.layer = (puppet.layer || 0) + 1;
    maybeWriteKeyframe();
  });
  document.getElementById('btn-layer-down').addEventListener('click', () => {
    const puppet = selectedPuppet();
    if (!puppet) return;
    commit();
    puppet.layer = (puppet.layer || 0) - 1;
    maybeWriteKeyframe();
  });

  document.getElementById('btn-mute').addEventListener('click', () => {
    audio.setMuted(!audio.isMuted());
    refreshUi();
  });
  document.getElementById('btn-pluck').addEventListener('click', () => { audio.unlock(); audio.pluck(2); });
  document.getElementById('btn-wood').addEventListener('click', () => { audio.unlock(); audio.wood(); });
  document.getElementById('btn-gong').addEventListener('click', () => { audio.unlock(); audio.gong(); });

  ui.playBtn.addEventListener('click', () => {
    if (state.playing) pause();
    else play();
  });
  ui.loopBtn.addEventListener('click', () => {
    state.project.loop = !state.project.loop;
    refreshUi();
  });
  document.getElementById('btn-add-key').addEventListener('click', () => {
    commit();
    upsertKeyframeAtTime(state.project, state.project.time, { subtitle: state.project.subtitle });
    setStatus('已在当前时刻写入关键帧。');
    refreshUi();
  });
  document.getElementById('btn-del-key').addEventListener('click', () => {
    const key = nearestKeyframe(state.project, state.project.time, 0.08);
    if (!key) {
      setStatus('当前时刻没有关键帧。');
      return;
    }
    if (state.project.keyframes.length <= 1) {
      setStatus('至少保留一帧关键帧。');
      return;
    }
    commit();
    deleteKeyframe(state.project, key.id);
    setStatus('已删除关键帧。');
    refreshUi();
  });

  let scrubbing = false;
  ui.track.addEventListener('pointerdown', (event) => {
    scrubbing = true;
    ui.track.setPointerCapture(event.pointerId);
    seekFromEvent(event);
  });
  ui.track.addEventListener('pointermove', (event) => {
    if (scrubbing) seekFromEvent(event);
  });
  ui.track.addEventListener('pointerup', () => { scrubbing = false; });

  window.addEventListener('resize', fitCanvas);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => fitCanvas()).observe(canvas.closest('.stage-wrap') || canvas.parentElement);
  }

  window.addEventListener('keydown', (event) => {
    if (event.target.matches('input, textarea, select')) return;
    if (event.code === 'Space') {
      event.preventDefault();
      if (state.playing) pause();
      else play();
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      document.getElementById('btn-undo').click();
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      document.getElementById('btn-redo').click();
    }
  });
}

function boot() {
  syncLiveFromTimeline(state.project, 0);
  bind();
  fitCanvas();
  requestAnimationFrame(() => fitCanvas());
  refreshUi();
  setStatus('已开演《月夜借灯》。可拖动角色与关节。');
  requestAnimationFrame(tick);
}

boot();
