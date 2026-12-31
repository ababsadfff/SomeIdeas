import { COLLATZ_LIMITS, constructByStoppingTime, nearestCoralNode, trajectory, verifyStoppingTime } from "./collatz.js";
import { buildPrimeAtlas, gapHistogram, recordGaps, samplePrimeCount } from "./atlas.js";
import {
  downloadBlob,
  formatCompact,
  formatFactors,
  formatGrouped,
  toBigIntStrict,
} from "./format.js";
import {
  loadLocalState,
  makeBookmarkId,
  parseState,
  saveLocalState,
  serializeState,
} from "./persist.js";
import {
  buildSacksPoints,
  buildUlamPoints,
  nearestPoint,
  residueClassReport,
  sieve,
  twinPairs,
  twinPartnerMap,
} from "./primes.js";
import {
  canvasesToPng,
  coralBounds,
  drawCoral,
  drawPrimeCharts,
  drawResidueRings,
  drawSpiral,
  drawTrajectory,
  hitPrimeChart,
  hitResidue,
  hitTrajectory,
  spiralBounds,
} from "./render.js";
import { attachViewportControls, resizeCanvas, Viewport } from "./viewport.js";

const state = loadLocalState();

const els = {
  start: document.getElementById("collatz-start"),
  t: document.getElementById("collatz-t"),
  tLabel: document.getElementById("label-t"),
  log: document.getElementById("collatz-log"),
  twinN: document.getElementById("twin-n"),
  twinNLabel: document.getElementById("label-twin-n"),
  gapN: document.getElementById("gap-n"),
  gapNLabel: document.getElementById("label-gap-n"),
  inspect: document.getElementById("inspect"),
  stats: document.getElementById("stats"),
  constructList: document.getElementById("construct-list"),
  bookmarks: document.getElementById("bookmark-list"),
  status: document.getElementById("status-text"),
  file: document.getElementById("file-json"),
  help: document.getElementById("help-dialog"),
  canvasCollatz: document.getElementById("canvas-collatz"),
  canvasSpiral: document.getElementById("canvas-spiral"),
  canvasRings: document.getElementById("canvas-rings"),
  canvasGaps: document.getElementById("canvas-gaps"),
};

const views = {
  collatz: new Viewport(),
  spiral: new Viewport(),
  rings: new Viewport(),
  gaps: new Viewport(),
};

const runtime = {
  traj: null,
  construction: null,
  coralHover: null,
  trajHover: null,
  trajPoints: [],
  twinModel: null,
  twinHover: null,
  ringReport: null,
  ringHover: null,
  atlas: null,
  series: [],
  histogram: [],
  gapPlot: null,
  gapHoverX: null,
  selectedConstruct: null,
};

function persist() {
  saveLocalState(state);
}

function setStatus(text) {
  els.status.textContent = text;
}

function setInspect(html) {
  els.inspect.innerHTML = html;
}

