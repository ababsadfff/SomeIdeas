import { SAVE_KEY } from './constants.js';
import { validateProgress, validateSave } from './serialize.js';
import { LEVELS } from './levels.js';

const DEFAULT_PROGRESS = {
  completed: [],
  unlocked: [LEVELS[0].id],
  lastLevelId: LEVELS[0].id,
  sandbox: null,
  levels: {},
};

export function loadProgress() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS, unlocked: [LEVELS[0].id] };
    const parsed = JSON.parse(raw);
    const checked = validateProgress(parsed);
    if (!checked.ok) return { ...DEFAULT_PROGRESS };
    const data = checked.data;
    if (!data.unlocked.includes(LEVELS[0].id)) data.unlocked.unshift(LEVELS[0].id);
    return data;
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(progress) {
  const payload = {
    completed: progress.completed || [],
    unlocked: progress.unlocked || [LEVELS[0].id],
    lastLevelId: progress.lastLevelId || LEVELS[0].id,
    sandbox: progress.sandbox || null,
    levels: progress.levels || {},
  };
  localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
}

export function markLevelComplete(progress, levelId) {
  if (!progress.completed.includes(levelId)) progress.completed.push(levelId);
  const idx = LEVELS.findIndex((lv) => lv.id === levelId);
  const next = LEVELS[idx + 1];
  if (next && !progress.unlocked.includes(next.id)) progress.unlocked.push(next.id);
  progress.lastLevelId = levelId;
  saveProgress(progress);
  return progress;
}

export function rememberWorld(progress, mode, levelId, world) {
  const snapshot = {
    version: 1,
    mode,
    levelId: mode === 'level' ? levelId : null,
    world: { nextId: world.nextId, parts: world.parts },
  };
  const checked = validateSave(snapshot);
  if (!checked.ok) return progress;
  if (mode === 'sandbox') progress.sandbox = checked.data;
  else {
    progress.levels = progress.levels || {};
    progress.levels[levelId] = checked.data;
    progress.lastLevelId = levelId;
  }
  saveProgress(progress);
  return progress;
}
