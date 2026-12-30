import {
  addComponent,
  addWire,
  bitsEqual,
  canConnect,
  clampHz,
  createCircuit,
  currentInputBits,
  findComponent,
  generateTruthTable,
  listObserved,
  readOutputValue,
  removeComponent,
  removeWire,
  resetSimulation,
  setInputState,
  settleWithPowerOn,
  snap,
  stepTick,
  toggleInput,
} from "./engine.js";
import { hitComponent, hitPin, hitWire, pinOffset, sizeOf } from "./geometry.js";
import { History } from "./history.js";
import { PRESETS, loadPreset } from "./presets.js";
import {
  drawWaveform,
  renderCircuit,
  renderInspector,
  renderTruthTable,
} from "./render.js";
import {
  dismissHint,
  downloadJson,
  hintDismissed,
  loadLocal,
  readJsonFile,
  saveLocal,
  triggerDownload,
} from "./storage.js";

const PALETTE = [
  ["INPUT", "输入开关"],
  ["CLOCK", "时钟源"],
  ["OUTPUT", "输出灯"],
  ["SEG7", "7段显示"],
  ["AND", "与门"],
  ["OR", "或门"],
  ["NOT", "非门"],
  ["NAND", "与非门"],
  ["NOR", "或非门"],
  ["XOR", "异或门"],
  ["XNOR", "同或门"],
];

const svg = document.getElementById("circuit-svg");
const world = document.getElementById("world");
const history = new History();

const state = {
  circuit: createCircuit("未命名电路"),
  selectedId: null,
  selectedWire: null,
  placing: null,
  panX: 40,
  panY: 30,
  zoom: 1,
  playing: false,
  speed: 8,
  wireFrom: null,
  preview: null,
  drag: null,
  traces: [],
  lastSettle: { stable: true, oscillating: false },
};

function setStatus(text) {
  document.getElementById("status-text").textContent = text;
}

function persist() {
  saveLocal(state.circuit);
}

function commit(message) {
  history.push(state.circuit);
  persist();
  refresh(message);
}

function applyWorldTransform() {
  world.setAttribute("transform", `translate(${state.panX} ${state.panY}) scale(${state.zoom})`);
}

function clientToWorld(event) {
  const rect = svg.getBoundingClientRect();
  const x = (event.clientX - rect.left - state.panX) / state.zoom;
  const y = (event.clientY - rect.top - state.panY) / state.zoom;
  return { x, y };
}

function recordTrace() {
  const observed = listObserved(state.circuit);
  const series = [
    ...observed.inputs.map((c) => ({ id: c.id, label: c.label, value: c.state ? 1 : 0 })),
    ...observed.clocks.map((c) => ({ id: c.id, label: c.label, value: c.clockValue ? 1 : 0 })),
    ...observed.outputs.map((c) => ({
      id: c.id,
      label: c.label,
      value: c.type === "SEG7" ? (readOutputValue(c) ? 1 : 0) : readOutputValue(c),
    })),
  ];
  if (!state.traces.length || state.traces.length !== series.length) {
    state.traces = series.map((s) => ({ id: s.id, label: s.label, samples: [s.value] }));
    return;
  }
  series.forEach((s, i) => {
    state.traces[i].label = s.label;
    state.traces[i].samples.push(s.value);
    if (state.traces[i].samples.length > 160) state.traces[i].samples.shift();
  });
}

function refresh(message) {
  applyWorldTransform();
  renderCircuit(world, state.circuit, state);
  document.getElementById("tick-label").textContent = `tick ${state.circuit.tick}`;
  document.getElementById("status-circuit").textContent = state.circuit.name;
  document.getElementById("btn-play").textContent = state.playing ? "暂停" : "播放";
  document.getElementById("btn-undo").disabled = !history.canUndo();
  document.getElementById("btn-redo").disabled = !history.canRedo();
  document.getElementById("speed-label").textContent = `${state.speed} tick/s`;

  const table = generateTruthTable(state.circuit);
  renderTruthTable(
    document.getElementById("panel-truth"),
    table,
    currentInputBits(state.circuit),
    (row) => {
      table.inputs.forEach((input, i) => setInputState(state.circuit, input.id, row.bits[i]));
      persist();
      recordTrace();
      refresh("已应用真值表行");
    }
  );

  renderInspector(
    document.getElementById("panel-inspect"),
    state.selectedId ? findComponent(state.circuit, state.selectedId) : null,
    {
      onLabel: (label) => {
        const c = findComponent(state.circuit, state.selectedId);
        if (!c) return;
        c.label = label;
        commit("已更新标签");
      },
      onHz: (hz) => {
        const c = findComponent(state.circuit, state.selectedId);
        if (!c) return;
        c.hz = clampHz(hz);
        commit("已更新时钟频率");
      },
      onToggle: () => {
        toggleInput(state.circuit, state.selectedId);
        persist();
        recordTrace();
        refresh("已切换输入");
      },
    }
  );

  drawWaveform(document.getElementById("wave-canvas"), state.traces);

  if (state.lastSettle.oscillating) {
    setStatus("检测到反馈振荡，已限制迭代次数");
  } else if (message) {
    setStatus(message);
  }
}

