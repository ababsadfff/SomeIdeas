import { PRESETS, getPreset } from './presets.js';
import {
  projectFromNotation,
  notationFromProject,
  serializeProject,
  parseProjectJson,
  applyScaleLock,
  resizeProjectSteps,
  STORAGE_KEY,
  cloneProject,
} from './project.js';
import { SCALE_PRESETS, parseScale, scaleNotesInRange, quantizeNoteName } from './scales.js';
import { AudioEngine } from './audio-engine.js';

const engine = new AudioEngine();

const state = {
  project: null,
  lastValid: null,
  notation: '',
  selectedNote: 'C4',
  playhead: -1,
  syncing: false,
  activePreset: 'lofi',
};

const els = {
  play: document.getElementById('btn-play'),
  stop: document.getElementById('btn-stop'),
  bpm: document.getElementById('bpm'),
  scale: document.getElementById('scale'),
  scaleLock: document.getElementById('scale-lock'),
  swing: document.getElementById('swing'),
  swingVal: document.getElementById('swing-val'),
  steps: document.getElementById('steps'),
  presets: document.getElementById('presets'),
  palette: document.getElementById('note-palette'),
  grid: document.getElementById('grid'),
  notation: document.getElementById('notation'),
  errors: document.getElementById('errors'),
  mixer: document.getElementById('mixer'),
  masterVol: document.getElementById('master-vol'),
  filter: document.getElementById('filter'),
  filterVal: document.getElementById('filter-val'),
  delay: document.getElementById('delay'),
  reverb: document.getElementById('reverb'),
  scope: document.getElementById('scope'),
  quickSave: document.getElementById('btn-quick-save'),
  quickLoad: document.getElementById('btn-quick-load'),
  jsonSave: document.getElementById('btn-json-save'),
  jsonFile: document.getElementById('json-file'),
  wav: document.getElementById('btn-wav'),
  status: document.getElementById('status'),
};

init();

function init() {
  fillScaleSelect();
  renderPresetButtons();
  bindEvents();
  loadPreset('lofi');
  drawScope();
}

function fillScaleSelect() {
  els.scale.replaceChildren();
  for (const item of SCALE_PRESETS) {
    const opt = document.createElement('option');
    opt.value = item.id;
    opt.textContent = item.label;
    els.scale.append(opt);
  }
}

function renderPresetButtons() {
  els.presets.replaceChildren();
  for (const preset of PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-btn';
    btn.dataset.id = preset.id;
    btn.textContent = preset.name;
    btn.addEventListener('click', () => loadPreset(preset.id));
    els.presets.append(btn);
  }
}

function bindEvents() {
  els.play.addEventListener('click', onPlay);
  els.stop.addEventListener('click', onStop);
  els.bpm.addEventListener('change', onMetaChange);
  els.scale.addEventListener('change', onScaleChange);
  els.scaleLock.addEventListener('change', onScaleLockChange);
  els.swing.addEventListener('input', onSwingInput);
  els.steps.addEventListener('change', onStepsChange);
  els.notation.addEventListener('input', onNotationInput);
  els.masterVol.addEventListener('input', onFxChange);
  els.filter.addEventListener('input', onFxChange);
  els.delay.addEventListener('input', onFxChange);
  els.reverb.addEventListener('input', onFxChange);
  els.quickSave.addEventListener('click', quickSave);
  els.quickLoad.addEventListener('click', quickLoad);
  els.jsonSave.addEventListener('click', downloadJson);
  els.jsonFile.addEventListener('change', uploadJson);
  els.wav.addEventListener('click', exportWav);
  window.addEventListener('keydown', (ev) => {
    if (ev.code === 'Space' && ev.target === document.body) {
      ev.preventDefault();
      if (engine.playing) onStop();
      else onPlay();
    }
  });
  engine.onStep = (step) => {
    state.playhead = step;
    highlightPlayhead();
  };
}

function loadPreset(id) {
  const preset = getPreset(id);
  state.activePreset = preset.id;
  applyNotation(preset.notation, { source: 'preset' });
  setStatus(`已载入 ${preset.name}`);
  markActivePreset();
}

