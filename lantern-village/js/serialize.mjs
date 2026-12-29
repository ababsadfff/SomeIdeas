/**
 * 村落状态 JSON 序列化 / 反序列化。
 * 可在 Node 与浏览器中共用。
 */

import { VillageWorld, RULES } from './engine.mjs';

export const SAVE_VERSION = 1;
export const STORAGE_PREFIX = 'lantern-village-slot-';

export function serializeVillage(world, extras = {}) {
  if (!(world instanceof VillageWorld)) {
    throw new Error('serializeVillage 需要 VillageWorld 实例');
  }
  const snap = world.snapshot();
  return {
    version: SAVE_VERSION,
    app: 'lantern-village',
    savedAt: extras.savedAt || new Date().toISOString(),
    season: extras.season || 'spring',
    timeOfDay: extras.timeOfDay ?? 12,
    autoCycle: extras.autoCycle !== false,
    speed: extras.speed ?? 6,
    world: snap,
  };
}

export function serializeVillageJSON(world, extras = {}, pretty = true) {
  return JSON.stringify(serializeVillage(world, extras), null, pretty ? 2 : 0);
}

function assertSaveShape(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('存档不是有效的 JSON 对象');
  }
  if (data.app && data.app !== 'lantern-village') {
    throw new Error('这不是灯笼村存档');
  }
  const world = data.world || data;
  if (!world || typeof world !== 'object') {
    throw new Error('存档缺少村落数据');
  }
  if (!Number.isInteger(world.width) || !Number.isInteger(world.height)) {
    throw new Error('存档地图尺寸无效');
  }
  return world;
}

export function deserializeVillage(input) {
  const data = typeof input === 'string' ? JSON.parse(input) : input;
  const worldData = assertSaveShape(data);
  const world = VillageWorld.fromSnapshot(worldData);
  const season = ['spring', 'summer', 'autumn', 'winter'].includes(data.season)
    ? data.season
    : 'spring';
  const timeOfDay = Number.isFinite(data.timeOfDay) ? data.timeOfDay : 12;
  return {
    world,
    season,
    timeOfDay,
    autoCycle: data.autoCycle !== false,
    speed: Number.isFinite(data.speed) ? data.speed : 6,
    version: data.version ?? 1,
    savedAt: data.savedAt || null,
    ruleName: (RULES[world.rule.id] && RULES[world.rule.id].name) || world.rule.notation,
  };
}

export function slotKey(slot) {
  const n = Number(slot);
  if (!Number.isInteger(n) || n < 1 || n > 9) {
    throw new Error('存档槽位必须是 1 到 9');
  }
  return `${STORAGE_PREFIX}${n}`;
}

export function saveToStorage(storage, slot, world, extras = {}) {
  if (!storage || typeof storage.setItem !== 'function') {
    throw new Error('存储不可用');
  }
  const json = serializeVillageJSON(world, extras, false);
  storage.setItem(slotKey(slot), json);
  return json;
}

export function loadFromStorage(storage, slot) {
  if (!storage || typeof storage.getItem !== 'function') {
    throw new Error('存储不可用');
  }
  const raw = storage.getItem(slotKey(slot));
  if (!raw) throw new Error(`槽位 ${slot} 为空`);
  return deserializeVillage(raw);
}

export function listStorageSlots(storage, maxSlot = 3) {
  const slots = [];
  for (let i = 1; i <= maxSlot; i++) {
    const raw = storage.getItem(slotKey(i));
    if (!raw) {
      slots.push({ slot: i, empty: true });
      continue;
    }
    try {
      const data = JSON.parse(raw);
      slots.push({
        slot: i,
        empty: false,
        savedAt: data.savedAt || null,
        generation: data.world?.generation ?? 0,
        population: Array.isArray(data.world?.alive)
          ? data.world.alive.reduce((n, v) => n + (v ? 1 : 0), 0)
          : 0,
      });
    } catch {
      slots.push({ slot: i, empty: false, corrupt: true });
    }
  }
  return slots;
}
