/** Deterministic 32-bit hash and mulberry32 PRNG. */

export function hashSeed(input) {
  const str = String(input ?? '');
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed) {
  let t = typeof seed === 'number' && Number.isFinite(seed) ? seed >>> 0 : hashSeed(seed);
  if (t === 0) t = 0x9e3779b9;

  const rng = () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };

  rng.int = (n) => Math.floor(rng() * n);
  rng.range = (a, b) => a + rng() * (b - a);
  rng.pick = (arr) => arr[rng.int(arr.length)];
  rng.chance = (p) => rng() < p;
  return rng;
}

export function hashGrid(values) {
  let h = 2166136261;
  for (let i = 0; i < values.length; i++) {
    const q = Math.round(Number(values[i]) * 100000);
    h ^= q + 0x9e3779b9 + (h << 6) + (h >> 2);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
