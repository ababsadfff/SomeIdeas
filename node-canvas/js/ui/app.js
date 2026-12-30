import { categories, defaultParams, getNodeDef, portsCompatible } from "../engine/catalog.js";
import { Graph } from "../engine/dag.js";
import { executeGraph, findOutputImage, findSourceImage, primaryImage } from "../engine/execute.js";
import { History } from "../engine/history.js";
import { downscaleThumb } from "../engine/image.js";
import { parseGraphJson, slotKey, stringifyGraph } from "../engine/persist.js";
import { PRESETS, buildPreset, starterGraph } from "../engine/presets.js";
import {
  decodeDataUrl,
  downloadDataUrl,
  downloadText,
  fileToImage,
  fitCanvasContain,
  imageToDataUrl,
  paintToCanvas,
} from "./paint.js";

const NODE_W = 220;
const PORT_TOP = 148;

const state = {
  graph: starterGraph(),
  history: new History(),
  uploads: {},
  uploadUrls: {},
  selectedNode: null,
  selectedEdge: null,
  panX: 40,
  panY: 50,
  zoom: 1,
  exec: null,
  presetId: "cel-lineart",
  compare: 50,
  drag: null,
};

const els = {
  palette: document.getElementById("palette"),
  viewport: document.getElementById("viewport"),
  world: document.getElementById("world"),
  wires: document.getElementById("wires"),
  nodesLayer: document.getElementById("nodesLayer"),
  inspector: document.getElementById("inspector"),
  selMeta: document.getElementById("selMeta"),
  toast: document.getElementById("toast"),
  presetSelect: document.getElementById("presetSelect"),
  presetTitle: document.getElementById("presetTitle"),
  presetExplain: document.getElementById("presetExplain"),
  canvasBefore: document.getElementById("canvasBefore"),
  canvasAfter: document.getElementById("canvasAfter"),
  compare: document.getElementById("compare"),
  compareHandle: document.getElementById("compareHandle"),
  compareRange: document.getElementById("compareRange"),
  outMeta: document.getElementById("outMeta"),
  btnUndo: document.getElementById("btnUndo"),
  btnRedo: document.getElementById("btnRedo"),
};

function toast(message, ok = false) {
  els.toast.hidden = false;
  els.toast.textContent = message;
  els.toast.classList.toggle("ok", ok);
  clearTimeout(toast._t);
  toast._t = setTimeout(() => {
    els.toast.hidden = true;
  }, 2600);
}

function snapshot() {
  return {
    graph: state.graph.toState(),
    uploads: { ...state.uploadUrls },
    selectedNode: state.selectedNode,
  };
}

function applySnapshot(snap) {
  state.graph = new Graph(snap.graph);
  state.uploadUrls = { ...(snap.uploads || {}) };
  const keep = state.selectedNode;
  state.selectedNode = state.graph.getNode(keep) ? keep : snap.selectedNode;
  if (state.selectedNode && !state.graph.getNode(state.selectedNode)) state.selectedNode = null;
  state.selectedEdge = null;
  restoreUploads().then(() => {
    runAndRender();
  });
}

async function restoreUploads() {
  state.uploads = {};
  for (const [id, url] of Object.entries(state.uploadUrls)) {
    if (!url) continue;
    try {
      state.uploads[id] = await decodeDataUrl(url);
    } catch {
      /* 忽略损坏的本地缓存 */
    }
  }
}

function commit() {
  state.history.push(snapshot());
}

function undo() {
  const prev = state.history.undo(snapshot());
  if (!prev) return;
  applySnapshot(prev);
}

function redo() {
  const next = state.history.redo(snapshot());
  if (!next) return;
  applySnapshot(next);
}

function worldPoint(ev) {
  const rect = els.viewport.getBoundingClientRect();
  return {
    x: (ev.clientX - rect.left - state.panX) / state.zoom,
    y: (ev.clientY - rect.top - state.panY) / state.zoom,
  };
}

function applyTransform() {
  els.world.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
}

