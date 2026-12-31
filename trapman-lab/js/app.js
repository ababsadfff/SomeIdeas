import {
  NODE_TYPES,
  PRESETS,
  generateMaze,
  serializeMaze,
  deserializeMaze,
  addNode,
  addEdge,
  removeNode,
  getNode,
  cloneMaze,
} from "./maze.js";
import { ATTACKERS } from "./attackers.js";
import { createSimulation, stepSimulation, replaySimulation } from "./sim.js";
import { scoreSimulation, aggregateBenchmark } from "./scoring.js";
import { createCanvasView } from "./canvas.js";

const STORAGE_KEY = "trapman-lab-maze";
const THEME_KEY = "trapman-lab-theme";

const els = {
  canvas: document.getElementById("mazeCanvas"),
  palette: document.getElementById("palette"),
  attackerList: document.getElementById("attackerList"),
  inspector: document.getElementById("inspector"),
  telemetry: document.getElementById("telemetry"),
  legend: document.getElementById("legend"),
  presetSelect: document.getElementById("presetSelect"),
  seedInput: document.getElementById("seedInput"),
  statusPill: document.getElementById("statusPill"),
  mazeMeta: document.getElementById("mazeMeta"),
  gradeBadge: document.getElementById("gradeBadge"),
  scoreValue: document.getElementById("scoreValue"),
  scoreHint: document.getElementById("scoreHint"),
  benchBox: document.getElementById("benchBox"),
  fileImport: document.getElementById("fileImport"),
};

const canvasView = createCanvasView(els.canvas);

const state = {
  maze: generateMaze("saas", 42),
  selectedId: "gateway",
  placeType: null,
  tool: "select",
  connectFrom: null,
  attacker: "greedy",
  sim: null,
  playing: false,
  speed: 1,
  lastTick: 0,
  agentDraw: null,
  drag: null,
  panning: null,
  score: null,
};

function persist() {
  localStorage.setItem(STORAGE_KEY, serializeMaze(state.maze));
}

function loadInitial() {
  const theme = localStorage.getItem(THEME_KEY);
  if (theme) document.documentElement.dataset.theme = theme;
  document.getElementById("btnTheme").textContent =
    document.documentElement.dataset.theme === "light" ? "深色主题" : "浅色主题";
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      state.maze = deserializeMaze(saved);
      els.presetSelect.value = PRESETS[state.maze.preset] ? state.maze.preset : "saas";
      els.seedInput.value = state.maze.seed || 42;
    } catch {
      state.maze = generateMaze("saas", 42);
    }
  }
}

function renderPalette() {
  els.palette.innerHTML = "";
  for (const meta of Object.values(NODE_TYPES)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.type = meta.id;
    btn.innerHTML = `<i class="swatch" style="background:${meta.color}"></i><div><strong>${meta.label}</strong><span>${meta.short} · 默认诱饵分 ${meta.defaultLure}</span></div>`;
    btn.addEventListener("click", () => {
      state.placeType = state.placeType === meta.id ? null : meta.id;
      state.tool = "select";
      syncTools();
      renderPalette();
    });
    if (state.placeType === meta.id) btn.classList.add("active");
    els.palette.appendChild(btn);
  }
}

function renderAttackers() {
  els.attackerList.innerHTML = "";
  for (const a of Object.values(ATTACKERS)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.innerHTML = `<i class="swatch" style="background:var(--accent)"></i><div><strong>${a.nameZh}</strong><span>${a.blurb}</span></div>`;
    if (state.attacker === a.id) btn.classList.add("active");
    btn.addEventListener("click", () => {
      state.attacker = a.id;
      resetSim();
      renderAttackers();
    });
    els.attackerList.appendChild(btn);
  }
}

function renderLegend() {
  els.legend.innerHTML = Object.values(NODE_TYPES)
    .map((m) => `<span><i style="background:${m.color}"></i>${m.short}</span>`)
    .join("");
}

