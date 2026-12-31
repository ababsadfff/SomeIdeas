import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCHETYPES,
  elevationStats,
  generateMap,
  landFraction,
  SEA_LEVEL,
} from '../js/generate.mjs';

const ARCHETYPE_IDS = Object.keys(ARCHETYPES);

describe('种子确定性', () => {
  for (const archetype of ARCHETYPE_IDS) {
    it(`${ARCHETYPES[archetype].label} 在相同种子下完全复现`, () => {
      const a = generateMap({ seed: '龙脊-42', archetype, width: 64, height: 48 });
      const b = generateMap({ seed: '龙脊-42', archetype, width: 64, height: 48 });
      assert.equal(elevationStats(a).hash, elevationStats(b).hash);
      assert.deepEqual(Array.from(a.forest), Array.from(b.forest));
      assert.deepEqual(Array.from(a.mountain), Array.from(b.mountain));
      assert.equal(a.rivers.length, b.rivers.length);
      assert.deepEqual(a.landmarks.map((lm) => lm.label), b.landmarks.map((lm) => lm.label));
      assert.equal(a.title.text, b.title.text);
    });
  }

  it('不同种子得到不同高程', () => {
    const a = generateMap({ seed: '甲', archetype: 'continent', width: 48, height: 36 });
    const b = generateMap({ seed: '乙', archetype: 'continent', width: 48, height: 36 });
    assert.notEqual(elevationStats(a).hash, elevationStats(b).hash);
  });
});

describe('海岸与高程边界', () => {
  for (const archetype of ARCHETYPE_IDS) {
    it(`${ARCHETYPES[archetype].label} 高程落在 [0,1] 且同时有陆有海`, () => {
      const map = generateMap({ seed: `岸线-${archetype}`, archetype, width: 72, height: 54 });
      const stats = elevationStats(map);
      assert.ok(stats.min >= 0, `min=${stats.min}`);
      assert.ok(stats.max <= 1, `max=${stats.max}`);
      const land = landFraction(map);
      assert.ok(land > 0.08, `陆地过少: ${land}`);
      assert.ok(land < 0.92, `陆地过多: ${land}`);

      let coast = 0;
      for (let y = 1; y < map.height - 1; y++) {
        for (let x = 1; x < map.width - 1; x++) {
          const i = y * map.width + x;
          const hereSea = map.elevation[i] < SEA_LEVEL;
          const neighborLand = [
            map.elevation[i - 1] >= SEA_LEVEL,
            map.elevation[i + 1] >= SEA_LEVEL,
            map.elevation[i - map.width] >= SEA_LEVEL,
            map.elevation[i + map.width] >= SEA_LEVEL,
          ].some(Boolean);
          if (hereSea && neighborLand) coast++;
        }
      }
      assert.ok(coast > 8, `海岸线格子过少: ${coast}`);
    });
  }

  it('大陆王国陆地占比高于群岛海疆', () => {
    const continent = generateMap({ seed: '对照', archetype: 'continent', width: 72, height: 54 });
    const isles = generateMap({ seed: '对照', archetype: 'archipelago', width: 72, height: 54 });
    assert.ok(landFraction(continent) > landFraction(isles));
  });
});
