import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateMap, isSea, placeLandmark } from '../js/generate.mjs';
import {
  containsChinese,
  generatePlaceName,
  LANDMARK_TYPES,
} from '../js/names.mjs';

describe('中文奇幻地名生成器', () => {
  it('同一 seed 复现同一地名，且含汉字', () => {
    for (const type of Object.keys(LANDMARK_TYPES)) {
      const a = generatePlaceName('青灯-1', type);
      const b = generatePlaceName('青灯-1', type);
      assert.equal(a, b);
      assert.equal(containsChinese(a), true);
      assert.ok(a.length >= 2 && a.length <= 6);
    }
  });

  it('不同 seed 通常给出不同地名', () => {
    const names = new Set();
    for (let i = 0; i < 12; i++) names.add(generatePlaceName(`seed-${i}`, 'castle'));
    assert.ok(names.size >= 8);
  });
});

describe('地标放置', () => {
  it('可在地图上钤印六类地标并保留标签', () => {
    const map = generateMap({ seed: '地标', archetype: 'continent', width: 48, height: 36 });
    const before = map.landmarks.length;
    const types = Object.keys(LANDMARK_TYPES);
    for (const type of types) {
      const lm = placeLandmark(map, type, 12.5, 10.5, `${LANDMARK_TYPES[type].label}试印`);
      assert.equal(lm.type, type);
      assert.equal(lm.label, `${LANDMARK_TYPES[type].label}试印`);
      assert.ok(lm.x >= 0 && lm.x <= map.width);
      assert.ok(lm.y >= 0 && lm.y <= map.height);
    }
    assert.equal(map.landmarks.length, before + types.length);
  });

  it('拒绝未知地标类型', () => {
    const map = generateMap({ seed: '地标', width: 32, height: 24 });
    assert.throws(() => placeLandmark(map, 'dragon', 4, 4), /未知地标类型/);
  });

  it('把落在海里的城堡吸附到最近陆地', () => {
    const map = generateMap({ seed: '吸附', archetype: 'twinStraits', width: 64, height: 48 });
    const lm = placeLandmark(map, 'castle', map.width / 2, map.height / 2, '海峡试堡');
    assert.equal(isSea(map, Math.floor(lm.x), Math.floor(lm.y)), false);
  });
});