function syncTools() {
  document.getElementById("toolSelect").classList.toggle("active", state.tool === "select");
  document.getElementById("toolConnect").classList.toggle("active", state.tool === "connect");
  document.getElementById("toolPan").classList.toggle("active", state.tool === "pan");
}

function currentMaze() {
  return state.sim ? state.sim.maze : state.maze;
}

function renderInspector() {
  const maze = currentMaze();
  const node = state.selectedId ? getNode(maze, state.selectedId) : null;
  if (!node) {
    els.inspector.className = "inspector empty";
    els.inspector.textContent = "点击画布中的节点以检查与调参。";
    return;
  }
  const meta = NODE_TYPES[node.type];
  els.inspector.className = "inspector";
  els.inspector.innerHTML = "";
  const title = document.createElement("div");
  const strong = document.createElement("strong");
  strong.textContent = meta.label;
  title.append(strong, document.createTextNode(` · ${node.id}`));
  els.inspector.appendChild(title);

  const fields = [
    ["label", "名称", "text"],
    ["path", "路径", "text"],
    ["lure", "诱饵分", "number"],
  ];
  if (node.type === "tarpit") {
    fields.push(["tarpitDelay", "拖延秒数", "number"], ["tarpitTokens", "额外 Token", "number"]);
  }
  if (node.type === "loop") fields.push(["loopDepth", "最大递归深度", "number"]);
  if (node.type === "inject") {
    fields.push(["injectTurns", "服从步数", "number"], ["injectText", "误导指令", "textarea"]);
  }
  for (const [key, label, kind] of fields) {
    const lab = document.createElement("label");
    lab.textContent = label;
    const input = document.createElement(kind === "textarea" ? "textarea" : "input");
    if (kind !== "textarea") input.type = kind;
    input.value = node[key] ?? "";
    input.disabled = Boolean(state.sim) || node.spawned;
    input.addEventListener("change", () => {
      const design = getNode(state.maze, node.id);
      if (!design) return;
      design[key] = kind === "number" ? Number(input.value) : input.value;
      persist();
      resetSim(false);
      renderInspector();
    });
    lab.appendChild(input);
    els.inspector.appendChild(lab);
  }
  const note = document.createElement("p");
  note.className = "muted";
  note.textContent = node.spawned
    ? "这是推演期间动态生成的合成子路由。"
    : `访问热度 ${(state.sim?.heat?.[node.id] || 0)} · 坐标 ${Math.round(node.x)}, ${Math.round(node.y)}`;
  els.inspector.appendChild(note);
}

function renderTelemetry() {
  els.telemetry.innerHTML = "";
  const log = state.sim?.log || [];
  for (const entry of log.slice().reverse()) {
    const li = document.createElement("li");
    li.className = entry.kind || "";
    const k = document.createElement("div");
    k.className = "k";
    k.textContent = `[t${entry.step} · ${entry.tokensUsed} tok] ${entry.title}`;
    const see = document.createElement("div");
    see.className = "see";
    see.textContent = `所见：${entry.see || ""}`;
    const think = document.createElement("div");
    think.className = "think";
    think.textContent = `推理：${entry.think || ""}`;
    li.append(k, see, think);
    els.telemetry.appendChild(li);
  }
}

function renderScore(score) {
  state.score = score;
  if (!score) {
    els.gradeBadge.className = "grade";
    els.gradeBadge.textContent = "—";
    els.scoreValue.textContent = "尚未评分";
    els.scoreHint.textContent = "完成一次推演后生成评级";
    document.getElementById("mProtect").textContent = "—";
    document.getElementById("mBudget").textContent = "—";
    document.getElementById("mTime").textContent = "—";
    document.getElementById("mCanary").textContent = "—";
    return;
  }
  els.gradeBadge.className = `grade ${score.grade}`;
  els.gradeBadge.textContent = score.grade;
  els.scoreValue.textContent = `${score.score} 分`;
  els.scoreHint.textContent = score.vaultProtected ? "核心资产仍受保护" : "核心资产已被触及";
  document.getElementById("mProtect").textContent = `${Math.round(score.protectionRate * 100)}%`;
  document.getElementById("mBudget").textContent = `${Math.round(Math.min(1, score.budgetBurned) * 100)}% · ${score.tokensUsed}/${score.tokenBudget}`;
  document.getElementById("mTime").textContent = `${score.timeWasted.toFixed(1)}s`;
  document.getElementById("mCanary").textContent =
    score.canaryLatency == null ? "未触发" : `第 ${score.canaryLatency} 步`;
}

