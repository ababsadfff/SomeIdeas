/**
 * Best-record and custom-palette persistence with JSON validation.
 * Works with localStorage in the browser or an in-memory map in tests.
 */

import { parsePaletteJson, serializePalette, validatePalette } from "./palettes.mjs";

export const STORAGE_KEYS = {
  best: "chroma-quilt:best-records",
  palettes: "chroma-quilt:custom-palettes",
  settings: "chroma-quilt:settings",
};

export function createMemoryStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

function readJson(store, key, fallback) {
  const raw = store.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function recordKey({ paletteId, size, anchorMode }) {
  return `${paletteId}|${size}|${anchorMode}`;
}

export function loadBestRecords(store) {
  const data = readJson(store, STORAGE_KEYS.best, {});
  if (!data || typeof data !== "object" || Array.isArray(data)) return {};
  const clean = {};
  for (const [key, value] of Object.entries(data)) {
    if (!value || typeof value !== "object") continue;
    const moves = Number(value.moves);
    const accuracy = Number(value.accuracy);
    if (!Number.isFinite(moves) || moves < 0) continue;
    clean[key] = {
      moves: Math.floor(moves),
      accuracy: Number.isFinite(accuracy) ? accuracy : 1,
      at: typeof value.at === "string" ? value.at : null,
    };
  }
  return clean;
}

export function saveBestRecord(store, meta, result) {
  const records = loadBestRecords(store);
  const key = recordKey(meta);
  const previous = records[key];
  const moves = Math.floor(Number(result.moves));
  if (!Number.isFinite(moves) || moves < 0) {
    return { updated: false, records, best: previous ?? null };
  }
  if (previous && previous.moves <= moves) {
    return { updated: false, records, best: previous };
  }
  records[key] = {
    moves,
    accuracy: Number(result.accuracy) || 1,
    at: new Date().toISOString(),
  };
  store.setItem(STORAGE_KEYS.best, JSON.stringify(records));
  return { updated: true, records, best: records[key] };
}

export function loadCustomPalettes(store) {
  const data = readJson(store, STORAGE_KEYS.palettes, []);
  if (!Array.isArray(data)) return [];
  return data
    .map((item) => validatePalette(item))
    .filter((result) => result.ok)
    .map((result) => result.palette);
}

export function saveCustomPalette(store, palette) {
  const checked = validatePalette(palette);
  if (!checked.ok) return checked;
  const list = loadCustomPalettes(store).filter((item) => item.id !== checked.palette.id);
  list.unshift(checked.palette);
  store.setItem(STORAGE_KEYS.palettes, JSON.stringify(list.slice(0, 24)));
  return { ok: true, palette: checked.palette, palettes: list.slice(0, 24) };
}

export function exportPaletteJson(palette) {
  return `${JSON.stringify(serializePalette(palette), null, 2)}\n`;
}

export function importPaletteJson(text) {
  return parsePaletteJson(text);
}

export function roundTripPalette(palette) {
  const text = exportPaletteJson(palette);
  return importPaletteJson(text);
}

export function loadSettings(store) {
  const data = readJson(store, STORAGE_KEYS.settings, {});
  return data && typeof data === "object" && !Array.isArray(data) ? data : {};
}

export function saveSettings(store, settings) {
  store.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
}