function portAnchor(node, portId, dir) {
  const dot = els.nodesLayer.querySelector(
    `.dot[data-node="${node.id}"][data-port="${portId}"][data-dir="${dir}"]`,
  );
  if (dot) {
    const r = dot.getBoundingClientRect();
    const vr = els.viewport.getBoundingClientRect();
    return {
      x: (r.left + r.width / 2 - vr.left - state.panX) / state.zoom,
      y: (r.top + r.height / 2 - vr.top - state.panY) / state.zoom,
    };
  }
  const def = getNodeDef(node.type);
  const list = dir === "out" ? def.outputs : def.inputs;
  const index = Math.max(0, list.findIndex((p) => p.id === portId));
  const y = node.y + PORT_TOP + index * 22;
  const x = dir === "out" ? node.x + NODE_W : node.x;
  return { x, y };
}

function bezier(a, b) {
  const dx = Math.max(40, Math.abs(b.x - a.x) * 0.45);
  return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
}

function renderPalette() {
  els.palette.innerHTML = "<h2>节点库</h2>";
  for (const [cat, defs] of categories()) {
    const h = document.createElement("div");
    h.className = "cat";
    h.textContent = cat;
    els.palette.appendChild(h);
    for (const def of defs) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pal-item";
      btn.innerHTML = `${def.title}<small>${def.hint}</small>`;
      btn.addEventListener("click", () => addNodeAtView(def.type));
      els.palette.appendChild(btn);
    }
  }
}

function addNodeAtView(type) {
  commit();
  const rect = els.viewport.getBoundingClientRect();
  const x = (rect.width / 2 - state.panX) / state.zoom - NODE_W / 2;
  const y = (rect.height / 2 - state.panY) / state.zoom - 80;
  const node = state.graph.addNode(type, x, y, defaultParams(type));
  state.selectedNode = node.id;
  runAndRender();
}

function renderNodes() {
  els.nodesLayer.innerHTML = "";
  const cycle = new Set(state.exec?.cycleNodes || []);
  for (const node of state.graph.nodes) {
    const def = getNodeDef(node.type);
    const el = document.createElement("article");
    el.className = "node";
    if (state.selectedNode === node.id) el.classList.add("selected");
    if (cycle.has(node.id)) el.classList.add("cycle");
    el.dataset.id = node.id;
    el.style.left = `${node.x}px`;
    el.style.top = `${node.y}px`;

    const head = document.createElement("div");
    head.className = "node-head";
    head.innerHTML = `<strong>${def.title}</strong><span>${def.category}</span>`;
    head.addEventListener("pointerdown", (ev) => startDragNode(ev, node.id));
    el.appendChild(head);

    const thumbWrap = document.createElement("div");
    thumbWrap.className = "thumb-wrap";
    const img = primaryImage(state.exec?.outputs.get(node.id));
    if (img) {
      const canvas = document.createElement("canvas");
      canvas.width = 148;
      canvas.height = 92;
      paintToCanvas(canvas, downscaleThumb(img, 200, 92));
      thumbWrap.appendChild(canvas);
    } else {
      const empty = document.createElement("div");
      empty.className = "empty-thumb";
      empty.textContent = "等待输入";
      thumbWrap.appendChild(empty);
    }
    el.appendChild(thumbWrap);

    const ports = document.createElement("div");
    ports.className = "ports";
    const inCol = document.createElement("div");
    inCol.className = "port-col";
    const outCol = document.createElement("div");
    outCol.className = "port-col";
    for (const p of def.inputs) {
      inCol.appendChild(makePort(node, p, "in"));
    }
    for (const p of def.outputs) {
      outCol.appendChild(makePort(node, p, "out"));
    }
    ports.appendChild(inCol);
    ports.appendChild(outCol);
    el.appendChild(ports);

    el.addEventListener("pointerdown", (ev) => {
      if (ev.target.closest(".dot") || ev.target.closest(".node-head")) return;
      state.selectedNode = node.id;
      state.selectedEdge = null;
      renderInspector();
      highlightSelection();
    });
    els.nodesLayer.appendChild(el);
  }
}

function makePort(node, port, dir) {
  const row = document.createElement("div");
  row.className = `port ${dir}`;
  row.innerHTML = `<i class="dot ${port.kind === "mask" ? "mask" : ""}" data-node="${node.id}" data-port="${port.id}" data-dir="${dir}" data-kind="${port.kind}"></i><span>${port.label}${port.optional ? "（可选）" : ""}</span>`;
  const dot = row.querySelector(".dot");
  dot.addEventListener("pointerdown", (ev) => startWire(ev, node.id, port.id, dir, port.kind));
  return row;
}

