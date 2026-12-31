import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  PRESETS,
  countOccupied,
  createVolume,
  describeStrip,
  getVoxel,
  listPresets,
  loadPreset,
  parseProject,
  roundTripProject,
  serializeProject,
  setVoxel,
  spriteStackCellOrigin,
  spriteStackStripSize,
  validateProject,
} from "../src/core/index.js";

describe("sprite-stack strip layout dimensions", () => {
  it("lays 16 slices of 16x16 into a 256x16 horizontal strip", () => {
    const size = spriteStackStripSize(16, 16, 16);
    assert.equal(size.width, 256);
    assert.equal(size.height, 16);
    assert.equal(size.columns, 16);
    assert.equal(size.rows, 1);
  });

  it("supports 24x24x20 and optional padding", () => {
    const size = spriteStackStripSize(24, 24, 20, { padding: 1 });
    assert.equal(size.width, 26 * 20);
    assert.equal(size.height, 26);
    const origin = spriteStackCellOrigin(3, 24, 24, { padding: 1 });
    assert.equal(origin.x, 3 * 26 + 1);
    assert.equal(origin.y, 1);
  });

  it("describes every layer cell inside the strip", () => {
    const volume = createVolume(8, 8, 5);
    const layout = describeStrip(volume);
    assert.equal(layout.cells.length, 5);
    assert.equal(layout.width, 40);
    assert.equal(layout.height, 8);
    assert.equal(layout.cells[4].x, 32);
  });

  it("can stack slices vertically", () => {
    const size = spriteStackStripSize(16, 16, 16, { layout: "vertical" });
    assert.equal(size.width, 16);
    assert.equal(size.height, 256);
  });
});

describe("preset validity", () => {
  it("lists the four curated stacked models", () => {
    const names = listPresets().map((p) => p.name);
    assert.deepEqual(names, ["像素小树屋", "复古太空飞船", "招财猫摆件", "勇者宝箱"]);
    assert.equal(PRESETS.length, 4);
  });

  it("builds valid occupied volumes with in-range palette indices", () => {
    for (const preset of listPresets()) {
      const loaded = loadPreset(preset.id);
      assert.ok(loaded, preset.id);
      assert.equal(loaded.volume.data.length, loaded.volume.width * loaded.volume.depth * loaded.volume.height);
      assert.ok(countOccupied(loaded.volume) > 20, `${preset.id} should contain voxels`);
      const maxIndex = loaded.palette.length - 1;
      for (const value of loaded.volume.data) {
        assert.ok(value >= 0 && value <= maxIndex, `${preset.id} palette overflow ${value}`);
      }
      assert.ok(loaded.palette[0] === "#000000" || loaded.palette.length > 1);
    }
  });
});

describe("JSON round-trip", () => {
  it("serializes and parses a painted volume without loss", () => {
    const volume = createVolume(8, 8, 3);
    setVoxel(volume, 2, 3, 1, 5);
    const project = {
      name: "测试堆叠",
      volume,
      palette: ["#000000", "#ffffff", "#ff0000", "#00ff00", "#0000ff", "#c48a4a"],
      paletteId: "workshop",
      layer: 1,
    };
    const result = roundTripProject(project);
    assert.equal(result.ok, true);
    assert.equal(result.project.name, "测试堆叠");
    assert.equal(result.project.layer, 1);
    assert.equal(getVoxel(result.project.volume, 2, 3, 1), 5);
    assert.equal(result.project.volume.width, 8);
  });

  it("rejects truncated or out-of-range voxel data", () => {
    const bad = validateProject({
      version: 1,
      width: 8,
      depth: 8,
      height: 2,
      palette: ["#000000", "#ffffff"],
      voxels: [0, 1, 2],
    });
    assert.equal(bad.ok, false);

    const overflow = parseProject({
      version: 1,
      name: "坏档",
      width: 4,
      depth: 4,
      height: 1,
      palette: ["#000000", "#ffffff"],
      voxels: Array(16).fill(9),
    });
    assert.equal(overflow.ok, false);
  });

  it("rejects malformed JSON text", () => {
    const parsed = parseProject("{not json");
    assert.equal(parsed.ok, false);
  });

  it("keeps serialize output stable for empty volumes", () => {
    const payload = serializeProject({
      name: "空",
      volume: createVolume(4, 4, 1),
      palette: ["#000000", "#ffffff"],
      paletteId: "pixel16",
      layer: 0,
    });
    assert.equal(payload.voxels.length, 16);
    assert.equal(payload.version, 1);
  });
});
