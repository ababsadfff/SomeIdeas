import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Graph } from "../js/engine/dag.js";

describe("DAG 拓扑排序", () => {
  it("按依赖顺序输出节点", () => {
    const g = new Graph();
    const a = g.addNode("input.sample", 0, 0);
    const b = g.addNode("color.adjust", 0, 0);
    const c = g.addNode("output.preview", 0, 0);
    assert.equal(g.connect(a.id, "image", b.id, "image").ok, true);
    assert.equal(g.connect(b.id, "image", c.id, "image").ok, true);
    const sort = g.topologicalSort();
    assert.equal(sort.ok, true);
    assert.deepEqual(sort.order, [a.id, b.id, c.id]);
  });

  it("无连线时仍包含全部节点", () => {
    const g = new Graph();
    g.addNode("input.sample");
    g.addNode("output.preview");
    const sort = g.topologicalSort();
    assert.equal(sort.ok, true);
    assert.equal(sort.order.length, 2);
  });
});

describe("循环依赖检测", () => {
  it("拒绝自环", () => {
    const g = new Graph();
    const a = g.addNode("color.adjust");
    const res = g.connect(a.id, "image", a.id, "image");
    assert.equal(res.ok, false);
    assert.equal(res.code, "self_loop");
    assert.equal(g.edges.length, 0);
  });

  it("拒绝会形成环的连线", () => {
    const g = new Graph();
    const a = g.addNode("color.adjust");
    const b = g.addNode("filter.blur");
    const c = g.addNode("filter.sharpen");
    assert.equal(g.connect(a.id, "image", b.id, "image").ok, true);
    assert.equal(g.connect(b.id, "image", c.id, "image").ok, true);
    const cycle = g.connect(c.id, "image", a.id, "image");
    assert.equal(cycle.ok, false);
    assert.equal(cycle.code, "cycle");
    assert.match(cycle.message, /循环依赖/);
    assert.equal(g.detectCycle(), false);
  });

  it("手工写入环后拓扑排序失败", () => {
    const g = new Graph();
    const a = g.addNode("color.adjust");
    const b = g.addNode("filter.blur");
    g.edges.push({ id: "e1", from: a.id, fromPort: "image", to: b.id, toPort: "image" });
    g.edges.push({ id: "e2", from: b.id, fromPort: "image", to: a.id, toPort: "image" });
    const sort = g.topologicalSort();
    assert.equal(sort.ok, false);
    assert.equal(g.detectCycle(), true);
    assert.ok(sort.cycleNodes.length >= 2);
  });
});