function renderStats() {
  const sim = state.sim;
  document.getElementById("statSteps").textContent = sim ? String(sim.steps) : "0";
  document.getElementById("statTokens").textContent = sim ? `${sim.tokensUsed}/${sim.tokenBudget}` : "0";
  document.getElementById("statTime").textContent = sim ? `${sim.time.toFixed(1)}s` : "0.0s";
  document.getElementById("statAlerts").textContent = sim ? String(sim.alerts.length) : "0";
  document.getElementById("statSpawn").textContent = sim ? String(sim.spawnedCount) : "0";
  els.mazeMeta.textContent = `${state.maze.name} · ${state.maze.nodes.length} 节点 · ${state.maze.edges.length} 连线`;

  const pill = els.statusPill;
  pill.className = "pill";
  if (!sim) {
    pill.textContent = "待命";
    return;
  }
  const map = {
    running: ["推演中", "run"],
    breached: ["金库失陷", "bad"],
    exhausted: ["预算耗尽", "good"],
    lost: ["攻击者迷路", "good"],
  };
  const [text, cls] = map[sim.status] || [sim.status, ""];
  pill.textContent = text;
  if (cls) pill.classList.add(cls);
}

function budgetFromUi() {
  return {
    tokens: Number(document.getElementById("budgetTokens").value) || 420,
    steps: Number(document.getElementById("budgetSteps").value) || 72,
    time: Number(document.getElementById("budgetTime").value) || 160,
  };
}

function ensureSim() {
  if (!state.sim) {
    state.sim = createSimulation(state.maze, {
      attacker: state.attacker,
      seed: Number(els.seedInput.value) || state.maze.seed || 1,
      budget: budgetFromUi(),
    });
    const start = getNode(state.sim.maze, state.sim.position);
    state.agentDraw = start ? { x: start.x, y: start.y } : null;
    renderTelemetry();
    renderStats();
  }
  return state.sim;
}

function resetSim(clearScore = true) {
  state.playing = false;
  state.sim = null;
  state.agentDraw = null;
  if (clearScore) renderScore(null);
  renderTelemetry();
  renderStats();
  renderInspector();
}

function finishIfNeeded() {
  if (state.sim && state.sim.status !== "running") {
    state.playing = false;
    renderScore(scoreSimulation(state.sim));
  }
}

function doStep() {
  const sim = ensureSim();
  if (sim.status !== "running") return;
  const from = getNode(sim.maze, sim.position);
  stepSimulation(sim);
  const to = getNode(sim.maze, sim.position);
  if (from && to) animateAgent(from, to);
  renderTelemetry();
  renderStats();
  renderInspector();
  finishIfNeeded();
}

