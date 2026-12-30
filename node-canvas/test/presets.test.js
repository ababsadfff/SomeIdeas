import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PRESETS, buildPreset } from "../js/engine/presets.js";
import { executeGraph, findOutputImage } from "../js/engine/execute.js";
import { parseGraphJson, roundTrip, stringifyGraph } from "../js/engine/persist.js";
import { Graph } from "../js/engine/dag.js";

describe("预设工作流", () => {
  it("每个预设都能构成无环图并产出图像", () => {
    assert.ok(PRESETS.length >= 4);
    for (const preset of PRESETS) {
      const built = buildPreset(preset.id);
      assert.ok(built, preset.id);
      assert.equal(built.graph.detectCycle(), false, preset.id);
      assert.ok(preset.explanation.length > 20, preset.id);
      const exec = executeGraph(built.graph);
      assert.equal(exec.ok, true, preset.id);
      const out = findOutputImage(built.graph, exec);
      assert.ok(out.image, preset.id);
      assert.ok(out.image.width > 8 && out.image.height > 8, preset.id);
    }
  });
});

describe("JSON 保存 / 加载往返", () => {
  it("预设图序列化后节点、连线与参数保持一致", () => {
    const { graph } = buildPreset("soft-glow");
    const trip = roundTrip(graph, { title: "柔光" });
    assert.equal(trip.ok, true);
    assert.equal(trip.graph.nodes.length, graph.nodes.length);
    assert.equal(trip.graph.edges.length, graph.edges.length);
    for (const n of graph.nodes) {
      const m = trip.graph.getNode(n.id);
      assert.equal(m.type, n.type);
      assert.deepEqual(m.params, n.params);
    }
    const execA = executeGraph(graph);
    const execB = executeGraph(trip.graph);
    const a = findOutputImage(graph, execA).image;
    const b = findOutputImage(trip.graph, execB).image;
    assert.equal(a.width, b.width);
    assert.equal(a.data[100], b.data[100]);
  });

  it("拒绝含循环的文件", () => {
    const g = new Graph();
    const a = g.addNode("color.adjust");
    const b = g.addNode("filter.blur");
    g.edges.push({ id: "e1", from: a.id, fromPort: "image", to: b.id, toPort: "image" });
    g.edges.push({ id: "e2", from: b.id, fromPort: "image", to: a.id, toPort: "image" });
    const text = stringifyGraph(g);
    const parsed = parseGraphJson(text);
    assert.equal(parsed.ok, false);
    assert.match(parsed.message, /循环/);
  });

  it("拒绝损坏 JSON", () => {
    const parsed = parseGraphJson("{not json");
    assert.equal(parsed.ok, false);
  });
});
