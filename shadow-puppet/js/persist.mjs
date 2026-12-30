import { normalizeProject, validateProject } from './project.mjs';
import { cloneValue } from './history.mjs';

export const STORAGE_PREFIX = 'shadow-puppet-slot-';

export function serializeProject(project) {
  const payload = cloneValue(project);
  return JSON.stringify(payload, null, 2);
}

export function deserializeProject(input) {
  const data = typeof input === 'string' ? JSON.parse(input) : input;
  const check = validateProject(data);
  if (!check.ok) {
    const err = new Error(check.error);
    err.code = 'INVALID_PROJECT';
    throw err;
  }
  return normalizeProject(data);
}

export function saveToSlot(slot, project, storage = globalThis.localStorage) {
  if (!storage) throw new Error('当前环境无法写入本地存档');
  const key = STORAGE_PREFIX + String(slot);
  storage.setItem(key, serializeProject(project));
  return key;
}

export function loadFromSlot(slot, storage = globalThis.localStorage) {
  if (!storage) throw new Error('当前环境无法读取本地存档');
  const raw = storage.getItem(STORAGE_PREFIX + String(slot));
  if (!raw) return null;
  return deserializeProject(raw);
}

export function listSlots(storage = globalThis.localStorage, count = 3) {
  const slots = [];
  for (let i = 1; i <= count; i += 1) {
    let title = '';
    let occupied = false;
    try {
      const raw = storage?.getItem(STORAGE_PREFIX + String(i));
      if (raw) {
        occupied = true;
        const data = JSON.parse(raw);
        title = data.title || `存档 ${i}`;
      }
    } catch {
      occupied = true;
      title = `存档 ${i}（损坏）`;
    }
    slots.push({ slot: i, occupied, title });
  }
  return slots;
}
