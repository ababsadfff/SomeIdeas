import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  splitChars,
  trainBpe,
  tokenizeCharacters,
  tokenizeBpe,
  buildCharVocab,
  applyMerges,
  decodeIds,
} from "../js/tokenizer.js";

describe("tokenization and BPE merges", () => {
  it("splits Chinese text into characters with stable ids", () => {
    const text = "花园开花";
    const vocab = buildCharVocab([text]);
    const tokens = tokenizeCharacters(text, vocab);
    assert.deepEqual(
      tokens.map((t) => t.token),
      ["花", "园", "开", "花"],
    );
    assert.equal(tokens[0].id, tokens[3].id);
    assert.notEqual(tokens[0].id, tokens[1].id);
    assert.equal(decodeIds(tokens.map((t) => t.id), vocab), text);
  });

  it("splits English text into characters including spaces", () => {
    const text = "token garden";
    const vocab = buildCharVocab([text]);
    const tokens = tokenizeCharacters(text, vocab);
    assert.equal(tokens.length, splitChars(text).length);
    assert.equal(tokens[5].token, " ");
    assert.equal(decodeIds(tokens.map((t) => t.id), vocab), text);
  });

  it("learns BPE merges on repeated Chinese pairs", () => {
    const text = "花园花园花园";
    const result = trainBpe(text, 4);
    assert.ok(result.merges.length >= 1);
    assert.equal(result.merges[0].left, "花");
    assert.equal(result.merges[0].right, "园");
    assert.equal(result.merges[0].merged, "花园");
    assert.ok(result.tokens.length < splitChars(text).length);
    assert.ok(result.steps.length >= 2);
    assert.equal(result.steps[0].tokens.length, 6);
  });

  it("learns BPE merges on repeated English pairs", () => {
    const text = "abababab";
    const result = trainBpe(text, 3);
    assert.ok(result.merges.length >= 1);
    assert.equal(result.merges[0].merged, "ab");
    const encoded = tokenizeBpe(text, result.merges, result.vocab);
    assert.ok(encoded.every((item) => Number.isInteger(item.id)));
    assert.equal(encoded.map((item) => item.token).join(""), text);
  });

  it("applies learned merges to mixed Chinese and English", () => {
    const text = "花园 garden 花园 garden";
    const result = trainBpe(text, 6);
    const merged = applyMerges(splitChars(text), result.merges);
    assert.ok(merged.length <= splitChars(text).length);
    assert.equal(merged.join(""), text);
  });
});