function highlightSelection() {
  for (const el of els.nodesLayer.querySelectorAll(".node")) {
    el.classList.toggle("selected", el.dataset.id === state.selectedNode);
  }
  renderWires();
}

function renderWires(temp = null) {
  const svg = els.wires;
  svg.setAttribute("width", "4000");
  svg.setAttribute("height", "3000");
  svg.innerHTML = "";
  for (const edge of state.graph.edges) {
    const from = state.graph.getNode(edge.from);
    const to = state.graph.getNode(edge.to);
    if (!from || !to) continue;
    const a = portAnchor(from, edge.fromPort, "out");
    const b = portAnchor(to, edge.toPort, "in");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    const fromDef = getNodeDef(from.type);
    const outPort = fromDef.outputs.find((p) => p.id === edge.fromPort);
    path.setAttribute("d", bezier(a, b));
    if (outPort?.kind === "mask") path.classList.add("mask");
    if (state.selectedEdge === edge.id) path.classList.add("selected");
    path.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
      state.selectedEdge = edge.id;
      state.selectedNode = null;
      renderInspector();
      renderWires();
    });
    svg.appendChild(path);
  }
  if (temp) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", bezier(temp.a, temp.b));
    path.classList.add("temp");
    svg.appendChild(path);
  }
}

function startDragNode(ev, id) {
  ev.stopPropagation();
  ev.preventDefault();
  const node = state.graph.getNode(id);
  const pt = worldPoint(ev);
  state.selectedNode = id;
  state.selectedEdge = null;
  state.drag = {
    type: "node",
    id,
    dx: pt.x - node.x,
    dy: pt.y - node.y,
    moved: false,
    before: snapshot(),
  };
  els.viewport.setPointerCapture(ev.pointerId);
  renderInspector();
  highlightSelection();
}

function startWire(ev, nodeId, portId, dir, kind) {
  ev.stopPropagation();
  ev.preventDefault();
  const node = state.graph.getNode(nodeId);
  const origin = portAnchor(node, portId, dir);
  state.drag = {
    type: "wire",
    nodeId,
    portId,
    dir,
    kind,
    origin,
  };
  els.viewport.setPointerCapture(ev.pointerId);
}

function onPointerMove(ev) {
  if (!state.drag) return;
  if (state.drag.type === "pan") {
    state.panX = state.drag.panX + (ev.clientX - state.drag.x);
    state.panY = state.drag.panY + (ev.clientY - state.drag.y);
    applyTransform();
    return;
  }
  if (state.drag.type === "node") {
    const pt = worldPoint(ev);
    const node = state.graph.getNode(state.drag.id);
    node.x = pt.x - state.drag.dx;
    node.y = pt.y - state.drag.dy;
    state.drag.moved = true;
    const el = els.nodesLayer.querySelector(`[data-id="${node.id}"]`);
    if (el) {
      el.style.left = `${node.x}px`;
      el.style.top = `${node.y}px`;
    }
    renderWires();
    return;
  }
  if (state.drag.type === "wire") {
    const pt = worldPoint(ev);
    const a = state.drag.dir === "out" ? state.drag.origin : pt;
    const b = state.drag.dir === "out" ? pt : state.drag.origin;
    renderWires({ a, b });
  }
}

function onPointerUp(ev) {
  if (!state.drag) return;
  const drag = state.drag;
  state.drag = null;
  if (drag.type === "node" && drag.moved) {
    state.history.push(drag.before);
  }
  if (drag.type === "wire") {
    const target = document.elementFromPoint(ev.clientX, ev.clientY);
    const dot = target && target.closest ? target.closest(".dot") : null;
    if (dot) tryConnect(drag, dot);
    else renderWires();
  }
}

function tryConnect(drag, dot) {
  const otherDir = dot.dataset.dir;
  if (otherDir === drag.dir) {
    toast("请从输出端口连到输入端口");
    renderWires();
    return;
  }
  const from = drag.dir === "out"
    ? { node: drag.nodeId, port: drag.portId, kind: drag.kind }
    : { node: dot.dataset.node, port: dot.dataset.port, kind: dot.dataset.kind };
  const to = drag.dir === "in"
    ? { node: drag.nodeId, port: drag.portId, kind: drag.kind }
    : { node: dot.dataset.node, port: dot.dataset.port, kind: dot.dataset.kind };
  if (!portsCompatible(from.kind, to.kind)) {
    toast("端口类型不匹配");
    renderWires();
    return;
  }
  commit();
  const res = state.graph.connect(from.node, from.port, to.node, to.port);
  if (!res.ok) {
    state.history.past.pop();
    toast(res.message);
    renderWires();
    return;
  }
  runAndRender();
}

