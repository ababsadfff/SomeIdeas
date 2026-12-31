import { DEFAULT_CONFIG, parseConfig, sanitizeConfig, serializeConfig } from "./physics.js";

export const STORAGE_KEY = "thermal-circuit.lab.v1";
export const USER_PRESET_KEY = "thermal-circuit.user-presets.v1";

export const CURATED_PRESETS = [
  {
    id: "bangbang-sawtooth",
    label: "滞回锯齿震荡",
    blurb: "开关温控在滞回带内来回翻转，腔温呈锯齿波。",
    config: sanitizeConfig({
      ...DEFAULT_CONFIG,
      name: "滞回锯齿震荡",
      controller: "bangbang",
      setpoint: 52,
      hysteresis: 3.6,
      C_th: 42,
      R_th: 0.68,
      T_ambient: 21,
      tau_sensor: 0.85,
      P_heater: 150,
      speed: 3,
    }),
  },
  {
    id: "overdamped-slow",
    label: "过阻尼慢热",
    blurb: "大热容配合偏保守的 PID，升温缓慢且几乎无超调。",
    config: sanitizeConfig({
      ...DEFAULT_CONFIG,
      name: "过阻尼慢热",
      controller: "pid",
      setpoint: 58,
      kp: 0.05,
      ki: 0.002,
      kd: 0.22,
      C_th: 200,
      R_th: 0.96,
      T_ambient: 20,
      tau_sensor: 0.8,
      P_heater: 88,
      integralBand: 9,
      speed: 5,
    }),
  },
  {
    id: "underdamped-overshoot",
    label: "欠阻尼大幅超调",
    blurb: "比例过大、微分不足，阶跃后出现明显超调与回摆。",
    config: sanitizeConfig({
      ...DEFAULT_CONFIG,
      name: "欠阻尼大幅超调",
      controller: "pid",
      setpoint: 62,
      kp: 0.15,
      ki: 0.048,
      kd: 0.0,
      C_th: 28,
      R_th: 0.5,
      T_ambient: 22,
      tau_sensor: 3.6,
      P_heater: 195,
      integralBand: 18,
      speed: 3,
    }),
  },
  {
    id: "critical-precise",
    label: "临界阻尼精准控温",
    blurb: "整定后的 PID 快速贴近目标，稳态误差接近零。",
    config: sanitizeConfig({
      ...DEFAULT_CONFIG,
      name: "临界阻尼精准控温",
      controller: "pid",
      setpoint: 55,
      kp: 0.068,
      ki: 0.012,
      kd: 0.2,
      C_th: 70,
      R_th: 0.68,
      T_ambient: 22,
      tau_sensor: 0.7,
      P_heater: 145,
      integralBand: 5,
      speed: 3,
    }),
  },
];

export function findCuratedPreset(id) {
  return CURATED_PRESETS.find((item) => item.id === id) || null;
}

export function loadLabState(storage = globalThis.localStorage) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return parseConfig(raw);
  } catch {
    return null;
  }
}

export function saveLabState(config, storage = globalThis.localStorage) {
  if (!storage) return false;
  storage.setItem(STORAGE_KEY, serializeConfig(config));
  return true;
}

export function loadUserPresets(storage = globalThis.localStorage) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(USER_PRESET_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item, index) => {
        try {
          const config = parseConfig(item.config ?? item);
          return {
            id: typeof item.id === "string" ? item.id : `user-${index}`,
            label: typeof item.label === "string" ? item.label.slice(0, 32) : config.name,
            config,
          };
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function saveUserPresets(presets, storage = globalThis.localStorage) {
  if (!storage) return false;
  const payload = presets.map((item) => ({
    id: item.id,
    label: item.label,
    config: sanitizeConfig(item.config),
  }));
  storage.setItem(USER_PRESET_KEY, JSON.stringify(payload));
  return true;
}

export function exportPresetJson(config) {
  return serializeConfig(config);
}

export function importPresetJson(text) {
  return parseConfig(text);
}
