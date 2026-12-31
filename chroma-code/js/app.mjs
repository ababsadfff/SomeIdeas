import { encodeText } from "./codec.mjs";
import { applyDistortionPipeline } from "./distort.mjs";
import { PALETTE_FAMILIES, getPalette } from "./palettes.mjs";
import { imageToSvg, putImageData, renderMatrix } from "./raster.mjs";
import { decodeImage } from "./vision.mjs";

const PRESETS = [
  {
    name: "短诗",
    text: "春眠不觉晓，处处闻啼鸟。\n夜来风雨声，花落知多少。",
  },
  {
    name: "JSON 配置",
    text: JSON.stringify(
      {
        studio: "彩码工坊",
        palette: "spectral",
        ecc: "medium",
        colors: 8,
        locale: "zh-CN",
      },
      null,
      2
    ),
  },
  {
    name: "长链接",
    text: "https://news.ycombinator.com/item?id=51126393&utm_source=chromacode&utm_medium=matrix&utm_campaign=local-first-lab",
  },
  {
    name: "表情与多语",
    text: "ChromaCode 🌈 彩码工坊 — こんにちは世界 — مرحبا — café naïve — ∑∫√",
  },
];

const state = {
  encoded: null,
  clean: null,
  distorted: null,
  strokes: [],
  drawing: null,
  brush: "ink",
  lastDecoded: "",
};

const $ = (id) => document.getElementById(id);

function currentOptions() {
  return {
    colorCount: Number($("colorCount").value),
    palette: $("palette").value,
    eccLevel: $("eccLevel").value,
  };
}

function distortionParams() {
  return {
    blur: Number($("blur").value),
    angle: Number($("angle").value),
    tilt: Number($("tilt").value),
    brightness: Number($("brightness").value),
    temperature: Number($("temperature").value),
    saltPepper: Number($("salt").value),
    gaussianNoise: Number($("gauss").value),
  };
}

function syncSliderLabels() {
  $("blurVal").textContent = Number($("blur").value).toFixed(2);
  $("angleVal").textContent = `${$("angle").value}°`;
  $("tiltVal").textContent = $("tilt").value;
  $("brightnessVal").textContent = Number($("brightness").value).toFixed(2);
  $("temperatureVal").textContent = $("temperature").value;
  $("saltVal").textContent = Number($("salt").value).toFixed(3);
  $("gaussVal").textContent = $("gauss").value;
}

function renderPaletteStrip() {
  const pal = getPalette($("palette").value, Number($("colorCount").value));
  $("paletteStrip").innerHTML = pal.hexes.map((h) => `<i style="background:${h}"></i>`).join("");
}

function fillStats(stats) {
  const rows = [
    ["载荷字节", stats.payloadBytes],
    ["矩阵边长", `${stats.size} × ${stats.size}`],
    ["总符号数", stats.totalSymbols],
    ["数据格", stats.dataSymbols],
    ["每格比特", stats.bitsPerCell],
    ["有效比特/格", stats.effectiveBitsPerCell.toFixed(3)],
    ["校验字节", stats.parityBytes],
    ["载荷容量", stats.payloadCapacity],
    ["相对 QR 密度", `${stats.densityVsQr.toFixed(2)}×`],
    ["版本", `v${stats.version}`],
  ];
  $("stats").innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
}

function drawImageToCanvas(canvas, img) {
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d");
  putImageData(ctx, img);
}

function encodeNow() {
  const text = $("payload").value;
  try {
    const encoded = encodeText(text, currentOptions());
    state.encoded = encoded;
    const cellSize = encoded.size >= 49 ? 7 : encoded.size >= 37 ? 8 : 10;
    state.clean = renderMatrix(encoded, { cellSize, quiet: 4 });
    drawImageToCanvas($("cleanCanvas"), state.clean.image);
    fillStats(encoded.stats);
    $("encodeHint").textContent = `已编码 ${encoded.stats.payloadBytes} 字节，剩余容量 ${
      encoded.stats.payloadCapacity - encoded.stats.payloadBytes
    } 字节。`;
    runLab();
  } catch (err) {
    $("encodeHint").textContent = err.message;
  }
}

function runLab() {
  if (!state.clean) return;
  const distorted = applyDistortionPipeline(state.clean.image, distortionParams(), state.strokes);
  state.distorted = distorted;
  drawImageToCanvas($("labCanvas"), distorted);
  $("overlayCanvas").width = distorted.width;
  $("overlayCanvas").height = distorted.height;
  decodeCurrent(distorted, $("payload").value);
}

