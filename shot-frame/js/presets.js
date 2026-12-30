import { FRAME_IDS } from './frames.js';
import { ASPECT_PRESETS } from './geometry.js';

export const PRESET_VERSION = 1;
export const STORAGE_KEY = 'shot-frame-presets';

export const STYLE_LIMITS = {
  padding: { min: 0, max: 240, fallback: 64 },
  radius: { min: 0, max: 64, fallback: 18 },
  shadow: { min: 0, max: 100, fallback: 42 },
  scale: { min: 0.4, max: 1, fallback: 0.86 },
  tiltX: { min: -28, max: 28, fallback: 0 },
  tiltY: { min: -28, max: 28, fallback: 0 },
};

const HEX = /^#[0-9a-fA-F]{6}$/;
const ASPECT_KEYS = Object.keys(ASPECT_PRESETS);

export function createDefaultStyle() {
  return {
    frame: 'macos-light',
    glassBezel: false,
    windowTitle: '产品演示',
    browserUrl: 'https://shot.frame/demo',
    backgroundMode: 'gallery',
    backgroundId: 'dusk',
    customGradient: { from: '#1d3557', to: '#e09f3e', angle: 135 },
    solidColor: '#1b1a17',
    aspect: 'auto',
    padding: 64,
    radius: 18,
    shadow: 42,
    scale: 0.86,
    tiltX: 0,
    tiltY: 0,
    isometric: false,
    caption: '',
    watermark: '',
  };
}

export function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function isHexColor(value) {
  return typeof value === 'string' && HEX.test(value);
}

export function sanitizeStyle(raw = {}) {
  const defaults = createDefaultStyle();
  const src = raw && typeof raw === 'object' ? raw : {};
  const gradient = src.customGradient && typeof src.customGradient === 'object' ? src.customGradient : {};

  const frame = FRAME_IDS.includes(src.frame) ? src.frame : defaults.frame;
  const aspect = ASPECT_KEYS.includes(src.aspect) ? src.aspect : defaults.aspect;
  const backgroundMode = ['gallery', 'custom', 'solid', 'transparent'].includes(src.backgroundMode)
    ? src.backgroundMode
    : defaults.backgroundMode;

  return {
    frame,
    glassBezel: Boolean(src.glassBezel),
    windowTitle: clipText(src.windowTitle, 80, defaults.windowTitle),
    browserUrl: clipText(src.browserUrl, 160, defaults.browserUrl),
    backgroundMode,
    backgroundId: typeof src.backgroundId === 'string' && src.backgroundId ? src.backgroundId : defaults.backgroundId,
    customGradient: {
      from: isHexColor(gradient.from) ? gradient.from : defaults.customGradient.from,
      to: isHexColor(gradient.to) ? gradient.to : defaults.customGradient.to,
      angle: clampNumber(gradient.angle, 0, 360, defaults.customGradient.angle),
    },
    solidColor: isHexColor(src.solidColor) ? src.solidColor : defaults.solidColor,
    aspect,
    padding: clampNumber(src.padding, STYLE_LIMITS.padding.min, STYLE_LIMITS.padding.max, STYLE_LIMITS.padding.fallback),
    radius: clampNumber(src.radius, STYLE_LIMITS.radius.min, STYLE_LIMITS.radius.max, STYLE_LIMITS.radius.fallback),
    shadow: clampNumber(src.shadow, STYLE_LIMITS.shadow.min, STYLE_LIMITS.shadow.max, STYLE_LIMITS.shadow.fallback),
    scale: clampNumber(src.scale, STYLE_LIMITS.scale.min, STYLE_LIMITS.scale.max, STYLE_LIMITS.scale.fallback),
    tiltX: clampNumber(src.tiltX, STYLE_LIMITS.tiltX.min, STYLE_LIMITS.tiltX.max, STYLE_LIMITS.tiltX.fallback),
    tiltY: clampNumber(src.tiltY, STYLE_LIMITS.tiltY.min, STYLE_LIMITS.tiltY.max, STYLE_LIMITS.tiltY.fallback),
    isometric: Boolean(src.isometric),
    caption: clipText(src.caption, 80, ''),
    watermark: clipText(src.watermark, 40, ''),
  };
}

export function validatePreset(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, preset: null, errors: ['预设必须是对象'] };
  }
  if (raw.version !== PRESET_VERSION) {
    errors.push('不支持的预设版本');
  }
  if (raw.style != null && (typeof raw.style !== 'object' || Array.isArray(raw.style))) {
    errors.push('style 必须是对象');
  }
  if (errors.length) {
    return { ok: false, preset: null, errors };
  }

  const name = clipText(raw.name, 40, '未命名预设');
  const preset = {
    version: PRESET_VERSION,
    name,
    style: sanitizeStyle(raw.style || {}),
  };
  return { ok: true, preset, errors: [] };
}

export function exportPresetJson(style, name = '自定义预设') {
  const result = validatePreset({
    version: PRESET_VERSION,
    name,
    style,
  });
  return JSON.stringify(result.preset, null, 2);
}

export function importPresetJson(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return { ok: false, preset: null, errors: ['预设内容为空'] };
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, preset: null, errors: ['JSON 无法解析'] };
  }
  return validatePreset(parsed);
}

export function loadPresetsFromStorage(storage) {
  if (!storage || typeof storage.getItem !== 'function') return [];
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => validatePreset(item))
      .filter((item) => item.ok)
      .map((item) => item.preset);
  } catch {
    return [];
  }
}

export function savePresetsToStorage(storage, presets) {
  if (!storage || typeof storage.setItem !== 'function') {
    return { ok: false, error: '存储不可用' };
  }
  const clean = (Array.isArray(presets) ? presets : [])
    .map((item) => validatePreset(item))
    .filter((item) => item.ok)
    .map((item) => item.preset);
  storage.setItem(STORAGE_KEY, JSON.stringify(clean));
  return { ok: true, presets: clean };
}

export function upsertPreset(list, preset) {
  const result = validatePreset(preset);
  if (!result.ok) return { ok: false, presets: list || [], errors: result.errors };
  const next = Array.isArray(list) ? list.slice() : [];
  const index = next.findIndex((item) => item.name === result.preset.name);
  if (index >= 0) next[index] = result.preset;
  else next.push(result.preset);
  return { ok: true, presets: next, preset: result.preset };
}

function clipText(value, max, fallback) {
  if (typeof value !== 'string') return fallback;
  return value.slice(0, max);
}
