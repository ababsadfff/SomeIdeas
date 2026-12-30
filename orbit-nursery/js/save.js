import { cloneWorld, createWorld, peekNextId, resetIds, snapshotBody } from "./physics.js";

export const SAVE_VERSION = 1;
export const SLOT_COUNT = 3;
export const STORAGE_PREFIX = "orbit-nursery-slot-";

export function serializeWorld(world, meta = {}) {
  const bodies = world.bodies.map((body) => ({
    ...snapshotBody(body),
    trail: (body.trail || []).slice(-80).map((p) => ({ x: p.x, y: p.y })),
  }));
  return {
    version: SAVE_VERSION,
    savedAt: meta.savedAt || new Date().toISOString(),
    time: world.time,
    G: world.G,
    softening: world.softening,
    trailLimit: world.trailLimit,
    merges: world.merges || 0,
    nextId: meta.nextId ?? peekNextId(),
    camera: meta.camera || null,
    challengeId: meta.challengeId || null,
    presetId: meta.presetId || null,
    bodies,
  };
}

export function deserializeWorld(data) {
  if (!data || typeof data !== "object") {
    throw new Error("存档格式无效");
  }
  if (data.version !== SAVE_VERSION) {
    throw new Error(`不支持的存档版本: ${data.version}`);
  }
  if (!Array.isArray(data.bodies)) {
    throw new Error("存档缺少天体列表");
  }
  const maxId = data.bodies.reduce((m, b) => Math.max(m, Number(b.id) || 0), 0);
  resetIds(Math.max(data.nextId || 1, maxId + 1));
  const world = createWorld({
    time: data.time || 0,
    G: data.G,
    softening: data.softening,
    trailLimit: data.trailLimit,
    merges: data.merges || 0,
    bodies: data.bodies.map((body) => ({
      ...body,
      trail: Array.isArray(body.trail) ? body.trail : [],
    })),
  });
  return {
    world,
    camera: data.camera || null,
    challengeId: data.challengeId || null,
    presetId: data.presetId || null,
  };
}

export function toJSON(world, meta = {}) {
  return JSON.stringify(serializeWorld(world, meta), null, 2);
}

export function fromJSON(text) {
  const data = typeof text === "string" ? JSON.parse(text) : text;
  return deserializeWorld(data);
}

export function slotKey(slot) {
  const n = Number(slot);
  if (!Number.isInteger(n) || n < 1 || n > SLOT_COUNT) {
    throw new Error("存档槽位无效");
  }
  return `${STORAGE_PREFIX}${n}`;
}

export function saveToSlot(storage, slot, world, meta = {}) {
  const payload = serializeWorld(world, meta);
  storage.setItem(slotKey(slot), JSON.stringify(payload));
  return payload;
}

export function loadFromSlot(storage, slot) {
  const raw = storage.getItem(slotKey(slot));
  if (!raw) return null;
  return deserializeWorld(JSON.parse(raw));
}

export function clearSlot(storage, slot) {
  storage.removeItem(slotKey(slot));
}

export function listSlots(storage) {
  const slots = [];
  for (let i = 1; i <= SLOT_COUNT; i++) {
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
        savedAt: data.savedAt,
        bodies: Array.isArray(data.bodies) ? data.bodies.length : 0,
        time: data.time || 0,
      });
    } catch {
      slots.push({ slot: i, empty: false, corrupt: true });
    }
  }
  return slots;
}

export function worldsClose(a, b, eps = 1e-9) {
  if (a.bodies.length !== b.bodies.length) return false;
  const left = cloneWorld(a);
  const right = cloneWorld(b);
  for (let i = 0; i < left.bodies.length; i++) {
    const x = left.bodies[i];
    const y = right.bodies[i];
    if (x.id !== y.id || x.type !== y.type) return false;
    for (const key of ["mass", "radius", "x", "y", "vx", "vy"]) {
      if (Math.abs(x[key] - y[key]) > eps) return false;
    }
  }
  return Math.abs((a.time || 0) - (b.time || 0)) <= eps;
}
