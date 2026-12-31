import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  TILE,
  createWorld,
  simulate,
  stepWorld,
} from '../js/engine.js';

function mini(tiles, extra = {}) {
  return {
    id: 'mini',
    width: extra.width ?? 8,
    height: extra.height ?? 5,
    tiles,
    failOnError: extra.failOnError !== false,
  };
}

describe('belt movement', () => {
  it('moves a crate along directional belts into a matching chute', () => {
    const level = mini([
      { type: TILE.SPAWNER, x: 0, y: 2, dir: 'E', color: 'red', interval: 8, limit: 1, sequence: ['red'] },
      { type: TILE.BELT, x: 1, y: 2, dir: 'E' },
      { type: TILE.BELT, x: 2, y: 2, dir: 'E' },
      { type: TILE.BELT, x: 3, y: 2, dir: 'E' },
      { type: TILE.CHUTE, x: 4, y: 2, color: 'red', quota: 1 },
    ]);
    const world = simulate(level, [], 40);
    assert.equal(world.status, 'won');
    assert.equal(world.delivered.red, 1);
    assert.equal(world.crates.length, 0);
  });

  it('advances one cell per tick after spawning', () => {
    const level = mini([
      { type: TILE.SPAWNER, x: 0, y: 1, dir: 'E', color: 'blue', interval: 9, limit: 1, sequence: ['blue'] },
      { type: TILE.BELT, x: 1, y: 1, dir: 'E' },
      { type: TILE.BELT, x: 2, y: 1, dir: 'E' },
      { type: TILE.CHUTE, x: 3, y: 1, color: 'blue', quota: 1 },
    ]);
    const world = createWorld(level);
    stepWorld(world);
    assert.equal(world.crates[0].x, 1);
    assert.equal(world.crates[0].y, 1);
    stepWorld(world);
    assert.equal(world.crates[0].x, 2);
  });
});

describe('alternating splitter', () => {
  it('sends successive crates to primary then alternate exits', () => {
    const level = mini([
      { type: TILE.SPAWNER, x: 0, y: 2, dir: 'E', color: 'red', interval: 2, limit: 4, sequence: ['red'] },
      { type: TILE.BELT, x: 1, y: 2, dir: 'E' },
      { type: TILE.SPLITTER, x: 2, y: 2, dir: 'N', alt: 'S' },
      { type: TILE.BELT, x: 2, y: 1, dir: 'E' },
      { type: TILE.BELT, x: 3, y: 1, dir: 'E' },
      { type: TILE.CHUTE, x: 4, y: 1, color: 'red', quota: 2 },
      { type: TILE.BELT, x: 2, y: 3, dir: 'E' },
      { type: TILE.BELT, x: 3, y: 3, dir: 'E' },
      { type: TILE.CHUTE, x: 4, y: 3, color: 'red', quota: 2 },
    ], { height: 5 });
    const world = simulate(level, [], 80);
    assert.equal(world.status, 'won');
    assert.equal(world.chuteCounts['4,1'], 2);
    assert.equal(world.chuteCounts['4,3'], 2);
  });
});

describe('color sorter', () => {
  it('routes matching colors to the primary exit and others to the alternate exit', () => {
    const level = mini([
      {
        type: TILE.SPAWNER,
        x: 0,
        y: 2,
        dir: 'E',
        color: 'red',
        interval: 2,
        limit: 4,
        sequence: ['red', 'blue', 'red', 'blue'],
      },
      { type: TILE.BELT, x: 1, y: 2, dir: 'E' },
      { type: TILE.SORTER, x: 2, y: 2, dir: 'E', alt: 'S', color: 'red' },
      { type: TILE.BELT, x: 3, y: 2, dir: 'E' },
      { type: TILE.CHUTE, x: 4, y: 2, color: 'red', quota: 2 },
      { type: TILE.BELT, x: 2, y: 3, dir: 'E' },
      { type: TILE.BELT, x: 3, y: 3, dir: 'E' },
      { type: TILE.CHUTE, x: 4, y: 3, color: 'blue', quota: 2 },
    ]);
    const world = simulate(level, [], 80);
    assert.equal(world.status, 'won');
    assert.equal(world.delivered.red, 2);
    assert.equal(world.delivered.blue, 2);
  });
});

describe('overpass bridge', () => {
  it('lets horizontal and vertical crates cross without colliding', () => {
    const level = mini([
      { type: TILE.SPAWNER, x: 0, y: 2, dir: 'E', color: 'red', interval: 3, limit: 2, sequence: ['red'] },
      { type: TILE.BELT, x: 1, y: 2, dir: 'E' },
      { type: TILE.BRIDGE, x: 2, y: 2 },
      { type: TILE.BELT, x: 3, y: 2, dir: 'E' },
      { type: TILE.CHUTE, x: 4, y: 2, color: 'red', quota: 2 },
      { type: TILE.SPAWNER, x: 2, y: 0, dir: 'S', color: 'blue', interval: 3, limit: 2, sequence: ['blue'] },
      { type: TILE.BELT, x: 2, y: 1, dir: 'S' },
      { type: TILE.BELT, x: 2, y: 3, dir: 'S' },
      { type: TILE.CHUTE, x: 2, y: 4, color: 'blue', quota: 2 },
    ], { width: 6, height: 5 });
    const world = simulate(level, [], 80);
    assert.equal(world.status, 'won');
    assert.equal(world.delivered.red, 2);
    assert.equal(world.delivered.blue, 2);
  });
});

describe('jam and mismatch detection', () => {
  it('detects a jam when two crates claim the same cell', () => {
    const level = mini([
      { type: TILE.SPAWNER, x: 0, y: 2, dir: 'E', color: 'red', interval: 8, limit: 1, sequence: ['red'] },
      { type: TILE.BELT, x: 1, y: 2, dir: 'E' },
      { type: TILE.SPAWNER, x: 2, y: 0, dir: 'S', color: 'blue', interval: 8, limit: 1, sequence: ['blue'] },
      { type: TILE.BELT, x: 2, y: 1, dir: 'S' },
      { type: TILE.BELT, x: 2, y: 2, dir: 'E' },
      { type: TILE.CHUTE, x: 3, y: 2, color: 'red', quota: 1 },
    ]);
    const world = simulate(level, [], 20);
    assert.equal(world.status, 'failed');
    assert.equal(world.error.type, 'jam');
  });

  it('detects a color mismatch at the chute', () => {
    const level = mini([
      { type: TILE.SPAWNER, x: 0, y: 2, dir: 'E', color: 'blue', interval: 8, limit: 1, sequence: ['blue'] },
      { type: TILE.BELT, x: 1, y: 2, dir: 'E' },
      { type: TILE.CHUTE, x: 2, y: 2, color: 'red', quota: 1 },
    ]);
    const world = simulate(level, [], 20);
    assert.equal(world.status, 'failed');
    assert.equal(world.error.type, 'mismatch');
  });

  it('detects a crate falling off an unfinished belt', () => {
    const level = mini([
      { type: TILE.SPAWNER, x: 0, y: 2, dir: 'E', color: 'red', interval: 8, limit: 1, sequence: ['red'] },
      { type: TILE.BELT, x: 1, y: 2, dir: 'E' },
    ]);
    const world = simulate(level, [], 20);
    assert.equal(world.status, 'failed');
    assert.equal(world.error.type, 'fall');
  });
});
