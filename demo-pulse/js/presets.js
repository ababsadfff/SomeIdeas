/** 预设 JSON 校验、序列化与 localStorage 读写。 */

import { clampParams, DEFAULT_STATE } from "./params.js";

export const PRESET_VERSION = 1;
export const STORAGE_KEY = "demo-pulse-preset-v1";

export function createPreset(state, name = "未命名预设") {
  const clamped = clampParams(state);
  return {
    version: PRESET_VERSION,
    name: String(name || "未命名预设").slice(0, 48),
    effect: clamped.effect,
    palette: clamped.palette,
    track: clamped.track,
    speed: clamped.speed,
    bassReact: clamped.bassReact,
    density: clamped.density,
    symmetry: clamped.symmetry,
    glow: clamped.glow,
    volume: clamped.volume,
    bpm: clamped.bpm,
    muted: clamped.muted,
    demoMode: clamped.demoMode,
  };
}

export function serializePreset(state, name) {
  return JSON.stringify(createPreset(state, name), null, 2);
}

export function parsePreset(input) {
  let data = input;
  if (typeof input === "string") {
    const text = input.trim();
    if (!text) {
      return { ok: false, error: "预设内容为空", preset: createPreset(DEFAULT_STATE) };
    }
    try {
      data = JSON.parse(text);
    } catch {
      return { ok: false, error: "JSON 无法解析", preset: createPreset(DEFAULT_STATE) };
    }
  }

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, error: "预设必须是 JSON 对象", preset: createPreset(DEFAULT_STATE) };
  }

  if (data.version !== undefined && Number(data.version) !== PRESET_VERSION) {
    return { ok: false, error: "不支持的预设版本", preset: createPreset(DEFAULT_STATE) };
  }

  const preset = createPreset(data, data.name);
  return { ok: true, error: null, preset };
}

export function roundTripPreset(state, name) {
  const serialized = serializePreset(state, name);
  return parsePreset(serialized);
}

export function savePresetToStorage(storage, state, name) {
  if (!storage || typeof storage.setItem !== "function") {
    throw new Error("storage unavailable");
  }
  const json = serializePreset(state, name);
  storage.setItem(STORAGE_KEY, json);
  return json;
}

export function loadPresetFromStorage(storage) {
  if (!storage || typeof storage.getItem !== "function") {
    return { ok: false, error: "storage unavailable", preset: createPreset(DEFAULT_STATE) };
  }
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) {
    return { ok: false, error: "本地没有已保存的预设", preset: createPreset(DEFAULT_STATE) };
  }
  return parsePreset(raw);
}
