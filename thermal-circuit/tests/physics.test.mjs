import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BangBangController,
  DEFAULT_CONFIG,
  MetricsTracker,
  PIDController,
  ThermalPlant,
  ThermalSimulation,
  equilibriumTemperature,
  parseConfig,
  sanitizeConfig,
  serializeConfig,
  thermalTimeConstant,
} from "../js/physics.js";
import {
  CURATED_PRESETS,
  exportPresetJson,
  importPresetJson,
  loadLabState,
  loadUserPresets,
  saveLabState,
  saveUserPresets,
} from "../js/presets.js";

describe("thermal equilibrium under constant power", () => {
  it("settles near T_amb + R_th * P when duty is held constant", () => {
    const config = sanitizeConfig({
      ...DEFAULT_CONFIG,
      C_th: 60,
      R_th: 0.8,
      T_ambient: 20,
      P_heater: 100,
      tau_sensor: 1.2,
      dt: 0.02,
    });
    const plant = new ThermalPlant(config);
    const duty = 0.45;
    const expected = equilibriumTemperature(config, duty, 0);
    const tau = thermalTimeConstant(config);
    const steps = Math.round((8 * tau) / config.dt);

    for (let i = 0; i < steps; i += 1) plant.step(duty, config.dt);

    assert.ok(Math.abs(plant.T - expected) < 0.15, `chamber ${plant.T} vs ${expected}`);
    assert.ok(Math.abs(plant.T_sens - expected) < 0.2, `sensor ${plant.T_sens} vs ${expected}`);
    assert.ok(plant.energy > 0);
  });

  it("cools toward ambient when the heater is off", () => {
    const plant = new ThermalPlant(sanitizeConfig({ ...DEFAULT_CONFIG, T_ambient: 18, dt: 0.02 }));
    plant.reset(70);
    const tau = thermalTimeConstant(plant.params);
    const steps = Math.round((6 * tau) / plant.params.dt);
    for (let i = 0; i < steps; i += 1) plant.step(0);
    assert.ok(plant.T < 20, `cooled to ${plant.T}`);
    assert.ok(plant.T > 17.5);
  });
});

describe("bang-bang thermostat", () => {
  it("oscillates and keeps the sensor near the hysteresis band", () => {
    const sim = new ThermalSimulation(
      sanitizeConfig({
        ...DEFAULT_CONFIG,
        controller: "bangbang",
        setpoint: 50,
        hysteresis: 4,
        C_th: 36,
        R_th: 0.7,
        T_ambient: 20,
        tau_sensor: 0.35,
        P_heater: 140,
        dt: 0.02,
      }),
    );

    sim.run(90);
    const after = sim.history.filter((s) => s.t >= 40);
    const sensor = after.map((s) => s.T_sens);
    const minS = Math.min(...sensor);
    const maxS = Math.max(...sensor);
    const band = sim.bangbang.band;

    let flips = 0;
    for (let i = 1; i < after.length; i += 1) {
      if (after[i].duty !== after[i - 1].duty) flips += 1;
    }

    assert.ok(flips >= 6, `expected repeated switching, got ${flips}`);
    assert.ok(maxS - minS > 2.2, "temperature should sawtooth");
    assert.ok(minS >= band.low - 1.2, `sensor min ${minS} below band ${band.low}`);
    assert.ok(maxS <= band.high + 1.2, `sensor max ${maxS} above band ${band.high}`);
  });

  it("turns the heater on below the low threshold and off above the high threshold", () => {
    const ctl = new BangBangController({ setpoint: 40, hysteresis: 4 });
    assert.equal(ctl.update(37.9).duty, 1);
    assert.equal(ctl.update(39.5).duty, 1);
    assert.equal(ctl.update(42.1).duty, 0);
    assert.equal(ctl.update(40.2).duty, 0);
  });
});

describe("PID controller", () => {
  it("converges to the setpoint with near-zero steady-state error", () => {
    const sim = new ThermalSimulation(
      sanitizeConfig({
        ...DEFAULT_CONFIG,
        controller: "pid",
        setpoint: 56,
        kp: 0.09,
        ki: 0.014,
        kd: 1.2,
        C_th: 70,
        R_th: 0.72,
        T_ambient: 22,
        tau_sensor: 1.2,
        P_heater: 140,
        dt: 0.02,
      }),
    );

    sim.run(220);
    const tail = sim.history.filter((s) => s.t >= 180);
    const meanT = tail.reduce((sum, s) => sum + s.T, 0) / tail.length;
    const meanS = tail.reduce((sum, s) => sum + s.T_sens, 0) / tail.length;
    assert.ok(Math.abs(meanT - 56) < 0.35, `chamber mean ${meanT}`);
    assert.ok(Math.abs(meanS - 56) < 0.35, `sensor mean ${meanS}`);
    assert.ok(Math.abs(sim.metrics.snapshot().steadyStateError) < 0.4);
  });

  it("recovers after a sustained heat-loss disturbance", () => {
    const sim = new ThermalSimulation(
      sanitizeConfig({
        ...DEFAULT_CONFIG,
        controller: "pid",
        setpoint: 54,
        kp: 0.1,
        ki: 0.016,
        kd: 1.1,
        C_th: 64,
        R_th: 0.7,
        T_ambient: 21,
        tau_sensor: 1.0,
        P_heater: 150,
        dt: 0.02,
      }),
    );

    sim.run(160);
    const before = sim.plant.T;
    assert.ok(Math.abs(before - 54) < 0.6, `pre-disturbance ${before}`);

    sim.injectLoad(42);
    sim.run(18);
    const dipped = sim.plant.T;
    assert.ok(dipped < before - 0.8, `expected a dip, got ${dipped} from ${before}`);

    sim.run(140);
    assert.ok(Math.abs(sim.plant.T - 54) < 0.55, `recovered to ${sim.plant.T}`);
    sim.clearLoad();
    sim.run(80);
    assert.ok(Math.abs(sim.plant.T - 54) < 0.45, `after unload ${sim.plant.T}`);
  });

  it("clamps duty and freezes integral while saturating", () => {
    const pid = new PIDController({
      setpoint: 80,
      kp: 0.4,
      ki: 0.2,
      kd: 0,
    });
    const first = pid.update(20, 0.02);
    assert.equal(first.duty, 1);
    const integralAfterSat = pid.integral;
    pid.update(20, 0.02);
    assert.equal(pid.integral, integralAfterSat);
  });
});

