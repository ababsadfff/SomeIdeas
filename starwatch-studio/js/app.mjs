import {
  LOCATION_PRESETS,
  parseIsoDate,
  parseTime,
  skySnapshot,
  twilightWindows,
  milkyWayVisibility,
  formatHms,
  formatDeg,
  localMinuteToJd,
} from "./astro.mjs";
import { photographyAdvice, starTrailPlan, SENSOR_PRESETS } from "./photo.mjs";
import {
  createEmptyPlan,
  serializePlan,
  parsePlanBundle,
  loadPlans,
  upsertPlan,
  deletePlan,
} from "./plans.mjs";
import { createSkyRenderer } from "./sky-canvas.mjs";

const $ = (id) => document.getElementById(id);

const storage = window.localStorage;
const canvas = $("sky-canvas");
const renderer = createSkyRenderer(canvas);

const state = {
  location: { ...LOCATION_PRESETS[0] },
  date: todayIso(),
  minutes: 21 * 60 + 30,
  layers: {
    constellations: true,
    constellationNames: true,
    starLabels: true,
    grid: true,
    cardinals: true,
    sunMoon: true,
    milkyWay: true,
  },
  rotationDeg: 0,
  dragMode: "rotate",
  photo: {
    focalMm: 24,
    sensor: "ff",
    aperture: 2.8,
    iso: 1600,
    trailHours: 2,
    trailExposure: 30,
    trailInterval: 1,
    trailDec: 0,
  },
  notes: "",
  selected: null,
  snapshot: null,
  twilight: null,
  milky: null,
};

