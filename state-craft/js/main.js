import {
  analyzeMachine,
  cloneMachine,
  createEmptyMachine,
  createId,
  createRuntime,
  evaluateGuard,
  findInitialState,
  listAvailableEvents,
  parseEventScript,
  parseGuard,
  parseActions,
  resetRuntime,
  serializeMachine,
  stepEvent,
  uniqueStateName,
  validateMachine,
} from "./engine.js";
import { exportJavaScript, exportMermaid, exportSvg } from "./export.js";
import { hitState, screenToWorld } from "./geometry.js";
import { createHistory, pushHistory, redoHistory, undoHistory } from "./history.js";
import { PRESETS, getPreset } from "./presets.js";
import { applyView, renderGraph } from "./render.js";
import { downloadText, loadLocal, parseMachineJson, readFileText, saveLocal } from "./storage.js";

const svg = document.getElementById("fsm-svg");
const world = document.getElementById("world");
const statusText = document.getElementById("status-text");
const statusMachine = document.getElementById("status-machine");

const ui = {
  tool: "select",
  selectedStateId: null,
  selectedTransitionId: null,
  connectFrom: null,
  cursor: null,
  pulseTransitionId: null,
  currentId: null,
  issueStateIds: new Set(),
};

const view = { x: 40, y: 30, scale: 1 };
const history = createHistory();
let machine = createEmptyMachine("交通信号灯");
let runtime = createRuntime(machine);
let scriptIndex = 0;
let playTimer = 0;
let drag = null;
let pinch = null;

function setStatus(text) {
  statusText.textContent = text;
}

function snapshot() {
  return serializeMachine(machine);
}

function commit(next, message) {
  pushHistory(history, snapshot());
  machine = next;
  persist();
  runtime = createRuntime(machine);
  scriptIndex = 0;
  refresh(message);
}

function persist() {
  try {
    saveLocal(machine);
  } catch {
    /* ignore quota errors */
  }
}

function loadInitial() {
  const stored = loadLocal();
  if (stored) {
    machine = stored;
  } else {
    machine = cloneMachine(PRESETS[0].machine);
    document.getElementById("event-script").value = PRESETS[0].script;
  }
  runtime = createRuntime(machine);
}

function currentStateName() {
  const state = machine.states.find((item) => item.id === runtime.currentId);
  return state ? state.name : "—";
}

function refresh(message) {
  const analysis = analyzeMachine(machine);
  ui.currentId = runtime.currentId;
  ui.issueStateIds = new Set(
    analysis.issues.filter((item) => item.stateId).map((item) => item.stateId),
  );
  renderGraph(world, machine, ui);
  applyView(world, view);
  statusMachine.textContent = machine.name;
  document.getElementById("current-state").textContent = currentStateName();
  document.getElementById("context-view").textContent = JSON.stringify(runtime.context, null, 2);
  document.getElementById("machine-name").value = machine.name;
  document.getElementById("machine-context").value = JSON.stringify(machine.context, null, 2);
  document.getElementById("mode-label").textContent = {
    select: "选择",
    add: "添加状态",
    connect: "连接转移",
    pan: "平移",
  }[ui.tool];
  renderEvents();
  renderInspector();
  renderAnalysis(analysis);
  renderLog();
  if (message) setStatus(message);
}

function renderEvents() {
  const box = document.getElementById("event-buttons");
  box.replaceChildren();
  const events = listAvailableEvents(machine, runtime);
  if (!events.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = runtime.currentId ? "当前没有可触发事件" : "请先设置初始态";
    box.append(empty);
    return;
  }
  for (const event of events) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = event;
    button.addEventListener("click", () => fireEvent(event));
    box.append(button);
  }
}

function renderInspector() {
  const empty = document.getElementById("inspect-empty");
  const stateForm = document.getElementById("state-form");
  const transitionForm = document.getElementById("transition-form");
  const state = machine.states.find((item) => item.id === ui.selectedStateId);
  const transition = machine.transitions.find((item) => item.id === ui.selectedTransitionId);
  empty.hidden = Boolean(state || transition);
  stateForm.hidden = !state;
  transitionForm.hidden = !transition;
  if (state) {
    document.getElementById("state-name").value = state.name;
    document.getElementById("state-kind").value = state.kind;
  }
  if (transition) {
    document.getElementById("transition-event").value = transition.event;
    document.getElementById("transition-guard").value = transition.guard;
    document.getElementById("transition-action").value = transition.action;
  }
}