function loadCircuit(circuit, message) {
  state.circuit = circuit;
  state.selectedId = null;
  state.selectedWire = null;
  state.wireFrom = null;
  state.preview = null;
  state.traces = [];
  state.lastSettle = settleWithPowerOn(state.circuit);
  history.reset(state.circuit);
  persist();
  recordTrace();
  refresh(message);
}

function placeComponent(type, x, y) {
  const { w, h } = sizeOf(type);
  addComponent(state.circuit, type, snap(x - w / 2), snap(y - h / 2));
  state.lastSettle = settleWithPowerOn(state.circuit);
  commit(`已放置 ${type}`);
}

function deleteSelection() {
  if (state.selectedWire) {
    removeWire(state.circuit, state.selectedWire);
    state.selectedWire = null;
    state.lastSettle = settleWithPowerOn(state.circuit);
    commit("已删除导线");
    return;
  }
  if (state.selectedId) {
    removeComponent(state.circuit, state.selectedId);
    state.selectedId = null;
    state.lastSettle = settleWithPowerOn(state.circuit);
    commit("已删除元件");
  }
}

function findPinAt(wx, wy) {
  for (let i = state.circuit.components.length - 1; i >= 0; i -= 1) {
    const c = state.circuit.components[i];
    const pin = hitPin(c, wx, wy, 11 / state.zoom + 6);
    if (pin) return { component: c, pin };
  }
  return null;
}

function findComponentAt(wx, wy) {
  for (let i = state.circuit.components.length - 1; i >= 0; i -= 1) {
    if (hitComponent(state.circuit.components[i], wx, wy)) return state.circuit.components[i];
  }
  return null;
}

function findWireAt(wx, wy) {
  for (let i = state.circuit.wires.length - 1; i >= 0; i -= 1) {
    if (hitWire(state.circuit, state.circuit.wires[i], wx, wy, 8 / state.zoom + 4)) {
      return state.circuit.wires[i];
    }
  }
  return null;
}

function onPointerDown(event) {
  if (event.button !== 0 && event.button !== 1) return;
  svg.setPointerCapture(event.pointerId);
  const { x, y } = clientToWorld(event);

  if (state.placing) {
    placeComponent(state.placing, x, y);
    state.placing = null;
    document.querySelectorAll(".palette-item").forEach((n) => n.classList.remove("active"));
    return;
  }

  const pinHit = findPinAt(x, y);
  if (pinHit && pinHit.pin.kind === "out") {
    state.wireFrom = { id: pinHit.component.id, pin: pinHit.pin.index, x: pinHit.pin.x, y: pinHit.pin.y };
    state.preview = { x1: pinHit.pin.x, y1: pinHit.pin.y, x2: x, y2: y };
    refresh("从输出引脚开始连线");
    return;
  }

  const component = findComponentAt(x, y);
  if (component) {
    state.selectedId = component.id;
    state.selectedWire = null;
    state.drag = {
      kind: "move",
      id: component.id,
      dx: x - component.x,
      dy: y - component.y,
      moved: false,
      toggle: component.type === "INPUT" && !event.shiftKey,
    };
    refresh();
    return;
  }

  const wire = findWireAt(x, y);
  if (wire) {
    state.selectedWire = wire.id;
    state.selectedId = null;
    refresh("已选中导线");
    return;
  }

  state.selectedId = null;
  state.selectedWire = null;
  state.drag = {
    kind: "pan",
    x: event.clientX,
    y: event.clientY,
    panX: state.panX,
    panY: state.panY,
  };
  refresh();
}

function onPointerMove(event) {
  const { x, y } = clientToWorld(event);
  if (state.wireFrom) {
    state.preview = { x1: state.wireFrom.x, y1: state.wireFrom.y, x2: x, y2: y };
    renderCircuit(world, state.circuit, state);
    return;
  }
  if (!state.drag) return;
  if (state.drag.kind === "pan") {
    state.panX = state.drag.panX + (event.clientX - state.drag.x);
    state.panY = state.drag.panY + (event.clientY - state.drag.y);
    applyWorldTransform();
    return;
  }
  if (state.drag.kind === "move") {
    const c = findComponent(state.circuit, state.drag.id);
    if (!c) return;
    c.x = snap(x - state.drag.dx);
    c.y = snap(y - state.drag.dy);
    state.drag.moved = true;
    renderCircuit(world, state.circuit, state);
  }
}

