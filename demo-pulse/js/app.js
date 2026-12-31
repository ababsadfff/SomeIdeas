import { EFFECTS, PALETTES, TRACKS, clampParams, cloneState, trackById, isEffectId } from "./params.js";
import { paletteStops } from "./palettes.js";
import {
  parsePreset,
  serializePreset,
  savePresetToStorage,
  loadPresetFromStorage,
} from "./presets.js";
import { PulseSynth } from "./synth.js";
import { VisualEngine } from "./engine.js";

const $ = (id) => document.getElementById(id);

const ui = {
  canvas: $("stage"),
  playBtn: $("playBtn"),
  muteBtn: $("muteBtn"),
  demoBtn: $("demoBtn"),
  fileInput: $("fileInput"),
  fileBtn: $("fileBtn"),
  synthBtn: $("synthBtn"),
  bpm: $("bpm"),
  bpmVal: $("bpmVal"),
  volume: $("volume"),
  volumeVal: $("volumeVal"),
  speed: $("speed"),
  speedVal: $("speedVal"),
  bassReact: $("bassReact"),
  bassVal: $("bassVal"),
  density: $("density"),
  densityVal: $("densityVal"),
  symmetry: $("symmetry"),
  symmetryVal: $("symmetryVal"),
  glow: $("glow"),
  glowVal: $("glowVal"),
  fullscreenBtn: $("fullscreenBtn"),
  snapshotBtn: $("snapshotBtn"),
  saveBtn: $("saveBtn"),
  loadBtn: $("loadBtn"),
  exportBtn: $("exportBtn"),
  importBtn: $("importBtn"),
  importFile: $("importFile"),
  presetName: $("presetName"),
  jsonBox: $("jsonBox"),
  status: $("status"),
  sourceLabel: $("sourceLabel"),
  bassMeter: $("bassMeter"),
  midMeter: $("midMeter"),
  highMeter: $("highMeter"),
  trackRow: $("trackRow"),
  effectRow: $("effectRow"),
  paletteRow: $("paletteRow"),
  unlock: $("unlock"),
  stageWrap: $("stageWrap"),
};

const synth = new PulseSynth();
const engine = new VisualEngine(ui.canvas);
let state = cloneState();
let fileMode = false;

function setStatus(text) {
  ui.status.textContent = text;
}

function format(n, digits = 2) {
  return Number(n).toFixed(digits);
}

function renderChips(container, items, activeId, onPick) {
  container.innerHTML = "";
  items.forEach((item) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip" + (item.id === activeId ? " active" : "");
    btn.dataset.id = item.id;
    btn.textContent = item.subtitle ? `${item.name}` : item.name;
    if (item.subtitle) btn.title = item.subtitle;
    btn.addEventListener("click", () => onPick(item.id));
    container.appendChild(btn);
  });
}

function renderPalettes() {
  ui.paletteRow.innerHTML = "";
  PALETTES.forEach((item) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "swatch" + (item.id === state.palette ? " active" : "");
    btn.dataset.id = item.id;
    btn.title = item.name;
    btn.setAttribute("aria-label", item.name);
    const stops = paletteStops(item.id);
    btn.style.background = `linear-gradient(135deg, ${stops.join(",")})`;
    const label = document.createElement("span");
    label.textContent = item.name;
    btn.appendChild(label);
    btn.addEventListener("click", () => {
      state.palette = item.id;
      applyChrome();
    });
    ui.paletteRow.appendChild(btn);
  });
}

