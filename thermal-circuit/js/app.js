import { DEFAULT_CONFIG, ThermalSimulation, sanitizeConfig } from "./physics.js";
import {
  CURATED_PRESETS,
  exportPresetJson,
  importPresetJson,
  loadLabState,
  loadUserPresets,
  saveLabState,
  saveUserPresets,
} from "./presets.js";
import { drawChamber } from "./schematic.js";
import { drawScope, scopePngBlob } from "./scope.js";

const $ = (id) => document.getElementById(id);

const els = {
  play: $("btn-play"),
  pause: $("btn-pause"),
  reset: $("btn-reset"),
  speed: $("speed"),
  clock: $("sim-clock"),
  chamber: $("chamber-canvas"),
  scope: $("scope-canvas"),
  badge: $("controller-badge"),
  modeBang: $("mode-bang"),
  modePid: $("mode-pid"),
  pidSliders: $("pid-sliders"),
  bangSliders: $("bang-sliders"),
  presetGrid: $("preset-grid"),
  userPresets: $("user-presets"),
  status: $("status-line"),
  fileJson: $("file-json"),
  presetName: $("preset-name"),
};

const sliderIds = ["setpoint", "hysteresis", "kp", "ki", "kd", "C_th", "R_th", "T_ambient", "tau_sensor", "P_heater"];

const saved = loadLabState();
const sim = new ThermalSimulation(saved || DEFAULT_CONFIG);
let playing = true;
let lastTs = 0;
let acc = 0;
let persistTimer = 0;
let userPresets = loadUserPresets();

const channels = {
  setpoint: true,
  T: true,
  T_sens: true,
  duty: true,
  p: false,
  i: false,
  d: false,
};

function setStatus(text) {
  els.status.textContent = text;
}

