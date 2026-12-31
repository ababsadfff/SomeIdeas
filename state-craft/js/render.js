import { STATE_H, STATE_W, edgeGeometry, pairKey } from "./geometry.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function el(name, attrs = {}, text = "") {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== undefined && value !== null) node.setAttribute(key, String(value));
  }
  if (text) node.textContent = text;
  return node;
}

export function renderGraph(world, machine, ui) {
  world.replaceChildren();

  const pairCount = new Map();
  for (const transition of machine.transitions) {
    const key = pairKey(transition.from, transition.to);
    pairCount.set(key, (pairCount.get(key) || 0) + 1);
  }
  const pairIndex = new Map();

  const edgeLayer = el("g", { class: "edges" });
  for (const transition of machine.transitions) {
    const from = machine.states.find((state) => state.id === transition.from);
    const to = machine.states.find((state) => state.id === transition.to);
    if (!from || !to) continue;
    const key = pairKey(transition.from, transition.to);
    const index = pairIndex.get(key) || 0;
    pairIndex.set(key, index + 1);
    const geo = edgeGeometry(from, to, index, pairCount.get(key) || 1);
    const selected = ui.selectedTransitionId === transition.id;
    const pulsing = ui.pulseTransitionId === transition.id;
    const group = el("g", {
      class: `edge${selected ? " selected" : ""}${pulsing ? " pulse" : ""}`,
      "data-transition-id": transition.id,
    });
    group.append(
      el("path", {
        d: geo.d,
        class: "edge-hit",
        fill: "none",
        stroke: "transparent",
        "stroke-width": 16,
      }),
      el("path", {
        d: geo.d,
        class: "edge-line",
        fill: "none",
        "marker-end": "url(#arrow)",
      }),
    );
    const label = transition.guard ? `${transition.event} [${transition.guard}]` : transition.event;
    const text = el("text", { x: geo.lx, y: geo.ly, class: "edge-label" }, label);
    group.append(text);
    edgeLayer.append(group);
  }
  world.append(edgeLayer);

  const nodeLayer = el("g", { class: "nodes" });
  for (const state of machine.states) {
    const active = ui.currentId === state.id;
    const selected = ui.selectedStateId === state.id;
    const issue = ui.issueStateIds?.has(state.id);
    const group = el("g", {
      class: `node kind-${state.kind}${active ? " active" : ""}${selected ? " selected" : ""}${issue ? " issue" : ""}`,
      "data-state-id": state.id,
      transform: `translate(${state.x} ${state.y})`,
    });
    if (state.kind === "initial") {
      group.append(
        el("circle", { cx: -STATE_W / 2 - 22, cy: 0, r: 6, class: "initial-dot" }),
        el("path", {
          d: `M ${-STATE_W / 2 - 16} 0 L ${-STATE_W / 2 - 2} 0`,
          class: "initial-arrow",
          "marker-end": "url(#arrow)",
        }),
      );
    }
    group.append(
      el("rect", {
        x: -STATE_W / 2,
        y: -STATE_H / 2,
        width: STATE_W,
        height: STATE_H,
        rx: 16,
        class: "node-body",
      }),
    );
    if (state.kind === "final") {
      group.append(
        el("rect", {
          x: -STATE_W / 2 + 5,
          y: -STATE_H / 2 + 5,
          width: STATE_W - 10,
          height: STATE_H - 10,
          rx: 12,
          class: "node-final-ring",
        }),
      );
    }
    group.append(el("text", { class: "node-label", y: 5 }, state.name));
    nodeLayer.append(group);
  }
  world.append(nodeLayer);

  if (ui.connectFrom && ui.cursor) {
    const from = machine.states.find((state) => state.id === ui.connectFrom);
    if (from) {
      world.append(
        el("path", {
          d: `M ${from.x} ${from.y} L ${ui.cursor.x} ${ui.cursor.y}`,
          class: "draft-edge",
        }),
      );
    }
  }
}

export function applyView(world, view) {
  world.setAttribute("transform", `translate(${view.x} ${view.y}) scale(${view.scale})`);
}
