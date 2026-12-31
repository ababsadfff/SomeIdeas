import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateMap, riverIsDownhill } from '../js/generate.mjs';

describe('河流顺流而下', () => {
  it('大陆王国生成的河流总体下行并抵达海域', () => {
    const map = generateMap({ seed: '河谷-7', archetype: 'continent', width: 80, height: 60 });
    assert.ok(map.rivers.length >= 1, '应当至少有一条河流');
    for (const river of map.rivers) {
      assert.ok(river.points.length >= 6);
      assert.equal(riverIsDownhill(map, river), true);
      for (let i = 1; i < river.points.length; i++) {
        const a = river.points[i - 1];
        const b = river.points[i];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        assert.ok(dist <= 1.6, `河流步进过大: ${dist}`);
      }
    }
  });

  it('其余原型的河流若存在也保持下行', () => {
    for (const archetype of ['archipelago', 'inlandSea', 'twinStraits']) {
      const map = generateMap({ seed: `河-${archetype}`, archetype, width: 72, height: 54 });
      for (const river of map.rivers) {
        assert.equal(riverIsDownhill(map, river), true, archetype);
      }
    }
  });
});