function onPointerUp(event) {
  const { x, y } = clientToWorld(event);
  if (state.wireFrom) {
    const pinHit = findPinAt(x, y);
    if (pinHit && pinHit.pin.kind === "in") {
      const check = canConnect(
        state.circuit,
        state.wireFrom.id,
        state.wireFrom.pin,
        pinHit.component.id,
        pinHit.pin.index
      );
      if (check.ok) {
        addWire(
          state.circuit,
          state.wireFrom.id,
          state.wireFrom.pin,
          pinHit.component.id,
          pinHit.pin.index
        );
        state.lastSettle = settleWithPowerOn(state.circuit);
        state.wireFrom = null;
        state.preview = null;
        commit("已连接导线");
        return;
      }
      setStatus(check.reason);
    }
    state.wireFrom = null;
    state.preview = null;
    refresh("已取消连线");
    return;
  }

  if (state.drag?.kind === "move" && state.drag.moved) {
    commit("已移动元件");
  } else if (state.drag?.kind === "move" && state.drag.toggle) {
    const c = findComponent(state.circuit, state.drag.id);
    if (c) {
      toggleInput(state.circuit, c.id);
      persist();
      recordTrace();
      refresh(`${c.label} = ${c.state}`);
    }
  } else if (state.drag?.kind === "move") {
    persist();
  }
  state.drag = null;
}

function zoomAt(factor, cx, cy) {
  const rect = svg.getBoundingClientRect();
  const sx = cx ?? rect.width / 2;
  const sy = cy ?? rect.height / 2;
  const wx = (sx - state.panX) / state.zoom;
  const wy = (sy - state.panY) / state.zoom;
  state.zoom = Math.min(2.8, Math.max(0.35, state.zoom * factor));
  state.panX = sx - wx * state.zoom;
  state.panY = sy - wy * state.zoom;
  applyWorldTransform();
}

async function exportPng() {
  const clone = svg.cloneNode(true);
  const clonedWorld = clone.querySelector("#world");
  if (clonedWorld) clonedWorld.removeAttribute("transform");
  const box = world.getBBox();
  const pad = 40;
  const width = Math.max(640, Math.ceil(box.width + pad * 2));
  const height = Math.max(400, Math.ceil(box.height + pad * 2));
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.setAttribute("viewBox", `${box.x - pad} ${box.y - pad} ${width} ${height}`);
  const bg = clone.querySelector("#grid-bg");
  if (bg) {
    bg.setAttribute("x", String(box.x - pad));
    bg.setAttribute("y", String(box.y - pad));
    bg.setAttribute("width", String(width));
    bg.setAttribute("height", String(height));
    bg.setAttribute("fill", "#08141e");
  }
  const xml = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = url;
  });
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#08141e";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0);
  URL.revokeObjectURL(url);
  const png = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  triggerDownload(png, `${state.circuit.name || "circuit"}.png`);
  setStatus("已导出 PNG 原理图");
}

