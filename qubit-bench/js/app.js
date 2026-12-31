import {
  ALL_GATES,
  MULTI_GATES,
  ROTATION_GATES,
  SINGLE_GATES,
  probabilities,
  sampleShots,
  simulateCircuit,
} from "./simulator.js";
import {
  cloneCircuit,
  createCircuit,
  findGateAt,
  makeMulti,
  makeSingle,
  parseCircuit,
  placeGate,
  removeGateAt,
  serializeCircuit,
  setInitialBit,
  setQubitCount,
  updateGateTheta,
  usedColumnCount,
} from "./circuit.js";
import { PRESETS } from "./presets.js";
import { createHistory, pushHistory, redoHistory, undoHistory } from "./history.js";
import { downloadCanvas, downloadText, loadLocal, readFileText, saveLocal } from "./storage.js";
import { attachBlochDrag } from "./bloch.js";
import {
  drawBackground,
  drawBlochGrid,
  drawHistogram,
  exportPng,
  renderAmplitudeTable,
  renderCircuitDom,
} from "./render.js";

const paletteEl = document.getElementById("palette");
const circuitRoot = document.getElementById("circuitRoot");
const ampRoot = document.getElementById("ampRoot");
const blochGrid = document.getElementById("blochGrid");
const histCanvas = document.getElementById("histCanvas");
const bgCanvas = document.getElementById("bg");
const statusBar = document.getElementById("statusBar");
const presetBar = document.getElementById("presetBar");
const presetExplain = document.getElementById("presetExplain");
const angleBox = document.getElementById("angleBox");
const thetaInput = document.getElementById("thetaInput");
const entangleBox = document.getElementById("entangleBox");
const sliceLabel = document.getElementById("sliceLabel");
const playheadLabel = document.getElementById("playheadLabel");
const shotSummary = document.getElementById("shotSummary");

const ui = {
  selectedGate: "H",
  pendingMulti: null,
  selectedCell: null,
  slice: 0,
  playhead: 0,
  shots: null,
  presetId: null,
  view: { yaw: 0.7, pitch: 0.42 },
};

let circuit = createCircuit(2);
let history = createHistory();
let blochCanvases = [];

function setStatus(text) {
  statusBar.textContent = text;
}

function snapshot() {
  return cloneCircuit(circuit);
}

function commit(next, message) {
  history = pushHistory(history, snapshot());
  circuit = next;
  ui.pendingMulti = null;
  ui.shots = null;
  const evolved = usedColumnCount(circuit);
  ui.playhead = evolved;
  ui.slice = evolved;
  clampPlayhead();
  persist();
  render();
  if (message) setStatus(message);
}

function persist() {
  try {
    saveLocal(circuit);
  } catch {
    /* ignore quota / private mode */
  }
}

function clampPlayhead() {
  const max = circuit.columns.length;
  ui.playhead = Math.max(0, Math.min(ui.playhead, max));
  ui.slice = Math.max(0, Math.min(ui.slice, max));
}

function currentInspection() {
  const sim = simulateCircuit(circuit, ui.slice);
  return sim.slices.at(-1);
}

function renderPalette() {
  paletteEl.innerHTML = "";
  for (const type of ALL_GATES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `gate-btn gate-${type.toLowerCase()}${ui.selectedGate === type ? " active" : ""}`;
    btn.textContent = type;
    btn.draggable = true;
    btn.dataset.gate = type;
    btn.addEventListener("click", () => {
      ui.selectedGate = type;
      ui.pendingMulti = null;
      angleBox.hidden = !ROTATION_GATES.includes(type);
      renderPalette();
    });
    btn.addEventListener("dragstart", (event) => {
      ui.selectedGate = type;
      event.dataTransfer.setData("text/plain", type);
    });
    paletteEl.appendChild(btn);
  }
  angleBox.hidden = !ROTATION_GATES.includes(ui.selectedGate);
}

