import { listPrimes, primePiPrefix, sieve } from "./primes.js";

export function approxPi(x) {
  if (x < 2) return 0;
  return x / Math.log(x);
}

export function buildPrimeAtlas(limit) {
  const n = Math.max(2, Math.floor(limit));
  const isPrime = sieve(n);
  const pi = primePiPrefix(isPrime);
  const primes = listPrimes(isPrime);
  const gaps = [];
  let maxGap = { after: 2, before: 2, gap: 0, index: 0 };
  for (let i = 1; i < primes.length; i += 1) {
    const gap = primes[i] - primes[i - 1];
    const rec = { after: primes[i - 1], before: primes[i], gap, index: i };
    gaps.push(rec);
    if (gap > maxGap.gap) maxGap = rec;
  }
  return {
    limit: n,
    isPrime,
    pi,
    primes,
    gaps,
    maxGap,
    piN: pi[n],
    approx: approxPi(n),
    ratio: pi[n] / approxPi(n),
  };
}

export function gapHistogram(gaps) {
  const counts = new Map();
  for (const item of gaps) {
    counts.set(item.gap, (counts.get(item.gap) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([gap, count]) => ({ gap, count }));
}

export function samplePrimeCount(pi, samples = 640) {
  const n = pi.length - 1;
  const count = Math.max(2, Math.min(samples, n));
  const series = [];
  for (let i = 0; i < count; i += 1) {
    const x = Math.max(2, Math.round(2 + ((n - 2) * i) / (count - 1)));
    series.push({
      x,
      pi: pi[x],
      approx: approxPi(x),
    });
  }
  return series;
}

export function recordGaps(gaps) {
  const records = [];
  let best = 0;
  for (const item of gaps) {
    if (item.gap > best) {
      best = item.gap;
      records.push(item);
    }
  }
  return records;
}
