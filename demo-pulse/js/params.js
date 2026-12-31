/** 效果与混音参数的默认值、枚举与钳制。 */

export const EFFECTS = [
  { id: "starfield", name: "星空跃迁" },
  { id: "plasma", name: "等离子波" },
  { id: "tunnel", name: "霓虹隧道" },
  { id: "horizon", name: "频谱山脉" },
  { id: "kaleidoscope", name: "几何万花筒" },
];

export const PALETTES = [
  { id: "cyber", name: "赛博霓虹" },
  { id: "amber", name: "琥珀终端" },
  { id: "aurora", name: "极光冰蓝" },
  { id: "sunset", name: "落日蒸汽" },
];

export const TRACKS = [
  { id: "synthwave", name: "霓虹合成波", subtitle: "Synthwave", bpm: 112 },
  { id: "chiptune", name: "8位芯片曲", subtitle: "Chiptune", bpm: 140 },
  { id: "deep", name: "深海电子", subtitle: "Deep Pulse", bpm: 92 },
  { id: "acid", name: "酸性节拍", subtitle: "Acid Break", bpm: 128 },
];

export const PARAM_LIMITS = {
  speed: { min: 0.15, max: 2.8, fallback: 1 },
  bassReact: { min: 0, max: 2.4, fallback: 1.15 },
  density: { min: 0.15, max: 1, fallback: 0.62 },
  symmetry: { min: 3, max: 16, fallback: 8 },
  glow: { min: 0, max: 1, fallback: 0.72 },
  volume: { min: 0, max: 1, fallback: 0.78 },
  bpm: { min: 60, max: 180, fallback: 112 },
};

export const DEFAULT_STATE = {
  effect: "horizon",
  palette: "cyber",
  track: "synthwave",
  speed: PARAM_LIMITS.speed.fallback,
  bassReact: PARAM_LIMITS.bassReact.fallback,
  density: PARAM_LIMITS.density.fallback,
  symmetry: PARAM_LIMITS.symmetry.fallback,
  glow: PARAM_LIMITS.glow.fallback,
  volume: PARAM_LIMITS.volume.fallback,
  bpm: PARAM_LIMITS.bpm.fallback,
  muted: false,
  demoMode: true,
  playing: false,
};

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

export function isEffectId(id) {
  return EFFECTS.some((item) => item.id === id);
}

export function isPaletteId(id) {
  return PALETTES.some((item) => item.id === id);
}

export function isTrackId(id) {
  return TRACKS.some((item) => item.id === id);
}

export function trackById(id) {
  return TRACKS.find((item) => item.id === id) || TRACKS[0];
}

export function clampParam(name, value) {
  const spec = PARAM_LIMITS[name];
  if (!spec) return value;
  const clamped = clampNumber(value, spec.min, spec.max, spec.fallback);
  if (name === "symmetry" || name === "bpm") return Math.round(clamped);
  return clamped;
}

export function clampParams(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  return {
    effect: isEffectId(src.effect) ? src.effect : DEFAULT_STATE.effect,
    palette: isPaletteId(src.palette) ? src.palette : DEFAULT_STATE.palette,
    track: isTrackId(src.track) ? src.track : DEFAULT_STATE.track,
    speed: clampParam("speed", src.speed ?? DEFAULT_STATE.speed),
    bassReact: clampParam("bassReact", src.bassReact ?? DEFAULT_STATE.bassReact),
    density: clampParam("density", src.density ?? DEFAULT_STATE.density),
    symmetry: clampParam("symmetry", src.symmetry ?? DEFAULT_STATE.symmetry),
    glow: clampParam("glow", src.glow ?? DEFAULT_STATE.glow),
    volume: clampParam("volume", src.volume ?? DEFAULT_STATE.volume),
    bpm: clampParam("bpm", src.bpm ?? DEFAULT_STATE.bpm),
    muted: Boolean(src.muted),
    demoMode: src.demoMode === undefined ? DEFAULT_STATE.demoMode : Boolean(src.demoMode),
    playing: Boolean(src.playing),
  };
}

export function cloneState(state) {
  return clampParams({ ...DEFAULT_STATE, ...state });
}
