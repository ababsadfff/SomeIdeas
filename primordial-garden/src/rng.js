/**
 * Mulberry32 seeded PRNG. Deterministic and serializable.
 */
export function createRng(seed = 1) {
  let state = (Number(seed) >>> 0) || 1;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  next.getState = () => state >>> 0;
  next.setState = (s) => {
    state = (Number(s) >>> 0) || 1;
  };
  next.seed = () => seed;
  next.int = (max) => Math.floor(next() * max);
  next.range = (min, max) => min + next() * (max - min);
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  next.chance = (p) => next() < p;
  return next;
}

export function hashSeed(text) {
  const str = String(text);
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0 || 1;
}