function renderPresets() {
  presetBar.innerHTML = "";
  for (const preset of PRESETS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "preset-card" + (ui.presetId === preset.id ? " active" : "");
    btn.innerHTML = `<strong>${preset.name}</strong><span>${preset.subtitle}</span>`;
    btn.addEventListener("click", () => loadPreset(preset.id));
    presetBar.appendChild(btn);
  }
}

function loadPreset(id) {
  const preset = PRESETS.find((item) => item.id === id);
  if (!preset) return;
  ui.presetId = id;
  ui.playhead = preset.circuit.columns.filter((col) => col.length).length;
  ui.slice = ui.playhead;
  commit(cloneCircuit(preset.circuit), `已载入预设：${preset.name}`);
  presetExplain.textContent = `${preset.summary} ${preset.detail}`;
  document.querySelectorAll("#qubitSeg button").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.qubits) === circuit.nQubits);
  });
}

function ensureBlochCanvases() {
  blochGrid.innerHTML = "";
  blochCanvases = [];
  for (let q = 0; q < circuit.nQubits; q += 1) {
    const canvas = document.createElement("canvas");
    canvas.width = 220;
    canvas.height = 150;
    attachBlochDrag(canvas, ui.view, () => renderBloch());
    blochGrid.appendChild(canvas);
    blochCanvases.push(canvas);
  }
}

function renderBloch() {
  const inspection = currentInspection();
  drawBlochGrid(blochCanvases, inspection.bloch, ui.view);
}

function render() {
  renderCircuitDom(circuitRoot, circuit, ui);
  bindCircuitEvents();
  const inspection = currentInspection();
  sliceLabel.textContent = ui.slice === 0 ? "∣ψ₀⟩ 初态" : `∣ψ${ui.slice}⟩`;
  playheadLabel.textContent = `演化到第 ${ui.playhead} 列`;
  const ent = inspection.entanglement;
  entangleBox.innerHTML = `<strong>纠缠指示：${ent.label}</strong><br>最低纯度 ${ent.minPurity.toFixed(3)} · 平均纯度 ${ent.meanPurity.toFixed(3)} · 归一化 ${inspection.normSquared.toFixed(6)}`;
  renderAmplitudeTable(ampRoot, inspection);
  if (blochCanvases.length !== circuit.nQubits) ensureBlochCanvases();
  renderBloch();
  const probs = probabilities(simulateCircuit(circuit, ui.playhead).state);
  drawHistogram(histCanvas, probs, ui.shots);
  document.getElementById("btnUndo").disabled = history.past.length === 0;
  document.getElementById("btnRedo").disabled = history.future.length === 0;
}

function bindCircuitEvents() {
  circuitRoot.querySelectorAll(".slice-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.slice = Number(btn.dataset.slice);
      ui.playhead = ui.slice;
      ui.shots = null;
      render();
      setStatus(`逐列透视：查看第 ${ui.slice} 列之后的态矢量`);
    });
  });

  circuitRoot.querySelectorAll(".init-bit").forEach((btn) => {
    btn.addEventListener("click", () => {
      const q = Number(btn.dataset.qubit);
      const nextBit = circuit.initial[q] === "0";
      ui.presetId = null;
      commit(setInitialBit(circuit, q, nextBit), `已将 q${q} 初态设为 |${nextBit ? 1 : 0}⟩`);
    });
  });

  circuitRoot.querySelectorAll(".wire-cell").forEach((cell) => {
    cell.addEventListener("dragover", (event) => event.preventDefault());
    cell.addEventListener("drop", (event) => {
      event.preventDefault();
      const type = event.dataTransfer.getData("text/plain") || ui.selectedGate;
      ui.selectedGate = type;
      handleCell(Number(cell.dataset.col), Number(cell.dataset.qubit));
    });
    cell.addEventListener("click", () => {
      handleCell(Number(cell.dataset.col), Number(cell.dataset.qubit));
    });
  });
}

