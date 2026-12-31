import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildCharVocab, trainBpe } from "../js/tokenizer.js";
import { createModel } from "../js/model.js";
import { exportGarden, importGarden, SAVE_FORMAT } from "../js/serialize.js";

describe("validated JSON serialization", () => {
  it("round-trips a garden snapshot", () => {
    const text = "花园 garden";
    const bpe = trainBpe(text, 3);
    const vocab = buildCharVocab([text]);
    const model = createModel(vocab.size, {}, 4);
    const json = exportGarden({
      settings: { temperature: 0.7, topK: 5, topP: 0.85, activeTab: "train" },
      tokenizer: { mode: "bpe", merges: bpe.merges, vocab },
      model,
      training: { corpusId: "mix", customText: text, losses: [2.4, 1.8, 1.2], steps: 3 },
      lessons: { completed: ["lesson-1"], quiz: { "lesson-1-q1": true }, current: "lesson-2" },
      generation: { prompt: "花园", output: "花园开" },
    });
    const loaded = importGarden(json);
    assert.equal(loaded.format, SAVE_FORMAT);
    assert.equal(loaded.settings.topK, 5);
    assert.equal(loaded.tokenizer.vocab.size, vocab.size);
    assert.equal(loaded.model.params.tokEmb.length, model.params.tokEmb.length);
    assert.equal(loaded.training.steps, 3);
    assert.deepEqual(loaded.lessons.completed, ["lesson-1"]);
    assert.equal(loaded.generation.prompt, "花园");
  });

  it("rejects malformed or hostile payloads", () => {
    assert.throws(() => importGarden("{"), /JSON/);
    assert.throws(() => importGarden(JSON.stringify({ format: "nope" })), /格式/);
    const vocab = buildCharVocab(["abc"]);
    const model = createModel(vocab.size, {}, 1);
    const good = JSON.parse(
      exportGarden({
        settings: {},
        tokenizer: { mode: "char", merges: [], vocab },
        model,
        training: { corpusId: "en", customText: "", losses: [], steps: 0 },
        lessons: {},
        generation: {},
      }),
    );
    good.model.params.tokEmb[0] = "NaN";
    assert.throws(() => importGarden(JSON.stringify(good)), /非有限|形状/);
    good.model.params.tokEmb = [1, 2, 3];
    assert.throws(() => importGarden(JSON.stringify(good)), /形状/);
  });
});