function renderInspector() {
  const node = state.graph.getNode(state.selectedNode);
  if (!node) {
    els.selMeta.textContent = state.selectedEdge ? "已选中连线" : "未选择节点";
    els.inspector.innerHTML = state.selectedEdge
      ? `<p class="muted">按 Delete 或点击下方按钮断开连线。</p><button type="button" id="btnCut">断开连线</button>`
      : `<p class="muted">点击画布中的节点以编辑参数。每个节点都会显示缩略图预览。</p>`;
    const cut = document.getElementById("btnCut");
    if (cut) cut.addEventListener("click", deleteSelection);
    return;
  }
  const def = getNodeDef(node.type);
  els.selMeta.textContent = def.title;
  const wrap = document.createElement("div");
  const hint = document.createElement("p");
  hint.className = "muted";
  hint.textContent = def.hint;
  wrap.appendChild(hint);

  if (node.type === "input.upload") {
    const lab = document.createElement("label");
    lab.textContent = "选择本地图片（不会上传）";
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.addEventListener("change", async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      try {
        const img = await fileToImage(file);
        commit();
        state.uploads[node.id] = img;
        state.uploadUrls[node.id] = imageToDataUrl(img);
        state.graph.setParams(node.id, { fileName: file.name });
        runAndRender();
        toast("已载入本地图片", true);
      } catch (err) {
        toast(err.message || "读取失败");
      }
    });
    lab.appendChild(input);
    wrap.appendChild(lab);
    if (node.params.fileName) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = `当前文件：${node.params.fileName}`;
      wrap.appendChild(p);
    }
  }

  for (const spec of def.params) {
    if (spec.type === "file") continue;
    const lab = document.createElement("label");
    const row = document.createElement("div");
    row.className = "row";
    const name = document.createElement("span");
    name.textContent = spec.label;
    const val = document.createElement("span");
    val.textContent = formatParam(node.params[spec.key]);
    row.appendChild(name);
    row.appendChild(val);
    lab.appendChild(row);
    if (spec.type === "range") {
      const input = document.createElement("input");
      input.type = "range";
      input.min = spec.min;
      input.max = spec.max;
      input.step = spec.step;
      input.value = node.params[spec.key];
      let started = false;
      const beginEdit = () => {
        if (!started) {
          commit();
          started = true;
        }
      };
      input.addEventListener("pointerdown", beginEdit);
      input.addEventListener("keydown", beginEdit);
      input.addEventListener("input", () => {
        beginEdit();
        const num = Number(input.value);
        state.graph.setParams(node.id, { [spec.key]: num });
        val.textContent = formatParam(num);
        runAndRender(false);
      });
      lab.appendChild(input);
    } else if (spec.type === "select") {
      const sel = document.createElement("select");
      for (const opt of spec.options) {
        const o = document.createElement("option");
        o.value = opt.value;
        o.textContent = opt.label;
        sel.appendChild(o);
      }
      sel.value = node.params[spec.key];
      sel.addEventListener("change", () => {
        commit();
        state.graph.setParams(node.id, { [spec.key]: sel.value });
        runAndRender();
      });
      lab.appendChild(sel);
    } else if (spec.type === "checkbox") {
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = Boolean(node.params[spec.key]);
      input.addEventListener("change", () => {
        commit();
        state.graph.setParams(node.id, { [spec.key]: input.checked });
        runAndRender();
      });
      lab.appendChild(input);
    }
    wrap.appendChild(lab);
  }

  const del = document.createElement("button");
  del.type = "button";
  del.textContent = "删除节点";
  del.addEventListener("click", () => {
    commit();
    state.graph.removeNode(node.id);
    delete state.uploads[node.id];
    delete state.uploadUrls[node.id];
    state.selectedNode = null;
    runAndRender();
  });
  wrap.appendChild(del);
  els.inspector.innerHTML = "";
  els.inspector.appendChild(wrap);
}

