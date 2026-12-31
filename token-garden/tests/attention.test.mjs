import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { causalMask, scaledDotAttention, assertCausalWeights, attentionFromHidden } from "../js/attention.js";
import { sinusoidalTable, embedSequence } from "../js/embeddings.js";
import { createRng } from "../js/rng.js";
import { fillNormal, zeros } from "../js/math.js";

describe("causal attention and positional encodings", () => {
  it("marks the strict upper triangle as masked", () => {
    const mask = causalMask(4);
    for (let i = 0; i < 4; i += 1) {
      for (let j = 0; j < 4; j += 1) {
        assert.equal(mask[i][j], j > i);
      }
    }
  });

  it("zeros future attention weights and keeps rows normalized", () => {
    const T = 5;
    const Dh = 4;
    const rng = createRng(11);
    const q = fillNormal(zeros(T * Dh), rng, 0.4);
    const k = fillNormal(zeros(T * Dh), rng, 0.4);
    const v = fillNormal(zeros(T * Dh), rng, 0.4);
    const { weights } = scaledDotAttention(q, k, v, T, Dh, true);
    assertCausalWeights(weights, T);
    for (let i = 0; i < T; i += 1) {
      for (let j = i + 1; j < T; j += 1) assert.equal(weights[i][j], 0);
    }
  });

  it("runs multi-head causal attention on hidden states", () => {
    const T = 6;
    const D = 8;
    const H = 2;
    const rng = createRng(3);
    const hidden = fillNormal(zeros(T * D), rng, 0.3);
    const Wq = fillNormal(zeros(D * D), rng, 0.2);
    const Wk = fillNormal(zeros(D * D), rng, 0.2);
    const Wv = fillNormal(zeros(D * D), rng, 0.2);
    const out = attentionFromHidden(hidden, T, D, H, Wq, Wk, Wv);
    assert.equal(out.headWeights.length, 2);
    assertCausalWeights(out.meanWeights, T);
  });

  it("builds deterministic sinusoidal encodings that change with position", () => {
    const table = sinusoidalTable(8, 6);
    assert.equal(table.length, 48);
    assert.equal(table[0], 0);
    assert.ok(Math.abs(table[1] - 1) < 1e-12);
    let diff = 0;
    for (let i = 0; i < 6; i += 1) diff += Math.abs(table[i] - table[6 + i]);
    assert.ok(diff > 0.1);
  });

  it("adds token embeddings to positional encodings", () => {
    const vocabSize = 5;
    const dModel = 4;
    const emb = new Float64Array(vocabSize * dModel).fill(0.5);
    const pe = sinusoidalTable(4, dModel);
    const packed = embedSequence([1, 2], emb, pe, vocabSize, dModel);
    assert.equal(packed.combined[0], packed.tokens[0] + packed.positions[0]);
    assert.notEqual(packed.positions[0], packed.positions[dModel]);
  });
});
