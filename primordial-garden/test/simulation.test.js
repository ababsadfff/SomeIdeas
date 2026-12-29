import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world.js';
import { inheritTraits, maxMutationDelta, traitDistance, TRAIT_KEYS } from '../src/genetics.js';
import { createRng } from '../src/rng.js';

function run(world, steps) {
  for (let i = 0; i < steps; i += 1) world.step();
  return world;
}

describe('deterministic seeded simulation', () => {
  it('produces identical snapshots from the same seed and preset', () => {
    const a = createWorld({ seed: 42, preset: 'balanced' });
    const b = createWorld({ seed: 42, preset: 'balanced' });
    run(a, 40);
    run(b, 40);
    assert.deepEqual(a.snapshot(), b.snapshot());
  });

  it('diverges when seeds differ', () => {
    const a = createWorld({ seed: 7, preset: 'balanced' });
    const b = createWorld({ seed: 8, preset: 'balanced' });
    run(a, 20);
    run(b, 20);
    assert.notDeepEqual(a.snapshot().creatures, b.snapshot().creatures);
  });
});

describe('foraging and energy', () => {
  it('lets a herbivore gain energy by eating overlapping food', () => {
    const world = createWorld({ empty: true, seed: 11, seasonEnabled: false });
    world.season = 'summer';
    const herb = world.addHerbivore(120, 120, {
      energy: 24,
      traits: { speed: 0.4, size: 8, sense: 40, metabolism: 1.6, diet: 0.05, hue: 140 },
    });
    world.addFood(120, 120, { energy: 30, radius: 5, hue: 100 });
    const before = herb.energy;
    world.step();
    const after = world.getCreature(herb.id);
    assert.ok(after, 'herbivore should survive foraging');
    assert.ok(after.energy > before, `energy should rise after eating, ${before} -> ${after.energy}`);
    assert.equal(world.foods.filter((f) => Math.hypot(f.x - 120, f.y - 120) < 2).length, 0);
  });

  it('drains energy when a creature cannot find food', () => {
    const world = createWorld({ empty: true, seed: 3, seasonEnabled: false });
    world.season = 'summer';
    const herb = world.addHerbivore(200, 200, {
      energy: 40,
      traits: { speed: 1.2, size: 7, sense: 30, metabolism: 0.8, diet: 0.1, hue: 150 },
    });
    world.step();
    const after = world.getCreature(herb.id);
    assert.ok(after);
    assert.ok(after.energy < 40);
  });
});

describe('predator-prey hunting', () => {
  it('lets a predator consume a nearby herbivore and gain energy', () => {
    const world = createWorld({ empty: true, seed: 21, seasonEnabled: false });
    world.season = 'summer';
    const prey = world.addHerbivore(300, 240, {
      energy: 36,
      traits: { speed: 0.6, size: 7, sense: 40, metabolism: 1.1, diet: 0.1, hue: 140 },
    });
    const hunter = world.addPredator(304, 240, {
      energy: 30,
      traits: { speed: 1.8, size: 10, sense: 90, metabolism: 1.0, diet: 0.92, hue: 6 },
    });
    const before = hunter.energy;
    world.step();
    assert.equal(world.getCreature(prey.id), null);
    const after = world.getCreature(hunter.id);
    assert.ok(after, 'predator should survive the hunt');
    assert.ok(after.energy > before, `predator energy should rise, ${before} -> ${after.energy}`);
  });
});

describe('reproduction and mutation', () => {
  it('inherits traits with bounded mutation and tracks generation', () => {
    const world = createWorld({ empty: true, seed: 77, seasonEnabled: false });
    world.season = 'summer';
    world.mutationRate = 0.2;
    const parent = world.addHerbivore(180, 180, {
      energy: 140,
      age: 80,
      generation: 3,
      traits: { speed: 1.2, size: 7.5, sense: 60, metabolism: 1.1, diet: 0.1, hue: 132 },
    });
    world.step();
    const living = world.living();
    assert.ok(living.length >= 2, 'parent should reproduce when energy is high');
    const child = living.find((c) => c.id !== parent.id);
    assert.ok(child);
    assert.equal(child.generation, 4);
    const stillParent = world.getCreature(parent.id);
    assert.ok(stillParent);
    assert.equal(stillParent.offspring, 1);
    for (const key of TRAIT_KEYS) {
      const delta = traitDistance(child.traits[key], parent.traits[key], key);
      assert.ok(
        delta <= maxMutationDelta(key, world.mutationRate) + 1e-6,
        `${key} mutation ${delta} exceeded bound`,
      );
    }
  });

  it('keeps inherited mutation inside configured bounds', () => {
    const rng = createRng(5);
    const parent = { speed: 1.1, size: 7, sense: 55, metabolism: 1, diet: 0.12, hue: 20 };
    for (let i = 0; i < 40; i += 1) {
      const child = inheritTraits(rng, parent, 0.15);
      for (const key of TRAIT_KEYS) {
        const delta = traitDistance(child[key], parent[key], key);
        assert.ok(delta <= maxMutationDelta(key, 0.15) + 1e-6);
      }
    }
  });
});

