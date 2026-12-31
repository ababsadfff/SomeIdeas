import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildCharVocab } from "../js/tokenizer.js";
import {
  createModel,
  createAdam,
  trainStep,
  makeWindows,
  encodeCorpus,
  evaluateLoss,
  inspectForward,
} from "../js/model.js";
import { assertCausalWeights } from "../js/attention.js";
import { CORPORA } from "../js/corpora.js";

describe("tiny language model training", () => {
  it("decreases real cross-entropy loss over gradient steps", () => {
    const text = CORPORA.zh.text;
    const vocab = buildCharVocab([text]);
    const model = createModel(vocab.size, { dModel: 16, nHeads: 2, dFF: 32, maxSeq: 16 }, 21);
    const ids = encodeCorpus(text, vocab, true);
    const windows = makeWindows(ids, 12).slice(0, 24);
    const opt = createAdam(model.params, 0.04);
    const start = evaluateLoss(model, windows);
    for (let step = 0; step < 40; step += 1) {
      const batch = [];
      for (let i = 0; i < 6; i += 1) batch.push(windows[(step * 6 + i) % windows.length]);
      trainStep(model, batch, opt);
    }
    const end = evaluateLoss(model, windows);
    assert.ok(Number.isFinite(start) && Number.isFinite(end));
    assert.ok(end < start * 0.85, `expected loss to fall, start=${start} end=${end}`);
  });

  it("keeps model attention causal during a forward pass", () => {
    const text = "the cat sat";
    const vocab = buildCharVocab([text]);
    const model = createModel(vocab.size, { maxSeq: 16 }, 5);
    const ids = encodeCorpus(text, vocab, false).slice(0, 8);
    const out = inspectForward(model, ids);
    assertCausalWeights(out.attention, ids.length);
    assert.equal(out.probs.length, ids.length);
    const sum = out.probs[0].reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9);
  });
});
