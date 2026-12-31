import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applySamplingFilters,
  sampleNextToken,
  topKFilter,
  topPFilter,
  distributionFromLogits,
} from "../js/sample.js";
import { createRng } from "../js/rng.js";

describe("temperature / top-k / top-p sampling", () => {
  const logits = [2.2, 1.1, 0.4, -0.3, -1.5, 0.8];

  it("returns a normalized distribution after temperature scaling", () => {
    const cold = distributionFromLogits(logits, 0.2);
    const hot = distributionFromLogits(logits, 2);
    const sum = cold.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-12);
    assert.ok(cold[0] > hot[0]);
  });

  it("keeps only k candidates under top-k", () => {
    const probs = distributionFromLogits(logits, 1);
    const filtered = topKFilter(probs, 2);
    const kept = [...filtered].filter((p) => p > 0);
    assert.equal(kept.length, 2);
    assert.ok(Math.abs(filtered.reduce((a, b) => a + b, 0) - 1) < 1e-12);
  });

  it("builds a nucleus that covers top-p mass", () => {
    const probs = distributionFromLogits(logits, 1);
    const filtered = topPFilter(probs, 0.7);
    const kept = [...filtered].filter((p) => p > 0).length;
    assert.ok(kept >= 1 && kept < probs.length);
    assert.ok(Math.abs(filtered.reduce((a, b) => a + b, 0) - 1) < 1e-12);
  });

  it("samples only ids that survive the filters", () => {
    const rng = createRng(99);
    const options = { temperature: 0.8, topK: 3, topP: 0.9 };
    const allowed = new Set();
    const dist = applySamplingFilters(logits, options);
    dist.filtered.forEach((p, id) => {
      if (p > 0) allowed.add(id);
    });
    for (let i = 0; i < 40; i += 1) {
      const sample = sampleNextToken(logits, options, rng);
      assert.ok(allowed.has(sample.id));
      assert.ok(sample.id >= 0 && sample.id < logits.length);
    }
  });

  it("becomes greedy when temperature is tiny and top-k is 1", () => {
    const rng = createRng(1);
    const sample = sampleNextToken(logits, { temperature: 0.05, topK: 1, topP: 1 }, rng);
    assert.equal(sample.id, 0);
  });
});
