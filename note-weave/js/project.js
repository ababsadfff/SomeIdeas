/** Project model, JSON save/load, and notation bridging. Pure ES module. */

import {
  parseNotation,
  serializeNotation,
  cloneSteps,
  emptyStep,
} from './notation.js';
import { parseScale, quantizeNotes } from './scales.js';

export const PROJECT_VERSION = 1;
export const STORAGE_KEY = 'note-weave-project';

export function createEmptyProject() {
  return {
    version: PROJECT_VERSION,
    title: '未命名',
    bpm: 100,
    scale: 'C major',
    scaleLock: true,
    swing: 0,
    steps: 16,
    master: defaultMaster(),
    tracks: defaultTracks(16),
  };
}

export function defaultMaster() {
  return {
    volume: 0.85,
    filter: 12000,
    delay: 0.18,
    reverb: 0.22,
  };
}

export function defaultTracks(stepCount = 16) {
  const restRow = () => Array.from({ length: stepCount }, () => emptyStep());
  return [
    makeTrack('kick', '底鼓', 'drum', 'kick', 'sine', restRow(), 0.9),
    makeTrack('snare', '军鼓', 'drum', 'snare', 'sine', restRow(), 0.75),
    makeTrack('hat', '踩镲', 'drum', 'hat', 'sine', restRow(), 0.45),
    makeTrack('lead', '主音', 'synth', 'lead', 'sawtooth', restRow(), 0.62),
    makeTrack('bass', '贝斯', 'synth', 'bass', 'triangle', restRow(), 0.7),
    makeTrack('pad', '垫音', 'synth', 'pad', 'sine', restRow(), 0.4),
  ];
}

export function makeTrack(id, name, kind, voice, waveform, steps, volume) {
  return {
    id,
    name,
    kind,
    voice,
    waveform,
    mute: false,
    solo: false,
    volume,
    steps,
  };
}

export function cloneProject(project) {
  return JSON.parse(JSON.stringify(project));
}

export function projectFromNotation(text, previous = null) {
  const parsed = parseNotation(text);
  if (!parsed.ok) {
    return { ok: false, project: previous ? cloneProject(previous) : null, parsed };
  }
  const prevTracks = new Map((previous?.tracks || []).map((t) => [t.id, t]));
  const tracks = parsed.tracks.map((track) => {
    const prev = prevTracks.get(track.id);
    return {
      ...track,
      mute: prev ? Boolean(prev.mute) : false,
      solo: prev ? Boolean(prev.solo) : false,
      volume: prev && Number.isFinite(prev.volume) ? prev.volume : track.volume,
      waveform: track.waveform || prev?.waveform || 'sawtooth',
    };
  });
  const project = {
    version: PROJECT_VERSION,
    title: parsed.meta.title,
    bpm: parsed.meta.bpm,
    scale: parsed.meta.scale,
    scaleLock: previous ? Boolean(previous.scaleLock) : true,
    swing: parsed.meta.swing,
    steps: parsed.meta.steps,
    master: previous?.master ? { ...defaultMaster(), ...previous.master } : defaultMaster(),
    tracks,
  };
  return { ok: true, project, parsed };
}

export function notationFromProject(project) {
  return serializeNotation({
    meta: {
      title: project.title,
      bpm: project.bpm,
      scale: project.scale,
      swing: project.swing,
      steps: project.steps,
    },
    tracks: project.tracks,
  });
}

export function serializeProject(project) {
  const clean = normalizeProject(project);
  return `${JSON.stringify(clean, null, 2)}\n`;
}

export function parseProjectJson(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return { ok: false, error: `JSON 无法解析：${err.message}`, project: null };
  }
  try {
    const project = normalizeProject(data);
    return { ok: true, error: null, project };
  } catch (err) {
    return { ok: false, error: err.message, project: null };
  }
}

