import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { VillageWorld } from '../js/engine.mjs';
import {
  deserializeVillage,
  loadFromStorage,
  saveToStorage,
  serializeVillage,
  serializeVillageJSON,
} from '../js/serialize.mjs';
import { applyPreset } from '../js/presets.mjs';

function memoryStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
  };
}

describe('JSON 存档往返', () => {
  it('序列化后再读取能还原世代、规则、年龄与足迹', () => {
    const world = new VillageWorld({ width: 12, height: 10, wrap: true, rule: 'highlife' });
    applyPreset(world, 'town');
    world.step();
    world.step();
    world.setCell(1, 1, true, 9);
    world.setCell(0, 0, true, 3);
    world.setCell(0, 0, false);

    const extras = { season: 'autumn', timeOfDay: 19.5, autoCycle: false, speed: 9 };
    const json = serializeVillageJSON(world, extras, true);
    const restored = deserializeVillage(json);

    assert.equal(restored.world.width, 12);
    assert.equal(restored.world.height, 10);
    assert.equal(restored.world.wrap, true);
    assert.equal(restored.world.rule.id, 'highlife');
    assert.equal(restored.world.generation, world.generation);
    assert.equal(restored.world.population(), world.population());
    assert.equal(restored.season, 'autumn');
    assert.equal(restored.timeOfDay, 19.5);
    assert.equal(restored.autoCycle, false);
    assert.equal(restored.speed, 9);

    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        assert.equal(restored.world.isAlive(x, y), world.isAlive(x, y));
        assert.equal(restored.world.getAge(x, y), world.getAge(x, y));
        assert.equal(restored.world.getTrail(x, y), world.getTrail(x, y));
      }
    }
  });

  it('对象快照同样可以往返', () => {
    const world = new VillageWorld({ width: 6, height: 6, wrap: false, rule: 'cozy' });
    world.setCell(2, 2, true, 5);
    world.step();
    const payload = serializeVillage(world, { season: 'winter', timeOfDay: 2 });
    const restored = deserializeVillage(payload);
    assert.equal(restored.world.isAlive(2, 2), world.isAlive(2, 2));
    assert.equal(restored.season, 'winter');
    assert.equal(restored.world.wrap, false);
  });

  it('localStorage 槽位读写保持一致', () => {
    const storage = memoryStorage();
    const world = new VillageWorld({ width: 8, height: 8, wrap: true, rule: 'daynight' });
    world.setCell(3, 3, true, 7);
    world.setCell(4, 3, true, 7);
    world.setCell(3, 4, true, 7);
    saveToStorage(storage, 2, world, { season: 'summer', timeOfDay: 14, speed: 4 });
    const loaded = loadFromStorage(storage, 2);
    assert.equal(loaded.world.rule.id, 'daynight');
    assert.equal(loaded.world.getAge(3, 3), 7);
    assert.equal(loaded.season, 'summer');
    assert.equal(loaded.speed, 4);
  });

  it('拒绝损坏的存档', () => {
    assert.throws(() => deserializeVillage('{'), SyntaxError);
    assert.throws(() => deserializeVillage({ app: 'other', world: { width: 2, height: 2, alive: [0, 0, 0, 0] } }));
    assert.throws(() => deserializeVillage({ world: { width: 2, height: 2, alive: [1] } }));
  });
});
