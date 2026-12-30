import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseHex } from "../src/engine/color.js";
import { createProject, addFrame, addLayer } from "../src/engine/project.js";
import { serializeProjectJson, deserializeProject, projectsEqual } from "../src/engine/serialize.js";
import { loadSample, SAMPLES } from "../src/engine/samples.js";
import { stampBrush } from "../src/engine/raster.js";

describe("JSON save/load round-trip", () => {
  it("restores pixels, layers, frames and palette", () => {
    const project = createProject({ name: "往返测试", width: 8, height: 8, fps: 10 });
    addLayer(project, "高光");
    stampBrush(project.frames[0].layers[0].pixels, 2, 3, parseHex("#c45c6a"));
    stampBrush(project.frames[0].layers[1].pixels, 4, 4, parseHex("#f2c14e"));
    addFrame(project, { duplicate: true });
    stampBrush(project.frames[1].layers[0].pixels, 1, 1, parseHex("#4aa3c7"));
    project.currentFrame = 1;
    project.currentLayer = 1;

    const json = serializeProjectJson(project);
    const loaded = deserializeProject(json);
    assert.equal(loaded.name, "往返测试");
    assert.equal(loaded.fps, 10);
    assert.equal(loaded.frames.length, 2);
    assert.equal(loaded.frames[0].layers.length, 2);
    assert.equal(projectsEqual(project, loaded), true);
    assert.deepEqual(loaded.frames[1].layers[0].pixels.getPixel(1, 1), parseHex("#4aa3c7"));
  });

  it("rejects unknown payloads", () => {
    assert.throws(() => deserializeProject({ format: "other" }), /Cel Studio/);
  });
});

describe("sample sprites", () => {
  it("builds every original sample with frames and opaque pixels", () => {
    for (const sample of SAMPLES) {
      const project = loadSample(sample.id);
      assert.ok(project.frames.length >= 4, sample.id);
      assert.equal(project.width, 32);
      const opaque = project.frames[0].layers.some((layer) => layer.pixels.countOpaque() > 8);
      assert.equal(opaque, true, sample.id);
    }
  });
});