function applyNotation(text, { source }) {
  const previous = source === 'preset' ? null : state.project;
  const result = projectFromNotation(text, previous);
  showErrors(result.parsed.errors);
  if (!result.ok) {
    if (source === 'text') setStatus('谱面有误，仍按上一份有效图案播放');
    return false;
  }
  state.project = result.project;
  state.lastValid = cloneProject(result.project);
  state.notation = source === 'text' ? text : notationFromProject(result.project);
  if (source !== 'text') writeNotation(state.notation);
  syncControlsFromProject();
  renderAll();
  engine.applyProject(state.project);
  return true;
}

function onNotationInput() {
  if (state.syncing) return;
  applyNotation(els.notation.value, { source: 'text' });
}

function commitProject({ rewriteNotation = true } = {}) {
  state.lastValid = cloneProject(state.project);
  if (rewriteNotation) {
    state.notation = notationFromProject(state.project);
    writeNotation(state.notation);
    showErrors([]);
  }
  syncControlsFromProject();
  renderAll();
  engine.applyProject(state.project);
}

function writeNotation(text) {
  state.syncing = true;
  els.notation.value = text;
  state.syncing = false;
}

function onMetaChange() {
  if (!state.project) return;
  const bpm = Number(els.bpm.value);
  if (!Number.isFinite(bpm) || bpm < 40 || bpm > 240) {
    els.bpm.value = String(state.project.bpm);
    return;
  }
  state.project.bpm = bpm;
  commitProject();
}

function onScaleChange() {
  if (!state.project) return;
  const parsed = parseScale(els.scale.value);
  if (!parsed) return;
  state.project.scale = parsed.id;
  if (state.project.scaleLock) {
    state.project = applyScaleLock(state.project);
    state.selectedNote = quantizeNoteName(state.selectedNote, parsed.id);
  }
  commitProject();
}

function onScaleLockChange() {
  if (!state.project) return;
  state.project.scaleLock = els.scaleLock.checked;
  if (state.project.scaleLock) {
    state.project = applyScaleLock(state.project);
    state.selectedNote = quantizeNoteName(state.selectedNote, state.project.scale);
  }
  commitProject();
}

function onSwingInput() {
  if (!state.project) return;
  state.project.swing = Number(els.swing.value);
  els.swingVal.textContent = state.project.swing.toFixed(2);
  commitProject();
}

function onStepsChange() {
  if (!state.project) return;
  state.project = resizeProjectSteps(state.project, Number(els.steps.value));
  commitProject();
}

function onFxChange() {
  if (!state.project) return;
  state.project.master.volume = Number(els.masterVol.value);
  state.project.master.filter = Number(els.filter.value);
  state.project.master.delay = Number(els.delay.value);
  state.project.master.reverb = Number(els.reverb.value);
  els.filterVal.textContent = `${Math.round(state.project.master.filter)} Hz`;
  rememberLiveProject();
  engine.applyProject(state.project);
}

function rememberLiveProject() {
  if (state.project) state.lastValid = cloneProject(state.project);
}

function syncControlsFromProject() {
  const p = state.project;
  if (!p) return;
  els.bpm.value = String(p.bpm);
  ensureScaleOption(p.scale);
  els.scale.value = p.scale;
  els.scaleLock.checked = Boolean(p.scaleLock);
  els.swing.value = String(p.swing);
  els.swingVal.textContent = Number(p.swing).toFixed(2);
  els.steps.value = String(p.steps);
  els.masterVol.value = String(p.master.volume);
  els.filter.value = String(p.master.filter);
  els.filterVal.textContent = `${Math.round(p.master.filter)} Hz`;
  els.delay.value = String(p.master.delay);
  els.reverb.value = String(p.master.reverb);
}

function ensureScaleOption(id) {
  if ([...els.scale.options].some((o) => o.value === id)) return;
  const parsed = parseScale(id);
  const opt = document.createElement('option');
  opt.value = id;
  opt.textContent = parsed ? parsed.label : id;
  els.scale.append(opt);
}

function renderAll() {
  renderPalette();
  renderGrid();
  renderMixer();
}

