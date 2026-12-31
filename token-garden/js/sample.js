/** 温度、Top-K 与 Top-P（核采样）。 */

import { softmax, argmax, entropy } from "./math.js";

export function applyTemperature(logits, temperature) {
  const t = Number(temperature);
  const temp = Number.isFinite(t) ? Math.max(t, 1e-6) : 1;
  const out = new Float64Array(logits.length);
  for (let i = 0; i < logits.length; i += 1) out[i] = logits[i] / temp;
  return out;
}

export function distributionFromLogits(logits, temperature = 1) {
  return softmax(applyTemperature(logits, temperature));
}

export function topKFilter(probs, k) {
  const n = probs.length;
  const kk = Math.max(1, Math.min(n, Math.floor(k) || n));
  const indexed = Array.from(probs, (p, id) => ({ id, p }));
  indexed.sort((a, b) => b.p - a.p || a.id - b.id);
  const keep = new Set(indexed.slice(0, kk).map((x) => x.id));
  return renormalize(probs, keep);
}

export function topPFilter(probs, p) {
  const threshold = Math.min(1, Math.max(1e-6, Number(p) || 1));
  const indexed = Array.from(probs, (prob, id) => ({ id, p: prob }));
  indexed.sort((a, b) => b.p - a.p || a.id - b.id);
  const keep = new Set();
  let cum = 0;
  for (const item of indexed) {
    keep.add(item.id);
    cum += item.p;
    if (cum >= threshold) break;
  }
  if (keep.size === 0) keep.add(indexed[0].id);
  return renormalize(probs, keep);
}

export function applySamplingFilters(logits, options = {}) {
  const temperature = options.temperature ?? 1;
  const topK = options.topK ?? logits.length;
  const topP = options.topP ?? 1;
  const tempered = distributionFromLogits(logits, temperature);
  const afterK = topKFilter(tempered, topK);
  const afterP = topPFilter(afterK, topP);
  return {
    tempered,
    filtered: afterP,
    entropy: entropy(afterP),
    greedyId: argmax(afterP),
  };
}

export function sampleFromProbs(probs, rng) {
  let r = rng.next();
  let acc = 0;
  for (let i = 0; i < probs.length; i += 1) {
    acc += probs[i];
    if (r <= acc) return i;
  }
  return probs.length - 1;
}

export function sampleNextToken(logits, options, rng) {
  const dist = applySamplingFilters(logits, options);
  const id = sampleFromProbs(dist.filtered, rng);
  return { id, ...dist };
}

export function rankedCandidates(probs, idToToken, limit = 12) {
  return Array.from(probs, (p, id) => ({
    id,
    p,
    token: idToToken[id] ?? "?",
  }))
    .filter((item) => item.p > 0)
    .sort((a, b) => b.p - a.p || a.id - b.id)
    .slice(0, limit);
}

function renormalize(probs, keep) {
  const out = new Float64Array(probs.length);
  let sum = 0;
  for (let i = 0; i < probs.length; i += 1) {
    if (keep.has(i)) {
      out[i] = probs[i];
      sum += probs[i];
    }
  }
  if (sum <= 0) {
    const best = argmax(probs);
    out[best] = 1;
    return out;
  }
  const inv = 1 / sum;
  for (let i = 0; i < out.length; i += 1) out[i] *= inv;
  return out;
}
