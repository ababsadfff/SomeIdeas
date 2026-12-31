export const TWIN_START_MOD30 = Object.freeze([11, 17, 29]);

export function sieve(limit) {
  const n = Math.max(0, Math.floor(limit));
  const isPrime = new Uint8Array(n + 1);
  if (n >= 2) isPrime.fill(1, 2);
  const root = Math.floor(Math.sqrt(n));
  for (let p = 2; p <= root; p += 1) {
    if (!isPrime[p]) continue;
    for (let q = p * p; q <= n; q += p) isPrime[q] = 0;
  }
  return isPrime;
}

export function primePiPrefix(isPrime) {
  const pi = new Uint32Array(isPrime.length);
  let count = 0;
  for (let i = 0; i < isPrime.length; i += 1) {
    if (isPrime[i]) count += 1;
    pi[i] = count;
  }
  return pi;
}

export function listPrimes(isPrime) {
  const primes = [];
  for (let i = 2; i < isPrime.length; i += 1) {
    if (isPrime[i]) primes.push(i);
  }
  return primes;
}

export function twinPairs(isPrime, { maxSecond = isPrime.length - 1 } = {}) {
  const pairs = [];
  const last = Math.min(maxSecond, isPrime.length - 1);
  for (let p = 3; p + 2 <= last; p += 2) {
    if (isPrime[p] && isPrime[p + 2]) pairs.push([p, p + 2]);
  }
  return pairs;
}

export function twinPartnerMap(pairs) {
  const map = new Map();
  for (const [a, b] of pairs) {
    map.set(a, b);
    map.set(b, a);
  }
  return map;
}

export function isCoprimeToPrimorial30(n) {
  const v = Math.abs(Math.trunc(n));
  return v % 2 !== 0 && v % 3 !== 0 && v % 5 !== 0;
}

export function allowedTwinStartResidues(modulus) {
  const mod = Math.floor(modulus);
  const residues = [];
  for (let r = 0; r < mod; r += 1) {
    const a = r;
    const b = (r + 2) % mod;
    if (isCoprimeToPrimorial30(a) && isCoprimeToPrimorial30(b === 0 ? mod : b)) {
      residues.push(r);
    }
  }
  return residues;
}

export function residueClassReport(pairs, modulus) {
  const allowed = new Set(allowedTwinStartResidues(modulus));
  const histogram = Array.from({ length: modulus }, () => 0);
  const violations = [];
  for (const [p] of pairs) {
    if (p <= 5) continue;
    const r = p % modulus;
    histogram[r] += 1;
    if (!allowed.has(r)) violations.push(p);
  }
  return {
    modulus,
    allowed: [...allowed],
    histogram,
    violations,
    ok: violations.length === 0,
  };
}

export function ulamCoord(n) {
  if (n < 1) return { x: 0, y: 0 };
  let x = 0;
  let y = 0;
  let dx = 1;
  let dy = 0;
  let steps = 1;
  let walked = 0;
  let turns = 0;
  for (let i = 1; i < n; i += 1) {
    x += dx;
    y += dy;
    walked += 1;
    if (walked === steps) {
      walked = 0;
      const ndx = -dy;
      const ndy = dx;
      dx = ndx;
      dy = ndy;
      turns += 1;
      if (turns % 2 === 0) steps += 1;
    }
  }
  return { x, y };
}

export function buildUlamPoints(limit) {
  const points = new Array(limit + 1);
  let x = 0;
  let y = 0;
  let dx = 1;
  let dy = 0;
  let steps = 1;
  let walked = 0;
  let turns = 0;
  points[1] = { n: 1, x, y };
  for (let n = 2; n <= limit; n += 1) {
    x += dx;
    y += dy;
    points[n] = { n, x, y };
    walked += 1;
    if (walked === steps) {
      walked = 0;
      const ndx = -dy;
      const ndy = dx;
      dx = ndx;
      dy = ndy;
      turns += 1;
      if (turns % 2 === 0) steps += 1;
    }
  }
  return points;
}

export function sacksCoord(n, scale = 1) {
  const r = Math.sqrt(n) * scale;
  const theta = 2 * Math.PI * Math.sqrt(n);
  return { x: r * Math.cos(theta), y: r * Math.sin(theta), r, theta };
}

export function buildSacksPoints(limit, scale = 8) {
  const points = new Array(limit + 1);
  for (let n = 1; n <= limit; n += 1) {
    const c = sacksCoord(n, scale);
    points[n] = { n, x: c.x, y: c.y };
  }
  return points;
}

export function nearestPoint(points, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (let n = 1; n < points.length; n += 1) {
    const p = points[n];
    if (!p) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function wheelSlots(modulus) {
  const slots = [];
  for (let r = 0; r < modulus; r += 1) {
    const angle = (r / modulus) * Math.PI * 2 - Math.PI / 2;
    slots.push({
      residue: r,
      angle,
      coprime: isCoprimeToPrimorial30(r === 0 ? modulus : r) || r === 1,
      twinStart: allowedTwinStartResidues(modulus).includes(r),
    });
  }
  return slots;
}