function handleCell(col, qubit) {
  const existing = findGateAt(circuit, col, qubit);
  if (existing && !ui.pendingMulti) {
    ui.selectedCell = { col, qubit };
    if (ROTATION_GATES.includes(existing.type)) {
      ui.selectedGate = existing.type;
      thetaInput.value = String(existing.theta ?? Math.PI / 2);
      angleBox.hidden = false;
      renderPalette();
    }
    render();
    setStatus(`已选中 t${col + 1} 的 ${existing.type}，可改角度或删除`);
    return;
  }

  const type = ui.selectedGate;
  if (!type) {
    setStatus("请先选择一个量子门");
    return;
  }

  if (SINGLE_GATES.includes(type)) {
    try {
      const theta = Number(thetaInput.value);
      ui.presetId = null;
      commit(placeGate(circuit, col, makeSingle(type, qubit, theta)), `已放置 ${type} 到 q${qubit} / t${col + 1}`);
    } catch (error) {
      setStatus(error.message);
    }
    return;
  }

  if (MULTI_GATES.includes(type)) {
    if (!ui.pendingMulti) {
      ui.pendingMulti = { type, col, qubit };
      render();
      setStatus(`${type}：已选择 q${qubit}，请再点同一列的另一比特`);
      return;
    }
    if (ui.pendingMulti.col !== col) {
      ui.pendingMulti = { type, col, qubit };
      render();
      setStatus("多比特门必须放在同一列，已重新选择起点");
      return;
    }
    if (ui.pendingMulti.qubit === qubit) {
      ui.pendingMulti = null;
      render();
      setStatus("已取消多比特门放置");
      return;
    }
    try {
      const gate = makeMulti(type, ui.pendingMulti.qubit, qubit);
      ui.presetId = null;
      commit(placeGate(circuit, col, gate), `已放置 ${type}（q${ui.pendingMulti.qubit} → q${qubit}）`);
    } catch (error) {
      ui.pendingMulti = null;
      setStatus(error.message);
      render();
    }
  }
}

