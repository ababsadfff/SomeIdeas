/**
 * Thermal RC + control-loop physics engine.
 * Pure ES module: usable in the browser and Node.js without DOM APIs.
 *
 * Chamber:
 *   dT/dt = (P_heater * duty - (T - T_ambient) / R_th - P_disturbance) / C_th
 * Sensor lag:
 *   dT_sens/dt = (T - T_sens) / tau_sensor
 */

export const CONFIG_VERSION = 1;

export const LIMITS = {
  setpoint: { min: 5, max: 120 },
  hysteresis: { min: 0.2, max: 20 },
  kp: { min: 0, max: 1.5 },
  ki: { min: 0, max: 0.4 },
  kd: { min: 0, max: 1.2 },
  C_th: { min: 8, max: 400 },
  R_th: { min: 0.08, max: 4 },
  T_ambient: { min: -10, max: 45 },
  tau_sensor: { min: 0.05, max: 20 },
  P_heater: { min: 10, max: 400 },
  integralBand: { min: 1, max: 30 },
  speed: { min: 0.25, max: 16 },
};

export const DEFAULT_CONFIG = Object.freeze({
  version: CONFIG_VERSION,
  name: "默认工况",
  controller: "pid",
  setpoint: 55,
  hysteresis: 2.4,
  kp: 0.072,
  ki: 0.012,
  kd: 0.16,
  C_th: 86,
  R_th: 0.72,
  T_ambient: 22,
  tau_sensor: 1.8,
  P_heater: 130,
  integralBand: 6,
  speed: 2,
  dt: 0.02,
});

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function finiteNumber(value, fallback) {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function equilibriumTemperature(params, duty = 1, disturbance = 0) {
  const heat = params.P_heater * clamp(duty, 0, 1) - disturbance;
  return params.T_ambient + params.R_th * heat;
}

export function thermalTimeConstant(params) {
  return params.R_th * params.C_th;
}

export function sanitizeConfig(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  const controller = src.controller === "bangbang" ? "bangbang" : "pid";
  const name =
    typeof src.name === "string" && src.name.trim()
      ? src.name.trim().slice(0, 48)
      : DEFAULT_CONFIG.name;

  const next = {
    version: CONFIG_VERSION,
    name,
    controller,
    setpoint: clamp(finiteNumber(src.setpoint, DEFAULT_CONFIG.setpoint), LIMITS.setpoint.min, LIMITS.setpoint.max),
    hysteresis: clamp(
      finiteNumber(src.hysteresis, DEFAULT_CONFIG.hysteresis),
      LIMITS.hysteresis.min,
      LIMITS.hysteresis.max,
    ),
    kp: clamp(finiteNumber(src.kp, DEFAULT_CONFIG.kp), LIMITS.kp.min, LIMITS.kp.max),
    ki: clamp(finiteNumber(src.ki, DEFAULT_CONFIG.ki), LIMITS.ki.min, LIMITS.ki.max),
    kd: clamp(finiteNumber(src.kd, DEFAULT_CONFIG.kd), LIMITS.kd.min, LIMITS.kd.max),
    C_th: clamp(finiteNumber(src.C_th, DEFAULT_CONFIG.C_th), LIMITS.C_th.min, LIMITS.C_th.max),
    R_th: clamp(finiteNumber(src.R_th, DEFAULT_CONFIG.R_th), LIMITS.R_th.min, LIMITS.R_th.max),
    T_ambient: clamp(
      finiteNumber(src.T_ambient, DEFAULT_CONFIG.T_ambient),
      LIMITS.T_ambient.min,
      LIMITS.T_ambient.max,
    ),
    tau_sensor: clamp(
      finiteNumber(src.tau_sensor, DEFAULT_CONFIG.tau_sensor),
      LIMITS.tau_sensor.min,
      LIMITS.tau_sensor.max,
    ),
    P_heater: clamp(
      finiteNumber(src.P_heater, DEFAULT_CONFIG.P_heater),
      LIMITS.P_heater.min,
      LIMITS.P_heater.max,
    ),
    integralBand: clamp(
      finiteNumber(src.integralBand, DEFAULT_CONFIG.integralBand),
      LIMITS.integralBand.min,
      LIMITS.integralBand.max,
    ),
    speed: clamp(finiteNumber(src.speed, DEFAULT_CONFIG.speed), LIMITS.speed.min, LIMITS.speed.max),
    dt: clamp(finiteNumber(src.dt, DEFAULT_CONFIG.dt), 0.005, 0.1),
  };

  if (next.setpoint <= next.T_ambient + 1) {
    next.setpoint = clamp(next.T_ambient + 8, LIMITS.setpoint.min, LIMITS.setpoint.max);
  }
  return next;
}

export function serializeConfig(config) {
  return JSON.stringify(sanitizeConfig(config), null, 2);
}

export function parseConfig(text) {
  let raw;
  try {
    raw = typeof text === "string" ? JSON.parse(text) : text;
  } catch {
    throw new Error("JSON 无法解析");
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("预设必须是 JSON 对象");
  }
  if (raw.version != null && Number(raw.version) !== CONFIG_VERSION) {
    throw new Error("不支持的预设版本");
  }
  if (raw.controller != null && raw.controller !== "pid" && raw.controller !== "bangbang") {
    throw new Error("控制器类型无效");
  }
  const numericKeys = [
    "setpoint",
    "hysteresis",
    "kp",
    "ki",
    "kd",
    "C_th",
    "R_th",
    "T_ambient",
    "tau_sensor",
    "P_heater",
    "integralBand",
    "speed",
    "dt",
  ];
  for (const key of numericKeys) {
    if (raw[key] != null && !Number.isFinite(Number(raw[key]))) {
      throw new Error(`字段 ${key} 不是有效数字`);
    }
  }
  return sanitizeConfig(raw);
}

function plantDerivatives(state, params, duty, disturbance) {
  const heatIn = params.P_heater * duty;
  const heatOut = (state.T - params.T_ambient) / params.R_th;
  return {
    dT: (heatIn - heatOut - disturbance) / params.C_th,
    dTs: (state.T - state.T_sens) / params.tau_sensor,
  };
}

function rk4Step(state, params, duty, disturbance, dt) {
  const k1 = plantDerivatives(state, params, duty, disturbance);
  const s2 = { T: state.T + 0.5 * dt * k1.dT, T_sens: state.T_sens + 0.5 * dt * k1.dTs };
  const k2 = plantDerivatives(s2, params, duty, disturbance);
  const s3 = { T: state.T + 0.5 * dt * k2.dT, T_sens: state.T_sens + 0.5 * dt * k2.dTs };
  const k3 = plantDerivatives(s3, params, duty, disturbance);
  const s4 = { T: state.T + dt * k3.dT, T_sens: state.T_sens + dt * k3.dTs };
  const k4 = plantDerivatives(s4, params, duty, disturbance);
  return {
    T: state.T + (dt / 6) * (k1.dT + 2 * k2.dT + 2 * k3.dT + k4.dT),
    T_sens: state.T_sens + (dt / 6) * (k1.dTs + 2 * k2.dTs + 2 * k3.dTs + k4.dTs),
  };
}

export class ThermalPlant {
  constructor(config = DEFAULT_CONFIG) {
    this.params = sanitizeConfig(config);
    this.reset();
  }

  setParams(partial) {
    this.params = sanitizeConfig({ ...this.params, ...partial });
  }

  reset(initialTemp) {
    const T0 = Number.isFinite(initialTemp) ? initialTemp : this.params.T_ambient;
    this.t = 0;
    this.T = T0;
    this.T_sens = T0;
    this.duty = 0;
    this.energy = 0;
    this.disturbance = 0;
  }

  setDisturbance(power) {
    this.disturbance = Math.max(0, finiteNumber(power, 0));
  }

  step(duty, dt = this.params.dt) {
    const u = clamp(finiteNumber(duty, 0), 0, 1);
    const next = rk4Step(
      { T: this.T, T_sens: this.T_sens },
      this.params,
      u,
      this.disturbance,
      dt,
    );
    this.T = next.T;
    this.T_sens = next.T_sens;
    this.duty = u;
    this.energy += this.params.P_heater * u * dt;
    this.t += dt;
    return this.snapshot();
  }

  snapshot() {
    return {
      t: this.t,
      T: this.T,
      T_sens: this.T_sens,
      duty: this.duty,
      energy: this.energy,
      disturbance: this.disturbance,
      heatLoss: (this.T - this.params.T_ambient) / this.params.R_th,
    };
  }
}

export class BangBangController {
  constructor(config = DEFAULT_CONFIG) {
    this.setpoint = config.setpoint;
    this.hysteresis = config.hysteresis;
    this.reset();
  }

  configure(config) {
    this.setpoint = config.setpoint;
    this.hysteresis = config.hysteresis;
  }

  reset() {
    this.heaterOn = false;
    this.last = { duty: 0, p: 0, i: 0, d: 0, error: 0 };
  }

  get band() {
    const half = this.hysteresis / 2;
    return { low: this.setpoint - half, high: this.setpoint + half };
  }

  update(T_sens) {
    const { low, high } = this.band;
    if (T_sens <= low) this.heaterOn = true;
    else if (T_sens >= high) this.heaterOn = false;
    const duty = this.heaterOn ? 1 : 0;
    this.last = {
      duty,
      p: duty,
      i: 0,
      d: 0,
      error: this.setpoint - T_sens,
    };
    return this.last;
  }
}

export class PIDController {
  constructor(config = DEFAULT_CONFIG) {
    this.configure(config);
    this.reset();
  }

  configure(config) {
    this.kp = config.kp;
    this.ki = config.ki;
    this.kd = config.kd;
    this.setpoint = config.setpoint;
    this.integralBand = config.integralBand ?? 6;
  }

  reset() {
    this.integral = 0;
    this.prevError = null;
    this.prevMeas = null;
    this.last = { duty: 0, p: 0, i: 0, d: 0, error: 0 };
  }

  update(T_sens, dt) {
    const error = this.setpoint - T_sens;
    const p = this.kp * error;

    let derivative = 0;
    if (this.prevMeas != null && dt > 0) {
      // Derivative on measurement avoids setpoint kick.
      derivative = -(T_sens - this.prevMeas) / dt;
    }
    const d = this.kd * derivative;

    // Integral separation: accumulate only near the setpoint, then clamp.
    const nearSetpoint = Math.abs(error) <= this.integralBand;
    const iCandidate = nearSetpoint
      ? clamp(this.integral + this.ki * error * dt, 0, 1)
      : this.integral;
    const unsaturated = p + iCandidate + d;
    const duty = clamp(unsaturated, 0, 1);

    const saturatingHigh = duty >= 1 && error > 0;
    const saturatingLow = duty <= 0 && error < 0;
    if (!saturatingHigh && !saturatingLow) {
      this.integral = iCandidate;
    }

    this.prevError = error;
    this.prevMeas = T_sens;
    this.last = { duty, p, i: this.integral, d, error };
    return this.last;
  }
}

export class MetricsTracker {
  constructor() {
    this.reset();
  }

  reset() {
    this.active = false;
    this.t0 = 0;
    this.T0 = 0;
    this.setpoint = 0;
    this.span = 0;
    this.t10 = null;
    this.t90 = null;
    this.peak = null;
    this.trough = null;
    this.energy0 = 0;
    this.energy = 0;
    this.lastT = 0;
    this.samples = 0;
    this.sseWindow = [];
  }

  begin({ t, T, setpoint, energy = 0 }) {
    this.reset();
    this.active = true;
    this.t0 = t;
    this.T0 = T;
    this.setpoint = setpoint;
    this.span = setpoint - T;
    this.peak = T;
    this.trough = T;
    this.energy0 = energy;
    this.energy = 0;
    this.lastT = T;
  }

  sample({ t, T, energy }) {
    if (!this.active) return;
    this.samples += 1;
    this.lastT = T;
    this.peak = Math.max(this.peak, T);
    this.trough = Math.min(this.trough, T);
    this.energy = Math.max(0, energy - this.energy0);

    const span = this.span;
    if (Math.abs(span) > 1e-6) {
      const progress = (T - this.T0) / span;
      if (this.t10 == null && progress >= 0.1) this.t10 = t;
      if (this.t90 == null && progress >= 0.9) this.t90 = t;
    }

    this.sseWindow.push(T);
    if (this.sseWindow.length > 80) this.sseWindow.shift();
  }

  snapshot() {
    if (!this.active) {
      return {
        riseTime: null,
        overshoot: 0,
        steadyStateError: null,
        energyUsed: 0,
        settled: false,
      };
    }

    let riseTime = null;
    if (this.t10 != null && this.t90 != null) {
      riseTime = Math.max(0, this.t90 - this.t10);
    }

    let overshoot = 0;
    if (Math.abs(this.span) > 1e-6) {
      if (this.span > 0) {
        overshoot = Math.max(0, ((this.peak - this.setpoint) / this.span) * 100);
      } else {
        overshoot = Math.max(0, ((this.setpoint - this.trough) / -this.span) * 100);
      }
    }

    const windowAvg =
      this.sseWindow.reduce((sum, value) => sum + value, 0) / Math.max(1, this.sseWindow.length);
    const steadyStateError = this.setpoint - windowAvg;
    const settled =
      this.sseWindow.length >= 40 &&
      Math.max(...this.sseWindow) - Math.min(...this.sseWindow) < 0.35;

    return {
      riseTime,
      overshoot,
      steadyStateError,
      energyUsed: this.energy,
      settled,
      peak: this.peak,
      lastT: this.lastT,
    };
  }
}

export class ThermalSimulation {
  constructor(config = DEFAULT_CONFIG) {
    this.config = sanitizeConfig(config);
    this.plant = new ThermalPlant(this.config);
    this.bangbang = new BangBangController(this.config);
    this.pid = new PIDController(this.config);
    this.metrics = new MetricsTracker();
    this.history = [];
    this.maxHistory = 12000;
    this.forcedDuty = null;
    this.windowUntil = 0;
    this.loadPower = 0;
    this.reset({ keepHistory: false });
  }

  applyConfig(partial, { restartMetrics = false } = {}) {
    this.config = sanitizeConfig({ ...this.config, ...partial });
    this.plant.setParams(this.config);
    this.bangbang.configure(this.config);
    this.pid.configure(this.config);
    if (restartMetrics) {
      this.metrics.begin({
        t: this.plant.t,
        T: this.plant.T,
        setpoint: this.config.setpoint,
        energy: this.plant.energy,
      });
    }
    return this.config;
  }

  reset({ keepHistory = false } = {}) {
    this.plant.reset(this.config.T_ambient);
    this.bangbang.reset();
    this.pid.reset();
    this.forcedDuty = null;
    this.windowUntil = 0;
    this.loadPower = 0;
    this.plant.setDisturbance(0);
    if (!keepHistory) this.history = [];
    this.metrics.begin({
      t: 0,
      T: this.plant.T,
      setpoint: this.config.setpoint,
      energy: 0,
    });
    const control = this.controlStep();
    this.plant.duty = control.duty;
    this.record(control);
  }

  setForcedDuty(duty) {
    this.forcedDuty = duty == null ? null : clamp(duty, 0, 1);
  }

  injectWindowDraft(duration = 8, extraLoss = 55) {
    this.windowUntil = this.plant.t + duration;
    this.windowLoss = extraLoss;
  }

  injectLoad(power = 38) {
    this.loadPower = Math.max(0, power);
  }

  clearLoad() {
    this.loadPower = 0;
  }

  currentDisturbance() {
    const windowLoss = this.plant.t < this.windowUntil ? this.windowLoss || 0 : 0;
    return this.loadPower + windowLoss;
  }

  controlStep() {
    if (this.forcedDuty != null) {
      return { duty: this.forcedDuty, p: this.forcedDuty, i: 0, d: 0, error: this.config.setpoint - this.plant.T_sens };
    }
    if (this.config.controller === "bangbang") {
      return this.bangbang.update(this.plant.T_sens);
    }
    return this.pid.update(this.plant.T_sens, this.config.dt);
  }

  step() {
    this.plant.setDisturbance(this.currentDisturbance());
    const control = this.controlStep();
    this.plant.step(control.duty, this.config.dt);
    this.metrics.sample({
      t: this.plant.t,
      T: this.plant.T,
      energy: this.plant.energy,
    });
    this.record(control);
    return this.latest();
  }

  run(seconds) {
    const steps = Math.max(0, Math.round(seconds / this.config.dt));
    let last = this.latest();
    for (let i = 0; i < steps; i += 1) last = this.step();
    return last;
  }

  record(control = this.pid.last) {
    const snap = this.plant.snapshot();
    const sample = {
      t: snap.t,
      setpoint: this.config.setpoint,
      T: snap.T,
      T_sens: snap.T_sens,
      duty: snap.duty,
      p: control.p ?? 0,
      i: control.i ?? 0,
      d: control.d ?? 0,
      energy: snap.energy,
      disturbance: snap.disturbance,
      heatLoss: snap.heatLoss,
    };
    this.history.push(sample);
    if (this.history.length > this.maxHistory) this.history.shift();
    this._latestControl = control;
  }

  latest() {
    const snap = this.plant.snapshot();
    const control = this._latestControl || { duty: snap.duty, p: 0, i: 0, d: 0, error: 0 };
    return {
      ...snap,
      setpoint: this.config.setpoint,
      p: control.p ?? 0,
      i: control.i ?? 0,
      d: control.d ?? 0,
      error: control.error ?? this.config.setpoint - snap.T_sens,
      metrics: this.metrics.snapshot(),
      windowOpen: this.plant.t < this.windowUntil,
      loadOn: this.loadPower > 0,
      band: this.bangbang.band,
    };
  }

  telemetryCsv() {
    const header = "t,setpoint,T,T_sens,duty,P,I,D,energy,disturbance,heatLoss";
    const rows = this.history.map((s) =>
      [
        s.t.toFixed(4),
        s.setpoint.toFixed(4),
        s.T.toFixed(4),
        s.T_sens.toFixed(4),
        s.duty.toFixed(4),
        s.p.toFixed(5),
        s.i.toFixed(5),
        s.d.toFixed(5),
        s.energy.toFixed(4),
        s.disturbance.toFixed(4),
        s.heatLoss.toFixed(4),
      ].join(","),
    );
    return [header, ...rows].join("\n");
  }
}

export function createSimulation(config) {
  return new ThermalSimulation(config);
}