function setStats(rows) {
  els.stats.innerHTML = rows
    .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`)
    .join("");
}

function currentTab() {
  return state.tab;
}

function showTab(tab) {
  state.tab = tab;
  document.querySelectorAll(".tabs button").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.tab === tab);
  });
  document.querySelectorAll("[data-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.panel !== tab;
  });
  document.querySelectorAll("[data-stage]").forEach((stage) => {
    stage.hidden = stage.dataset.stage !== tab;
  });
  persist();
  document.querySelector(".stage-tools").hidden = tab === "book";
  setInspect('<p class="muted">把指针停在数字、珊瑚节点或曲线上，即可查看因数与统计。</p>');
  requestAnimationFrame(() => {
    fitCurrent(false);
    drawCurrent();
  });
}

function syncControls() {
  els.start.value = state.collatz.start;
  els.t.value = String(state.collatz.targetT);
  els.tLabel.textContent = String(state.collatz.targetT);
  els.log.checked = state.collatz.logScale;
  els.twinN.value = String(state.twins.limit);
  els.twinNLabel.textContent = String(state.twins.limit);
  els.gapN.value = String(state.gaps.limit);
  els.gapNLabel.textContent = String(state.gaps.limit);
  document.getElementById("mode-forward").classList.toggle("is-active", state.collatz.mode === "forward");
  document.getElementById("mode-inverse").classList.toggle("is-active", state.collatz.mode === "inverse");
  document.getElementById("spiral-ulam").classList.toggle("is-active", state.twins.spiral === "ulam");
  document.getElementById("spiral-sacks").classList.toggle("is-active", state.twins.spiral === "sacks");
  document.getElementById("mod-30").classList.toggle("is-active", state.twins.modulus === 30);
  document.getElementById("mod-240").classList.toggle("is-active", state.twins.modulus === 240);
}

function computeCollatzForward() {
  runtime.traj = trajectory(state.collatz.start);
  runtime.selectedConstruct = null;
}

function computeConstruction() {
  runtime.construction = constructByStoppingTime(state.collatz.targetT, {
    maxNodes: COLLATZ_LIMITS.defaultMaxNodes,
  });
  renderConstructList();
}

function computeTwins() {
  const limit = state.twins.limit;
  const isPrime = sieve(limit);
  const pairs = twinPairs(isPrime, { maxSecond: limit });
  const partner = twinPartnerMap(pairs);
  const points =
    state.twins.spiral === "sacks"
      ? buildSacksPoints(limit, 8)
      : scaleUlam(buildUlamPoints(limit), 14);
  runtime.twinModel = {
    limit,
    isPrime,
    pairs,
    twins: { pairs, partner },
    points,
    kind: state.twins.spiral,
  };
  runtime.ringReport = residueClassReport(pairs, state.twins.modulus);
}

function scaleUlam(points, cell) {
  const out = points.slice();
  for (let n = 1; n < out.length; n += 1) {
    if (!out[n]) continue;
    out[n] = { n, x: out[n].x * cell, y: out[n].y * cell };
  }
  return out;
}

function computeGaps() {
  runtime.atlas = buildPrimeAtlas(state.gaps.limit);
  runtime.series = samplePrimeCount(runtime.atlas.pi);
  runtime.histogram = gapHistogram(runtime.atlas.gaps);
}

function renderConstructList() {
  const built = runtime.construction;
  if (!built) {
    els.constructList.className = "construct-list muted";
    els.constructList.textContent = "尚未构造。";
    return;
  }
  els.constructList.className = "construct-list";
  const head = `<p>T = ${built.T} · 共 ${built.count} 个整数${built.truncated ? " · 节点达到上限，结果被截断" : ""}</p>`;
  const items = built.numbers
    .slice(0, 80)
    .map(
      (n) =>
        `<button type="button" data-construct="${n.toString()}">${formatCompact(n)} · ${formatFactors(n)}</button>`
    )
    .join("");
  els.constructList.innerHTML = head + (items || "<p class='muted'>这一层没有完整枚举到整数。</p>");
}

function renderBookmarks() {
  if (!state.bookmarks.length) {
    els.bookmarks.innerHTML = "<li class='muted'>还没有收藏。在各页签里点「收藏当前发现」。</li>";
    return;
  }
  els.bookmarks.innerHTML = state.bookmarks
    .map(
      (bm) => `<li>
        <div>
          <strong>${escapeHtml(bm.title)}</strong>
          <div class="muted">${escapeHtml(kindLabel(bm.kind))} · ${new Date(bm.createdAt).toLocaleString("zh-CN")}</div>
        </div>
        <div>
          <button type="button" data-open="${bm.id}">打开</button>
          <button type="button" data-del="${bm.id}">删除</button>
        </div>
      </li>`
    )
    .join("");
}

function kindLabel(kind) {
  return { collatz: "考拉兹轨迹", construct: "逆树构造", twin: "孪生素数", prime: "素数", gap: "素数间隔" }[kind] || kind;
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function addBookmark(bookmark) {
  state.bookmarks.unshift(bookmark);
  persist();
  renderBookmarks();
  setStatus(`已收藏：${bookmark.title}`);
}

function bookmarkCurrent() {
  if (currentTab() === "collatz") {
    if (state.collatz.mode === "inverse" && runtime.selectedConstruct) {
      addBookmark({
        id: makeBookmarkId(),
        kind: "construct",
        title: `T=${state.collatz.targetT} · ${formatCompact(runtime.selectedConstruct)}`,
        createdAt: Date.now(),
        note: "",
        payload: { targetT: state.collatz.targetT, value: runtime.selectedConstruct.toString() },
      });
      return;
    }
    if (!runtime.traj) computeCollatzForward();
    addBookmark({
      id: makeBookmarkId(),
      kind: "collatz",
      title: `起点 ${formatCompact(runtime.traj.start)}`,
      createdAt: Date.now(),
      note: "",
      payload: {
        start: runtime.traj.start.toString(),
        stoppingTime: runtime.traj.stoppingTime,
        peak: runtime.traj.peak.toString(),
      },
    });
    return;
  }
  if (currentTab() === "twins") {
    const n = runtime.twinHover;
    if (!n) {
      setStatus("请先在螺旋上点选一个素数或孪生对。");
      return;
    }
    const partner = runtime.twinModel.twins.partner.get(n);
    if (partner) {
      addBookmark({
        id: makeBookmarkId(),
        kind: "twin",
        title: `孪生 ${Math.min(n, partner)} 与 ${Math.max(n, partner)}`,
        createdAt: Date.now(),
        note: "",
        payload: { a: Math.min(n, partner), b: Math.max(n, partner) },
      });
    } else if (runtime.twinModel.isPrime[n]) {
      addBookmark({
        id: makeBookmarkId(),
        kind: "prime",
        title: `素数 ${n}`,
        createdAt: Date.now(),
        note: "",
        payload: { n },
      });
    } else {
      setStatus("当前点不是素数，无法收藏。");
    }
    return;
  }
  if (currentTab() === "gaps" && runtime.atlas) {
    const g = runtime.atlas.maxGap;
    addBookmark({
      id: makeBookmarkId(),
      kind: "gap",
      title: `最大间隔 ${g.gap}（${g.after} → ${g.before}）`,
      createdAt: Date.now(),
      note: "",
      payload: { after: g.after, before: g.before, gap: g.gap },
    });
  }
}

function openBookmark(id) {
  const bm = state.bookmarks.find((item) => item.id === id);
  if (!bm) return;
  if (bm.kind === "collatz") {
    state.collatz.mode = "forward";
    state.collatz.start = bm.payload.start;
    computeCollatzForward();
    showTab("collatz");
  } else if (bm.kind === "construct") {
    state.collatz.mode = "inverse";
    state.collatz.targetT = bm.payload.targetT;
    computeConstruction();
    runtime.selectedConstruct = BigInt(bm.payload.value);
    showTab("collatz");
  } else if (bm.kind === "twin" || bm.kind === "prime") {
    showTab("twins");
    runtime.twinHover = bm.kind === "twin" ? bm.payload.a : bm.payload.n;
    inspectTwin(runtime.twinHover);
  } else if (bm.kind === "gap") {
    showTab("gaps");
    runtime.gapHoverX = bm.payload.before;
  }
  syncControls();
  drawCurrent();
}

function inspectCollatzValue(n, extra) {
  setInspect(`
    <p><strong>${formatGrouped(n)}</strong></p>
    <p>因数：${formatFactors(n)}</p>
    <p class="muted">${extra}</p>
  `);
}

function inspectTwin(n) {
  if (!runtime.twinModel || !n) return;
  const prime = Boolean(runtime.twinModel.isPrime[n]);
  const partner = runtime.twinModel.twins.partner.get(n);
  setInspect(`
    <p><strong>${n}</strong> ${prime ? "是素数" : "是合数"}</p>
    <p>因数：${formatFactors(n)}</p>
    <p>模 30 余 ${n % 30} · 模 240 余 ${n % 240}</p>
    <p>${partner ? `孪生伴侣：${partner}` : "当前范围内没有孪生伴侣"}</p>
  `);
}

function updateStats() {
  if (currentTab() === "collatz") {
    if (state.collatz.mode === "forward" && runtime.traj) {
      const t = runtime.traj;
      setStats([
        ["起点", formatCompact(t.start)],
        ["总停止时间", String(t.stoppingTime)],
        ["峰值", formatCompact(t.peak)],
        ["奇数步", String(t.oddSteps)],
        ["偶数步", String(t.evenSteps)],
        ["回到 1", t.reachedOne ? "是" : t.haltReason],
      ]);
    } else if (runtime.construction) {
      setStats([
        ["目标 T", String(runtime.construction.T)],
        ["构造个数", String(runtime.construction.count)],
        ["树节点", String(runtime.construction.tree.count)],
        ["截断", runtime.construction.truncated ? "是" : "否"],
      ]);
    }
    return;
  }
  if (currentTab() === "twins" && runtime.twinModel) {
    const primes = runtime.twinModel.isPrime.reduce((s, v) => s + v, 0);
    setStats([
      ["上限 N", String(runtime.twinModel.limit)],
      ["π(N)", String(primes)],
      ["孪生对数", String(runtime.twinModel.pairs.length)],
      ["剩余类", `模 ${state.twins.modulus}`],
      ["通道数", String(runtime.ringReport.allowed.length)],
      ["定理核对", runtime.ringReport.ok ? "通过" : "发现例外"],
    ]);
    return;
  }
  if (currentTab() === "gaps" && runtime.atlas) {
    setStats([
      ["上限 N", String(runtime.atlas.limit)],
      ["π(N)", String(runtime.atlas.piN)],
      ["N / ln N", runtime.atlas.approx.toFixed(2)],
      ["比值", runtime.atlas.ratio.toFixed(3)],
      ["最大间隔", `${runtime.atlas.maxGap.gap}（${runtime.atlas.maxGap.after}→${runtime.atlas.maxGap.before}）`],
      ["纪录间隔数", String(recordGaps(runtime.atlas.gaps).length)],
    ]);
  }
}

function drawCollatz() {
  const { ctx, width, height } = resizeCanvas(els.canvasCollatz);
  if (state.collatz.mode === "forward") {
    if (!runtime.traj) computeCollatzForward();
    const drawn = drawTrajectory(ctx, width, height, runtime.traj, views.collatz, {
      logScale: state.collatz.logScale,
      hoverIndex: runtime.trajHover,
    });
    runtime.trajPoints = drawn.points;
  } else {
    if (!runtime.construction) computeConstruction();
    drawCoral(ctx, width, height, runtime.construction.tree, views.collatz, {
      highlight: runtime.coralHover,
      targetDepth: runtime.construction.T,
    });
  }
}

function drawTwins() {
  if (!runtime.twinModel) computeTwins();
  const spiral = resizeCanvas(els.canvasSpiral);
  drawSpiral(spiral.ctx, spiral.width, spiral.height, runtime.twinModel, views.spiral, {
    hoverN: runtime.twinHover,
  });
  const rings = resizeCanvas(els.canvasRings);
  drawResidueRings(rings.ctx, rings.width, rings.height, runtime.ringReport, views.rings, {
    hoverResidue: runtime.ringHover,
  });
}

function drawGaps() {
  if (!runtime.atlas) computeGaps();
  const { ctx, width, height } = resizeCanvas(els.canvasGaps);
  const drawn = drawPrimeCharts(ctx, width, height, runtime.atlas, runtime.series, views.gaps, {
    histogram: runtime.histogram,
    hoverX: runtime.gapHoverX,
  });
  runtime.gapPlot = drawn.plot;
}

function drawCurrent() {
  if (currentTab() === "collatz") drawCollatz();
  if (currentTab() === "twins") drawTwins();
  if (currentTab() === "gaps") drawGaps();
  updateStats();
}

function fitCurrent(force = true) {
  if (currentTab() === "collatz") {
    const rect = els.canvasCollatz.getBoundingClientRect();
    if (state.collatz.mode === "inverse") {
      if (!runtime.construction) computeConstruction();
      views.collatz.fitBox(coralBounds(runtime.construction.tree), rect.width, rect.height, 48);
    } else if (force) {
      views.collatz.reset(1, 0, 0);
    }
  }
  if (currentTab() === "twins") {
    if (!runtime.twinModel) computeTwins();
    const rect = els.canvasSpiral.getBoundingClientRect();
    views.spiral.fitBox(spiralBounds(runtime.twinModel.points, runtime.twinModel.limit), rect.width, rect.height, 28);
    views.rings.reset(1, 0, 0);
  }
  if (currentTab() === "gaps" && force) views.gaps.reset(1, 0, 0);
}

function activeViewport() {
  if (currentTab() === "twins") return views.spiral;
  if (currentTab() === "gaps") return views.gaps;
  return views.collatz;
}

function bindCanvas(canvas, viewport, handlers) {
  attachViewportControls(canvas, viewport, {
    onChange: () => drawCurrent(),
    onHover: handlers.onHover,
    onTap: handlers.onTap,
  });
}

function hoverCollatz(sx, sy) {
  if (sx == null) {
    runtime.trajHover = null;
    runtime.coralHover = null;
    drawCollatz();
    return;
  }
  if (state.collatz.mode === "forward") {
    const hit = hitTrajectory(runtime.trajPoints, views.collatz, sx, sy);
    runtime.trajHover = hit ? hit.i : null;
    if (hit) inspectCollatzValue(hit.n, `第 ${hit.i} 步`);
    drawCollatz();
    return;
  }
  const world = views.collatz.screenToWorld(sx, sy);
  const node = nearestCoralNode(runtime.construction.tree, world.x, world.y, 18 / views.collatz.scale);
  runtime.coralHover = node;
  if (node) inspectCollatzValue(node.value, `逆树深度 ${node.depth} · ${node.kind === "odd" ? "奇数前驱" : node.kind === "double" ? "加倍前驱" : "根"}`);
  drawCollatz();
}

function hoverSpiral(sx, sy) {
  if (sx == null || !runtime.twinModel) return;
  const world = views.spiral.screenToWorld(sx, sy);
  const hit = nearestPoint(runtime.twinModel.points, world.x, world.y, 16 / views.spiral.scale);
  runtime.twinHover = hit ? hit.n : runtime.twinHover;
  if (hit) inspectTwin(hit.n);
  drawTwins();
}

function hoverRings(sx, sy) {
  if (sx == null || !runtime.ringReport) return;
  const rect = els.canvasRings.getBoundingClientRect();
  const residue = hitResidue(runtime.ringReport, views.rings, rect.width, rect.height, sx, sy);
  runtime.ringHover = residue;
  if (residue != null) {
    const allowed = runtime.ringReport.allowed.includes(residue);
    setInspect(`
      <p><strong>剩余类 ${residue}</strong>（模 ${runtime.ringReport.modulus}）</p>
      <p>${allowed ? "这是一条可容纳孪生素数起点的通道。" : "大于 5 的孪生素数起点不会落在这一类。"}</p>
      <p>本图中落入此类的孪生起点：${runtime.ringReport.histogram[residue]}</p>
    `);
  }
  drawTwins();
}

function hoverGaps(sx, sy) {
  if (sx == null || !runtime.atlas) return;
  const x = hitPrimeChart(runtime.atlas, views.gaps, runtime.gapPlot, sx, sy);
  runtime.gapHoverX = x;
  if (x) {
    const pi = runtime.atlas.pi[x];
    const approx = x / Math.log(x);
    setInspect(`
      <p><strong>x = ${x}</strong></p>
      <p>π(x) = ${pi}</p>
      <p>x / ln(x) ≈ ${approx.toFixed(2)}</p>
      <p>因数：${formatFactors(x)}</p>
      <p>${runtime.atlas.isPrime[x] ? "x 本身是素数" : "x 本身是合数"}</p>
    `);
  }
  drawGaps();
}

function runForward() {
  try {
    state.collatz.start = toBigIntStrict(els.start.value).toString();
    state.collatz.mode = "forward";
    computeCollatzForward();
    persist();
    syncControls();
    views.collatz.reset(1, 0, 0);
    drawCurrent();
    setStatus(`已展开 ${formatCompact(runtime.traj.start)} 的冰雹轨迹`);
  } catch (err) {
    setStatus(err.message);
  }
}

function runConstruct() {
  state.collatz.targetT = Number(els.t.value);
  state.collatz.mode = "inverse";
  computeConstruction();
  persist();
  syncControls();
  fitCurrent(true);
  drawCurrent();
  setStatus(`已构造停止时间为 ${state.collatz.targetT} 的整数 ${runtime.construction.count} 个`);
}

function verifySelected() {
  const value = runtime.selectedConstruct || runtime.construction?.numbers[0];
  if (!value) {
    setStatus("请先构造，并点选一个整数。");
    return;
  }
  const check = verifyStoppingTime(value, state.collatz.targetT);
  runtime.traj = check;
  state.collatz.mode = "forward";
  state.collatz.start = value.toString();
  persist();
  syncControls();
  views.collatz.reset(1, 0, 0);
  drawCurrent();
  setStatus(
    check.matches
      ? `${formatCompact(value)} 正向验证通过，停止时间 ${check.stoppingTime}`
      : `${formatCompact(value)} 验证未通过`
  );
}

async function exportPng() {
  try {
    let canvases = [];
    let title = "数论奇观图谱";
    if (currentTab() === "collatz") {
      canvases = [els.canvasCollatz];
      title = "数论奇观图谱 · 考拉兹";
    } else if (currentTab() === "twins") {
      canvases = [els.canvasSpiral, els.canvasRings];
      title = "数论奇观图谱 · 孪生素数";
    } else if (currentTab() === "gaps") {
      canvases = [els.canvasGaps];
      title = "数论奇观图谱 · 素数阶梯";
    } else {
      setStatus("发现簿页没有画布，请切换到图谱页再导出。");
      return;
    }
    const blob = await canvasesToPng(canvases, title);
    downloadBlob(blob, `number-atlas-${currentTab()}.png`);
    setStatus("已导出 PNG");
  } catch (err) {
    setStatus(err.message);
  }
}

function bindUi() {
  document.querySelectorAll(".tabs button").forEach((btn) => {
    btn.addEventListener("click", () => showTab(btn.dataset.tab));
  });

  document.getElementById("mode-forward").addEventListener("click", () => {
    state.collatz.mode = "forward";
    persist();
    syncControls();
    drawCurrent();
  });
  document.getElementById("mode-inverse").addEventListener("click", () => {
    state.collatz.mode = "inverse";
    if (!runtime.construction) computeConstruction();
    persist();
    syncControls();
    fitCurrent(true);
    drawCurrent();
  });
  document.getElementById("btn-collatz-run").addEventListener("click", runForward);
  document.getElementById("btn-collatz-sample").addEventListener("click", () => {
    els.start.value = "27";
    runForward();
  });
  document.getElementById("btn-construct").addEventListener("click", runConstruct);
  document.getElementById("btn-verify").addEventListener("click", verifySelected);
  document.getElementById("btn-bookmark").addEventListener("click", bookmarkCurrent);
  document.getElementById("btn-bookmark-twin").addEventListener("click", bookmarkCurrent);
  document.getElementById("btn-bookmark-gap").addEventListener("click", bookmarkCurrent);
  els.log.addEventListener("change", () => {
    state.collatz.logScale = els.log.checked;
    persist();
    drawCurrent();
  });
  els.t.addEventListener("input", () => {
    els.tLabel.textContent = els.t.value;
  });
  els.start.addEventListener("keydown", (event) => {
    if (event.key === "Enter") runForward();
  });

  document.getElementById("spiral-ulam").addEventListener("click", () => {
    state.twins.spiral = "ulam";
    computeTwins();
    persist();
    syncControls();
    fitCurrent(true);
    drawCurrent();
  });
  document.getElementById("spiral-sacks").addEventListener("click", () => {
    state.twins.spiral = "sacks";
    computeTwins();
    persist();
    syncControls();
    fitCurrent(true);
    drawCurrent();
  });
  document.getElementById("mod-30").addEventListener("click", () => {
    state.twins.modulus = 30;
    computeTwins();
    persist();
    syncControls();
    drawCurrent();
  });
  document.getElementById("mod-240").addEventListener("click", () => {
    state.twins.modulus = 240;
    computeTwins();
    persist();
    syncControls();
    drawCurrent();
  });
  els.twinN.addEventListener("input", () => {
    els.twinNLabel.textContent = els.twinN.value;
  });
  els.twinN.addEventListener("change", () => {
    state.twins.limit = Number(els.twinN.value);
    computeTwins();
    persist();
    fitCurrent(true);
    drawCurrent();
  });
  els.gapN.addEventListener("input", () => {
    els.gapNLabel.textContent = els.gapN.value;
  });
  els.gapN.addEventListener("change", () => {
    state.gaps.limit = Number(els.gapN.value);
    computeGaps();
    persist();
    drawCurrent();
  });
  document.getElementById("btn-gap-100").addEventListener("click", () => {
    state.gaps.limit = 100;
    els.gapN.value = "100";
    computeGaps();
    persist();
    syncControls();
    drawCurrent();
  });
  document.getElementById("btn-gap-1000").addEventListener("click", () => {
    state.gaps.limit = 1000;
    els.gapN.value = "1000";
    computeGaps();
    persist();
    syncControls();
    drawCurrent();
  });

  document.getElementById("btn-save").addEventListener("click", () => {
    const blob = new Blob([serializeState(state)], { type: "application/json" });
    downloadBlob(blob, "number-atlas.json");
    setStatus("已保存 JSON 存档");
  });
  document.getElementById("btn-load").addEventListener("click", () => els.file.click());
  els.file.addEventListener("change", async () => {
    const file = els.file.files?.[0];
    els.file.value = "";
    if (!file) return;
    const parsed = parseState(await file.text());
    if (!parsed.ok) {
      setStatus(`载入失败：${parsed.error}`);
      return;
    }
    Object.assign(state, parsed.state);
    persist();
    runtime.traj = null;
    runtime.construction = null;
    runtime.twinModel = null;
    runtime.atlas = null;
    syncControls();
    renderBookmarks();
    showTab(state.tab);
    setStatus("JSON 存档已载入");
  });
  document.getElementById("btn-png").addEventListener("click", exportPng);
  document.getElementById("btn-help").addEventListener("click", () => els.help.showModal());
  document.getElementById("btn-clear-book").addEventListener("click", () => {
    state.bookmarks = [];
    persist();
    renderBookmarks();
    setStatus("发现簿已清空");
  });
  document.getElementById("btn-zoom-in").addEventListener("click", () => {
    const canvas = currentTab() === "twins" ? els.canvasSpiral : currentTab() === "gaps" ? els.canvasGaps : els.canvasCollatz;
    const rect = canvas.getBoundingClientRect();
    activeViewport().zoomAt(rect.width / 2, rect.height / 2, 1.18);
    drawCurrent();
  });
  document.getElementById("btn-zoom-out").addEventListener("click", () => {
    const canvas = currentTab() === "twins" ? els.canvasSpiral : currentTab() === "gaps" ? els.canvasGaps : els.canvasCollatz;
    const rect = canvas.getBoundingClientRect();
    activeViewport().zoomAt(rect.width / 2, rect.height / 2, 1 / 1.18);
    drawCurrent();
  });
  document.getElementById("btn-zoom-reset").addEventListener("click", () => {
    fitCurrent(true);
    drawCurrent();
  });

  els.constructList.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-construct]");
    if (!btn) return;
    runtime.selectedConstruct = BigInt(btn.dataset.construct);
    inspectCollatzValue(runtime.selectedConstruct, `目标停止时间 ${state.collatz.targetT}`);
    const node = runtime.construction.tree.nodes.find((item) => item.value === runtime.selectedConstruct);
    runtime.coralHover = node || null;
    drawCurrent();
  });

  els.bookmarks.addEventListener("click", (event) => {
    const open = event.target.closest("[data-open]");
    const del = event.target.closest("[data-del]");
    if (open) openBookmark(open.dataset.open);
    if (del) {
      state.bookmarks = state.bookmarks.filter((item) => item.id !== del.dataset.del);
      persist();
      renderBookmarks();
    }
  });

  bindCanvas(els.canvasCollatz, views.collatz, {
    onHover: hoverCollatz,
    onTap: (x, y) => hoverCollatz(x, y),
  });
  bindCanvas(els.canvasSpiral, views.spiral, {
    onHover: hoverSpiral,
    onTap: (x, y) => hoverSpiral(x, y),
  });
  bindCanvas(els.canvasRings, views.rings, {
    onHover: hoverRings,
    onTap: (x, y) => hoverRings(x, y),
  });
  bindCanvas(els.canvasGaps, views.gaps, {
    onHover: hoverGaps,
    onTap: (x, y) => hoverGaps(x, y),
  });

  window.addEventListener("resize", () => {
    fitCurrent(false);
    drawCurrent();
  });
}

function boot() {
  syncControls();
  renderBookmarks();
  bindUi();
  computeCollatzForward();
  computeConstruction();
  computeTwins();
  computeGaps();
  showTab(state.tab);
  setStatus("拖动画布平移，滚轮或双指缩放。支持鼠标与触控。");
}

boot();