function decodeCurrent(img, expected) {
  const hint = state.encoded
    ? {
        palette: state.encoded.familyId,
        colorCount: state.encoded.colorCount,
        eccLevel: state.encoded.eccLevel,
      }
    : {};
  const result = decodeImage(img, hint);
  state.lastDecoded = result.text || "";
  $("decodedText").textContent = result.ok
    ? result.text
    : result.text || result.error || "解码失败";

  const matched = result.ok && expected != null && result.text === expected;
  const badge = $("matchBadge");
  if (result.ok && (expected == null || matched)) {
    badge.textContent = expected == null ? "CRC 通过" : "100% 完整匹配";
    badge.className = "badge ok";
  } else if (result.ok) {
    badge.textContent = "已解码，与原文不一致";
    badge.className = "badge bad";
  } else {
    badge.textContent = result.error || "解码失败";
    badge.className = "badge bad";
  }

  const dataCells = state.encoded?.layout.dataCells.length || 0;
  const raw =
    result.ok && dataCells
      ? (result.correctedCells?.length || 0) / dataCells
      : result.rawErrorRate;
  const rows = [
    ["原始符号误差率", raw == null ? "—" : `${(raw * 100).toFixed(2)}%`],
    ["RS 纠正符号", result.rsCorrected ?? "—"],
    ["CRC-32", result.crcOk ? "通过" : "失败"],
    ["解码耗时", result.decodeTimeMs != null ? `${result.decodeTimeMs.toFixed(1)} ms` : "—"],
    ["估计边长", result.size ?? "—"],
    ["纠正格数", result.correctedCells?.length ?? 0],
  ];
  $("decodeStats").innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  drawOverlay(result);
}

function drawOverlay(result) {
  const canvas = $("overlayCanvas");
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!result?.overlay?.map || !result.correctedCells?.length) return;
  ctx.fillStyle = "rgba(220, 38, 38, 0.45)";
  ctx.strokeStyle = "rgba(127, 29, 29, 0.9)";
  for (const cell of result.correctedCells) {
    const [x, y] = result.overlay.map(cell.c, cell.r);
    const m = result.module || 8;
    ctx.beginPath();
    ctx.rect(x - m * 0.45, y - m * 0.45, m * 0.9, m * 0.9);
    ctx.fill();
    ctx.stroke();
  }
}

function canvasPoint(evt) {
  const canvas = $("labCanvas");
  const rect = canvas.getBoundingClientRect();
  const x = ((evt.clientX - rect.left) / rect.width) * canvas.width;
  const y = ((evt.clientY - rect.top) / rect.height) * canvas.height;
  return { x, y };
}

function bindBrush() {
  const canvas = $("labCanvas");
  const start = (evt) => {
    evt.preventDefault();
    const p = canvasPoint(evt);
    state.drawing = {
      mode: state.brush,
      radius: Number($("brushSize").value),
      points: [p],
    };
    state.strokes.push(state.drawing);
    runLab();
  };
  const move = (evt) => {
    if (!state.drawing) return;
    state.drawing.points.push(canvasPoint(evt));
    runLab();
  };
  const end = () => {
    state.drawing = null;
  };
  canvas.addEventListener("pointerdown", start);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);
}

function download(filename, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function bindUi() {
  const presetBox = $("presets");
  for (const p of PRESETS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "secondary";
    btn.textContent = p.name;
    btn.addEventListener("click", () => {
      $("payload").value = p.text;
      encodeNow();
    });
    presetBox.appendChild(btn);
  }

  $("payload").addEventListener("input", encodeNow);
  $("colorCount").addEventListener("change", () => {
    renderPaletteStrip();
    encodeNow();
  });
  $("palette").addEventListener("change", () => {
    renderPaletteStrip();
    encodeNow();
  });
  $("eccLevel").addEventListener("change", encodeNow);

  for (const id of ["blur", "angle", "tilt", "brightness", "temperature", "salt", "gauss"]) {
    $(id).addEventListener("input", () => {
      syncSliderLabels();
      runLab();
    });
  }

  document.querySelectorAll("[data-brush]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.brush = btn.dataset.brush;
      document.querySelectorAll("[data-brush]").forEach((b) => b.classList.toggle("active", b === btn));
    });
  });

  $("clearBrush").addEventListener("click", () => {
    state.strokes = [];
    runLab();
  });
  $("resetLab").addEventListener("click", () => {
    for (const [id, v] of [
      ["blur", 0],
      ["angle", 0],
      ["tilt", 0],
      ["brightness", 1],
      ["temperature", 0],
      ["salt", 0],
      ["gauss", 0],
    ]) {
      $(id).value = v;
    }
    state.strokes = [];
    syncSliderLabels();
    runLab();
  });

  $("exportPng").addEventListener("click", () => {
    $("cleanCanvas").toBlob((blob) => download("chromacode.png", blob));
  });
  $("exportSvg").addEventListener("click", () => {
    if (!state.encoded) return;
    const svg = imageToSvg(state.encoded, { cellSize: 12, quiet: 4 });
    download("chromacode.svg", new Blob([svg], { type: "image/svg+xml" }));
  });
  $("copyDecoded").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(state.lastDecoded || "");
      $("matchBadge").textContent = "已复制解码文本";
    } catch {
      $("decodedText").focus();
    }
  });
  $("uploadPng").addEventListener("change", async (evt) => {
    const file = evt.target.files?.[0];
    if (!file) return;
    const bmp = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bmp, 0, 0);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    drawImageToCanvas($("labCanvas"), img);
    $("overlayCanvas").width = img.width;
    $("overlayCanvas").height = img.height;
    decodeCurrent(img, null);
  });

  $("themeToggle").addEventListener("click", () => {
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    document.documentElement.setAttribute("data-theme", dark ? "light" : "dark");
    $("themeToggle").textContent = dark ? "切换深色" : "切换浅色";
  });

  bindBrush();
}

function init() {
  renderPaletteStrip();
  syncSliderLabels();
  bindUi();
  encodeNow();
}

init();

// Keep palette family names referenced for the studio chrome.
void PALETTE_FAMILIES;
