import {
  cloneProblem,
  computeFeasibleRegion,
  formatNumber,
  problemsEqual,
  solveInteriorPoint,
  solveSimplex,
  uid,
} from "./engine.js";
import { PRESETS, defaultProblem, getPreset } from "./presets.js";
import {
  loadLocal,
  parseProblemJSON,
  saveLocal,
  serializeProblem,
} from "./persist.js";
import { drawScene, hitTest, screenToWorld, viewBox } from "./render.js";

const HISTORY_LIMIT = 80;

export function boot() {
  const canvas = document.getElementById("plot");
  const ctx = canvas.getContext("2d");
  const ui = {
    presetSelect: document.getElementById("presetSelect"),
    constraintList: document.getElementById("constraintList"),
    objX: document.getElementById("objX"),
    objY: document.getElementById("objY"),
    stats: document.getElementById("stats"),
    vertexList: document.getElementById("vertexList"),
    simplexList: document.getElementById("simplexList"),
    interiorList: document.getElementById("interiorList"),
    statusBanner: document.getElementById("statusBanner"),
    timeline: document.getElementById("timeline"),
    speed: document.getElementById("speed"),
    btnPlay: document.getElementById("btnPlay"),
    toast: document.getElementById("toast"),
    helpDialog: document.getElementById("helpDialog"),
    fileImport: document.getElementById("fileImport"),
  };

  PRESETS.forEach((p) => {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.name;
    ui.presetSelect.appendChild(opt);
  });

  const state = {
    problem: loadLocal() || defaultProblem(),
    selectedId: null,
    region: null,
    simplex: null,
    interior: null,
    view: { cx: 3.2, cy: 3.1, scale: 52, width: 800, height: 600 },
    animT: 1,
    playing: false,
    speed: 1,
    history: [],
    future: [],
    drag: null,
    pointers: new Map(),
    pinch: null,
  };

  function toast(message) {
    ui.toast.hidden = false;
    ui.toast.textContent = message;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => {
      ui.toast.hidden = true;
    }, 2200);
  }

  function snapshot() {
    return cloneProblem(state.problem);
  }

  function pushHistory() {
    const snap = snapshot();
    const last = state.history[state.history.length - 1];
    if (last && problemsEqual(last, snap)) return;
    state.history.push(snap);
    if (state.history.length > HISTORY_LIMIT) state.history.shift();
    state.future = [];
  }

  function restore(problem) {
    state.problem = cloneProblem(problem);
    recompute();
    renderAll();
  }

  function recompute() {
    state.region = computeFeasibleRegion(state.problem);
    state.simplex = solveSimplex(state.problem);
    state.interior = solveInteriorPoint(state.problem);
    saveLocal(state.problem);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.view.width = rect.width;
    state.view.height = rect.height;
    draw();
  }

  function draw() {
    drawScene(ctx, state);
  }

  function statusText() {
    if (!state.region.feasible) return "当前约束互相矛盾：无可行解。";
    if (state.simplex.status === "unbounded") {
      return "可行域沿目标方向无限延伸：无界解。";
    }
    if (state.simplex.status === "multiple") {
      const o = state.simplex.optimum;
      return `多重最优解：最优边已高亮。单纯形停在 (${formatNumber(o.x)}, ${formatNumber(o.y)})，目标值 ${formatNumber(o.objective)}。`;
    }
    const o = state.simplex.optimum;
    if (!o) return "已更新可行域。";
    return `最优解 (${formatNumber(o.x)}, ${formatNumber(o.y)})，目标值 ${formatNumber(o.objective)}。`;
  }

  function renderConstraints() {
    ui.constraintList.innerHTML = "";
    state.problem.constraints.forEach((c, idx) => {
      const card = document.createElement("article");
      card.className = `constraint-card${c.id === state.selectedId ? " selected" : ""}${c.enabled ? "" : " disabled"}`;
      card.innerHTML = `
        <header>
          <label><input type="checkbox" data-act="toggle" ${c.enabled ? "checked" : ""} />
          <span class="swatch" style="background:${["#e0a15a","#7ad7c4","#f28b82","#8ab4f8","#d7aefb","#f6c445","#67d18d","#ff9f6b"][idx % 8]}"></span>
          <input data-act="label" type="text" value="${escapeAttr(c.label)}" /></label>
          <button type="button" class="icon-btn" data-act="delete" title="删除">删除</button>
        </header>
        <div class="coeff-row">
          <input data-act="a" type="number" step="0.1" value="${c.a}" title="a" aria-label="系数 a" />
          <input data-act="b" type="number" step="0.1" value="${c.b}" title="b" aria-label="系数 b" />
          <input data-act="c" type="number" step="0.1" value="${c.c}" title="c" aria-label="右端 c" />
          <span>≤ c</span>
        </div>
      `;
      card.addEventListener("click", (ev) => {
        if (ev.target.closest("input, button, label")) return;
        state.selectedId = c.id;
        [...ui.constraintList.children].forEach((el, i) => {
          el.classList.toggle("selected", state.problem.constraints[i]?.id === c.id);
        });
        draw();
      });
      card.querySelectorAll("input").forEach((input) => {
        input.addEventListener("click", (ev) => ev.stopPropagation());
        input.addEventListener("change", () => {
          pushHistory();
          const act = input.dataset.act;
          if (act === "toggle") c.enabled = input.checked;
          else if (act === "label") c.label = input.value.trim() || c.label;
          else c[act] = Number(input.value);
          recompute();
          renderAll();
        });
      });
      card.querySelector("[data-act=delete]").addEventListener("click", (ev) => {
        ev.stopPropagation();
        pushHistory();
        state.problem.constraints = state.problem.constraints.filter((x) => x.id !== c.id);
        if (state.selectedId === c.id) state.selectedId = null;
        recompute();
        renderAll();
      });
      ui.constraintList.appendChild(card);
    });
  }

  function renderStats() {
    const sense = state.problem.sense === "min" ? "最小化" : "最大化";
    const opt = state.simplex.optimum;
    const ip = state.interior.optimum;
    const rows = [
      ["目标", `${sense} ${formatNumber(state.problem.objective.x)}x + ${formatNumber(state.problem.objective.y)}y`],
      ["可行域", state.region.feasible ? (state.region.unboundedRegion ? "无界凸域" : "有界凸多边形") : "空集"],
      ["顶点个数", String(state.region.vertices.length)],
      ["单纯形", state.simplex.message],
      ["单纯形最优", opt ? `(${formatNumber(opt.x)}, ${formatNumber(opt.y)})` : "—"],
      ["内点终点", ip ? `(${formatNumber(ip.x)}, ${formatNumber(ip.y)})` : "—"],
      ["目标值", opt ? formatNumber(opt.objective) : "—"],
    ];
    ui.stats.innerHTML = rows
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
      .join("");

    ui.vertexList.innerHTML = state.region.vertices.length
      ? state.region.vertices
          .map((v, i) => `<li>v${i + 1} = (${formatNumber(v.x)}, ${formatNumber(v.y)})</li>`)
          .join("")
      : "<li>无顶点</li>";

    ui.simplexList.innerHTML = state.simplex.path.length
      ? state.simplex.path
          .map(
            (p) =>
              `<li>${p.label}：(${formatNumber(p.x)}, ${formatNumber(p.y)})，z=${formatNumber(p.objective)}</li>`
          )
          .join("")
      : "<li>无路径</li>";

    ui.interiorList.innerHTML = state.interior.path.length
      ? state.interior.path
          .map(
            (p) =>
              `<li>${p.label}：(${formatNumber(p.x)}, ${formatNumber(p.y)})，z=${formatNumber(p.objective)}</li>`
          )
          .join("")
      : "<li>无路径</li>";

    ui.statusBanner.textContent = statusText();
    ui.objX.value = String(state.problem.objective.x);
    ui.objY.value = String(state.problem.objective.y);
    document.querySelectorAll('input[name="sense"]').forEach((el) => {
      el.checked = el.value === state.problem.sense;
    });
  }

  function renderAll() {
    renderConstraints();
    renderStats();
    draw();
  }

  function canvasPoint(ev) {
    const rect = canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  function round3(n) {
    return Math.round(n * 1000) / 1000;
  }

  function applyConstraintMove(id, world) {
    const c = state.problem.constraints.find((x) => x.id === id);
    if (!c) return;
    c.c = round3(c.a * world.x + c.b * world.y);
  }

  function applyConstraintRotate(id, world) {
    const c = state.problem.constraints.find((x) => x.id === id);
    if (!c) return;
    const handlesWorld = screenToWorld(state.view, {
      x: state.view.width / 2,
      y: state.view.height / 2,
    });
    const pivot = state.drag?.pivot || handlesWorld;
    const dx = world.x - pivot.x;
    const dy = world.y - pivot.y;
    if (Math.hypot(dx, dy) < 1e-6) return;
    // Keep the line through pivot, rotate so the line direction follows the pointer.
    const tx = dx;
    const ty = dy;
    const len = Math.hypot(tx, ty);
    c.a = round3(-ty / len);
    c.b = round3(tx / len);
    c.c = round3(c.a * pivot.x + c.b * pivot.y);
  }

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    const screen = canvasPoint(ev);
    state.pointers.set(ev.pointerId, screen);
    if (state.pointers.size === 2) {
      const pts = [...state.pointers.values()];
      state.pinch = {
        dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        scale: state.view.scale,
      };
      state.drag = null;
      return;
    }
    const hit = hitTest(state, screen);
    if (hit.type === "pan") {
      state.drag = { type: "pan", x: screen.x, y: screen.y, cx: state.view.cx, cy: state.view.cy };
    } else if (hit.type === "objective") {
      pushHistory();
      state.drag = { type: "objective" };
    } else {
      pushHistory();
      state.selectedId = hit.id;
      const c = state.problem.constraints.find((x) => x.id === hit.id);
      const pivot = hit.type === "rotate" ? screenToWorld(state.view, screen) : null;
      // Use current line midpoint as rotation pivot.
      state.drag = {
        type: hit.type,
        id: hit.id,
        pivot: pivot || screenToWorld(state.view, screen),
      };
      if (hit.type === "rotate" && c) {
        const box = viewBox(state.view);
        state.drag.pivot = {
          x: Math.min(box.maxX, Math.max(box.minX, state.view.cx)),
          y: Math.min(box.maxY, Math.max(box.minY, state.view.cy)),
        };
        // Better: keep a point currently on the line near the pointer.
        const world = screenToWorld(state.view, screen);
        const n2 = c.a * c.a + c.b * c.b || 1;
        const s = c.c - c.a * world.x - c.b * world.y;
        state.drag.pivot = { x: world.x + (c.a * s) / n2, y: world.y + (c.b * s) / n2 };
      }
      renderConstraints();
    }
  });

  canvas.addEventListener("pointermove", (ev) => {
    const screen = canvasPoint(ev);
    if (state.pointers.has(ev.pointerId)) state.pointers.set(ev.pointerId, screen);
    if (state.pinch && state.pointers.size === 2) {
      const pts = [...state.pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      state.view.scale = Math.min(180, Math.max(12, state.pinch.scale * (dist / state.pinch.dist)));
      draw();
      return;
    }
    if (!state.drag) return;
    if (state.drag.type === "pan") {
      state.view.cx = state.drag.cx - (screen.x - state.drag.x) / state.view.scale;
      state.view.cy = state.drag.cy + (screen.y - state.drag.y) / state.view.scale;
      draw();
      return;
    }
    const world = screenToWorld(state.view, screen);
    if (state.drag.type === "objective") {
      state.problem.objective.x = round3(world.x / 1.6);
      state.problem.objective.y = round3(world.y / 1.6);
    } else if (state.drag.type === "move") {
      applyConstraintMove(state.drag.id, world);
    } else if (state.drag.type === "rotate") {
      applyConstraintRotate(state.drag.id, world);
    }
    recompute();
    renderStats();
    draw();
  });

  function endPointer(ev) {
    state.pointers.delete(ev.pointerId);
    if (state.pointers.size < 2) state.pinch = null;
    if (state.drag && state.drag.type !== "pan") {
      renderConstraints();
    }
    state.drag = null;
  }
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);

  canvas.addEventListener(
    "wheel",
    (ev) => {
      ev.preventDefault();
      const screen = canvasPoint(ev);
      const before = screenToWorld(state.view, screen);
      const factor = ev.deltaY < 0 ? 1.08 : 0.92;
      state.view.scale = Math.min(180, Math.max(12, state.view.scale * factor));
      const after = screenToWorld(state.view, screen);
      state.view.cx += before.x - after.x;
      state.view.cy += before.y - after.y;
      draw();
    },
    { passive: false }
  );

  document.getElementById("btnAddConstraint").addEventListener("click", () => {
    pushHistory();
    const n = state.problem.constraints.length + 1;
    state.problem.constraints.push({
      id: uid("c"),
      a: 1,
      b: 1,
      c: 6,
      enabled: true,
      label: `约束 ${n}`,
    });
    recompute();
    renderAll();
  });

  ui.objX.addEventListener("change", () => {
    pushHistory();
    state.problem.objective.x = Number(ui.objX.value);
    recompute();
    renderAll();
  });
  ui.objY.addEventListener("change", () => {
    pushHistory();
    state.problem.objective.y = Number(ui.objY.value);
    recompute();
    renderAll();
  });
  document.querySelectorAll('input[name="sense"]').forEach((el) => {
    el.addEventListener("change", () => {
      if (!el.checked) return;
      pushHistory();
      state.problem.sense = el.value;
      recompute();
      renderAll();
    });
  });

  ui.presetSelect.addEventListener("change", () => {
    pushHistory();
    state.problem = getPreset(ui.presetSelect.value);
    state.selectedId = null;
    state.animT = 1;
    ui.timeline.value = "1000";
    recompute();
    renderAll();
    toast(`已载入预设：${ui.presetSelect.selectedOptions[0].textContent}`);
  });

  document.getElementById("btnUndo").addEventListener("click", () => {
    if (!state.history.length) return toast("没有可撤销的步骤");
    state.future.push(snapshot());
    restore(state.history.pop());
  });
  document.getElementById("btnRedo").addEventListener("click", () => {
    if (!state.future.length) return toast("没有可重做的步骤");
    state.history.push(snapshot());
    restore(state.future.pop());
  });

  document.getElementById("btnExportJson").addEventListener("click", () => {
    const blob = new Blob([serializeProblem(state.problem)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "simplex-vista-problem.json";
    a.click();
    URL.revokeObjectURL(url);
    toast("已导出 JSON");
  });
  document.getElementById("btnImportJson").addEventListener("click", () => ui.fileImport.click());
  ui.fileImport.addEventListener("change", async () => {
    const file = ui.fileImport.files?.[0];
    ui.fileImport.value = "";
    if (!file) return;
    const text = await file.text();
    const parsed = parseProblemJSON(text);
    if (!parsed.ok) {
      toast(parsed.errors[0] || "导入失败");
      return;
    }
    pushHistory();
    state.problem = parsed.problem;
    recompute();
    renderAll();
    toast("JSON 导入成功");
  });

  document.getElementById("btnExportPng").addEventListener("click", () => {
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "simplex-vista.png";
      a.click();
      URL.revokeObjectURL(url);
      toast("已导出 PNG");
    });
  });

  document.getElementById("btnHelp").addEventListener("click", () => ui.helpDialog.showModal());

  ui.timeline.addEventListener("input", () => {
    state.animT = Number(ui.timeline.value) / 1000;
    state.playing = false;
    ui.btnPlay.textContent = "播放";
    draw();
  });
  ui.speed.addEventListener("input", () => {
    state.speed = Number(ui.speed.value);
  });
  ui.btnPlay.addEventListener("click", () => {
    state.playing = !state.playing;
    if (state.playing && state.animT >= 0.999) state.animT = 0;
    ui.btnPlay.textContent = state.playing ? "暂停" : "播放";
  });
  document.getElementById("btnStepBack").addEventListener("click", () => {
    state.playing = false;
    ui.btnPlay.textContent = "播放";
    state.animT = Math.max(0, state.animT - 0.08);
    ui.timeline.value = String(Math.round(state.animT * 1000));
    draw();
  });
  document.getElementById("btnStepFwd").addEventListener("click", () => {
    state.playing = false;
    ui.btnPlay.textContent = "播放";
    state.animT = Math.min(1, state.animT + 0.08);
    ui.timeline.value = String(Math.round(state.animT * 1000));
    draw();
  });

  document.querySelectorAll(".mobile-tabs button").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".mobile-tabs button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const panel = btn.dataset.panel;
      document.getElementById("leftPanel").classList.toggle("open", panel === "left");
      document.getElementById("rightPanel").classList.toggle("open", panel === "right");
      document.querySelector(".stage").style.display = panel === "stage" ? "grid" : "none";
      resize();
    });
  });

  window.addEventListener("keydown", (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z") {
      ev.preventDefault();
      document.getElementById(ev.shiftKey ? "btnRedo" : "btnUndo").click();
    }
    if (ev.code === "Space" && ev.target === document.body) {
      ev.preventDefault();
      ui.btnPlay.click();
    }
  });

  let last = performance.now();
  function tick(now) {
    const dt = (now - last) / 1000;
    last = now;
    if (state.playing) {
      state.animT += dt * 0.18 * state.speed;
      if (state.animT >= 1) {
        state.animT = 1;
        state.playing = false;
        ui.btnPlay.textContent = "播放";
      }
      ui.timeline.value = String(Math.round(state.animT * 1000));
      draw();
    }
    requestAnimationFrame(tick);
  }

  window.addEventListener("resize", resize);
  recompute();
  renderAll();
  resize();
  requestAnimationFrame(tick);
}

function escapeAttr(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");
}
