import { DEFAULT_PIPELINE } from "../dsp/pipeline.js";

export const STORAGE_KEY = "sound-window:v1";

export const DEFAULT_SETTINGS = {
  version: 1,
  kind: "sound-window-settings",
  fftSize: 2048,
  hopDiv: 4,
  loop: true,
  abMode: "original",
  lastExample: "voice-50",
  pipeline: { ...DEFAULT_PIPELINE },
  view: { zoom: 1, offset: 0 },
};

function clamp(n, min, max, fallback) {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

function asBool(v, fallback) {
  return typeof v === "boolean" ? v : fallback;
}

export function sanitizePipeline(raw = {}) {
  const d = DEFAULT_PIPELINE;
  const notchHz = Number(raw.notchHz) === 60 ? 60 : 50;
  return {
    detectHum: asBool(raw.detectHum, d.detectHum),
    notchEnabled: asBool(raw.notchEnabled, d.notchEnabled),
    notchHz,
    notchHarmonics: Math.round(clamp(raw.notchHarmonics, 1, 16, d.notchHarmonics)),
    notchQ: clamp(raw.notchQ, 4, 80, d.notchQ),
    spectralEnabled: asBool(raw.spectralEnabled, d.spectralEnabled),
    spectralAlpha: clamp(raw.spectralAlpha, 0.4, 4, d.spectralAlpha),
    spectralFloor: clamp(raw.spectralFloor, 0.001, 0.3, d.spectralFloor),
    spectralFft: [1024, 2048, 4096].includes(Number(raw.spectralFft)) ? Number(raw.spectralFft) : d.spectralFft,
    hpEnabled: asBool(raw.hpEnabled, d.hpEnabled),
    hpHz: clamp(raw.hpHz, 20, 2000, d.hpHz),
    lpEnabled: asBool(raw.lpEnabled, d.lpEnabled),
    lpHz: clamp(raw.lpHz, 1000, 20000, d.lpHz),
    normalizeEnabled: asBool(raw.normalizeEnabled, d.normalizeEnabled),
    normalizeDb: clamp(raw.normalizeDb, -12, 0, d.normalizeDb),
  };
}

export function sanitizeSettings(raw) {
  if (!raw || typeof raw !== "object") throw new Error("设置必须是 JSON 对象");
  if (raw.kind && raw.kind !== "sound-window-settings" && raw.kind !== "sound-window-preset") {
    throw new Error("无法识别的文件类型");
  }
  if (raw.version != null && Number(raw.version) !== 1) {
    throw new Error("不支持的设置版本");
  }
  const pipelineSrc = raw.pipeline && typeof raw.pipeline === "object" ? raw.pipeline : raw;
  return {
    version: 1,
    kind: "sound-window-settings",
    fftSize: [1024, 2048, 4096].includes(Number(raw.fftSize)) ? Number(raw.fftSize) : DEFAULT_SETTINGS.fftSize,
    hopDiv: [2, 4, 8].includes(Number(raw.hopDiv)) ? Number(raw.hopDiv) : DEFAULT_SETTINGS.hopDiv,
    loop: asBool(raw.loop, DEFAULT_SETTINGS.loop),
    abMode: raw.abMode === "processed" ? "processed" : "original",
    lastExample: typeof raw.lastExample === "string" ? raw.lastExample : DEFAULT_SETTINGS.lastExample,
    pipeline: sanitizePipeline(pipelineSrc),
    view: {
      zoom: clamp(raw.view?.zoom, 1, 64, 1),
      offset: clamp(raw.view?.offset, 0, 1, 0),
    },
  };
}

export function sanitizePreset(raw) {
  if (!raw || typeof raw !== "object") throw new Error("预设必须是 JSON 对象");
  if (raw.kind && raw.kind !== "sound-window-preset" && raw.kind !== "sound-window-settings") {
    throw new Error("无法识别的预设类型");
  }
  const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 40) : "未命名预设";
  return {
    version: 1,
    kind: "sound-window-preset",
    name,
    pipeline: sanitizePipeline(raw.pipeline || raw),
  };
}

export function parseImportedJson(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("JSON 解析失败");
  }
  if (data?.kind === "sound-window-preset") return { type: "preset", value: sanitizePreset(data) };
  return { type: "settings", value: sanitizeSettings(data) };
}

export function loadStoredSettings() {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SETTINGS);
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveStoredSettings(settings) {
  const clean = sanitizeSettings(settings);
  globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(clean));
  return clean;
}

export function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