function applyChrome() {
  document.body.dataset.palette = state.palette;
  document.body.dataset.effect = state.effect;
  ui.playBtn.textContent = state.playing ? "暂停" : "播放";
  ui.muteBtn.textContent = state.muted ? "取消静音" : "静音";
  ui.demoBtn.classList.toggle("active", state.demoMode);
  ui.demoBtn.setAttribute("aria-pressed", String(state.demoMode));
  ui.bpm.value = String(state.bpm);
  ui.bpmVal.textContent = `${state.bpm} BPM`;
  ui.volume.value = String(state.volume);
  ui.volumeVal.textContent = `${Math.round(state.volume * 100)}%`;
  ui.speed.value = String(state.speed);
  ui.speedVal.textContent = format(state.speed);
  ui.bassReact.value = String(state.bassReact);
  ui.bassVal.textContent = format(state.bassReact);
  ui.density.value = String(state.density);
  ui.densityVal.textContent = format(state.density);
  ui.symmetry.value = String(state.symmetry);
  ui.symmetryVal.textContent = String(state.symmetry);
  ui.glow.value = String(state.glow);
  ui.glowVal.textContent = format(state.glow);
  renderChips(ui.trackRow, TRACKS, state.track, (id) => {
    state.track = id;
    const track = trackById(id);
    state.bpm = track.bpm;
    synth.useSynth();
    fileMode = false;
    synth.setTrack(id);
    synth.setBpm(state.bpm);
    applyChrome();
    setStatus(`已切换曲目：${track.name}`);
  });
  renderChips(ui.effectRow, EFFECTS, state.effect, (id) => {
    state.effect = id;
    applyChrome();
  });
  renderPalettes();
  ui.jsonBox.value = serializePreset(state, ui.presetName.value);
}

function bindSlider(input, key, parser = Number) {
  input.addEventListener("input", () => {
    state[key] = parser(input.value);
    state = clampParams({ ...state, playing: state.playing });
    if (key === "bpm") synth.setBpm(state.bpm);
    if (key === "volume") synth.setVolume(state.volume);
    applyChrome();
  });
}

async function unlockAudio() {
  try {
    await synth.ensure();
    ui.unlock.hidden = true;
    return true;
  } catch (err) {
    setStatus("音频未能启动，已保持静音演示模式");
    state.demoMode = true;
    applyChrome();
    return false;
  }
}