function bindUi() {
  const palette = document.getElementById("palette-list");
  for (const [type, name] of PALETTE) {
    const item = document.createElement("div");
    item.className = "palette-item";
    item.draggable = true;
    item.dataset.type = type;
    item.innerHTML = `<span>${name}</span><small>${type}</small>`;
    item.addEventListener("click", () => {
      state.placing = type;
      document.querySelectorAll(".palette-item").forEach((n) => n.classList.remove("active"));
      item.classList.add("active");
      setStatus(`单击画布放置 ${name}`);
    });
    item.addEventListener("dragstart", (event) => {
      event.dataTransfer.setData("text/plain", type);
    });
    palette.append(item);
  }

  const presetSelect = document.getElementById("preset-select");
  for (const preset of PRESETS) {
    const opt = document.createElement("option");
    opt.value = preset.id;
    opt.textContent = preset.name;
    presetSelect.append(opt);
  }
  presetSelect.addEventListener("change", () => {
    if (!presetSelect.value) return;
    loadCircuit(loadPreset(presetSelect.value), `已加载预设：${presetSelect.selectedOptions[0].textContent}`);
  });

  svg.addEventListener("pointerdown", onPointerDown);
  svg.addEventListener("pointermove", onPointerMove);
  svg.addEventListener("pointerup", onPointerUp);
  svg.addEventListener("dragover", (event) => event.preventDefault());
  svg.addEventListener("drop", (event) => {
    event.preventDefault();
    const type = event.dataTransfer.getData("text/plain");
    if (!type) return;
    const { x, y } = clientToWorld(event);
    placeComponent(type, x, y);
  });
  svg.addEventListener("wheel", (event) => {
    event.preventDefault();
    const rect = svg.getBoundingClientRect();
    zoomAt(event.deltaY < 0 ? 1.08 : 0.92, event.clientX - rect.left, event.clientY - rect.top);
  }, { passive: false });

  document.getElementById("btn-play").addEventListener("click", () => {
    state.playing = !state.playing;
    refresh(state.playing ? "仿真运行中" : "仿真已暂停");
  });
  document.getElementById("btn-step").addEventListener("click", () => {
    state.lastSettle = stepTick(state.circuit, state.speed);
    persist();
    recordTrace();
    refresh("已单步推进");
  });
  document.getElementById("btn-reset").addEventListener("click", () => {
    state.lastSettle = resetSimulation(state.circuit, state.speed);
    state.traces = [];
    persist();
    recordTrace();
    refresh("仿真已复位");
  });
  document.getElementById("speed").addEventListener("input", (event) => {
    state.speed = Number(event.target.value);
    refresh();
  });
  document.getElementById("btn-undo").addEventListener("click", () => {
    const prev = history.undo();
    if (!prev) return;
    state.circuit = prev;
    settleWithPowerOn(state.circuit);
    persist();
    refresh("已撤销");
  });
  document.getElementById("btn-redo").addEventListener("click", () => {
    const next = history.redo();
    if (!next) return;
    state.circuit = next;
    settleWithPowerOn(state.circuit);
    persist();
    refresh("已重做");
  });
  document.getElementById("btn-delete").addEventListener("click", deleteSelection);
  document.getElementById("btn-export-json").addEventListener("click", () => {
    downloadJson(state.circuit);
    setStatus("已导出 JSON");
  });
  document.getElementById("btn-import-json").addEventListener("click", () => {
    document.getElementById("file-json").click();
  });
  document.getElementById("file-json").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      loadCircuit(await readJsonFile(file), "已导入 JSON 电路");
    } catch (err) {
      setStatus(`导入失败：${err.message}`);
    }
    event.target.value = "";
  });
  document.getElementById("btn-export-png").addEventListener("click", () => {
    exportPng().catch((err) => setStatus(`PNG 导出失败：${err.message}`));
  });
  document.getElementById("btn-clear").addEventListener("click", () => {
    loadCircuit(createCircuit("未命名电路"), "画布已清空");
  });
  document.getElementById("btn-zoom-in").addEventListener("click", () => zoomAt(1.12));
  document.getElementById("btn-zoom-out").addEventListener("click", () => zoomAt(0.9));
  document.getElementById("btn-zoom-reset").addEventListener("click", () => {
    state.zoom = 1;
    state.panX = 40;
    state.panY = 30;
    applyWorldTransform();
  });

  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
      document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById(`panel-${tab.dataset.tab}`).classList.add("active");
      if (tab.dataset.tab === "wave") drawWaveform(document.getElementById("wave-canvas"), state.traces);
    });
  });

  window.addEventListener("keydown", (event) => {
    if (event.target.matches("input, textarea, select")) return;
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      deleteSelection();
    } else if (event.key === "Escape") {
      state.wireFrom = null;
      state.preview = null;
      state.placing = null;
      refresh("已取消当前操作");
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      document.getElementById(event.shiftKey ? "btn-redo" : "btn-undo").click();
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
      event.preventDefault();
      document.getElementById("btn-redo").click();
    } else if (event.code === "Space") {
      event.preventDefault();
      document.getElementById("btn-play").click();
    }
  });

  const hint = document.getElementById("hint");
  if (!hintDismissed()) hint.hidden = false;
  document.getElementById("btn-dismiss-hint").addEventListener("click", () => {
    hint.hidden = true;
    dismissHint();
  });
}

function loop() {
  if (state.playing) {
    const now = performance.now();
    if (!loop.last) loop.last = now;
    const interval = 1000 / state.speed;
    if (now - loop.last >= interval) {
      loop.last = now;
      state.lastSettle = stepTick(state.circuit, state.speed);
      recordTrace();
      refresh();
    }
  } else {
    loop.last = 0;
  }
  requestAnimationFrame(loop);
}

bindUi();
const saved = loadLocal();
if (saved && saved.components.length) {
  loadCircuit(saved, "已从本地存储恢复电路");
} else {
  loadCircuit(loadPreset("half-adder"), "已加载半加器示例");
}
loop();