function formatParam(v) {
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : v.toFixed(2);
  if (typeof v === "boolean") return v ? "开" : "关";
  return String(v ?? "");
}

function deleteSelection() {
  if (state.selectedEdge) {
    commit();
    state.graph.disconnect(state.selectedEdge);
    state.selectedEdge = null;
    runAndRender();
    return;
  }
  if (state.selectedNode) {
    commit();
    const id = state.selectedNode;
    state.graph.removeNode(id);
    delete state.uploads[id];
    delete state.uploadUrls[id];
    state.selectedNode = null;
    runAndRender();
  }
}

function runAndRender(rebuildInspector = true) {
  state.exec = executeGraph(state.graph, { uploads: state.uploads });
  if (!state.exec.ok && state.exec.code === "cycle") {
    toast(state.exec.message);
  }
  renderNodes();
  renderWires();
  if (rebuildInspector) renderInspector();
  renderCompare();
  els.btnUndo.disabled = !state.history.canUndo;
  els.btnRedo.disabled = !state.history.canRedo;
}

function renderCompare() {
  const after = state.exec?.ok ? findOutputImage(state.graph, state.exec).image : null;
  const before = state.exec?.ok ? findSourceImage(state.graph, state.exec) : null;
  fitCanvasContain(els.canvasBefore, before, 0.28);
  fitCanvasContain(els.canvasAfter, after, 0.72);
  els.outMeta.textContent = after ? `${after.width} × ${after.height}` : "尚未输出";
  setCompare(state.compare);
}

function setCompare(v) {
  state.compare = Number(v);
  const pct = `${state.compare}%`;
  els.canvasAfter.style.clipPath = `inset(0 0 0 ${pct})`;
  els.compareHandle.style.left = pct;
  els.compareRange.value = String(state.compare);
}

function fitView() {
  if (!state.graph.nodes.length) return;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const n of state.graph.nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + NODE_W);
    maxY = Math.max(maxY, n.y + 210);
  }
  const rect = els.viewport.getBoundingClientRect();
  const pad = 40;
  const zoom = Math.min(1.2, Math.max(0.4, Math.min((rect.width - pad * 2) / (maxX - minX), (rect.height - pad * 2) / (maxY - minY))));
  state.zoom = zoom;
  state.panX = pad - minX * zoom + Math.max(0, (rect.width - pad * 2 - (maxX - minX) * zoom) / 2);
  state.panY = pad - minY * zoom + 16;
  applyTransform();
}

function loadPreset(id) {
  const built = buildPreset(id);
  if (!built) return;
  commit();
  state.graph = built.graph;
  state.uploads = {};
  state.uploadUrls = {};
  state.selectedNode = null;
  state.selectedEdge = null;
  state.presetId = id;
  showPresetText(built.preset);
  runAndRender();
  fitView();
}

function showPresetText(preset) {
  els.presetTitle.textContent = preset.title;
  els.presetExplain.textContent = preset.explanation;
}

function showLoadedText(title) {
  const matched = PRESETS.find((p) => p.title === title);
  if (matched) {
    showPresetText(matched);
    return;
  }
  els.presetTitle.textContent = title || "已加载工作流";
  els.presetExplain.textContent =
    "这是从 JSON 文件或本地槽位恢复的节点图。你可以继续改参数、查看每个节点的缩略图，并用对比滑块检查处理前后差异。全部运算仍是本地经典图像算法。";
}

function exportPng() {
  const out = state.exec?.ok ? findOutputImage(state.graph, state.exec).image : null;
  if (!out) {
    toast("没有可导出的输出图像");
    return;
  }
  downloadDataUrl(imageToDataUrl(out), "node-canvas-output.png");
  toast("已导出 PNG", true);
}

function saveJson() {
  const text = stringifyGraph(state.graph, {
    title: els.presetTitle.textContent,
    uploads: state.uploadUrls,
  });
  downloadText(text, "node-canvas-graph.json");
  toast("已保存 JSON", true);
}

