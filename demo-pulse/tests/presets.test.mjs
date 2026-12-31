import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  serializePreset,
  parsePreset,
  roundTripPreset,
  savePresetToStorage,
  loadPresetFromStorage,
  STORAGE_KEY,
} from "../js/presets.js";

function memoryStorage() {
  const map = new Map();
  return {
    setItem(key, value) {
      map.set(key, String(value));
    },
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
  };
}

describe("预设 JSON 往返", () => {
  const sample = {
    effect: "tunnel",
    palette: "sunset",
    track: "acid",
    speed: 1.4,
    bassReact: 1.8,
    density: 0.8,
    symmetry: 12,
    glow: 0.5,
    volume: 0.4,
    bpm: 128,
    muted: true,
    demoMode: false,
  };

  it("序列化后再解析得到相同钳制结果", () => {
    const result = roundTripPreset(sample, "酸性隧道");
    assert.equal(result.ok, true);
    assert.equal(result.preset.name, "酸性隧道");
    assert.equal(result.preset.effect, "tunnel");
    assert.equal(result.preset.palette, "sunset");
    assert.equal(result.preset.track, "acid");
    assert.equal(result.preset.symmetry, 12);
    assert.equal(result.preset.muted, true);
    const again = parsePreset(serializePreset(result.preset, result.preset.name));
    assert.deepEqual(again.preset, result.preset);
  });

  it("非法 JSON 与非对象会被拒绝，并给出回退预设", () => {
    const bad = parsePreset("{not json");
    assert.equal(bad.ok, false);
    assert.ok(bad.preset.effect);
    const arr = parsePreset("[1,2,3]");
    assert.equal(arr.ok, false);
  });

  it("越界字段在导入时被钳制", () => {
    const result = parsePreset(
      JSON.stringify({
        version: 1,
        effect: "plasma",
        palette: "aurora",
        speed: 99,
        glow: -3,
        symmetry: 1,
        bpm: 999,
      })
    );
    assert.equal(result.ok, true);
    assert.equal(result.preset.speed, 2.8);
    assert.equal(result.preset.glow, 0);
    assert.equal(result.preset.symmetry, 3);
    assert.equal(result.preset.bpm, 180);
  });

  it("localStorage 风格存储可保存并读取", () => {
    const storage = memoryStorage();
    savePresetToStorage(storage, sample, "本地");
    assert.ok(storage.getItem(STORAGE_KEY));
    const loaded = loadPresetFromStorage(storage);
    assert.equal(loaded.ok, true);
    assert.equal(loaded.preset.name, "本地");
    assert.equal(loaded.preset.effect, "tunnel");
  });
});