function renderAnalysis(analysis = analyzeMachine(machine)) {
  const list = document.getElementById("issue-list");
  list.replaceChildren();
  if (!analysis.issues.length) {
    const item = document.createElement("li");
    item.textContent = "未发现不可达、死锁或非确定性冲突。";
    list.append(item);
    return;
  }
  for (const issue of analysis.issues) {
    const item = document.createElement("li");
    item.className = issue.severity;
    item.textContent = issue.message;
    list.append(item);
  }
}

function renderLog() {
  const list = document.getElementById("trace-log");
  list.replaceChildren();
  if (!runtime.trace.length) {
    const item = document.createElement("li");
    item.className = "muted";
    item.textContent = "还没有执行记录。";
    list.append(item);
    return;
  }
  for (const entry of runtime.trace) {
    const from = machine.states.find((state) => state.id === entry.from);
    const to = machine.states.find((state) => state.id === entry.to);
    const item = document.createElement("li");
    item.className = entry.ok ? "ok" : "bad";
    const time = new Date(entry.time).toLocaleTimeString("zh-CN", { hour12: false });
    item.textContent = `${time}  ${entry.event}  ${from ? from.name : "?"} → ${to ? to.name : "?"}  ${entry.message}`;
    list.append(item);
  }
}

function fireEvent(eventName) {
  const result = stepEvent(machine, runtime, eventName);
  if (result.transition) {
    ui.pulseTransitionId = result.transition.id;
    window.setTimeout(() => {
      ui.pulseTransitionId = null;
      refresh();
    }, 700);
  }
  refresh(result.ok ? `已触发 ${eventName}` : result.error);
  return result.ok;
}

function stopPlay() {
  if (playTimer) {
    window.clearInterval(playTimer);
    playTimer = 0;
  }
  document.getElementById("btn-play").textContent = "自动播放";
}

function stepScript() {
  const events = parseEventScript(document.getElementById("event-script").value);
  if (scriptIndex >= events.length) {
    stopPlay();
    setStatus("事件序列已执行完毕");
    return false;
  }
  const ok = fireEvent(events[scriptIndex]);
  scriptIndex += 1;
  if (!ok) stopPlay();
  return ok;
}

function addStateAt(x, y) {
  const next = cloneMachine(machine);
  const kind = next.states.some((state) => state.kind === "initial") ? "normal" : "initial";
  next.states.push({
    id: createId("s"),
    name: uniqueStateName(next, kind === "initial" ? "初始" : "状态"),
    kind,
    x,
    y,
  });
  commit(next, "已添加状态");
}

function connectStates(fromId, toId) {
  const next = cloneMachine(machine);
  next.transitions.push({
    id: createId("t"),
    from: fromId,
    to: toId,
    event: "事件",
    guard: "",
    action: "",
  });
  ui.selectedStateId = null;
  ui.selectedTransitionId = next.transitions.at(-1).id;
  ui.connectFrom = null;
  commit(next, "已添加转移，请在属性面板填写事件名");
  activateTab("inspect");
}

function deleteSelection() {
  if (ui.selectedTransitionId) {
    const next = cloneMachine(machine);
    next.transitions = next.transitions.filter((item) => item.id !== ui.selectedTransitionId);
    ui.selectedTransitionId = null;
    commit(next, "已删除转移");
    return;
  }
  if (ui.selectedStateId) {
    const next = cloneMachine(machine);
    next.states = next.states.filter((item) => item.id !== ui.selectedStateId);
    next.transitions = next.transitions.filter(
      (item) => item.from !== ui.selectedStateId && item.to !== ui.selectedStateId,
    );
    if (next.states.length && !next.states.some((state) => state.kind === "initial")) {
      next.states[0].kind = "initial";
    }
    ui.selectedStateId = null;
    commit(next, "已删除状态");
  }
}

function activateTab(name) {
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.tab === name);
  });
  document.querySelectorAll(".panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `panel-${name}`);
  });
}

function pointerWorld(event) {
  return screenToWorld(svg, event.clientX, event.clientY, view);
}

function findStateAt(point) {
  for (let i = machine.states.length - 1; i >= 0; i -= 1) {
    if (hitState(machine.states[i], point.x, point.y)) return machine.states[i];
  }
  return null;
}