async function togglePlay() {
  const unlocked = await unlockAudio();
  if (state.playing) {
    synth.stop();
    state.playing = false;
    setStatus("已暂停，画面继续由演示包络驱动");
    applyChrome();
    return;
  }
  if (!unlocked) return;
  try {
    if (!fileMode) {
      synth.useSynth();
      synth.setTrack(state.track);
      synth.setBpm(state.bpm);
    }
    synth.setVolume(state.volume);
    synth.setMuted(state.muted);
    await synth.start();
    state.playing = true;
    state.demoMode = false;
    setStatus(fileMode ? "正在播放本地音频" : `正在播放：${trackById(state.track).name}`);
  } catch {
    state.playing = false;
    state.demoMode = true;
    setStatus("播放失败，已回到静音演示模式");
  }
  applyChrome();
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function currentInput() {
  return {
    ...state,
    analyser: synth.getAnalyser(),
    demoMode: state.demoMode || !synth.isLive(),
    onFrame: ({ bands, source }) => {
      ui.bassMeter.style.setProperty("--v", bands.bass.toFixed(3));
      ui.midMeter.style.setProperty("--v", bands.mid.toFixed(3));
      ui.highMeter.style.setProperty("--v", bands.high.toFixed(3));
      ui.sourceLabel.textContent = source === "fft" ? "实时频谱" : "静音演示包络";
    },
  };
}

function bindUi() {
  ui.playBtn.addEventListener("click", () => togglePlay());
  ui.muteBtn.addEventListener("click", () => {
    state.muted = !state.muted;
    synth.setMuted(state.muted);
    applyChrome();
  });
  ui.demoBtn.addEventListener("click", () => {
    state.demoMode = !state.demoMode;
    applyChrome();
    setStatus(state.demoMode ? "已开启静音演示模式" : "已关闭静音演示模式，等待音频能量");
  });
  ui.fileBtn.addEventListener("click", () => ui.fileInput.click());
  ui.fileInput.addEventListener("change", async () => {
    const file = ui.fileInput.files && ui.fileInput.files[0];
    if (!file) return;
    try {
      await unlockAudio();
      await synth.loadFile(file);
      fileMode = true;
      state.playing = true;
      state.demoMode = false;
      applyChrome();
      setStatus(`已载入本地音频：${file.name}`);
    } catch {
      setStatus("本地音频无法播放，请换一个常见格式文件");
    }
  });
  ui.synthBtn.addEventListener("click", async () => {
    fileMode = false;
    synth.useSynth();
    synth.setTrack(state.track);
    synth.setBpm(state.bpm);
    if (state.playing) await synth.start();
    setStatus("已回到内置合成曲目");
  });

  bindSlider(ui.bpm, "bpm", (v) => Math.round(Number(v)));
  bindSlider(ui.volume, "volume");
  bindSlider(ui.speed, "speed");
  bindSlider(ui.bassReact, "bassReact");
  bindSlider(ui.density, "density");
  bindSlider(ui.symmetry, "symmetry", (v) => Math.round(Number(v)));
  bindSlider(ui.glow, "glow");

  ui.fullscreenBtn.addEventListener("click", async () => {
    const node = ui.stageWrap;
    try {
      if (!document.fullscreenElement) await node.requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      setStatus("当前浏览器不支持全屏舞台");
    }
  });

  ui.snapshotBtn.addEventListener("click", () => {
    setStatus("正在导出 1920×1080 高清快照…");
    try {
      const shot = engine.snapshot(1920, 1080, currentInput());
      shot.toBlob((blob) => {
        if (!blob) {
          setStatus("快照导出失败");
          return;
        }
        downloadBlob(blob, "demo-pulse-snapshot.png");
        setStatus("已导出 1920×1080 高清 PNG 快照");
      }, "image/png");
    } catch {
      setStatus("快照导出失败");
    }
  });

  ui.saveBtn.addEventListener("click", () => {
    try {
      savePresetToStorage(localStorage, state, ui.presetName.value);
      ui.jsonBox.value = serializePreset(state, ui.presetName.value);
      setStatus("预设已保存到本地");
    } catch {
      setStatus("本地存储不可用");
    }
  });

  ui.loadBtn.addEventListener("click", () => {
    const result = loadPresetFromStorage(localStorage);
    if (!result.ok) {
      setStatus(result.error);
      return;
    }
    state = clampParams({ ...result.preset, playing: state.playing });
    ui.presetName.value = result.preset.name;
    synth.setTrack(state.track);
    synth.setBpm(state.bpm);
    synth.setVolume(state.volume);
    synth.setMuted(state.muted);
    applyChrome();
    setStatus("已从本地载入预设");
  });

  ui.exportBtn.addEventListener("click", () => {
    const json = serializePreset(state, ui.presetName.value);
    ui.jsonBox.value = json;
    downloadBlob(new Blob([json], { type: "application/json" }), "demo-pulse-preset.json");
    setStatus("已导出预设 JSON");
  });

  ui.importBtn.addEventListener("click", () => ui.importFile.click());
  ui.importFile.addEventListener("change", async () => {
    const file = ui.importFile.files && ui.importFile.files[0];
    if (!file) return;
    const text = await file.text();
    const result = parsePreset(text);
    ui.jsonBox.value = text;
    if (!result.ok) {
      setStatus(result.error);
      return;
    }
    state = clampParams({ ...result.preset, playing: state.playing });
    ui.presetName.value = result.preset.name;
    applyChrome();
    setStatus("已导入并校验预设 JSON");
  });

  ui.jsonBox.addEventListener("change", () => {
    const result = parsePreset(ui.jsonBox.value);
    if (!result.ok) {
      setStatus(result.error);
      return;
    }
    state = clampParams({ ...result.preset, playing: state.playing });
    applyChrome();
    setStatus("已应用文本框中的预设");
  });

  ui.unlock.addEventListener("click", () => unlockAudio());
  ui.canvas.addEventListener("pointerup", () => {
    if (!synth.ctx) unlockAudio();
  });

  window.addEventListener("keydown", (event) => {
    if (event.target && ["INPUT", "TEXTAREA"].includes(event.target.tagName)) return;
    if (event.code === "Space") {
      event.preventDefault();
      togglePlay();
    } else if (event.key === "f" || event.key === "F") {
      ui.fullscreenBtn.click();
    } else if (event.key === "m" || event.key === "M") {
      ui.muteBtn.click();
    } else if (event.key === "s" || event.key === "S") {
      ui.snapshotBtn.click();
    } else if (["1", "2", "3", "4", "5"].includes(event.key)) {
      state.effect = EFFECTS[Number(event.key) - 1].id;
      applyChrome();
    }
  });

  window.addEventListener("resize", () => engine.resize());
}

function boot() {
  const hash = decodeURIComponent((location.hash || "").replace(/^#/, ""));
  if (isEffectId(hash)) state.effect = hash;
  applyChrome();
  bindUi();
  engine.start(() => currentInput());
  setStatus("静音演示模式已启动，点击播放以唤醒合成器");
}

boot();