function renderPalette() {
  els.palette.replaceChildren();
  const scale = state.project?.scaleLock ? state.project.scale : null;
  const notes = scale
    ? scaleNotesInRange(scale, 48, 84)
    : chromaticRange(48, 72);
  if (!notes.includes(state.selectedNote)) state.selectedNote = notes[0] || 'C4';
  for (const name of notes) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `note-chip${name === state.selectedNote ? ' active' : ''}`;
    btn.textContent = name;
    btn.addEventListener('click', () => {
      state.selectedNote = name;
      renderPalette();
    });
    els.palette.append(btn);
  }
}

function chromaticRange(lo, hi) {
  const names = [];
  const pc = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  for (let m = lo; m <= hi; m += 1) {
    names.push(`${pc[m % 12]}${Math.floor(m / 12) - 1}`);
  }
  return names;
}

function renderGrid() {
  const project = state.project;
  els.grid.replaceChildren();
  if (!project) return;
  const seq = document.createElement('div');
  seq.className = 'seq';
  seq.style.setProperty('--steps', String(project.steps));
  for (const track of project.tracks) {
    const row = document.createElement('div');
    row.className = 'seq-row';
    const label = document.createElement('div');
    label.className = 'seq-label';
    label.style.borderLeftColor = voiceColor(track);
    const strong = document.createElement('strong');
    strong.textContent = track.name;
    const small = document.createElement('small');
    small.textContent = track.kind === 'drum' ? '鼓组' : track.waveform;
    label.append(strong, small);
    row.append(label);
    track.steps.forEach((step, index) => {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `cell ${track.voice}${index % 4 === 0 ? ' beat' : ''}${isOn(step) ? ' on' : ''}${state.playhead === index ? ' playhead' : ''}`;
      cell.dataset.track = track.id;
      cell.dataset.step = String(index);
      cell.textContent = cellLabel(step, track.kind);
      cell.title = `${track.name} · 第 ${index + 1} 步`;
      cell.addEventListener('click', () => toggleCell(track.id, index));
      row.append(cell);
    });
    seq.append(row);
  }
  els.grid.append(seq);
}

function renderMixer() {
  const project = state.project;
  els.mixer.replaceChildren();
  if (!project) return;
  for (const track of project.tracks) {
    const card = document.createElement('article');
    card.className = 'mix-card';
    const head = document.createElement('header');
    const title = document.createElement('span');
    title.textContent = track.name;
    const wave = document.createElement('span');
    wave.textContent = track.kind === 'drum' ? track.voice : track.waveform;
    head.append(title, wave);

    const actions = document.createElement('div');
    actions.className = 'mix-actions';
    const mute = document.createElement('button');
    mute.type = 'button';
    mute.className = `btn${track.mute ? ' on' : ''}`;
    mute.textContent = '静音';
    mute.addEventListener('click', () => {
      track.mute = !track.mute;
      rememberLiveProject();
      engine.applyProject(project);
      renderMixer();
    });
    const solo = document.createElement('button');
    solo.type = 'button';
    solo.className = `btn${track.solo ? ' on' : ''}`;
    solo.textContent = '独奏';
    solo.addEventListener('click', () => {
      track.solo = !track.solo;
      rememberLiveProject();
      engine.applyProject(project);
      renderMixer();
    });
    actions.append(mute, solo);

    const vol = document.createElement('input');
    vol.type = 'range';
    vol.min = '0';
    vol.max = '1';
    vol.step = '0.01';
    vol.value = String(track.volume);
    vol.addEventListener('input', () => {
      track.volume = Number(vol.value);
      rememberLiveProject();
      engine.applyProject(project);
    });

    card.append(head, actions, vol);
    if (track.kind === 'synth') {
      const select = document.createElement('select');
      for (const [value, label] of [
        ['sine', '正弦'],
        ['square', '方波'],
        ['sawtooth', '锯齿'],
        ['triangle', '三角'],
      ]) {
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = label;
        select.append(opt);
      }
      select.value = track.waveform;
      select.addEventListener('change', () => {
        track.waveform = select.value;
        commitProject();
      });
      card.append(select);
    }
    els.mixer.append(card);
  }
}

