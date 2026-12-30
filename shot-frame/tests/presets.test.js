import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY,
  createDefaultStyle,
  exportPresetJson,
  importPresetJson,
  loadPresetsFromStorage,
  sanitizeStyle,
  savePresetsToStorage,
  upsertPreset,
  validatePreset,
} from '../js/presets.js';

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
  };
}

describe('preset validation', () => {
  it('accepts a default style payload', () => {
    const result = validatePreset({
      version: 1,
      name: '发布会封面',
      style: createDefaultStyle(),
    });
    assert.equal(result.ok, true);
    assert.equal(result.preset.name, '发布会封面');
    assert.equal(result.preset.style.frame, 'macos-light');
  });

  it('rejects unsupported versions and non-objects', () => {
    assert.equal(validatePreset(null).ok, false);
    assert.equal(validatePreset({ version: 9, style: {} }).ok, false);
  });

  it('sanitizes out-of-range numbers and unknown frames', () => {
    const style = sanitizeStyle({
      frame: 'laptop',
      padding: 999,
      scale: 0.1,
      tiltX: 80,
      aspect: '21:9',
      customGradient: { from: 'red', to: '#112233', angle: 400 },
    });
    assert.equal(style.frame, 'macos-light');
    assert.equal(style.padding, 240);
    assert.equal(style.scale, 0.4);
    assert.equal(style.tiltX, 28);
    assert.equal(style.aspect, 'auto');
    assert.equal(style.customGradient.from, '#1d3557');
    assert.equal(style.customGradient.to, '#112233');
    assert.equal(style.customGradient.angle, 360);
  });
});

describe('preset import and export', () => {
  it('round-trips JSON export and import', () => {
    const json = exportPresetJson(
      {
        ...createDefaultStyle(),
        frame: 'browser',
        aspect: '16:9',
        backgroundMode: 'transparent',
        caption: '本地导出',
      },
      '浏览器封面',
    );
    const imported = importPresetJson(json);
    assert.equal(imported.ok, true);
    assert.equal(imported.preset.name, '浏览器封面');
    assert.equal(imported.preset.style.frame, 'browser');
    assert.equal(imported.preset.style.aspect, '16:9');
    assert.equal(imported.preset.style.backgroundMode, 'transparent');
    assert.equal(imported.preset.style.caption, '本地导出');
  });

  it('rejects empty or broken JSON', () => {
    assert.equal(importPresetJson('').ok, false);
    assert.equal(importPresetJson('{oops').ok, false);
  });
});

describe('localStorage persistence', () => {
  it('saves and loads validated presets', () => {
    const storage = memoryStorage();
    const saved = savePresetsToStorage(storage, [
      { version: 1, name: 'A', style: createDefaultStyle() },
      { version: 2, name: '坏数据', style: {} },
    ]);
    assert.equal(saved.ok, true);
    assert.equal(saved.presets.length, 1);
    const loaded = loadPresetsFromStorage(storage);
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].name, 'A');
    assert.ok(storage.getItem(STORAGE_KEY));
  });

  it('upserts presets by name', () => {
    const first = upsertPreset([], { version: 1, name: '封面', style: { frame: 'mobile' } });
    const second = upsertPreset(first.presets, { version: 1, name: '封面', style: { frame: 'rounded' } });
    assert.equal(second.presets.length, 1);
    assert.equal(second.presets[0].style.frame, 'rounded');
  });
});
