export const TRAIT_KEYS = ['speed', 'size', 'sense', 'metabolism', 'diet', 'hue'];

export const TRAIT_BOUNDS = {
  speed: [0.35, 3.4],
  size: [3.6, 16.5],
  sense: [18, 150],
  metabolism: [0.38, 1.92],
  diet: [0, 1],
  hue: [0, 360],
};

export const TRAIT_LABELS = {
  speed: '速度',
  size: '体型',
  sense: '感知范围',
  metabolism: '代谢效率',
  diet: '食性/攻击性',
  hue: '谱系色相',
};

export const ROLE_DEFAULTS = {
  herbivore: {
    speed: 1.28,
    size: 7.2,
    sense: 62,
    metabolism: 1.05,
    diet: 0.12,
    hue: 148,
  },
  predator: {
    speed: 1.7,
    size: 9.4,
    sense: 82,
    metabolism: 1.12,
    diet: 0.9,
    hue: 8,
  },
};

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function wrapHue(value) {
  return ((value % 360) + 360) % 360;
}

export function clampTrait(key, value) {
  if (key === 'hue') return wrapHue(value);
  const [lo, hi] = TRAIT_BOUNDS[key];
  return clamp(value, lo, hi);
}

export function cloneTraits(traits) {
  return {
    speed: traits.speed,
    size: traits.size,
    sense: traits.sense,
    metabolism: traits.metabolism,
    diet: traits.diet,
    hue: traits.hue,
  };
}

export function normalizeTraits(partial = {}, role = 'herbivore') {
  const base = ROLE_DEFAULTS[role] || ROLE_DEFAULTS.herbivore;
  const traits = {};
  for (const key of TRAIT_KEYS) {
    const raw = partial[key] == null ? base[key] : Number(partial[key]);
    traits[key] = clampTrait(key, Number.isFinite(raw) ? raw : base[key]);
  }
  return traits;
}

export function mutationSpan(key) {
  if (key === 'hue') return 48;
  const [lo, hi] = TRAIT_BOUNDS[key];
  return hi - lo;
}

/**
 * Mutate a single trait. Delta is bounded by mutationRate * span * 0.32.
 */
export function mutateTrait(rng, key, value, mutationRate) {
  const rate = clamp(Number(mutationRate) || 0, 0, 1);
  const span = mutationSpan(key);
  const maxDelta = rate * span * 0.32;
  const delta = (rng() * 2 - 1) * maxDelta;
  return clampTrait(key, value + delta);
}

export function inheritTraits(rng, parentTraits, mutationRate) {
  const child = {};
  for (const key of TRAIT_KEYS) {
    child[key] = mutateTrait(rng, key, parentTraits[key], mutationRate);
  }
  return child;
}

export function traitDistance(a, b, key) {
  if (key === 'hue') {
    const d = Math.abs(wrapHue(a) - wrapHue(b));
    return Math.min(d, 360 - d);
  }
  return Math.abs(a - b);
}

export function maxMutationDelta(key, mutationRate) {
  const rate = clamp(Number(mutationRate) || 0, 0, 1);
  return rate * mutationSpan(key) * 0.32 + 1e-9;
}

export function roleFromDiet(diet, fallback = 'herbivore') {
  if (diet >= 0.62) return 'predator';
  if (diet <= 0.38) return 'herbivore';
  return fallback;
}

export function speciesName(role, diet) {
  if (role === 'predator' || diet >= 0.62) return '捕食生物';
  if (diet >= 0.38) return '杂食过渡型';
  return '食草生物';
}
