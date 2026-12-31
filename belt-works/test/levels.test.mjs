import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { simulate, countTiles, starRating } from '../js/engine.js';
import { LEVELS } from '../js/levels.js';

describe('handcrafted levels', () => {
  it('ships exactly 10 progressive levels', () => {
    assert.equal(LEVELS.length, 10);
    assert.deepEqual(LEVELS.map((level) => level.id), ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']);
  });

  for (const level of LEVELS) {
    it(`level ${level.id} ${level.name} is solved by its reference layout`, () => {
      assert.ok(Array.isArray(level.solution) && level.solution.length > 0);
      const world = simulate(level, level.solution, 600);
      assert.equal(world.status, 'won', `${level.id} failed: ${world.error ? world.error.message : world.status}`);
      const used = countTiles(level.solution);
      assert.ok(used <= level.budget, `${level.id} solution exceeds budget`);
      assert.equal(starRating(level, used, true), 3);
    });
  }
});