describe('seasonal and zone effects', () => {
  it('grows more food in spring than in winter', () => {
    const spring = createWorld({ empty: true, seed: 90, seasonEnabled: false });
    const winter = createWorld({ empty: true, seed: 90, seasonEnabled: false });
    spring.season = 'spring';
    winter.season = 'winter';
    run(spring, 50);
    run(winter, 50);
    assert.ok(
      spring.foods.length > winter.foods.length,
      `spring food ${spring.foods.length} should exceed winter ${winter.foods.length}`,
    );
  });

  it('grows more food in fertile zones than in harsh zones', () => {
    const fertile = createWorld({ empty: true, seed: 64, seasonEnabled: false });
    const harsh = createWorld({ empty: true, seed: 64, seasonEnabled: false });
    fertile.season = 'summer';
    harsh.season = 'summer';
    for (let y = 0; y < fertile.height; y += 10) {
      for (let x = 0; x < fertile.width; x += 10) {
        fertile.paintZone(x, y, 1, 12);
        harsh.paintZone(x, y, 2, 12);
      }
    }
    run(fertile, 40);
    run(harsh, 40);
    assert.ok(
      fertile.foods.length > harsh.foods.length,
      `fertile food ${fertile.foods.length} should exceed harsh ${harsh.foods.length}`,
    );
  });

  it('raises metabolic cost in winter relative to spring', () => {
    const spring = createWorld({ empty: true, seed: 15, seasonEnabled: false });
    const winter = createWorld({ empty: true, seed: 15, seasonEnabled: false });
    spring.season = 'spring';
    winter.season = 'winter';
    const traits = { speed: 1.0, size: 7, sense: 40, metabolism: 1.0, diet: 0.1, hue: 140 };
    const a = spring.addHerbivore(220, 220, { energy: 50, traits });
    const b = winter.addHerbivore(220, 220, { energy: 50, traits });
    spring.step();
    winter.step();
    const springLeft = spring.getCreature(a.id);
    const winterLeft = winter.getCreature(b.id);
    assert.ok(springLeft && winterLeft);
    assert.ok(
      winterLeft.energy < springLeft.energy,
      `winter energy ${winterLeft.energy} should be lower than spring ${springLeft.energy}`,
    );
  });
});

describe('JSON save/load round-trip', () => {
  it('restores snapshot and continues deterministically', () => {
    const world = createWorld({ seed: 123, preset: 'island' });
    run(world, 25);
    const saved = JSON.parse(JSON.stringify(world.toJSON()));
    const loaded = createWorld({ empty: true, seed: 1 });
    loaded.fromJSON(saved);
    assert.deepEqual(loaded.snapshot(), world.snapshot());
    run(world, 15);
    run(loaded, 15);
    assert.deepEqual(loaded.snapshot(), world.snapshot());
  });

  it('rejects invalid archives without wiping the current world', () => {
    const world = createWorld({ seed: 9, preset: 'balanced' });
    run(world, 8);
    const before = world.snapshot();
    assert.throws(() => world.fromJSON({ foo: 1 }), /存档缺少/);
    assert.deepEqual(world.snapshot(), before);
  });

  it('round-trips through loadWorld helper JSON text', () => {
    const world = createWorld({ seed: 55, preset: 'harshWinter' });
    run(world, 12);
    const text = JSON.stringify(world.toJSON());
    const loaded = createWorld({ empty: true, seed: 2 });
    loaded.fromJSON(text);
    assert.equal(loaded.tick, world.tick);
    assert.equal(loaded.season, world.season);
    assert.equal(loaded.living().length, world.living().length);
    assert.equal(loaded.foods.length, world.foods.length);
  });
});