function toggleCell(trackId, index) {
  const track = state.project.tracks.find((t) => t.id === trackId);
  if (!track) return;
  const step = track.steps[index];
  if (track.kind === 'drum') {
    track.steps[index] = isOn(step) ? { type: 'rest' } : { type: 'hit', accent: false };
  } else if (isOn(step)) {
    track.steps[index] = { type: 'rest' };
  } else {
    let note = state.selectedNote;
    if (state.project.scaleLock) note = quantizeNoteName(note, state.project.scale);
    track.steps[index] = { type: 'notes', notes: [note] };
  }
  commitProject();
}

function highlightPlayhead() {
  const cells = els.grid.querySelectorAll('.cell');
  cells.forEach((cell) => {
    cell.classList.toggle('playhead', Number(cell.dataset.step) === state.playhead);
  });
}

function isOn(step) {
  return step && step.type !== 'rest';
}

function cellLabel(step, kind) {
  if (!isOn(step)) return '';
  if (kind === 'drum') return step.accent ? 'X' : 'x';
  return (step.notes || []).join('+');
}

function voiceColor(track) {
  const map = {
    kick: '#d4783a',
    snare: '#c45c6a',
    hat: '#d4b483',
    lead: '#6aa7c9',
    bass: '#3f8f7a',
    pad: '#9b7bb8',
  };
  return map[track.voice] || '#d4783a';
}

function showErrors(errors) {
  if (!errors || errors.length === 0) {
    els.errors.hidden = true;
    els.errors.textContent = '';
    return;
  }
  els.errors.hidden = false;
  els.errors.textContent = errors.map((e) => e.message).join('\n');
}

async function onPlay() {
  if (!state.project) return;
  await engine.play(state.project);
  els.play.textContent = '播放中';
  setStatus('正在播放');
}

function onStop() {
  engine.stop();
  els.play.textContent = '播放';
  setStatus('已停止');
}

function quickSave() {
  if (!state.project) return;
  localStorage.setItem(STORAGE_KEY, serializeProject(state.project));
  setStatus('已保存到浏览器本地');
}

function quickLoad() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    setStatus('本地没有已保存的工程');
    return;
  }
  const parsed = parseProjectJson(raw);
  if (!parsed.ok) {
    setStatus(parsed.error);
    return;
  }
  loadProject(parsed.project, '已从本地读取工程');
}

function downloadJson() {
  if (!state.project) return;
  downloadBlob(serializeProject(state.project), 'note-weave.json', 'application/json');
  setStatus('已下载 JSON 工程');
}

async function uploadJson(ev) {
  const file = ev.target.files && ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  const text = await file.text();
  const parsed = parseProjectJson(text);
  if (!parsed.ok) {
    setStatus(parsed.error);
    return;
  }
  loadProject(parsed.project, `已载入 ${file.name}`);
}

function loadProject(project, message) {
  state.project = project;
  state.lastValid = cloneProject(project);
  state.activePreset = '';
  commitProject();
  markActivePreset();
  setStatus(message);
}

async function exportWav() {
  if (!state.project) return;
  setStatus('正在导出 WAV…');
  try {
    const bytes = await engine.exportWav(state.project);
    downloadBlob(bytes, 'note-weave.wav', 'audio/wav');
    setStatus('已导出 WAV');
  } catch (err) {
    setStatus(`导出失败：${err.message}`);
  }
}

function downloadBlob(data, filename, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function markActivePreset() {
  els.presets.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.id === state.activePreset);
  });
}

function setStatus(text) {
  els.status.textContent = text;
}

function drawScope() {
  const canvas = els.scope;
  const ctx = canvas.getContext('2d');
  const wave = new Uint8Array(2048);
  const spec = new Uint8Array(1024);

  const frame = () => {
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#0d0a08';
    ctx.fillRect(0, 0, w, h);
    if (engine.analyser) {
      engine.getSpectrum(spec);
      engine.getWaveform(wave);
      ctx.fillStyle = 'rgba(63, 143, 122, 0.55)';
      const bars = 64;
      const bw = w / bars;
      for (let i = 0; i < bars; i += 1) {
        const v = spec[i] / 255;
        ctx.fillRect(i * bw, h - v * h, bw - 1, v * h);
      }
      ctx.strokeStyle = '#f0b27a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < wave.length; i += 1) {
        const x = (i / (wave.length - 1)) * w;
        const y = (wave[i] / 255) * h;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#3a3026';
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