export function normalizeProject(input) {
  if (!input || typeof input !== 'object') {
    throw new Error('工程必须是 JSON 对象');
  }
  const steps = normalizeStepsCount(input.steps);
  const scale = typeof input.scale === 'string' && parseScale(input.scale)
    ? parseScale(input.scale).id
    : 'C major';
  const bpm = clampNumber(input.bpm, 40, 240, 100);
  const swing = clampNumber(input.swing, 0, 0.75, 0);
  const tracksIn = Array.isArray(input.tracks) ? input.tracks : [];
  if (tracksIn.length === 0) throw new Error('工程至少需要一条轨道');
  const tracks = tracksIn.map((track, index) => normalizeTrack(track, steps, index));
  return {
    version: PROJECT_VERSION,
    title: typeof input.title === 'string' && input.title.trim() ? input.title.trim().slice(0, 80) : '未命名',
    bpm,
    scale,
    scaleLock: input.scaleLock !== false,
    swing,
    steps,
    master: normalizeMaster(input.master),
    tracks,
  };
}

export function applyScaleLock(project) {
  const next = cloneProject(project);
  if (!next.scaleLock) return next;
  for (const track of next.tracks) {
    if (track.kind !== 'synth') continue;
    track.steps = track.steps.map((step) => {
      if (!step || step.type !== 'notes') return step;
      return { type: 'notes', notes: quantizeNotes(step.notes, next.scale) };
    });
  }
  return next;
}

export function resizeProjectSteps(project, nextCount) {
  const count = normalizeStepsCount(nextCount);
  const next = cloneProject(project);
  next.steps = count;
  for (const track of next.tracks) {
    const steps = cloneSteps(track.steps);
    if (steps.length < count) {
      while (steps.length < count) steps.push(emptyStep());
    } else if (steps.length > count) {
      steps.length = count;
    }
    track.steps = steps;
  }
  return next;
}

export function anySolo(project) {
  return project.tracks.some((t) => t.solo);
}

export function isTrackAudible(track, project) {
  if (track.mute) return false;
  if (anySolo(project) && !track.solo) return false;
  return true;
}

function normalizeTrack(track, steps, index) {
  if (!track || typeof track !== 'object') {
    throw new Error(`第 ${index + 1} 条轨道无效`);
  }
  const kind = track.kind === 'drum' ? 'drum' : 'synth';
  const id = typeof track.id === 'string' && track.id.trim() ? track.id.trim() : `track${index + 1}`;
  const name = typeof track.name === 'string' && track.name.trim() ? track.name.trim() : id;
  const voice = typeof track.voice === 'string' ? track.voice : kind === 'drum' ? 'kick' : 'lead';
  const waveform = ['sine', 'square', 'sawtooth', 'triangle'].includes(track.waveform)
    ? track.waveform
    : kind === 'drum'
      ? 'sine'
      : 'sawtooth';
  const rawSteps = Array.isArray(track.steps) ? track.steps : [];
  const normalized = [];
  for (let i = 0; i < steps; i += 1) {
    normalized.push(normalizeStep(rawSteps[i], kind));
  }
  return {
    id,
    name,
    kind,
    voice,
    waveform,
    mute: Boolean(track.mute),
    solo: Boolean(track.solo),
    volume: clampNumber(track.volume, 0, 1, 0.7),
    steps: normalized,
  };
}

function normalizeStep(step, kind) {
  if (!step || step.type === 'rest' || step === '.' || step === '-') return emptyStep();
  if (kind === 'drum') {
    if (step === 'x' || step === 'X' || step.type === 'hit' || step.hit) {
      return { type: 'hit', accent: Boolean(step.accent || step === 'X') };
    }
    return emptyStep();
  }
  if (step.type === 'notes' && Array.isArray(step.notes) && step.notes.length) {
    return { type: 'notes', notes: step.notes.map(String) };
  }
  if (typeof step === 'string' && step !== '.' && step !== '-') {
    return { type: 'notes', notes: step.split('+') };
  }
  return emptyStep();
}

function normalizeMaster(master) {
  const base = defaultMaster();
  if (!master || typeof master !== 'object') return base;
  return {
    volume: clampNumber(master.volume, 0, 1, base.volume),
    filter: clampNumber(master.filter, 200, 16000, base.filter),
    delay: clampNumber(master.delay, 0, 1, base.delay),
    reverb: clampNumber(master.reverb, 0, 1, base.reverb),
  };
}

function normalizeStepsCount(value) {
  const n = Number(value);
  if (n === 8 || n === 16 || n === 32) return n;
  return 16;
}

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
