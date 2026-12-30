import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Graph } from "../js/engine/dag.js";
import { History } from "../js/engine/history.js";

function snapshot(graph) {
  return graph.toState();
}

describe("撤销 / 重做", () => {
  it("覆盖节点创建、参数编辑、连线与删除", () => {
    const g = new Graph();
    const h = new History();

    h.push(snapshot(g));
    const a = g.addNode("input.sample", 10, 10, { sample: "landscape" });
    h.push(snapshot(g));
    const b = g.addNode("color.adjust", 200, 10, { brightness: 0 });
    h.push(snapshot(g));
    g.connect(a.id, "image", b.id, "image");
    h.push(snapshot(g));
    g.setParams(b.id, { brightness: 24 });

    assert.equal(g.getNode(b.id).params.brightness, 24);
    assert.equal(g.edges.length, 1);

    let state = h.undo(snapshot(g));
    g.loadState(state);
    assert.equal(g.getNode(b.id).params.brightness, 0);
    assert.equal(g.edges.length, 1);

    state = h.undo(snapshot(g));
    g.loadState(state);
    assert.equal(g.edges.length, 0);
    assert.equal(g.nodes.length, 2);

    state = h.undo(snapshot(g));
    g.loadState(state);
    assert.equal(g.nodes.length, 1);

    state = h.redo(snapshot(g));
    g.loadState(state);
    assert.equal(g.nodes.length, 2);

    h.push(snapshot(g));
    g.removeNode(a.id);
    assert.equal(g.nodes.length, 1);
    state = h.undo(snapshot(g));
    g.loadState(state);
    assert.equal(g.nodes.length, 2);
    assert.equal(h.canRedo, true);
  });

  it("新操作会清空重做栈", () => {
    const g = new Graph();
    const h = new History();
    h.push(snapshot(g));
    g.addNode("input.sample");
    const undone = h.undo(snapshot(g));
    g.loadState(undone);
    assert.equal(h.canRedo, true);
    h.push(snapshot(g));
    g.addNode("output.preview");
    assert.equal(h.canRedo, false);
  });
});