async function loadJsonText(text) {
  const parsed = parseGraphJson(text);
  if (!parsed.ok) {
    toast(parsed.message);
    return;
  }
  commit();
  state.graph = parsed.graph;
  state.uploadUrls = parsed.uploads || {};
  await restoreUploads();
  state.selectedNode = null;
  showLoadedText(parsed.title);
  els.presetSelect.value = "";
  runAndRender();
  fitView();
  toast("已加载工作流", true);
}

function bindUi() {
  const custom = document.createElement("option");
  custom.value = "";
  custom.textContent = "自定义 / 已加载";
  els.presetSelect.appendChild(custom);
  for (const p of PRESETS) {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.title;
    els.presetSelect.appendChild(opt);
  }
  els.presetSelect.value = state.presetId;
  document.getElementById("btnLoadPreset").addEventListener("click", () => {
    if (!els.presetSelect.value) {
      toast("请先选择一个内置预设");
      return;
    }
    loadPreset(els.presetSelect.value);
  });
  els.btnUndo.addEventListener("click", undo);
  els.btnRedo.addEventListener("click", redo);
  document.getElementById("btnFit").addEventListener("click", fitView);
  document.getElementById("btnExport").addEventListener("click", exportPng);
  document.getElementById("btnSaveJson").addEventListener("click", saveJson);
  document.getElementById("fileJson").addEventListener("change", async (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const text = await file.text();
    await loadJsonText(text);
    ev.target.value = "";
  });
  document.getElementById("btnSaveSlot").addEventListener("click", () => {
    const slot = document.getElementById("slotSelect").value;
    const text = stringifyGraph(state.graph, { title: els.presetTitle.textContent, uploads: state.uploadUrls });
    try {
      localStorage.setItem(slotKey(slot), text);
      toast(`已保存到槽位 ${slot}`, true);
    } catch {
      toast("本地存储写入失败，可能超出配额");
    }
  });
  document.getElementById("btnLoadSlot").addEventListener("click", async () => {
    const slot = document.getElementById("slotSelect").value;
    const text = localStorage.getItem(slotKey(slot));
    if (!text) {
      toast(`槽位 ${slot} 为空`);
      return;
    }
    await loadJsonText(text);
  });

  els.viewport.addEventListener("pointerdown", (ev) => {
    if (ev.target.closest(".node") || ev.target.closest("path")) return;
    state.selectedNode = null;
    state.selectedEdge = null;
    renderInspector();
    highlightSelection();
    state.drag = { type: "pan", x: ev.clientX, y: ev.clientY, panX: state.panX, panY: state.panY };
    els.viewport.classList.add("panning");
    els.viewport.setPointerCapture(ev.pointerId);
  });
  els.viewport.addEventListener("pointermove", onPointerMove);
  els.viewport.addEventListener("pointerup", (ev) => {
    els.viewport.classList.remove("panning");
    onPointerUp(ev);
  });
  els.viewport.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    const rect = els.viewport.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;
    const factor = ev.deltaY < 0 ? 1.08 : 0.92;
    const next = Math.min(2.2, Math.max(0.35, state.zoom * factor));
    const wx = (mx - state.panX) / state.zoom;
    const wy = (my - state.panY) / state.zoom;
    state.zoom = next;
    state.panX = mx - wx * next;
    state.panY = my - wy * next;
    applyTransform();
  }, { passive: false });

  const dragCompare = (clientX) => {
    const rect = els.compare.getBoundingClientRect();
    const v = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    setCompare(v);
  };
  els.compareHandle.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();
    const move = (e) => dragCompare(e.clientX);
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  });
  els.compare.addEventListener("pointerdown", (ev) => {
    if (ev.target === els.compareHandle || els.compareHandle.contains(ev.target)) return;
    dragCompare(ev.clientX);
  });
  els.compareRange.addEventListener("input", () => setCompare(els.compareRange.value));

  window.addEventListener("keydown", (ev) => {
    const tag = (ev.target && ev.target.tagName) || "";
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
      ev.preventDefault();
      if (ev.shiftKey) redo();
      else undo();
    } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "y") {
      ev.preventDefault();
      redo();
    } else if (ev.key === "Delete" || ev.key === "Backspace") {
      ev.preventDefault();
      deleteSelection();
    }
  });
}

function boot() {
  renderPalette();
  bindUi();
  const preset = PRESETS.find((p) => p.id === state.presetId);
  showPresetText(preset);
  applyTransform();
  runAndRender();
  fitView();
}

boot();
