import {
  PRESETS,
  PRESET_IDS,
  generateTerrain,
  sculptRaise,
  sculptLower,
  sculptSmooth,
} from "./terrain.js";
import { HydrologySim } from "./simulation.js";
import { ReliefRenderer } from "./renderer.js";

const GRID_W = 192;
const GRID_H = 192;

const state = {
  preset: "alpine",
  seed: 20261216,
  tool: "rain",
  brushSize: 8,
  rainIntensity: 0.55,
  evaporation: 0.015,
  contours: false,
  globalRain: false,
  erosion: false,
  paused: false,
  pouring: false,
  sculpting: false,
  hover: null,
  fps: 0,
};

const canvas = document.getElementById("map");
const hud = {
  fps: document.getElementById("hud-fps"),
  volume: document.getElementById("hud-volume"),
  depth: document.getElementById("hud-depth"),
  hover: document.getElementById("hud-hover"),
};

let terrain = generateTerrain(state.preset, state.seed, GRID_W, GRID_H);
let sim = new HydrologySim(GRID_W, GRID_H, terrain.data, {
  evaporation: state.evaporation,
  erosion: state.erosion,
  boundary: "closed",
});
const renderer = new ReliefRenderer(canvas);

function $(id) {
  return document.getElementById(id);
}

function syncTerrainToSim() {
  sim.setTerrain(terrain.data);
}

function regenerate() {
  terrain = generateTerrain(state.preset, state.seed, GRID_W, GRID_H);
  sim = new HydrologySim(GRID_W, GRID_H, terrain.data, {
    evaporation: state.evaporation,
    erosion: state.erosion,
    boundary: "closed",
  });
}

function canvasToGrid(ev) {
  const rect = canvas.getBoundingClientRect();
  const x = ((ev.clientX - rect.left) / rect.width) * GRID_W;
  const y = ((ev.clientY - rect.top) / rect.height) * GRID_H;
  return { x, y };
}

function applyTool(gx, gy, dt) {
  const r = state.brushSize;
  if (state.tool === "rain") {
    sim.pour(gx, gy, r, state.rainIntensity, dt);
    return;
  }
  if (state.tool === "raise") sculptRaise(terrain.data, GRID_W, GRID_H, gx, gy, r, 0.55 * dt);
  else if (state.tool === "lower") sculptLower(terrain.data, GRID_W, GRID_H, gx, gy, r, 0.55 * dt);
  else if (state.tool === "smooth") sculptSmooth(terrain.data, GRID_W, GRID_H, gx, gy, r, Math.min(1, 6 * dt));
  syncTerrainToSim();
}

function layoutCanvas() {
  const wrap = canvas.parentElement;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = wrap.clientWidth;
  const cssH = wrap.clientHeight;
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  renderer.resize(Math.floor(cssW * dpr), Math.floor(cssH * dpr), GRID_W, GRID_H);
}

function setActiveTool(tool) {
  state.tool = tool;
  document.querySelectorAll("[data-tool]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tool === tool);
  });
}