function onPointerDown(event) {
  if (event.pointerType === "touch" && event.isPrimary === false) return;
  svg.setPointerCapture(event.pointerId);
  const point = pointerWorld(event);
  const state = findStateAt(point);
  const edge = event.target.closest?.("[data-transition-id]");

  if (ui.tool === "add") {
    addStateAt(point.x, point.y);
    return;
  }
  if (ui.tool === "connect") {
    if (!state) {
      ui.connectFrom = null;
      refresh("请点击一个状态作为起点");
      return;
    }
    if (!ui.connectFrom) {
      ui.connectFrom = state.id;
      ui.cursor = point;
      refresh(`已选择起点 ${state.name}，再点终点`);
      return;
    }
    connectStates(ui.connectFrom, state.id);
    return;
  }
  if (ui.tool === "pan" || (!state && !edge)) {
    drag = { type: "pan", x: event.clientX, y: event.clientY, vx: view.x, vy: view.y };
    ui.selectedStateId = state ? ui.selectedStateId : null;
    if (!state && !edge) {
      ui.selectedStateId = null;
      ui.selectedTransitionId = null;
    }
    refresh();
    return;
  }
  if (edge) {
    ui.selectedTransitionId = edge.getAttribute("data-transition-id");
    ui.selectedStateId = null;
    refresh();
    activateTab("inspect");
    return;
  }
  if (state) {
    ui.selectedStateId = state.id;
    ui.selectedTransitionId = null;
    drag = {
      type: "state",
      id: state.id,
      dx: point.x - state.x,
      dy: point.y - state.y,
      moved: false,
      before: snapshot(),
    };
    refresh();
  }
}

function onPointerMove(event) {
  const point = pointerWorld(event);
  if (ui.connectFrom) {
    ui.cursor = point;
    renderGraph(world, machine, ui);
    applyView(world, view);
  }
  if (!drag) return;
  if (drag.type === "pan") {
    view.x = drag.vx + (event.clientX - drag.x);
    view.y = drag.vy + (event.clientY - drag.y);
    applyView(world, view);
    return;
  }
  if (drag.type === "state") {
    const state = machine.states.find((item) => item.id === drag.id);
    if (!state) return;
    state.x = point.x - drag.dx;
    state.y = point.y - drag.dy;
    drag.moved = true;
    renderGraph(world, machine, ui);
    applyView(world, view);
  }
}

function onPointerUp() {
  if (drag?.type === "state" && drag.moved) {
    pushHistory(history, drag.before);
    persist();
    setStatus("已移动状态");
  }
  drag = null;
}

function fitView() {
  const rect = svg.getBoundingClientRect();
  if (!machine.states.length || rect.width < 40 || rect.height < 40) {
    view.x = 40;
    view.y = 30;
    view.scale = 1;
    applyView(world, view);
    return;
  }
  const pad = 96;
  const xs = machine.states.map((state) => state.x);
  const ys = machine.states.map((state) => state.y);
  const minX = Math.min(...xs) - pad;
  const maxX = Math.max(...xs) + pad;
  const minY = Math.min(...ys) - pad;
  const maxY = Math.max(...ys) + pad;
  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);
  const scale = Math.min(1.2, Math.max(0.35, Math.min(rect.width / width, rect.height / height)));
  view.scale = scale;
  view.x = (rect.width - width * scale) / 2 - minX * scale;
  view.y = (rect.height - height * scale) / 2 - minY * scale;
  applyView(world, view);
}

function zoomAt(factor, cx, cy) {
  const next = Math.min(2.4, Math.max(0.4, view.scale * factor));
  const rect = svg.getBoundingClientRect();
  const x = cx - rect.left;
  const y = cy - rect.top;
  view.x = x - ((x - view.x) * next) / view.scale;
  view.y = y - ((y - view.y) * next) / view.scale;
  view.scale = next;
  applyView(world, view);
}

function showExport(title, text) {
  document.getElementById("export-title").textContent = title;
  document.getElementById("export-text").value = text;
  document.getElementById("export-dialog").showModal();
}

async function exportPng() {
  const svgText = exportSvg(machine);
  const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const image = new Image();
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
    image.src = url;
  });
  const canvas = document.createElement("canvas");
  canvas.width = image.width || 800;
  canvas.height = image.height || 600;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#121a24";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0);
  URL.revokeObjectURL(url);
  canvas.toBlob((png) => {
    if (!png) return;
    const href = URL.createObjectURL(png);
    const link = document.createElement("a");
    link.href = href;
    link.download = `${machine.name || "state-craft"}.png`;
    link.click();
    URL.revokeObjectURL(href);
  });
}