function todayIso() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function minutesToTime(total) {
  let m = Math.round(total);
  while (m < 0) m += 1440;
  while (m >= 1440) m -= 1440;
  const hour = Math.floor(m / 60);
  const minute = m % 60;
  return { hour, minute, text: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}` };
}

function currentDateParts() {
  return parseIsoDate(state.date);
}

function recomputeAstro() {
  const { year, month, day } = currentDateParts();
  const { hour, minute } = minutesToTime(state.minutes);
  state.snapshot = skySnapshot({
    year,
    month,
    day,
    hour,
    minute,
    utcOffsetHours: state.location.utcOffset,
    latDeg: state.location.lat,
    lonDeg: state.location.lon,
  });
  state.twilight = twilightWindows({
    year,
    month,
    day,
    utcOffsetHours: state.location.utcOffset,
    latDeg: state.location.lat,
    lonDeg: state.location.lon,
  });
  state.milky = milkyWayVisibility({
    year,
    month,
    day,
    utcOffsetHours: state.location.utcOffset,
    latDeg: state.location.lat,
    lonDeg: state.location.lon,
  });
}

function fillPresets() {
  const box = $("preset-row");
  box.innerHTML = "";
  for (const p of LOCATION_PRESETS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip";
    btn.dataset.id = p.id;
    btn.textContent = p.name;
    btn.addEventListener("click", () => applyPreset(p));
    box.appendChild(btn);
  }
}

function applyPreset(p) {
  state.location = { name: p.name, lat: p.lat, lon: p.lon, utcOffset: p.utcOffset, id: p.id };
  $("lat").value = p.lat;
  $("lon").value = p.lon;
  $("utc-offset").value = p.utcOffset;
  $("location-name").textContent = p.name;
  highlightPreset();
  refresh(true);
}

function highlightPreset() {
  for (const btn of $("preset-row").querySelectorAll(".chip")) {
    btn.classList.toggle("active", btn.dataset.id === state.location.id);
  }
}

function readManualLocation() {
  const lat = Number($("lat").value);
  const lon = Number($("lon").value);
  const utcOffset = Number($("utc-offset").value);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) return;
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) return;
  if (!Number.isFinite(utcOffset) || utcOffset < -12 || utcOffset > 14) return;
  state.location = {
    name: "自定义坐标",
    lat,
    lon,
    utcOffset,
    id: "custom",
  };
  $("location-name").textContent = "自定义坐标";
  highlightPreset();
  refresh(true);
}

function bindLayers() {
  const map = {
    "tog-constellations": "constellations",
    "tog-cnames": "constellationNames",
    "tog-slabels": "starLabels",
    "tog-grid": "grid",
    "tog-cardinals": "cardinals",
    "tog-sunmoon": "sunMoon",
    "tog-milky": "milkyWay",
  };
  for (const [id, key] of Object.entries(map)) {
    $(id).addEventListener("change", (e) => {
      state.layers[key] = e.target.checked;
      draw();
    });
  }
}

function syncLayerInputs() {
  $("tog-constellations").checked = state.layers.constellations;
  $("tog-cnames").checked = state.layers.constellationNames;
  $("tog-slabels").checked = state.layers.starLabels;
  $("tog-grid").checked = state.layers.grid;
  $("tog-cardinals").checked = state.layers.cardinals;
  $("tog-sunmoon").checked = state.layers.sunMoon;
  $("tog-milky").checked = state.layers.milkyWay;
}

function updateClockUi() {
  const t = minutesToTime(state.minutes);
  $("time-input").value = t.text;
  $("time-slider").value = String(Math.round(((state.minutes % 1440) + 1440) % 1440));
  $("time-readout").textContent = t.text;
}

function renderTwilight() {
  const tw = state.twilight;
  const rows = [
    ["日出", tw.sunrise],
    ["日落", tw.sunset],
    ["民用黎明 −6°", tw.civilDawn],
    ["民用暮光 −6°", tw.civilDusk],
    ["航海黎明 −12°", tw.nauticalDawn],
    ["航海暮光 −12°", tw.nauticalDusk],
    ["天文黎明 −18°", tw.astroDawn],
    ["天文暮光 −18°", tw.astroDusk],
    ["月出", tw.moonrise],
    ["月落", tw.moonset],
  ];
  $("twilight-list").innerHTML = rows
    .map(([k, v]) => `<li><span>${k}</span><strong>${v ? v.label : "无 / 极昼极夜"}</strong></li>`)
    .join("");
  if (tw.nightWindow) {
    $("night-window").textContent = `完全黑夜窗口 ${tw.nightWindow.start.label} → ${tw.nightWindow.end.label}（约 ${tw.nightWindow.durationHours.toFixed(1)} 小时）`;
  } else {
    $("night-window").textContent = "今夜没有完整的天文黑夜窗口（可能接近极昼或高纬夏季）。";
  }
}

function renderSkyMeta() {
  const s = state.snapshot;
  $("jd-readout").textContent = s.jd.toFixed(5);
  $("gmst-readout").textContent = formatHms(s.gmstHours, true);
  $("lst-readout").textContent = formatHms(s.lstHours, true);
  $("sun-alt").textContent = `${formatDeg(s.sun.altitude)} / 方位 ${formatDeg(s.sun.azimuth, 0)}`;
  $("moon-alt").textContent = `${formatDeg(s.moon.altitude)} / 方位 ${formatDeg(s.moon.azimuth, 0)}`;
  $("moon-phase").textContent = `${s.moon.phase.nameZh} · 照明 ${s.moon.phase.illuminationPercent.toFixed(1)}%`;
  $("core-alt").textContent = `${formatDeg(s.galacticCenter.altitude)} / 方位 ${formatDeg(s.galacticCenter.azimuth, 0)}`;
  const mw = state.milky;
  $("mw-quality").textContent = mw.quality;
  if (mw.windows.length) {
    $("mw-window").textContent = mw.windows
      .map((w) => `${w.start.label}–${w.end.label}（峰值 ${w.peak.label}）`)
      .join("；");
  } else {
    $("mw-window").textContent = "今夜未形成稳定的银心可见窗口。";
  }
}

function currentPhotoAdvice() {
  const sensor = SENSOR_PRESETS[state.photo.sensor] || SENSOR_PRESETS.ff;
  return photographyAdvice({
    focalMm: state.photo.focalMm,
    cropFactor: sensor.crop,
    aperture: state.photo.aperture,
    iso: state.photo.iso,
    pixelPitchUm: sensor.pixelPitchUm,
    moonIllumination: state.snapshot?.moon.phase.illumination || 0,
    decDeg: state.photo.trailDec,
  });
}

function renderPhoto() {
  const advice = currentPhotoAdvice();
  const trail = starTrailPlan({
    durationHours: state.photo.trailHours,
    exposureSeconds: state.photo.trailExposure,
    intervalSeconds: state.photo.trailInterval,
    declinationDeg: state.photo.trailDec,
  });
  $("rule500").textContent = `${advice.rule500Seconds.toFixed(1)} 秒`;
  $("npf").textContent = `${advice.npfSeconds.toFixed(1)} 秒`;
  $("npf-dec").textContent = `${advice.npfDecSeconds.toFixed(1)} 秒`;
  $("rec-exp").textContent = `${advice.recommendedSeconds.toFixed(1)} 秒`;
  $("eq-focal").textContent = `${advice.equivalentFocalMm.toFixed(0)} mm`;
  $("ev100").textContent = advice.brightness.ev100.toFixed(2);
  $("ev-iso").textContent = advice.brightness.evIso.toFixed(2);
  $("scene-hint").textContent = `${advice.brightness.scene}。${advice.brightness.hint} 场景判断按不少于 15 秒的参考曝光估算。`;
  $("photo-summary").textContent = advice.summaryZh;
  $("trail-arc").textContent = `${trail.arcDeg.toFixed(1)}°（极向 ${trail.polarArcDeg.toFixed(1)}°）`;
  $("trail-shots").textContent = `${trail.shotCount} 张`;
}

function draw() {
  if (!state.snapshot) return;
  const t = minutesToTime(state.minutes);
  renderer.render({
    lat: state.location.lat,
    snapshot: state.snapshot,
    layers: state.layers,
    rotationDeg: state.rotationDeg,
  });
  $("sky-caption").textContent = `${state.location.name}  ${state.date}  ${t.text}  LST ${formatHms(state.snapshot.lstHours)}`;
}

function refresh(fullAstro) {
  if (fullAstro) recomputeAstro();
  else {
    const { year, month, day } = currentDateParts();
    const { hour, minute } = minutesToTime(state.minutes);
    state.snapshot = skySnapshot({
      year,
      month,
      day,
      hour,
      minute,
      utcOffsetHours: state.location.utcOffset,
      latDeg: state.location.lat,
      lonDeg: state.location.lon,
    });
  }
  updateClockUi();
  renderTwilight();
  renderSkyMeta();
  renderPhoto();
  draw();
}

function collectPlan(name) {
  const t = minutesToTime(state.minutes);
  const sensor = SENSOR_PRESETS[state.photo.sensor] || SENSOR_PRESETS.ff;
  return createEmptyPlan({
    id: `plan-${Date.now()}`,
    name: name || `${state.location.name} ${state.date} ${t.text}`,
    location: {
      name: state.location.name,
      lat: state.location.lat,
      lon: state.location.lon,
      utcOffset: state.location.utcOffset,
    },
    datetime: { date: state.date, time: t.text },
    photo: {
      focalMm: state.photo.focalMm,
      sensor: state.photo.sensor,
      crop: sensor.crop,
      aperture: state.photo.aperture,
      iso: state.photo.iso,
      pixelPitchUm: sensor.pixelPitchUm,
      trailHours: state.photo.trailHours,
      trailExposure: state.photo.trailExposure,
      trailInterval: state.photo.trailInterval,
    },
    layers: { ...state.layers },
    view: { rotationDeg: state.rotationDeg, dragMode: state.dragMode },
    notes: state.notes,
  });
}

function applyPlan(plan) {
  state.location = {
    name: plan.location.name,
    lat: plan.location.lat,
    lon: plan.location.lon,
    utcOffset: plan.location.utcOffset,
    id: LOCATION_PRESETS.find((p) => p.name === plan.location.name)?.id || "custom",
  };
  state.date = plan.datetime.date;
  const tm = parseTime(plan.datetime.time);
  state.minutes = tm.hour * 60 + tm.minute;
  state.layers = { ...state.layers, ...plan.layers };
  state.rotationDeg = plan.view?.rotationDeg || 0;
  state.dragMode = plan.view?.dragMode || "rotate";
  state.photo = {
    ...state.photo,
    focalMm: plan.photo.focalMm,
    sensor: plan.photo.sensor || "ff",
    aperture: plan.photo.aperture,
    iso: plan.photo.iso,
    trailHours: plan.photo.trailHours ?? 2,
    trailExposure: plan.photo.trailExposure ?? 30,
    trailInterval: plan.photo.trailInterval ?? 1,
  };
  state.notes = plan.notes || "";
  $("date-input").value = state.date;
  $("lat").value = state.location.lat;
  $("lon").value = state.location.lon;
  $("utc-offset").value = state.location.utcOffset;
  $("location-name").textContent = state.location.name;
  $("focal").value = state.photo.focalMm;
  $("sensor").value = state.photo.sensor;
  $("aperture").value = state.photo.aperture;
  $("iso").value = state.photo.iso;
  $("trail-hours").value = state.photo.trailHours;
  $("trail-exp").value = state.photo.trailExposure;
  $("trail-interval").value = state.photo.trailInterval;
  $("notes").value = state.notes;
  $("drag-mode").value = state.dragMode;
  $("rotation").value = String(state.rotationDeg);
  syncLayerInputs();
  highlightPreset();
  refresh(true);
}

function renderPlanList() {
  const plans = loadPlans(storage);
  const box = $("plan-list");
  if (!plans.length) {
    box.innerHTML = `<p class="muted">还没有保存的计划。可先调好地点与时间，再点“保存计划”。</p>`;
    return;
  }
  box.innerHTML = "";
  for (const plan of plans) {
    const row = document.createElement("div");
    row.className = "plan-item";
    row.innerHTML = `<div><strong>${escapeHtml(plan.name)}</strong><span>${escapeHtml(plan.location.name)} · ${escapeHtml(plan.datetime.date)} ${escapeHtml(plan.datetime.time)}</span></div>`;
    const loadBtn = document.createElement("button");
    loadBtn.type = "button";
    loadBtn.textContent = "载入";
      loadBtn.addEventListener("click", () => {
      applyPlan(plan);
      $("plan-status").textContent = `已载入计划「${plan.name}」。`;
    });
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "ghost";
    delBtn.textContent = "删除";
    delBtn.addEventListener("click", () => {
      deletePlan(storage, plan.id);
      renderPlanList();
    });
    row.append(loadBtn, delBtn);
    box.appendChild(row);
  }
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function downloadText(filename, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function bindPhotoInputs() {
  const sync = () => {
    state.photo.focalMm = Number($("focal").value);
    state.photo.sensor = $("sensor").value;
    state.photo.aperture = Number($("aperture").value);
    state.photo.iso = Number($("iso").value);
    state.photo.trailHours = Number($("trail-hours").value);
    state.photo.trailExposure = Number($("trail-exp").value);
    state.photo.trailInterval = Number($("trail-interval").value);
    state.photo.trailDec = Number($("trail-dec").value);
    renderPhoto();
  };
  for (const id of ["focal", "sensor", "aperture", "iso", "trail-hours", "trail-exp", "trail-interval", "trail-dec"]) {
    $(id).addEventListener("input", sync);
    $(id).addEventListener("change", sync);
  }
}

function bindCanvasInteraction() {
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let moved = false;

  canvas.addEventListener("pointerdown", (e) => {
    dragging = true;
    moved = false;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    if (Math.hypot(dx, dy) > 2) moved = true;
    lastX = e.clientX;
    lastY = e.clientY;
    if (state.dragMode === "time") {
      state.minutes = (state.minutes + dx * 1.6 + 1440) % 1440;
      refresh(false);
    } else {
      state.rotationDeg = (state.rotationDeg + dx * 0.35 + 360) % 360;
      $("rotation").value = String(Math.round(state.rotationDeg));
      draw();
    }
  });
  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    if (!moved) {
      const rect = canvas.getBoundingClientRect();
      const hit = renderer.hitTest(e.clientX - rect.left, e.clientY - rect.top);
      if (hit) {
        state.selected = hit;
        $("star-inspect").innerHTML = `<strong>${escapeHtml(hit.star.nameZh)}</strong> ${escapeHtml(hit.star.name)} · ${escapeHtml(hit.star.bayer)}<br>星等 ${hit.star.mag.toFixed(2)} · 光谱 ${escapeHtml(hit.star.spect)} · 高度 ${formatDeg(hit.hz.altitude)} · 方位 ${formatDeg(hit.hz.azimuth, 0)}`;
      }
    }
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
}

function bindUi() {
  $("date-input").value = state.date;
  $("lat").value = state.location.lat;
  $("lon").value = state.location.lon;
  $("utc-offset").value = state.location.utcOffset;
  fillPresets();
  highlightPreset();
  bindLayers();
  bindPhotoInputs();
  bindCanvasInteraction();

  $("date-input").addEventListener("change", (e) => {
    state.date = e.target.value;
    refresh(true);
  });
  $("time-input").addEventListener("change", (e) => {
    const tm = parseTime(e.target.value);
    state.minutes = tm.hour * 60 + tm.minute;
    refresh(false);
  });
  $("time-slider").addEventListener("input", (e) => {
    state.minutes = Number(e.target.value);
    refresh(false);
  });
  $("apply-coords").addEventListener("click", readManualLocation);
  $("drag-mode").addEventListener("change", (e) => {
    state.dragMode = e.target.value;
  });
  $("rotation").addEventListener("input", (e) => {
    state.rotationDeg = Number(e.target.value);
    draw();
  });
  $("notes").addEventListener("input", (e) => {
    state.notes = e.target.value;
  });

  $("btn-save").addEventListener("click", () => {
    const name = $("plan-name").value.trim() || undefined;
    upsertPlan(storage, collectPlan(name));
    renderPlanList();
    $("plan-status").textContent = "计划已保存到本机。";
  });
  $("btn-export-json").addEventListener("click", () => {
    downloadText("starwatch-plan.json", serializePlan(collectPlan($("plan-name").value.trim())), "application/json");
  });
  $("import-file").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const plans = parsePlanBundle(text);
    for (const p of plans) upsertPlan(storage, p);
    if (plans[0]) applyPlan(plans[0]);
    renderPlanList();
    $("plan-status").textContent = `已导入 ${plans.length} 条计划。`;
    e.target.value = "";
  });
  $("btn-export-png").addEventListener("click", () => {
    const t = minutesToTime(state.minutes);
    const advice = currentPhotoAdvice();
    const lines = [
      `${state.location.name}  ${state.date} ${t.text}  UTC${state.location.utcOffset >= 0 ? "+" : ""}${state.location.utcOffset}`,
      `太阳高度 ${formatDeg(state.snapshot.sun.altitude)}   月亮 ${state.snapshot.moon.phase.nameZh} ${state.snapshot.moon.phase.illuminationPercent.toFixed(0)}%`,
      $("night-window").textContent,
      `银河：${state.milky.quality}   银心高度 ${formatDeg(state.snapshot.galacticCenter.altitude)}`,
      `建议点状曝光 ${advice.recommendedSeconds.toFixed(1)} 秒（500 法则 ${advice.rule500Seconds.toFixed(1)} 秒 / NPF ${advice.npfSeconds.toFixed(1)} 秒）`,
      "星历为紧凑解析近似，仅供规划参考。",
    ];
    const url = renderer.exportPng(state, lines);
    const a = document.createElement("a");
    a.href = url;
    a.download = `starwatch-${state.date}-${t.text.replace(":", "")}.png`;
    a.click();
  });

  window.addEventListener("resize", () => draw());
}

function init() {
  bindUi();
  renderPlanList();
  refresh(true);
}

init();

// 便于自动化检查当前快照
window.__starwatch = {
  getState: () => state,
  refresh,
  localMinuteToJd,
};
