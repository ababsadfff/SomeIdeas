import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../js/levels.js';
import { parseLevelJson, serializeLevel, validateLevel } from '../js/persist.js';

describe('JSON level round-trip', () => {
  it('serializes and validates a campaign level with placements', () => {
    const level = LEVELS[3];
    const packed = serializeLevel(level, level.solution);
    const text = JSON.stringify(packed);
    const parsed = parseLevelJson(text);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.level.width, level.width);
    assert.equal(parsed.level.height, level.height);
    assert.equal(parsed.level.tiles.length, level.tiles.length);
    assert.equal(parsed.level.placements.length, level.solution.length);
    assert.equal(parsed.level.tiles[0].type, level.tiles[0].type);
  });

  it('rejects overlapping tiles and illegal sizes', () => {
    const badSize = validateLevel({ width: 2, height: 9, tiles: [] });
    assert.equal(badSize.ok, false);

    const overlap = validateLevel({
      width: 6,
      height: 6,
      tiles: [
        { type: 'belt', x: 1, y: 1, dir: 'E' },
        { type: 'wall', x: 1, y: 1 },
      ],
    });
    assert.equal(overlap.ok, false);

    const broken = parseLevelJson('{nope');
    assert.equal(broken.ok, false);
  });
});
