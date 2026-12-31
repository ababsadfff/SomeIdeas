import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createDefaultDocument, parseDocument, serializeDocument } from "../js/serialize.js";
import { presetShape } from "../js/shapes.js";

function sampleDoc() {
  const doc = createDefaultDocument();
  const shape = presetShape("polygon", { x: 0, y: 0, width: 400, height: 400 }, 20);
  doc.shape = { kind: "polygon", outer: shape.outer, holes: shape.holes };
  doc.seed = 13579;
  doc.paletteId = "night";
  doc.density = 0.58;
  doc.minSize = 12;
  doc.maxSize = 34;
  return doc;
}

describe("validated JSON serialization", () => {
  it("round-trips a valid document", () => {
    const doc = sampleDoc();
    const text = serializeDocument(doc);
    const parsed = parseDocument(text);
    assert.equal(parsed.ok, true);
    assert.equal(serializeDocument(parsed.data), text);
    assert.equal(parsed.data.seed, 13579);
    assert.equal(parsed.data.shape.holes.length, 2);
  });

  it("rejects malformed JSON and invalid fields", () => {
    assert.equal(parseDocument("{").ok, false);
    assert.equal(parseDocument("[]").ok, false);
    const badSeed = sampleDoc();
    badSeed.seed = "";
    assert.equal(parseDocument(JSON.stringify(badSeed)).ok, false);

    const badDensity = sampleDoc();
    badDensity.density = 4;
    assert.equal(parseDocument(JSON.stringify(badDensity)).ok, false);

    const badColor = sampleDoc();
    badColor.customColors.petal = "pink";
    assert.equal(parseDocument(JSON.stringify(badColor)).ok, false);

    const badShape = sampleDoc();
    badShape.shape.outer = [{ x: 0, y: 0 }];
    assert.equal(parseDocument(JSON.stringify(badShape)).ok, false);
  });
});