function bindUi() {
  document.querySelectorAll("[data-tool]").forEach((btn) => {
    btn.addEventListener("click", () => setActiveTool(btn.dataset.tool));
  });

  const presetSel = $("preset");
  PRESET_IDS.forEach((id) => {
    const opt = document.createElement("option");
    const p = PRESETS[id];
    opt.value = id;
    opt.textContent = `${p.nameZh} / ${p.nameEn}`;
    presetSel.appendChild(opt);
  });
  presetSel.value = state.preset;
  presetSel.addEventListener("change", () => {
    state.preset = presetSel.value;
    regenerate();
  });

  $("btn-seed").addEventListener("click", () => {
    state.seed = (Math.random() * 0xffffffff) >>> 0 || 1;
    $("seed-label").textContent = String(state.seed);
    regenerate();
  });

  $("btn-reset-water").addEventListener("click", () => sim.resetWater());
  $("btn-reset-all").addEventListener("click", () => regenerate());

  const bindSlider = (id, key, labelId, fmt) => {
    const el = $(id);
    el.value = String(state[key]);
    const label = $(labelId);
    const update = () => {
      state[key] = Number(el.value);
      label.textContent = fmt(state[key]);
      if (key === "evaporation") sim.setOptions({ evaporation: state.evaporation });
    };
    el.addEventListener("input", update);
    update();
  };

  bindSlider("brush-size", "brushSize", "brush-size-val", (v) => v.toFixed(0));
  bindSlider("rain-intensity", "rainIntensity", "rain-intensity-val", (v) => v.toFixed(2));
  bindSlider("evaporation", "evaporation", "evaporation-val", (v) => v.toFixed(3));

  $("toggle-contours").addEventListener("change", (e) => {
    state.contours = e.target.checked;
    renderer.showContours = state.contours;
  });
  $("toggle-rain").addEventListener("change", (e) => {
    state.globalRain = e.target.checked;
  });
  $("toggle-erosion").addEventListener("change", (e) => {
    state.erosion = e.target.checked;
    sim.setOptions({ erosion: state.erosion });
  });
  $("toggle-pause").addEventListener("change", (e) => {
    state.paused = e.target.checked;
    $("pause-label").textContent = state.paused ? "继续 / Resume" : "暂停 / Pause";
  });

  $("seed-label").textContent = String(state.seed);
}

function bindPointer() {
  const onMove = (ev) => {
    state.hover = canvasToGrid(ev);
  };
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", () => {
    if (!state.pouring && !state.sculpting) state.hover = null;
  });
  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    state.hover = canvasToGrid(ev);
    if (state.tool === "rain") state.pouring = true;
    else state.sculpting = true;
  });
  const end = () => {
    state.pouring = false;
    state.sculpting = false;
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
}

function updateHud(stats) {
  hud.fps.textContent = state.fps.toFixed(0);
  hud.volume.textContent = stats.totalWaterVolume.toFixed(2);
  hud.depth.textContent = stats.maxWaterDepth.toFixed(3);
  if (state.hover) {
    const x = Math.max(0, Math.min(GRID_W - 1, Math.floor(state.hover.x)));
    const y = Math.max(0, Math.min(GRID_H - 1, Math.floor(state.hover.y)));
    const i = y * GRID_W + x;
    hud.hover.textContent = `h ${terrain.data[i].toFixed(3)}  ·  w ${sim.w[i].toFixed(3)}`;
  } else {
    hud.hover.textContent = "—";
  }
}

let last = performance.now();
let fpsAccum = 0;
let fpsFrames = 0;
let animTime = 0;

function frame(now) {
  const dtMs = Math.min(50, now - last);
  last = now;
  const dt = dtMs / 1000;
  animTime += dt;
  fpsAccum += dtMs;
  fpsFrames++;
  if (fpsAccum >= 400) {
    state.fps = (fpsFrames * 1000) / fpsAccum;
    fpsAccum = 0;
    fpsFrames = 0;
  }

  if (!state.paused) {
    if (state.pouring && state.hover) {
      applyTool(state.hover.x, state.hover.y, dt);
    } else if (state.sculpting && state.hover) {
      applyTool(state.hover.x, state.hover.y, dt);
    }
    if (state.globalRain) sim.addRain(0.012 * dt);
    sim.setOptions({
      evaporation: state.evaporation,
      erosion: state.erosion,
    });
    sim.step(dt);
    if (state.erosion) {
      terrain.data.set(sim.h);
    }
  }

  renderer.draw(sim, {
    hover: state.hover,
    pouring: state.pouring,
    brushRadius: state.brushSize,
    gridW: GRID_W,
    gridH: GRID_H,
    tool: state.tool,
    time: animTime,
  });
  updateHud(sim.stats());
  requestAnimationFrame(frame);
}

function boot() {
  bindUi();
  bindPointer();
  layoutCanvas();
  window.addEventListener("resize", layoutCanvas);
  requestAnimationFrame(frame);
}

boot();
