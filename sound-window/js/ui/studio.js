import { EXAMPLES, buildExample } from "../dsp/synth.js";
import { analyzeHum, applyPipelineAsync, trimAudio } from "../dsp/pipeline.js";
import { computeStftAsync, spectrogramDb } from "../dsp/stft.js";
import { cloneChannels, encodeWavPcm16, mixToMono, peakAbs, rms } from "../dsp/wav.js";
import { describeAudio, loadAudioFile } from "../io/audio-load.js";
import {
  downloadBlob,
  downloadJson,
  loadStoredSettings,
  parseImportedJson,
  saveStoredSettings,
  sanitizePipeline,
} from "../io/presets.js";
import { channelsToAudioBuffer, StudioPlayer } from "./player.js";
import { renderSpectrogramImage, StudioViews } from "./views.js";

const $ = (id) => document.getElementById(id);

function formatTime(t) {
  const sign = t < 0 ? "-" : "";
  const x = Math.abs(t);
  const m = Math.floor(x / 60);
  const s = x - m * 60;
  return `${sign}${String(m).padStart(2, "0")}:${s.toFixed(3).padStart(6, "0")}`;
}

function db(v) {
  return `${(20 * Math.log10(v + 1e-12)).toFixed(1)} dBFS`;
}

export function bootStudio() {
  const settings = loadStoredSettings();
  const player = new StudioPlayer();
  const views = new StudioViews({
    wave: $("wave-canvas"),
    spec: $("spec-canvas"),
    fft: $("fft-canvas"),
  });

  const state = {
    settings,
    original: null,
    working: null,
    processed: null,
    noiseRegion: null,
    hum: null,
    exampleId: settings.lastExample,
    busy: false,
    raf: 0,
  };

  applySettingsToForm(settings);
  renderExamples();
  bindUi();
  persist();
  loadExample(settings.lastExample || "voice-50");

  function setStatus(text) {
    $("status-text").textContent = text;
  }

  function setProgress(text) {
    $("progress-text").textContent = text || "";
  }

  function persist() {
    state.settings = collectSettings();
    saveStoredSettings(state.settings);
  }

  function collectSettings() {
    return {
      ...state.settings,
      loop: $("chk-loop").checked,
      lastExample: state.exampleId,
      abMode: views.mode,
      pipeline: readPipeline(),
      view: { zoom: views.zoom, offset: views.offset },
    };
  }

  function readPipeline() {
    return sanitizePipeline({
      detectHum: true,
      notchEnabled: $("chk-notch").checked,
      notchHz: Number($("sel-mains").value),
      notchHarmonics: Number($("num-harmonics").value),
      notchQ: Number($("rng-q").value),
      spectralEnabled: $("chk-spectral").checked,
      spectralAlpha: Number($("rng-alpha").value) / 100,
      spectralFloor: Number($("rng-beta").value) / 100,
      spectralFft: 2048,
      hpEnabled: $("chk-hp").checked,
      hpHz: Number($("rng-hp").value),
      lpEnabled: $("chk-lp").checked,
      lpHz: Number($("rng-lp").value),
      normalizeEnabled: $("chk-norm").checked,
      normalizeDb: Number($("rng-norm").value),
    });
  }

  function applySettingsToForm(s) {
    const p = s.pipeline;
    $("chk-loop").checked = s.loop;
    $("chk-notch").checked = p.notchEnabled;
    $("sel-mains").value = String(p.notchHz);
    $("num-harmonics").value = String(p.notchHarmonics);
    $("rng-q").value = String(p.notchQ);
    $("chk-spectral").checked = p.spectralEnabled;
    $("rng-alpha").value = String(Math.round(p.spectralAlpha * 100));
    $("rng-beta").value = String(Math.round(p.spectralFloor * 100));
    $("chk-hp").checked = p.hpEnabled;
    $("rng-hp").value = String(p.hpHz);
    $("chk-lp").checked = p.lpEnabled;
    $("rng-lp").value = String(p.lpHz);
    $("chk-norm").checked = p.normalizeEnabled;
    $("rng-norm").value = String(p.normalizeDb);
    updateSliderLabels();
  }

  function updateSliderLabels() {
    $("lbl-q").textContent = $("rng-q").value;
    $("lbl-alpha").textContent = (Number($("rng-alpha").value) / 100).toFixed(2);
    $("lbl-beta").textContent = (Number($("rng-beta").value) / 100).toFixed(2);
    $("lbl-hp").textContent = `${$("rng-hp").value} Hz`;
    $("lbl-lp").textContent = `${$("rng-lp").value} Hz`;
    $("lbl-norm").textContent = `${$("rng-norm").value} dBFS`;
  }

  function renderExamples() {
    const box = $("example-list");
    box.innerHTML = "";
    for (const ex of EXAMPLES) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.id = ex.id;
      btn.innerHTML = `${ex.name}<small>${ex.hint}</small>`;
      btn.addEventListener("click", () => loadExample(ex.id));
      box.appendChild(btn);
    }
  }

  function markExample(id) {
    for (const btn of $("example-list").querySelectorAll("button")) {
      btn.classList.toggle("active", btn.dataset.id === id);
    }
  }

  async function loadExample(id) {
    const built = buildExample(id, 48000);
    state.exampleId = id;
    markExample(id);
    await ingestAudio({
      name: built.name,
      sampleRate: built.sampleRate,
      channels: built.channels,
      source: "example",
    });
    persist();
  }

  async function ingestAudio(audio) {
    player.stop();
    state.original = {
      name: audio.name,
      sampleRate: audio.sampleRate,
      channels: cloneChannels(audio.channels),
    };
    state.working = {
      name: audio.name,
      sampleRate: audio.sampleRate,
      channels: cloneChannels(audio.channels),
    };
    state.processed = null;
    state.noiseRegion = null;
    $("noise-status").textContent = "尚未学习噪声轮廓";
    views.setAudio(state.working);
    views.setMode("original");
    setAbButtons("original");
    updateMeta();
    await refreshAnalysis();
    await refreshPlaybackBuffers();
    setStatus(`已载入「${audio.name}」· 本地解析完成`);
  }

  function currentListen() {
    if (views.mode === "processed" && state.processed) return state.processed;
    return state.working;
  }

  function updateMeta() {
    const audio = state.working;
    const box = $("audio-meta");
    if (!audio) return;
    const info = describeAudio(audio);
    const peak = peakAbs(audio.channels);
    const rows = [
      ["名称", audio.name],
      ["时长", `${info.duration.toFixed(3)} 秒`],
      ["采样率", `${audio.sampleRate} Hz`],
      ["声道", `${info.channels}`],
      ["峰值", `${db(peak)} / RMS ${db(rms(info.mono))}`],
    ];
    box.innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  }

  async function refreshAnalysis() {
    if (!state.working) return;
    setProgress("正在检测工频…");
    await new Promise((r) => setTimeout(r, 0));
    state.hum = analyzeHum(state.working.channels, state.working.sampleRate);
    renderHum();
    if (state.hum.detected) {
      $("sel-mains").value = String(state.hum.mainsHz);
    }
    await renderSpectrogram();
    views.draw();
    setProgress("");
  }

  function renderHum() {
    const el = $("hum-report");
    const h = state.hum;
    if (!h) {
      el.textContent = "尚未分析";
      return;
    }
    if (!h.detected) {
      el.innerHTML = `未发现稳定工频。<br>50 Hz 评分 ${h.scores[50].toFixed(2)} · 60 Hz 评分 ${h.scores[60].toFixed(2)}`;
      return;
    }
    const harms = h.harmonics.slice(0, 6).map((x) => `${x.hz} Hz`).join("、") || "基波";
    el.innerHTML = `检测到 <strong>${h.mainsHz} Hz</strong> 工频<br>置信度 ${(h.confidence * 100).toFixed(0)}%<br>谐波：${harms}`;
  }

  async function renderSpectrogram() {
    const audio = currentListen() || state.working;
    if (!audio) return;
    $("spec-status").textContent = "正在计算语谱图…";
    const mono = mixToMono(audio.channels);
    const fftSize = 1024;
    const hop = 256;
    const stft = await computeStftAsync(mono, fftSize, hop, null, (p) => {
      $("spec-status").textContent = `语谱图 ${Math.round(p * 100)}%`;
    });
    const { db: dbMap, frames, bins, floorDb } = spectrogramDb(stft);
    const image = renderSpectrogramImage(dbMap, frames, bins, floorDb);
    views.setSpectrogram(image, { frames, bins });
    $("spec-status").textContent = `${frames} 帧 · ${bins} 频点`;
  }

  async function refreshPlaybackBuffers() {
    await player.ensure();
    const listen = currentListen();
    if (!listen) return;
    const buf = channelsToAudioBuffer(player.ctx, listen.channels, listen.sampleRate);
    player.setBuffer(buf);
    player.loop = $("chk-loop").checked;
    syncRegionToPlayer();
  }

  function selectionSamples() {
    if (!views.selection || !state.working) return null;
    const sr = state.working.sampleRate;
    const start = Math.floor(views.selection.start * sr);
    const end = Math.ceil(views.selection.end * sr);
    if (end - start < 8) return null;
    return { start, end };
  }

  function syncRegionToPlayer() {
    if (views.selection && $("chk-loop").checked) {
      player.region = { start: views.selection.start, end: views.selection.end };
    } else {
      player.region = null;
    }
    player.loop = $("chk-loop").checked && !!player.region;
  }

  function setAbButtons(mode) {
    $("btn-ab-orig").classList.toggle("active", mode === "original");
    $("btn-ab-proc").classList.toggle("active", mode === "processed");
  }

  async function switchAb(mode) {
    if (mode === "processed" && !state.processed) {
      setStatus("还没有降噪结果，请先应用清理管线");
      return;
    }
    const t = player.currentTime();
    const wasPlaying = player.playing;
    views.setMode(mode);
    setAbButtons(mode);
    await refreshPlaybackBuffers();
    await renderSpectrogram();
    views.draw();
    player.seek(t);
    if (wasPlaying) await player.play(t);
    persist();
  }

  async function applyProcess() {
    if (!state.working || state.busy) return;
    const pipeline = readPipeline();
    if (pipeline.spectralEnabled && !state.noiseRegion) {
      setStatus("谱减法需要先框选纯噪声区域并学习轮廓");
      return;
    }
    state.busy = true;
    $("btn-process").disabled = true;
    try {
      const result = await applyPipelineAsync(
        state.working.channels,
        state.working.sampleRate,
        pipeline,
        state.noiseRegion,
        (p, label) => setProgress(`${label} ${Math.round(p * 100)}%`)
      );
      state.processed = {
        name: `${state.working.name} · 降噪后`,
        sampleRate: state.working.sampleRate,
        channels: result.channels,
      };
      views.setProcessed(state.processed);
      setStatus(`清理完成：${result.log.join(" → ") || "无处理步骤"}`);
      await switchAb("processed");
    } catch (err) {
      setStatus(`处理失败：${err.message || err}`);
    } finally {
      state.busy = false;
      $("btn-process").disabled = false;
      setProgress("");
      persist();
    }
  }

  function learnNoise() {
    const sel = selectionSamples();
    if (!sel) {
      setStatus("请先在波形或语谱图上拖选出纯噪声区域");
      return;
    }
    state.noiseRegion = sel;
    const dur = (sel.end - sel.start) / state.working.sampleRate;
    $("noise-status").textContent = `已学习 ${dur.toFixed(3)} 秒噪声轮廓`;
    $("chk-spectral").checked = true;
    setStatus("噪声轮廓已更新，可应用谱减法");
  }

  async function trimSelection() {
    const sel = selectionSamples();
    if (!sel) {
      setStatus("请先选择要保留的区域");
      return;
    }
    const src = currentListen();
    const channels = trimAudio(src.channels, sel.start, sel.end);
    const next = { name: `${src.name} · 裁剪`, sampleRate: src.sampleRate, channels };
    if (views.mode === "processed") {
      state.processed = next;
      views.setProcessed(next);
    }
    state.working = {
      name: next.name,
      sampleRate: next.sampleRate,
      channels: cloneChannels(channels),
    };
    if (views.mode !== "processed") {
      state.processed = null;
      views.setProcessed(null);
    }
    views.setAudio(state.working);
    if (state.processed) views.setProcessed(state.processed);
    views.selection = null;
    updateMeta();
    await refreshAnalysis();
    await refreshPlaybackBuffers();
    setStatus("已裁剪到选区");
  }

  async function resetOriginal() {
    if (!state.original) return;
    await ingestAudio(state.original);
    setStatus("已恢复到导入原声");
  }

  function exportWav() {
    const audio = currentListen();
    if (!audio) return;
    const buffer = encodeWavPcm16(audio.channels, audio.sampleRate);
    downloadBlob("sound-window-export.wav", new Blob([buffer], { type: "audio/wav" }));
    setStatus("已导出 16-bit PCM WAV");
  }

  function exportPng() {
    const url = views.exportSpectrogramPng();
    if (!url) {
      setStatus("语谱图尚未就绪");
      return;
    }
    const a = document.createElement("a");
    a.href = url;
    a.download = "sound-window-spectrogram.png";
    a.click();
    setStatus("已导出声纹图 PNG");
  }

  function tick() {
    if (player.playing) {
      const t = player.currentTime();
      views.setPlayhead(t);
      const live = player.getByteFrequency();
      views.drawFft(live);
      $("time-readout").textContent = `${formatTime(t)} / ${formatTime(player.duration)}`;
      if (!player.loop && t >= player.duration - 0.01) {
        player.pause();
        $("btn-play").textContent = "播放";
      }
    } else {
      $("time-readout").textContent = `${formatTime(views.playhead)} / ${formatTime(views.duration())}`;
    }
    state.raf = requestAnimationFrame(tick);
  }

  function bindUi() {
    $("btn-play").addEventListener("click", async () => {
      if (!state.working) return;
      if (player.playing) {
        player.pause();
        $("btn-play").textContent = "播放";
      } else {
        syncRegionToPlayer();
        await player.play(views.playhead);
        $("btn-play").textContent = "暂停";
      }
    });
    $("btn-stop").addEventListener("click", () => {
      player.stop();
      views.setPlayhead(player.offset);
      $("btn-play").textContent = "播放";
    });
    $("chk-loop").addEventListener("change", () => {
      syncRegionToPlayer();
      persist();
    });
    $("btn-ab-orig").addEventListener("click", () => switchAb("original"));
    $("btn-ab-proc").addEventListener("click", () => switchAb("processed"));
    $("btn-zoom-in").addEventListener("click", () => views.zoomBy(1.25));
    $("btn-zoom-out").addEventListener("click", () => views.zoomBy(1 / 1.25));
    $("btn-zoom-reset").addEventListener("click", () => views.resetZoom());
    $("btn-detect-hum").addEventListener("click", () => refreshAnalysis());
    $("btn-process").addEventListener("click", () => applyProcess());
    $("btn-learn-noise").addEventListener("click", () => learnNoise());
    $("btn-trim").addEventListener("click", () => trimSelection());
    $("btn-reset").addEventListener("click", () => resetOriginal());
    $("btn-export-wav").addEventListener("click", exportWav);
    $("btn-export-png").addEventListener("click", exportPng);
    $("btn-save-preset").addEventListener("click", () => {
      downloadJson("sound-window-preset.json", {
        version: 1,
        kind: "sound-window-preset",
        name: "当前清理预设",
        pipeline: readPipeline(),
      });
    });
    $("btn-export-settings").addEventListener("click", () => {
      downloadJson("sound-window-settings.json", collectSettings());
    });

    $("file-input").addEventListener("change", async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      try {
        setStatus(`正在本地解析 ${file.name}…`);
        const audio = await loadAudioFile(file);
        state.exampleId = "";
        markExample("");
        await ingestAudio(audio);
      } catch (err) {
        setStatus(`导入失败：${err.message || err}`);
      }
      ev.target.value = "";
    });

    $("settings-input").addEventListener("change", async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      try {
        const parsed = parseImportedJson(await file.text());
        if (parsed.type === "preset") {
          state.settings.pipeline = parsed.value.pipeline;
          applySettingsToForm({ ...state.settings, pipeline: parsed.value.pipeline, loop: $("chk-loop").checked });
          setStatus(`已导入预设「${parsed.value.name}」`);
        } else {
          state.settings = parsed.value;
          applySettingsToForm(parsed.value);
          setStatus("已导入设置");
        }
        persist();
      } catch (err) {
        setStatus(`设置导入失败：${err.message || err}`);
      }
      ev.target.value = "";
    });

    for (const id of ["rng-q", "rng-alpha", "rng-beta", "rng-hp", "rng-lp", "rng-norm"]) {
      $(id).addEventListener("input", () => {
        updateSliderLabels();
        persist();
      });
    }
    for (const id of ["chk-notch", "chk-spectral", "chk-hp", "chk-lp", "chk-norm", "sel-mains", "num-harmonics"]) {
      $(id).addEventListener("change", persist);
    }

    views.onChange(async (s) => {
      views.playhead = s.playhead;
      syncRegionToPlayer();
      if (!player.playing) player.seek(s.playhead);
      persist();
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.code === "Space" && ev.target === document.body) {
        ev.preventDefault();
        $("btn-play").click();
      }
    });

    const overlay = $("drop-overlay");
    window.addEventListener("dragover", (ev) => {
      ev.preventDefault();
      overlay.classList.remove("hidden");
    });
    window.addEventListener("dragleave", (ev) => {
      if (ev.relatedTarget === null) overlay.classList.add("hidden");
    });
    window.addEventListener("drop", async (ev) => {
      ev.preventDefault();
      overlay.classList.add("hidden");
      const file = ev.dataTransfer?.files?.[0];
      if (!file) return;
      try {
        const audio = await loadAudioFile(file);
        state.exampleId = "";
        markExample("");
        await ingestAudio(audio);
      } catch (err) {
        setStatus(`导入失败：${err.message || err}`);
      }
    });

    for (const btn of document.querySelectorAll(".mobile-tabs button")) {
      btn.addEventListener("click", () => {
        for (const b of document.querySelectorAll(".mobile-tabs button")) b.classList.toggle("active", b === btn);
        document.querySelector(".left-panel").classList.toggle("show", btn.dataset.tab === "info");
        document.querySelector(".right-panel").classList.toggle("show", btn.dataset.tab === "dsp");
        document.querySelector(".stage").style.display = btn.dataset.tab === "views" ? "flex" : "none";
      });
    }

    player.onEnded = () => {
      $("btn-play").textContent = "播放";
    };

    tick();
  }
}