function animateAgent(from, to) {
  const start = performance.now();
  const dur = 280 / state.speed;
  const tick = (now) => {
    const t = Math.min(1, (now - start) / dur);
    state.agentDraw = {
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
    };
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function loop(now) {
  canvasView.draw({
    maze: currentMaze(),
    sim: state.sim,
    selectedId: state.selectedId,
    connectFrom: state.connectFrom,
    agentDraw: state.agentDraw,
  });
  if (state.playing && state.sim?.status === "running") {
    const interval = 700 / state.speed;
    if (now - state.lastTick >= interval) {
      state.lastTick = now;
      doStep();
    }
  } else if (state.playing && (!state.sim || state.sim.status !== "running")) {
    state.playing = false;
  }
  requestAnimationFrame(loop);
}

function canvasPoint(ev) {
  const rect = els.canvas.getBoundingClientRect();
  return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
}

function bindCanvas() {
  els.canvas.addEventListener("pointerdown", (ev) => {
    const p = canvasPoint(ev);
    const maze = currentMaze();
    const hit = canvasView.hitNode(maze, p.x, p.y);
    els.canvas.setPointerCapture(ev.pointerId);

    if (state.tool === "pan" || ev.button === 1 || ev.shiftKey) {
      state.panning = { x: ev.clientX, y: ev.clientY };
      return;
    }

    if (state.placeType && !hit && !state.sim) {
      const w = canvasView.screenToWorld(p.x, p.y);
      const created = addNode(state.maze, {
        type: state.placeType,
        x: w.x,
        y: w.y,
        label: NODE_TYPES[state.placeType].label,
      });
      state.selectedId = created.id;
      persist();
      renderInspector();
      renderStats();
      return;
    }

    if (hit) {
      state.selectedId = hit.id;
      renderInspector();
      if (state.tool === "connect" && !state.sim) {
        if (!state.connectFrom) state.connectFrom = hit.id;
        else {
          addEdge(state.maze, state.connectFrom, hit.id);
          state.connectFrom = null;
          persist();
          renderStats();
        }
      } else if (!state.sim && !hit.spawned) {
        const w = canvasView.screenToWorld(p.x, p.y);
        state.drag = { id: hit.id, dx: hit.x - w.x, dy: hit.y - w.y };
      }
    } else {
      state.selectedId = null;
      state.connectFrom = null;
      renderInspector();
      state.panning = { x: ev.clientX, y: ev.clientY };
    }
  });

  els.canvas.addEventListener("pointermove", (ev) => {
    if (state.panning) {
      canvasView.pan(ev.clientX - state.panning.x, ev.clientY - state.panning.y);
      state.panning = { x: ev.clientX, y: ev.clientY };
      return;
    }
    if (state.drag && !state.sim) {
      const p = canvasPoint(ev);
      const w = canvasView.screenToWorld(p.x, p.y);
      const node = getNode(state.maze, state.drag.id);
      if (node) {
        node.x = w.x + state.drag.dx;
        node.y = w.y + state.drag.dy;
      }
    }
  });

  els.canvas.addEventListener("pointerup", () => {
    if (state.drag) persist();
    state.drag = null;
    state.panning = null;
  });

  els.canvas.addEventListener(
    "wheel",
    (ev) => {
      ev.preventDefault();
      const p = canvasPoint(ev);
      canvasView.zoomAt(p.x, p.y, ev.deltaY > 0 ? 0.92 : 1.08);
    },
    { passive: false },
  );
}

function bindUi() {
  document.getElementById("btnGenerate").addEventListener("click", () => {
    const preset = els.presetSelect.value;
    const seed = Number(els.seedInput.value) || 42;
    state.maze = generateMaze(preset, seed);
    state.selectedId = "gateway";
    persist();
    resetSim();
    canvasView.fit();
    renderStats();
    renderInspector();
  });

  document.getElementById("btnExport").addEventListener("click", () => {
    const blob = new Blob([serializeMaze(state.maze)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${state.maze.name || "trapman-maze"}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  document.getElementById("btnImport").addEventListener("click", () => els.fileImport.click());
  els.fileImport.addEventListener("change", async () => {
    const file = els.fileImport.files?.[0];
    if (!file) return;
    try {
      state.maze = deserializeMaze(await file.text());
      persist();
      resetSim();
      renderStats();
      renderInspector();
    } catch (err) {
      alert(`导入失败：${err.message}`);
    }
    els.fileImport.value = "";
  });

  document.getElementById("btnTheme").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    localStorage.setItem(THEME_KEY, next);
    document.getElementById("btnTheme").textContent = next === "light" ? "深色主题" : "浅色主题";
  });

  document.getElementById("toolSelect").addEventListener("click", () => {
    state.tool = "select";
    state.placeType = null;
    syncTools();
    renderPalette();
  });
  document.getElementById("toolConnect").addEventListener("click", () => {
    state.tool = "connect";
    state.connectFrom = null;
    syncTools();
  });
  document.getElementById("toolPan").addEventListener("click", () => {
    state.tool = "pan";
    syncTools();
  });
  document.getElementById("btnDelete").addEventListener("click", () => {
    if (!state.selectedId || state.sim) return;
    const node = getNode(state.maze, state.selectedId);
    if (!node || node.type === "gateway" || node.type === "vault") return;
    removeNode(state.maze, state.selectedId);
    state.selectedId = null;
    persist();
    resetSim();
    renderStats();
  });
  document.getElementById("btnResetView").addEventListener("click", () => canvasView.fit());

  document.getElementById("btnPlay").addEventListener("click", () => {
    ensureSim();
    if (state.sim.status !== "running") resetSim();
    ensureSim();
    state.playing = true;
    state.lastTick = 0;
  });
  document.getElementById("btnPause").addEventListener("click", () => {
    state.playing = false;
  });
  document.getElementById("btnStep").addEventListener("click", () => {
    state.playing = false;
    doStep();
  });
  document.getElementById("btnResetSim").addEventListener("click", () => resetSim());
  document.getElementById("speedSelect").addEventListener("change", (ev) => {
    state.speed = Number(ev.target.value) || 1;
  });

  document.getElementById("btnBench").addEventListener("click", () => {
    const waves = 3;
    const results = [];
    const rows = [];
    for (let w = 1; w <= waves; w += 1) {
      for (const attacker of Object.keys(ATTACKERS)) {
        const { score } = replaySimulation(cloneMaze(state.maze), {
          attacker,
          seed: (Number(els.seedInput.value) || 1) + w * 13,
          budget: budgetFromUi(),
        });
        results.push(score);
        rows.push(
          `<tr><td>波次 ${w}</td><td>${ATTACKERS[attacker].nameZh}</td><td>${score.vaultProtected ? "守住" : "失陷"}</td><td>${Math.round(score.budgetBurned * 100)}%</td><td>${score.timeWasted.toFixed(1)}s</td><td>${score.grade}</td></tr>`,
        );
      }
    }
    const bench = aggregateBenchmark(results);
    els.benchBox.classList.remove("hidden");
    els.benchBox.innerHTML = `
      <p>综合保护率 <strong>${Math.round(bench.protectionRate * 100)}%</strong> · 均分 ${bench.avgScore} · 评级 ${bench.grade}</p>
      <table><thead><tr><th>波次</th><th>代理</th><th>金库</th><th>预算</th><th>拖延</th><th>级</th></tr></thead><tbody>${rows.join("")}</tbody></table>
    `;
    renderScore({
      ...results[0],
      grade: bench.grade,
      score: bench.avgScore,
      protectionRate: bench.protectionRate,
      budgetBurned: bench.avgBudgetBurned,
      timeWasted: bench.avgTimeWasted,
      canaryLatency: bench.avgCanaryLatency == null ? null : Math.round(bench.avgCanaryLatency),
      vaultProtected: bench.protectionRate >= 0.5,
      tokensUsed: Math.round(bench.avgBudgetBurned * (budgetFromUi().tokens)),
      tokenBudget: budgetFromUi().tokens,
    });
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Delete" || ev.key === "Backspace") {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
      document.getElementById("btnDelete").click();
    }
    if (ev.key === " ") {
      ev.preventDefault();
      if (state.playing) state.playing = false;
      else document.getElementById("btnPlay").click();
    }
    if (ev.key === "Escape") {
      state.placeType = null;
      state.connectFrom = null;
      renderPalette();
    }
  });
}

function boot() {
  loadInitial();
  renderPalette();
  renderAttackers();
  renderLegend();
  renderInspector();
  renderStats();
  bindCanvas();
  bindUi();
  canvasView.resize();
  canvasView.fit();
  requestAnimationFrame(loop);
}

boot();