function bind() {
  document.querySelectorAll("[data-tool]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.tool = button.dataset.tool;
      ui.connectFrom = null;
      document.querySelectorAll("[data-tool]").forEach((item) => {
        item.classList.toggle("active", item === button);
      });
      refresh();
    });
  });

  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => activateTab(tab.dataset.tab));
  });

  document.getElementById("btn-undo").addEventListener("click", () => {
    const prev = undoHistory(history, snapshot());
    if (!prev) return;
    machine = parseMachineJson(prev).machine;
    runtime = createRuntime(machine);
    persist();
    refresh("已撤销");
  });
  document.getElementById("btn-redo").addEventListener("click", () => {
    const next = redoHistory(history, snapshot());
    if (!next) return;
    machine = parseMachineJson(next).machine;
    runtime = createRuntime(machine);
    persist();
    refresh("已重做");
  });
  document.getElementById("btn-delete").addEventListener("click", deleteSelection);
  document.getElementById("btn-dismiss-hint").addEventListener("click", () => {
    document.getElementById("hint").hidden = true;
  });

  const presetSelect = document.getElementById("preset-select");
  for (const preset of PRESETS) {
    const option = document.createElement("option");
    option.value = preset.id;
    option.textContent = preset.title;
    presetSelect.append(option);
  }
  presetSelect.addEventListener("change", () => {
    const preset = getPreset(presetSelect.value);
    if (!preset) return;
    document.getElementById("event-script").value = preset.script;
    commit(cloneMachine(preset.machine), `已载入预设：${preset.title}`);
    fitView();
  });

  document.getElementById("btn-save").addEventListener("click", () => {
    downloadText(`${machine.name || "state-craft"}.json`, serializeMachine(machine));
    setStatus("已导出 JSON");
  });
  document.getElementById("btn-load").addEventListener("click", () => {
    document.getElementById("file-json").click();
  });
  document.getElementById("file-json").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const parsed = parseMachineJson(await readFileText(file));
    if (!parsed.ok) {
      setStatus(parsed.errors.join("；"));
      return;
    }
    commit(parsed.machine, "已载入 JSON");
    fitView();
  });
  document.getElementById("btn-export-mermaid").addEventListener("click", () => {
    showExport("Mermaid stateDiagram-v2", exportMermaid(machine));
  });
  document.getElementById("btn-export-js").addEventListener("click", () => {
    showExport("独立 JS 状态机", exportJavaScript(machine));
  });
  document.getElementById("btn-export-svg").addEventListener("click", () => {
    downloadText(`${machine.name || "state-craft"}.svg`, exportSvg(machine), "image/svg+xml");
    setStatus("已导出 SVG");
  });
  document.getElementById("btn-export-png").addEventListener("click", () => {
    exportPng().then(() => setStatus("已导出 PNG")).catch(() => setStatus("PNG 导出失败"));
  });
  document.getElementById("btn-copy-export").addEventListener("click", async () => {
    await navigator.clipboard.writeText(document.getElementById("export-text").value);
    setStatus("已复制导出内容");
  });
  document.getElementById("btn-clear").addEventListener("click", () => {
    commit(createEmptyMachine("未命名状态机"), "已清空画布");
    fitView();
  });

  document.getElementById("btn-step").addEventListener("click", stepScript);
  document.getElementById("btn-play").addEventListener("click", () => {
    if (playTimer) {
      stopPlay();
      return;
    }
    document.getElementById("btn-play").textContent = "暂停";
    playTimer = window.setInterval(() => {
      if (!stepScript()) stopPlay();
    }, 800);
  });
  document.getElementById("btn-reset-sim").addEventListener("click", () => {
    stopPlay();
    resetRuntime(machine, runtime);
    scriptIndex = 0;
    refresh("仿真已复位");
  });
  document.getElementById("btn-analyze").addEventListener("click", () => {
    renderAnalysis();
    setStatus("分析完成");
  });

  document.getElementById("state-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const state = machine.states.find((item) => item.id === ui.selectedStateId);
    if (!state) return;
    const next = cloneMachine(machine);
    const target = next.states.find((item) => item.id === state.id);
    target.name = document.getElementById("state-name").value.trim() || target.name;
    const kind = document.getElementById("state-kind").value;
    if (kind === "initial") {
      for (const item of next.states) {
        if (item.kind === "initial") item.kind = "normal";
      }
    }
    target.kind = kind;
    commit(next, "已更新状态");
  });

  document.getElementById("transition-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const transition = machine.transitions.find((item) => item.id === ui.selectedTransitionId);
    if (!transition) return;
    const eventName = document.getElementById("transition-event").value.trim();
    const guard = document.getElementById("transition-guard").value.trim();
    const action = document.getElementById("transition-action").value.trim();
    if (!eventName) {
      setStatus("事件名不能为空");
      return;
    }
    try {
      if (guard) parseGuard(guard);
      if (action) parseActions(action);
      if (guard) evaluateGuard(guard, machine.context);
    } catch (err) {
      setStatus(err.message);
      return;
    }
    const next = cloneMachine(machine);
    const target = next.transitions.find((item) => item.id === transition.id);
    target.event = eventName;
    target.guard = guard;
    target.action = action;
    commit(next, "已更新转移");
  });

  document.getElementById("machine-form").addEventListener("submit", (event) => {
    event.preventDefault();
    let context;
    try {
      context = JSON.parse(document.getElementById("machine-context").value || "{}");
    } catch {
      setStatus("上下文 JSON 无法解析");
      return;
    }
    const next = cloneMachine(machine);
    next.name = document.getElementById("machine-name").value.trim() || next.name;
    next.context = context;
    const checked = validateMachine(next);
    if (!checked.ok) {
      setStatus(checked.errors.join("；"));
      return;
    }
    commit(checked.machine, "已更新机器设置");
  });

  document.getElementById("btn-zoom-in").addEventListener("click", () => {
    const rect = svg.getBoundingClientRect();
    zoomAt(1.12, rect.left + rect.width / 2, rect.top + rect.height / 2);
  });
  document.getElementById("btn-zoom-out").addEventListener("click", () => {
    const rect = svg.getBoundingClientRect();
    zoomAt(0.9, rect.left + rect.width / 2, rect.top + rect.height / 2);
  });
  document.getElementById("btn-zoom-reset").addEventListener("click", () => {
    fitView();
  });

  svg.addEventListener("pointerdown", onPointerDown);
  svg.addEventListener("pointermove", onPointerMove);
  svg.addEventListener("pointerup", onPointerUp);
  svg.addEventListener("pointercancel", onPointerUp);
  svg.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoomAt(event.deltaY < 0 ? 1.08 : 0.92, event.clientX, event.clientY);
  }, { passive: false });
  svg.addEventListener("dblclick", (event) => {
    const state = findStateAt(pointerWorld(event));
    if (!state) return;
    ui.selectedStateId = state.id;
    ui.selectedTransitionId = null;
    activateTab("inspect");
    refresh();
    document.getElementById("state-name").focus();
  });

  svg.addEventListener("touchstart", (event) => {
    if (event.touches.length === 2) {
      const [a, b] = event.touches;
      pinch = {
        dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        cx: (a.clientX + b.clientX) / 2,
        cy: (a.clientY + b.clientY) / 2,
      };
    }
  }, { passive: true });
  svg.addEventListener("touchmove", (event) => {
    if (event.touches.length === 2 && pinch) {
      event.preventDefault();
      const [a, b] = event.touches;
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      zoomAt(dist / pinch.dist, pinch.cx, pinch.cy);
      pinch.dist = dist;
    }
  }, { passive: false });
  svg.addEventListener("touchend", () => {
    pinch = null;
  });

  window.addEventListener("keydown", (event) => {
    if (event.target.matches("input, textarea, select")) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      document.getElementById(event.shiftKey ? "btn-redo" : "btn-undo").click();
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
      event.preventDefault();
      document.getElementById("btn-redo").click();
    } else if (event.key === "Delete" || event.key === "Backspace") {
      deleteSelection();
    } else if (event.key === "Escape") {
      ui.connectFrom = null;
      refresh("已取消连接");
    }
  });
}

loadInitial();
if (!document.getElementById("event-script").value) {
  const preset = PRESETS.find((item) => item.machine.name === machine.name);
  if (preset) document.getElementById("event-script").value = preset.script;
}
bind();
refresh("就绪");
requestAnimationFrame(() => fitView());
window.addEventListener("resize", () => fitView());
if (!findInitialState(machine) && machine.states.length) {
  setStatus("当前图缺少初始态");
}
