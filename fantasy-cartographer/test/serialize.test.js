import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateMap } from '../js/generate.mjs';
import {
  deserializeMap,
  loadFromStorage,
  mapsEqual,
  saveToStorage,
  serializeMap,
} from '../js/serialize.mjs';

describe('JSON 往返', () => {
  it('序列化后再载入保持一致', () => {
    const map = generateMap({ seed: '藏卷', archetype: 'twinStraits', width: 48, height: 36 });
    const json = JSON.stringify(serializeMap(map));
    const restored = deserializeMap(json);
    assert.equal(mapsEqual(map, restored), true);
    assert.equal(restored.landmarks.length, map.landmarks.length);
    assert.equal(restored.title.text, map.title.text);
  });

  it('拒绝损坏或越界的存档', () => {
    assert.throws(() => deserializeMap('{'), /JSON|Unexpected/);
    assert.throws(() => deserializeMap({ version: 2 }), /版本/);
    const map = generateMap({ seed: '坏档', width: 24, height: 18 });
    const data = serializeMap(map);
    data.elevation[0] = 4;
    assert.throws(() => deserializeMap(data), /高程/);
    data.elevation[0] = 0.2;
    data.archetype = 'moon';
    assert.throws(() => deserializeMap(data), /原型/);
  });

  it('可通过内存存储完成 localStorage 风格往返', () => {
    const memory = {
      store: new Map(),
      setItem(k, v) { this.store.set(k, String(v)); },
      getItem(k) { return this.store.has(k) ? this.store.get(k) : null; },
    };
    const map = generateMap({ seed: '书匣', archetype: 'inlandSea', width: 32, height: 24 });
    saveToStorage(map, memory);
    const loaded = loadFromStorage(memory);
    assert.equal(mapsEqual(map, loaded), true);
  });
});
