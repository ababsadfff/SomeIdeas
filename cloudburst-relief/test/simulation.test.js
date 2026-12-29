import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  PRESET_IDS,
  ELEVATION_MIN,
  ELEVATION_MAX,
  generateTerrain,
  sculptRaise,
  sculptLower,
  elevationBounds,
} from "../src/terrain.js";
import {
  HydrologySim,
  makeTiltedPlane,
  makeCrater,
} from "../src/simulation.js";

function assertFiniteField(field, label) {
  for (let i = 0; i < field.length; i++) {
    assert.equal(Number.isFinite(field[i]), true, `${label}[${i}] is not finite`);
  }
}

describe("terrain generation", () => {
  it("is deterministic for a given seed and stays within elevation bounds", () => {
    const width = 48;
    const height = 40;
    const seed = 1337;
    for (const preset of PRESET_IDS) {
      const a = generateTerrain(preset, seed, width, height);
      const b = generateTerrain(preset, seed, width, height);
      assert.equal(a.data.length, width * height);
      assert.deepEqual(Array.from(a.data), Array.from(b.data));
      const bounds = elevationBounds(a.data);
      assert.ok(bounds.min >= ELEVATION_MIN - 1e-6, `${preset} min ${bounds.min}`);
      assert.ok(bounds.max <= ELEVATION_MAX + 1e-6, `${preset} max ${bounds.max}`);
      assert.ok(bounds.max > bounds.min, `${preset} should have relief`);
      assertFiniteField(a.data, preset);
    }
  });

  it("changes when the seed changes", () => {
    const a = generateTerrain("alpine", 1, 32, 32);
    const b = generateTerrain("alpine", 2, 32, 32);
    let diff = 0;
    for (let i = 0; i < a.data.length; i++) diff += Math.abs(a.data[i] - b.data[i]);
    assert.ok(diff > 1, "different seeds should produce different alpine terrain");
  });
});

describe("hydrology conservation", () => {
  it("preserves water mass in closed mode with zero evaporation", () => {
    const width = 32;
    const height = 32;
    const terrain = generateTerrain("valley", 42, width, height);
    const sim = new HydrologySim(width, height, terrain.data, {
      evaporation: 0,
      boundary: "closed",
      erosion: false,
    });
    sim.pour(10, 12, 3.5, 1.4, 1);
    const v0 = sim.totalVolume();
    assert.ok(v0 > 0, "pour should add water");
    for (let i = 0; i < 50; i++) sim.step(1 / 30);
    const stats = sim.stats();
    const v1 = stats.totalWaterVolume;
    assert.equal(stats.hasNaN, false);
    assert.equal(stats.hasNegativeWater, false);
    assertFiniteField(sim.w, "water");
    const rel = Math.abs(v1 - v0) / v0;
    assert.ok(rel < 1e-5, `volume drifted: ${v0} -> ${v1} (rel ${rel})`);
    for (let i = 0; i < sim.w.length; i++) {
      assert.ok(sim.w[i] >= 0, "water must never be negative");
      assert.equal(Number.isNaN(sim.w[i]), false);
    }
  });
});

describe("downhill flow and pooling", () => {
  it("moves water down a tilted slope into lower cells", () => {
    const width = 36;
    const height = 20;
    const terrain = makeTiltedPlane(width, height, 0.85, 0.15);
    const sim = new HydrologySim(width, height, terrain, {
      evaporation: 0,
      boundary: "closed",
    });
    sim.pour(4, 10, 2.5, 1.2, 1);
    const left0 = columnVolume(sim, 0, 8);
    const right0 = columnVolume(sim, width - 9, width - 1);
    for (let i = 0; i < 80; i++) sim.step(1 / 30);
    const left1 = columnVolume(sim, 0, 8);
    const right1 = columnVolume(sim, width - 9, width - 1);
    assert.ok(right1 > right0 + 0.05, `water should reach the low side: ${right0} -> ${right1}`);
    assert.ok(left1 < left0, `high side should lose water: ${left0} -> ${left1}`);
    assert.equal(sim.stats().hasNaN, false);
  });

  it("pools poured water into a crater basin", () => {
    const width = 33;
    const height = 33;
    const terrain = makeCrater(width, height);
    const sim = new HydrologySim(width, height, terrain, {
      evaporation: 0,
      boundary: "closed",
    });
    sim.pour(6, 16, 2.2, 1.1, 1);
    for (let i = 0; i < 180; i++) sim.step(1 / 30);
    const center = basinVolume(sim, 16, 16, 5);
    const rim = basinVolume(sim, 6, 16, 3);
    assert.ok(center > rim, `basin should hold more water than the pour site: ${center} vs ${rim}`);
    assert.ok(sim.w[16 * width + 16] > 0.01, "crater center should be wet");
  });
});

describe("terrain sculpting", () => {
  it("raise and lower modify heights as expected", () => {
    const width = 24;
    const height = 24;
    const terrain = generateTerrain("archipelago", 7, width, height);
    const before = terrain.data[12 * width + 12];
    sculptRaise(terrain.data, width, height, 12, 12, 4, 0.2);
    const raised = terrain.data[12 * width + 12];
    assert.ok(raised > before, "raise should increase center height");
    sculptLower(terrain.data, width, height, 12, 12, 4, 0.25);
    const lowered = terrain.data[12 * width + 12];
    assert.ok(lowered < raised, "lower should decrease center height");
    const bounds = elevationBounds(terrain.data);
    assert.ok(bounds.min >= -0.15 - 1e-6);
    assert.ok(bounds.max <= 1.35 + 1e-6);
  });

  it("a raised dam blocks water flow", () => {
    const width = 40;
    const height = 16;
    const terrain = makeTiltedPlane(width, height, 0.55, 0.35);
    const sim = new HydrologySim(width, height, terrain, {
      evaporation: 0,
      boundary: "closed",
    });
    const damX = 20;
    for (let y = 0; y < height; y++) {
      sculptRaise(terrain, width, height, damX, y, 1.6, 0.7);
    }
    sim.setTerrain(terrain);
    sim.pour(6, 8, 2.4, 1.0, 1);
    for (let i = 0; i < 70; i++) sim.step(1 / 30);
    const left = columnVolume(sim, 0, damX - 2);
    const right = columnVolume(sim, damX + 2, width - 1);
    assert.ok(left > 0.2, "water should remain on the upstream side of the dam");
    assert.ok(right < left * 0.08, `dam should block most flow, right=${right} left=${left}`);
  });
});

function columnVolume(sim, x0, x1) {
  let sum = 0;
  for (let y = 0; y < sim.height; y++) {
    for (let x = x0; x <= x1; x++) {
      sum += sim.w[y * sim.width + x];
    }
  }
  return sum;
}

function basinVolume(sim, cx, cy, radius) {
  let sum = 0;
  for (let y = 0; y < sim.height; y++) {
    for (let x = 0; x < sim.width; x++) {
      if (Math.hypot(x - cx, y - cy) <= radius) sum += sim.w[y * sim.width + x];
    }
  }
  return sum;
}
