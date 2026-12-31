import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseImportedJson, sanitizePreset, sanitizeSettings } from "../js/io/presets.js";

describe("preset and settings validation", () => {
  it("clamps pipeline numbers and rejects unknown kinds", () => {
    const clean = sanitizeSettings({
      version: 1,
      kind: "sound-window-settings",
      fftSize: 999,
      pipeline: { notchQ: 999, notchHz: 60, hpHz: -10, spectralAlpha: 9 },
    });
    assert.equal(clean.fftSize, 2048);
    assert.equal(clean.pipeline.notchQ, 80);
    assert.equal(clean.pipeline.notchHz, 60);
    assert.equal(clean.pipeline.hpHz, 20);
    assert.equal(clean.pipeline.spectralAlpha, 4);
    assert.throws(() => sanitizeSettings({ kind: "other-app" }), /无法识别/);
  });

  it("parses preset JSON and fills a safe name", () => {
    const parsed = parseImportedJson(JSON.stringify({ kind: "sound-window-preset", pipeline: { notchEnabled: true } }));
    assert.equal(parsed.type, "preset");
    assert.equal(parsed.value.name, "未命名预设");
    assert.equal(sanitizePreset({ name: "  夜窗清理  " }).name, "夜窗清理");
  });

  it("rejects invalid JSON text", () => {
    assert.throws(() => parseImportedJson("{"), /JSON/);
  });
});
