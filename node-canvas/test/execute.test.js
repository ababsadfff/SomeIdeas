import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Graph } from "../js/engine/dag.js";
import { executeGraph, findOutputImage } from "../js/engine/execute.js";
import { defaultParams } from "../js/engine/catalog.js";
import { createImage } from "../js/engine/image.js";

describe("节点图执行", () => {
  it("示例图经过色彩调整到达输出", () => {
    const g = new Graph();
    const src = g.addNode("input.sample", 0, 0, { ...defaultParams("input.sample"), sample: "geometric" });
    const adj = g.addNode("color.adjust", 0, 0, { ...defaultParams("color.adjust"), brightness: 20 });
    const out = g.addNode("output.preview");
    g.connect(src.id, "image", adj.id, "image");
    g.connect(adj.id, "image", out.id, "image");
    const exec = executeGraph(g);
    assert.equal(exec.ok, true);
    const img = findOutputImage(g, exec).image;
    assert.ok(img);
    assert.equal(img.width, 320);
  });

  it("上传节点可注入本地像素缓冲", () => {
    const g = new Graph();
    const src = g.addNode("input.upload");
    const out = g.addNode("output.preview");
    g.connect(src.id, "image", out.id, "image");
    const uploaded = createImage(12, 8, [9, 8, 7, 255]);
    const exec = executeGraph(g, { uploads: { [src.id]: uploaded } });
    const img = findOutputImage(g, exec).image;
    assert.equal(img.width, 12);
    assert.equal(img.data[0], 9);
  });

  it("有环时拒绝执行", () => {
    const g = new Graph();
    const a = g.addNode("color.adjust");
    const b = g.addNode("filter.blur");
    g.edges.push({ id: "e1", from: a.id, fromPort: "image", to: b.id, toPort: "image" });
    g.edges.push({ id: "e2", from: b.id, fromPort: "image", to: a.id, toPort: "image" });
    const exec = executeGraph(g);
    assert.equal(exec.ok, false);
    assert.equal(exec.code, "cycle");
  });
});