function bindChrome() {
  document.getElementById("qubitSeg").addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-qubits]");
    if (!btn) return;
    const n = Number(btn.dataset.qubits);
    document.querySelectorAll("#qubitSeg button").forEach((item) => item.classList.toggle("active", item === btn));
    ui.presetId = null;
    ui.playhead = 0;
    ui.slice = 0;
    commit(setQubitCount(circuit, n), `已切换为 ${n} 量子比特`);
    ensureBlochCanvases();
    render();
  });

  document.getElementById("btnUndo").addEventListener("click", () => {
    const result = undoHistory(history, snapshot());
    if (!result.changed) return;
    history = result.history;
    circuit = result.current;
    ui.playhead = usedColumnCount(circuit);
    ui.slice = ui.playhead;
    persist();
    render();
    setStatus("已撤销");
  });
  document.getElementById("btnRedo").addEventListener("click", () => {
    const result = redoHistory(history, snapshot());
    if (!result.changed) return;
    history = result.history;
    circuit = result.current;
    ui.playhead = usedColumnCount(circuit);
    ui.slice = ui.playhead;
    persist();
    render();
    setStatus("已重做");
  });
  document.getElementById("btnStepBack").addEventListener("click", () => {
    ui.playhead = Math.max(0, ui.playhead - 1);
    ui.slice = ui.playhead;
    ui.shots = null;
    render();
  });
  document.getElementById("btnStepFwd").addEventListener("click", () => {
    ui.playhead = Math.min(circuit.columns.length, ui.playhead + 1);
    ui.slice = ui.playhead;
    ui.shots = null;
    render();
  });
  document.getElementById("btnClear").addEventListener("click", () => {
    ui.presetId = null;
    ui.playhead = 0;
    ui.slice = 0;
    commit(createCircuit(circuit.nQubits, circuit.initial), "电路已清空");
  });
  document.getElementById("btnSave").addEventListener("click", () => {
    downloadText("qubit-bench-circuit.json", serializeCircuit(circuit));
    setStatus("已下载电路 JSON");
  });
  document.getElementById("fileLoad").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await readFileText(file);
      const loaded = parseCircuit(text);
      ui.presetId = null;
      commit(loaded, "JSON 电路已载入并通过校验");
      document.querySelectorAll("#qubitSeg button").forEach((btn) => {
        btn.classList.toggle("active", Number(btn.dataset.qubits) === circuit.nQubits);
      });
    } catch (error) {
      setStatus(`载入失败：${error.message}`);
    }
  });
  document.getElementById("btnPng").addEventListener("click", () => {
    const inspection = currentInspection();
    const sim = simulateCircuit(circuit, ui.playhead);
    const canvas = exportPng({
      circuit,
      inspection,
      probabilities: probabilities(sim.state),
      shots: ui.shots,
      bloch: inspection.bloch,
      view: ui.view,
    });
    downloadCanvas(canvas, "qubit-bench.png");
    setStatus("已导出 PNG");
  });

  thetaInput.addEventListener("change", () => {
    const theta = Number(thetaInput.value);
    if (!Number.isFinite(theta)) return;
    setStatus(`当前旋转角 θ = ${theta}`);
  });
  document.getElementById("btnApplyTheta").addEventListener("click", () => {
    if (!ui.selectedCell) {
      setStatus("请先点击一个已放置的旋转门");
      return;
    }
    const theta = Number(thetaInput.value);
    try {
      ui.presetId = null;
      commit(
        updateGateTheta(circuit, ui.selectedCell.col, ui.selectedCell.qubit, theta),
        `已更新旋转角为 ${theta}`,
      );
    } catch (error) {
      setStatus(error.message);
    }
  });
  document.getElementById("btnDeleteGate").addEventListener("click", () => {
    if (!ui.selectedCell) {
      setStatus("请先点击一个已放置的门");
      return;
    }
    const { col, qubit } = ui.selectedCell;
    ui.selectedCell = null;
    ui.presetId = null;
    commit(removeGateAt(circuit, col, qubit), `已删除 t${col + 1} 上的门`);
  });
  document.querySelectorAll(".angle-presets button").forEach((btn) => {
    btn.addEventListener("click", () => {
      thetaInput.value = btn.dataset.theta;
    });
  });

  document.querySelectorAll("[data-shots]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const shots = Number(btn.dataset.shots);
      const seed = Number(document.getElementById("seedInput").value) || 1;
      const state = simulateCircuit(circuit, ui.playhead).state;
      ui.shots = sampleShots(state, shots, seed);
      const top = [...ui.shots.counts].sort((a, b) => b.count - a.count)[0];
      shotSummary.textContent = `种子 ${seed} · ${shots} 次采样 · 最多的是 ${top.ket}（${top.count} 次）`;
      render();
    });
  });

  window.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      document.getElementById(event.shiftKey ? "btnRedo" : "btnUndo").click();
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
      event.preventDefault();
      document.getElementById("btnRedo").click();
    }
    if (event.key === "ArrowRight") document.getElementById("btnStepFwd").click();
    if (event.key === "ArrowLeft") document.getElementById("btnStepBack").click();
    if (event.key === "Delete" || event.key === "Backspace") {
      if (event.target.matches("input, textarea")) return;
      document.getElementById("btnDeleteGate").click();
    }
  });

  window.addEventListener("resize", () => render());
}

function restore() {
  try {
    const loaded = loadLocal();
    if (loaded) {
      circuit = loaded;
      ui.playhead = usedColumnCount(circuit);
      ui.slice = ui.playhead;
      setStatus("已从本地存储恢复电路");
    }
  } catch {
    circuit = createCircuit(2);
  }
  document.querySelectorAll("#qubitSeg button").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.qubits) === circuit.nQubits);
  });
}

function animate(t) {
  drawBackground(bgCanvas, t);
  requestAnimationFrame(animate);
}

restore();
renderPalette();
renderPresets();
ensureBlochCanvases();
bindChrome();
render();
requestAnimationFrame(animate);