function formatMetric(value, suffix, digits = 2) {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(digits)}${suffix}`;
}

function syncControlsFromConfig() {
  const c = sim.config;
  $("setpoint").value = String(c.setpoint);
  $("hysteresis").value = String(c.hysteresis);
  $("kp").value = String(c.kp);
  $("ki").value = String(c.ki);
  $("kd").value = String(c.kd);
  $("C_th").value = String(c.C_th);
  $("R_th").value = String(c.R_th);
  $("T_ambient").value = String(c.T_ambient);
  $("tau_sensor").value = String(c.tau_sensor);
  $("P_heater").value = String(c.P_heater);
  els.speed.value = String(c.speed);
  updateSliderLabels();
  updateModeUi();
}

function updateSliderLabels() {
  const c = sim.config;
  $("val-set").textContent = `${c.setpoint.toFixed(1)} °C`;
  $("val-hyst").textContent = `${c.hysteresis.toFixed(1)} °C`;
  $("val-kp").textContent = c.kp.toFixed(3);
  $("val-ki").textContent = c.ki.toFixed(4);
  $("val-kd").textContent = c.kd.toFixed(2);
  $("val-c").textContent = `${c.C_th.toFixed(0)} J/°C`;
  $("val-r").textContent = `${c.R_th.toFixed(2)} °C/W`;
  $("val-amb").textContent = `${c.T_ambient.toFixed(1)} °C`;
  $("val-tau").textContent = `${c.tau_sensor.toFixed(1)} s`;
  $("val-p").textContent = `${c.P_heater.toFixed(0)} W`;
}

function updateModeUi() {
  const bang = sim.config.controller === "bangbang";
  els.modeBang.classList.toggle("active", bang);
  els.modePid.classList.toggle("active", !bang);
  els.pidSliders.hidden = bang;
  els.bangSliders.hidden = !bang;
  els.badge.textContent = bang ? "滞回开关" : "PID";
}

function readPartialFromInputs() {
  const partial = {};
  for (const id of sliderIds) partial[id] = Number($(id).value);
  partial.speed = Number(els.speed.value);
  return partial;
}

function applyInputs({ restartMetrics = false } = {}) {
  sim.applyConfig(readPartialFromInputs(), { restartMetrics });
  updateSliderLabels();
  persistSoon();
}

function persistSoon() {
  persistTimer = 1;
}

function persistNow() {
  saveLabState(sim.config);
  persistTimer = 0;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadText(text, filename, type) {
  downloadBlob(new Blob([text], { type }), filename);
}

function renderPresets() {
  els.presetGrid.innerHTML = "";
  for (const preset of CURATED_PRESETS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "preset-card";
    btn.innerHTML = `<strong>${preset.label}</strong><span>${preset.blurb}</span>`;
    btn.addEventListener("click", () => loadPreset(preset.config, preset.label));
    els.presetGrid.appendChild(btn);
  }

  els.userPresets.innerHTML = "";
  if (!userPresets.length) {
    const li = document.createElement("li");
    li.textContent = "尚无自定义预设";
    els.userPresets.appendChild(li);
    return;
  }
  for (const preset of userPresets) {
    const li = document.createElement("li");
    const load = document.createElement("button");
    load.type = "button";
    load.className = "btn tiny";
    load.textContent = preset.label;
    load.addEventListener("click", () => loadPreset(preset.config, preset.label));
    const del = document.createElement("button");
    del.type = "button";
    del.className = "btn tiny";
    del.textContent = "删除";
    del.addEventListener("click", () => {
      userPresets = userPresets.filter((item) => item.id !== preset.id);
      saveUserPresets(userPresets);
      renderPresets();
    });
    li.append(load, del);
    els.userPresets.appendChild(li);
  }
}

function loadPreset(config, label) {
  sim.applyConfig(sanitizeConfig(config));
  sim.reset();
  syncControlsFromConfig();
  persistNow();
  setStatus(`已载入预设「${label}」。`);
}

function updateHud(state) {
  $("ro-temp").textContent = `${state.T.toFixed(2)} °C`;
  $("ro-sens").textContent = `${state.T_sens.toFixed(2)} °C`;
  $("ro-set").textContent = `${state.setpoint.toFixed(1)} °C`;
  $("ro-duty").textContent = `${(state.duty * 100).toFixed(1)} %`;
  els.clock.textContent = `t = ${state.t.toFixed(2)} s`;
  $("m-rise").textContent = formatMetric(state.metrics.riseTime, " s", 2);
  $("m-over").textContent = formatMetric(state.metrics.overshoot, " %", 1);
  $("m-sse").textContent = formatMetric(state.metrics.steadyStateError, " °C", 2);
  $("m-energy").textContent = formatMetric(state.metrics.energyUsed / 1000, " kJ", 2);
}

function frame(ts) {
  if (!lastTs) lastTs = ts;
  const dtReal = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;

  if (playing) {
    acc += dtReal * sim.config.speed;
    const step = sim.config.dt;
    let guard = 0;
    while (acc >= step && guard < 80) {
      sim.step();
      acc -= step;
      guard += 1;
    }
  }

  const latest = sim.latest();
  drawChamber(els.chamber, {
    T: latest.T,
    T_sens: latest.T_sens,
    duty: latest.duty,
    heatLoss: latest.heatLoss,
    setpoint: latest.setpoint,
    ambient: sim.config.T_ambient,
    windowOpen: latest.windowOpen,
    loadOn: latest.loadOn,
  }, ts);
  drawScope(els.scope, sim.history, channels, 48);
  updateHud(latest);

  if (persistTimer) {
    persistTimer += dtReal;
    if (persistTimer > 0.6) persistNow();
  }

  requestAnimationFrame(frame);
}

function bind() {
  els.play.addEventListener("click", () => {
    playing = true;
    setStatus("仿真运行中。");
  });
  els.pause.addEventListener("click", () => {
    playing = false;
    setStatus("仿真已暂停。");
  });
  els.reset.addEventListener("click", () => {
    sim.reset();
    acc = 0;
    setStatus("已复位到环境温度，并重新开始阶跃计量。");
  });
  els.speed.addEventListener("change", () => applyInputs());

  els.modeBang.addEventListener("click", () => {
    sim.applyConfig({ controller: "bangbang" }, { restartMetrics: true });
    updateModeUi();
    persistSoon();
  });
  els.modePid.addEventListener("click", () => {
    sim.applyConfig({ controller: "pid" }, { restartMetrics: true });
    updateModeUi();
    persistSoon();
  });

  for (const id of sliderIds) {
    $(id).addEventListener("input", () => {
      applyInputs({ restartMetrics: id === "setpoint" });
    });
  }

  $("btn-window").addEventListener("click", () => {
    sim.injectWindowDraft(8, 58);
    setStatus("已注入开窗冷风扰动。");
  });
  $("btn-load").addEventListener("click", () => {
    sim.injectLoad(40);
    setStatus("已突加散热负载。");
  });
  $("btn-clear-load").addEventListener("click", () => {
    sim.clearLoad();
    setStatus("散热负载已卸下。");
  });

  $("btn-save").addEventListener("click", () => {
    persistNow();
    setStatus("当前工况已写入 localStorage。");
  });
  $("btn-export-json").addEventListener("click", () => {
    downloadText(exportPresetJson(sim.config), "thermal-circuit-preset.json", "application/json");
    setStatus("已导出 JSON 预设。");
  });
  $("btn-import-json").addEventListener("click", () => els.fileJson.click());
  els.fileJson.addEventListener("change", async () => {
    const file = els.fileJson.files?.[0];
    els.fileJson.value = "";
    if (!file) return;
    try {
      const config = importPresetJson(await file.text());
      loadPreset(config, config.name);
    } catch (err) {
      setStatus(`导入失败：${err.message}`);
    }
  });
  $("btn-csv").addEventListener("click", () => {
    downloadText(sim.telemetryCsv(), "thermal-circuit-telemetry.csv", "text/csv");
    setStatus("已导出 CSV 遥测。");
  });
  $("btn-png").addEventListener("click", async () => {
    const blob = await scopePngBlob(els.scope);
    if (blob) downloadBlob(blob, "thermal-circuit-scope.png");
    setStatus("已导出实时示波器 PNG。");
  });
  $("btn-save-preset").addEventListener("click", () => {
    const label = (els.presetName.value || sim.config.name || "自定义工况").trim().slice(0, 32);
    const config = sanitizeConfig({ ...sim.config, name: label });
    userPresets.push({ id: `user-${Date.now()}`, label, config });
    saveUserPresets(userPresets);
    renderPresets();
    setStatus(`已保存自定义预设「${label}」。`);
  });

  document.querySelectorAll("#channel-legend input").forEach((input) => {
    input.addEventListener("change", () => {
      channels[input.dataset.ch] = input.checked;
    });
  });

  window.addEventListener("keydown", (event) => {
    if (event.target.matches("input, textarea, select")) return;
    if (event.code === "Space") {
      event.preventDefault();
      playing = !playing;
      setStatus(playing ? "仿真运行中。" : "仿真已暂停。");
    } else if (event.key === "r" || event.key === "R") {
      sim.reset();
      setStatus("已复位。");
    }
  });

  window.addEventListener("resize", () => {
    drawScope(els.scope, sim.history, channels, 48);
  });
}

syncControlsFromConfig();
renderPresets();
bind();
sim.reset();
requestAnimationFrame(frame);
setStatus(saved ? "已恢复上次本地工况。" : "就绪。物理引擎使用离散 RK4 积分。");