describe("step-response metrics", () => {
  it("computes rise time, overshoot, steady-state error and energy", () => {
    const metrics = new MetricsTracker();
    metrics.begin({ t: 0, T: 20, setpoint: 60, energy: 0 });

    // Linear climb 20 -> 66 in 46 s, then settle at 60.2
    for (let t = 0; t <= 46; t += 1) {
      const T = 20 + t;
      metrics.sample({ t, T, energy: t * 40 });
    }
    for (let t = 47; t <= 140; t += 1) {
      metrics.sample({ t, T: 60.2, energy: 46 * 40 + (t - 46) * 18 });
    }

    const snap = metrics.snapshot();
    // 10% of span 40 is 24°C at t=4; 90% is 56°C at t=36; rise = 32 s
    assert.ok(Math.abs(snap.riseTime - 32) < 1e-9, `rise ${snap.riseTime}`);
    // peak 66 vs setpoint 60 over span 40 => 15%
    assert.ok(Math.abs(snap.overshoot - 15) < 1e-9, `overshoot ${snap.overshoot}`);
    assert.ok(Math.abs(snap.steadyStateError - (60 - 60.2)) < 1e-9);
    assert.ok(snap.energyUsed > 1800);
  });

  it("records energy from the plant integral", () => {
    const sim = new ThermalSimulation(
      sanitizeConfig({
        ...DEFAULT_CONFIG,
        controller: "pid",
        setpoint: 48,
        dt: 0.02,
      }),
    );
    sim.run(30);
    const snap = sim.metrics.snapshot();
    assert.ok(snap.energyUsed > 0);
    assert.ok(Math.abs(snap.energyUsed - sim.plant.energy) < 1e-6);
    assert.ok(snap.riseTime == null || snap.riseTime >= 0);
  });
});

describe("JSON preset round-trip", () => {
  it("serializes and parses a sanitized config without drift", () => {
    const original = sanitizeConfig({
      ...DEFAULT_CONFIG,
      name: "往返样例",
      controller: "bangbang",
      setpoint: 47.5,
      hysteresis: 2.8,
      C_th: 99,
      R_th: 0.81,
    });
    const text = serializeConfig(original);
    const parsed = parseConfig(text);
    assert.deepEqual(parsed, original);
    assert.deepEqual(importPresetJson(exportPresetJson(original)), original);
  });

  it("rejects malformed JSON and invalid controller names", () => {
    assert.throws(() => parseConfig("{"), /JSON/);
    assert.throws(() => parseConfig("[]"), /对象/);
    assert.throws(() => parseConfig(JSON.stringify({ controller: "fuzzy" })), /控制器/);
    assert.throws(() => parseConfig(JSON.stringify({ version: 99, setpoint: 40 })), /版本/);
    assert.throws(() => parseConfig(JSON.stringify({ kp: "nope" })), /kp/);
  });

  it("round-trips lab state and user presets through a memory storage", () => {
    const memory = new Map();
    const storage = {
      getItem: (key) => (memory.has(key) ? memory.get(key) : null),
      setItem: (key, value) => memory.set(key, String(value)),
    };
    const config = sanitizeConfig({ ...DEFAULT_CONFIG, name: "本地保存", setpoint: 51 });
    saveLabState(config, storage);
    assert.deepEqual(loadLabState(storage), config);

    saveUserPresets([{ id: "u1", label: "我的工况", config }], storage);
    const loaded = loadUserPresets(storage);
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].label, "我的工况");
    assert.deepEqual(loaded[0].config, config);
  });

  it("ships the four curated teaching presets", () => {
    assert.equal(CURATED_PRESETS.length, 4);
    const ids = CURATED_PRESETS.map((p) => p.id);
    assert.deepEqual(ids, [
      "bangbang-sawtooth",
      "overdamped-slow",
      "underdamped-overshoot",
      "critical-precise",
    ]);
  });
});

describe("CSV telemetry", () => {
  it("exports a header and one row per recorded sample", () => {
    const sim = new ThermalSimulation(DEFAULT_CONFIG);
    sim.run(0.2);
    const csv = sim.telemetryCsv();
    const lines = csv.trim().split("\n");
    assert.equal(lines[0], "t,setpoint,T,T_sens,duty,P,I,D,energy,disturbance,heatLoss");
    assert.equal(lines.length, sim.history.length + 1);
  });
});
