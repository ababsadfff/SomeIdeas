import {
  createGame,
  createLine,
  addStopToLine,
  removeLastStop,
  deleteLine,
  addVehicle,
  removeVehicle,
  tick,
  setSandbox,
  serializeGameJson,
  deserializeGame,
  MODES,
  PRESETS,
} from "../engine/index.js";
import { formatClock, minutesToHour, rushLabel, isRushHour } from "../engine/time.js";
import { createCamera, panCamera, zoomCamera, followVehicle, fitCity } from "../render/camera.js";
import { renderCity, hitTestNode, hitTestVehicle } from "../render/draw.js";
import { createTutorial } from "./tutorial.js";

const SLOT_KEY = (n) => `city-lines-slot-${n}`;
const TUT_KEY = "city-lines-tutorial-done";

export function startApp() {
  const canvas = document.getElementById("city");
  const ctx = canvas.getContext("2d");
  const cam = createCamera();
  const tutorial = createTutorial(document);
  const ui = {
    mode: "bus",
    selectedLineId: null,
    buildMode: null,
    draftLine: null,
    building: false,
  };

  let game = createGame({ preset: "riverside" });
  let listSig = "";

  const els = {
    preset: document.getElementById("preset"),
    sandbox: document.getElementById("sandbox"),
    clock: document.getElementById("clock"),
    period: document.getElementById("period"),
    cash: document.getElementById("cash"),
    ridership: document.getElementById("ridership"),
    waiting: document.getElementById("waiting"),
    lineList: document.getElementById("lineList"),
    fleetList: document.getElementById("fleetList"),
    utilList: document.getElementById("utilList"),
    crowdList: document.getElementById("crowdList"),
    buildStatus: document.getElementById("buildStatus"),
    modeHint: document.getElementById("modeHint"),
    toast: document.getElementById("toast"),
    trend: document.getElementById("trend"),
  };

  for (const p of Object.values(PRESETS)) {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.name;
    els.preset.appendChild(opt);
  }

  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => els.toast.classList.add("hidden"), 2200);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    canvas._cssW = rect.width;
    canvas._cssH = rect.height;
    if (!cam._fitted) {
      fitCity(cam, viewCanvas(), game.city);
      cam._fitted = true;
    }
  }

  function viewCanvas() {
    return { width: canvas._cssW || canvas.width, height: canvas._cssH || canvas.height };
  }

  function selectedLine() {
    return game.lines.find((l) => l.id === ui.selectedLineId) || null;
  }

  function setMode(mode) {
    ui.mode = mode;
    document.querySelectorAll("#modeRow button").forEach((b) => {
      b.classList.toggle("on", b.dataset.mode === mode);
    });
    const hints = {
      bus: "公交造价低，可在道路站点与码头灵活停靠，运力中等。",
      tram: "有轨电车运力更高、走廊更快，但不能停靠纯码头，造价与维护更贵。",
      ferry: "渡轮只能停靠码头，沿水路跨河，可避开桥梁拥堵。",
    };
    els.modeHint.textContent = hints[mode];
  }

  function refreshLists() {
    const sig = JSON.stringify({
      lines: game.lines.map((l) => [l.id, l.name, l.mode, l.stops.length, l.vehicles.map((v) => v.id)]),
      selected: ui.selectedLineId,
      follow: cam.followId,
    });
    if (sig !== listSig) {
      listSig = sig;
      els.lineList.innerHTML = "";
      if (!game.lines.length) {
        els.lineList.innerHTML = "<li>尚未开通线路</li>";
      }
      for (const line of game.lines) {
        const li = document.createElement("li");
        li.dataset.lineId = line.id;
        li.className = line.id === ui.selectedLineId ? "sel" : "";
        li.innerHTML = `<span class="swatch" style="background:${line.color}"></span>${line.name} · ${MODES[line.mode].name} · ${line.stops.length}站 · ${line.vehicles.length}车`;
        els.lineList.appendChild(li);
      }

      els.fleetList.innerHTML = "";
      let any = false;
      for (const line of game.lines) {
        for (const v of line.vehicles) {
          any = true;
          const li = document.createElement("li");
          li.dataset.vehicleId = v.id;
          li.dataset.lineId = line.id;
          li.className = cam.followId === v.id ? "sel" : "";
          li.textContent = `${line.name} · ${v.id} · 载客 ${v.passengers.length}/${v.capacity}`;
          els.fleetList.appendChild(li);
        }
      }
      if (!any) els.fleetList.innerHTML = "<li>暂无车辆，请先为线路加车</li>";
    } else {
      for (const li of els.fleetList.querySelectorAll("li[data-vehicle-id]")) {
        const line = game.lines.find((l) => l.id === li.dataset.lineId);
        const v = line && line.vehicles.find((x) => x.id === li.dataset.vehicleId);
        if (v) li.textContent = `${line.name} · ${v.id} · 载客 ${v.passengers.length}/${v.capacity}`;
      }
    }
  }

  function refreshStats() {
    const waiting = Object.values(game.stations).reduce((s, st) => s + st.waiting.length, 0);
    const satVals = Object.values(game.stations).map((s) => s.satisfaction);
    const sat = satVals.length ? satVals.reduce((a, b) => a + b, 0) / satVals.length : 100;
    const wait = game.stats.waitCount ? game.stats.waitSum / game.stats.waitCount : 0;
    const ontime = game.stats.tripsTimed ? game.stats.onTime / game.stats.tripsTimed : 1;

    els.clock.textContent = formatClock(game.minutes);
    els.period.textContent = rushLabel(minutesToHour(game.minutes));
    els.period.style.color = isRushHour(minutesToHour(game.minutes)) ? "#ffd27a" : "#c9d4e0";
    els.cash.textContent = game.sandbox ? "沙盒 ∞" : `¥${Math.round(game.cash)}`;
    els.ridership.textContent = String(game.stats.ridership);
    els.waiting.textContent = String(waiting);
    document.getElementById("stRide").textContent = String(game.stats.ridership);
    document.getElementById("stXfer").textContent = String(game.stats.transfers);
    document.getElementById("stWait").textContent = `${wait.toFixed(1)} 秒`;
    document.getElementById("stRev").textContent = `¥${Math.round(game.stats.revenue)}`;
    document.getElementById("stExp").textContent = `¥${Math.round(game.stats.expenses)}`;
    document.getElementById("stOntime").textContent = `${Math.round(ontime * 100)}%`;
    document.getElementById("stSat").textContent = String(Math.round(sat));

    els.utilList.innerHTML = "";
    for (const line of game.lines) {
      let cap = 0;
      let load = 0;
      for (const v of line.vehicles) {
        cap += v.capacity || MODES[line.mode].capacity;
        load += v.passengers.length;
      }
      const u = cap ? load / cap : 0;
      const li = document.createElement("li");
      li.innerHTML = `${line.name} ${load}/${cap || 0} · ${(u * 100).toFixed(0)}%<div class="bar"><i style="width:${Math.min(100, u * 100)}%"></i></div>`;
      els.utilList.appendChild(li);
    }
    if (!game.lines.length) els.utilList.innerHTML = "<li>开通线路后显示满载率</li>";

    const crowded = Object.values(game.stations)
      .filter((s) => s.waiting.length > 0)
      .sort((a, b) => b.waiting.length - a.waiting.length)
      .slice(0, 6);
    els.crowdList.innerHTML = "";
    if (!crowded.length) els.crowdList.innerHTML = "<li>当前站点畅通</li>";
    for (const st of crowded) {
      const node = game.city.nodeById[st.id];
      const li = document.createElement("li");
      li.textContent = `${node ? node.name : st.id} · 候车 ${st.waiting.length} · 满意 ${Math.round(st.satisfaction)}`;
      els.crowdList.appendChild(li);
    }

    drawTrend();
  }

  function drawTrend() {
    const c = els.trend;
    const tctx = c.getContext("2d");
    const w = c.width;
    const h = c.height;
    tctx.clearRect(0, 0, w, h);
    tctx.fillStyle = "#fffaf1";
    tctx.fillRect(0, 0, w, h);
    const hist = game.stats.history;
    if (hist.length < 2) {
      tctx.fillStyle = "#6d6256";
      tctx.font = "12px sans-serif";
      tctx.fillText("客流趋势将在运营后出现", 12, 46);
      return;
    }
    const maxR = Math.max(1, ...hist.map((p) => p.ridership));
    tctx.strokeStyle = "#1a9a8a";
    tctx.lineWidth = 2;
    tctx.beginPath();
    hist.forEach((p, i) => {
      const x = (i / (hist.length - 1)) * (w - 12) + 6;
      const y = h - 8 - (p.ridership / maxR) * (h - 18);
      if (i === 0) tctx.moveTo(x, y);
      else tctx.lineTo(x, y);
    });
    tctx.stroke();
  }

  function bindUi() {
    document.querySelectorAll("#modeRow button").forEach((b) => {
      b.addEventListener("click", () => setMode(b.dataset.mode));
    });

    document.getElementById("newLine").addEventListener("click", () => {
      const res = createLine(game, { mode: ui.mode });
      if (!res.ok) return toast(res.error);
      ui.selectedLineId = res.line.id;
      ui.building = true;
      ui.buildMode = ui.mode;
      els.buildStatus.textContent = `正在为 ${res.line.name} 选站，请点击地图上的站点。`;
      refreshLists();
    });

    document.getElementById("finishLine").addEventListener("click", () => {
      const line = selectedLine();
      if (!line) return toast("请先选择或新建线路");
      if (line.stops.length < 2) return toast("至少选择两个站点");
      ui.building = false;
      ui.buildMode = null;
      els.buildStatus.textContent = `${line.name} 已开通，可以加车运营。`;
      toast(`${line.name} 建设完成`);
    });

    document.getElementById("undoStop").addEventListener("click", () => {
      const line = selectedLine();
      if (!line) return;
      removeLastStop(game, line.id);
      refreshLists();
    });

    document.getElementById("deleteLine").addEventListener("click", () => {
      const line = selectedLine();
      if (!line) return;
      deleteLine(game, line.id);
      ui.selectedLineId = game.lines[0]?.id || null;
      ui.building = false;
      refreshLists();
    });

    document.getElementById("addVehicle").addEventListener("click", () => {
      const line = selectedLine();
      if (!line) return toast("请先选择线路");
      const res = addVehicle(game, line.id);
      toast(res.ok ? game.message : res.error);
      refreshLists();
    });

    document.getElementById("removeVehicle").addEventListener("click", () => {
      const line = selectedLine();
      if (!line) return;
      const res = removeVehicle(game, line.id);
      if (!res.ok) toast(res.error);
      refreshLists();
    });

    document.getElementById("unfollow").addEventListener("click", () => {
      cam.followId = null;
    });

    els.lineList.addEventListener("click", (ev) => {
      const li = ev.target.closest("li[data-line-id]");
      if (!li) return;
      ui.selectedLineId = li.dataset.lineId;
      const line = selectedLine();
      if (line) ui.buildMode = line.mode;
      listSig = "";
      refreshLists();
    });
    els.fleetList.addEventListener("click", (ev) => {
      const li = ev.target.closest("li[data-vehicle-id]");
      if (!li) return;
      cam.followId = li.dataset.vehicleId;
      ui.selectedLineId = li.dataset.lineId;
      const line = selectedLine();
      toast(`正在跟随 ${line ? line.name : "车辆"}`);
      listSig = "";
      refreshLists();
    });

    document.querySelectorAll("[data-speed]").forEach((b) => {
      b.addEventListener("click", () => {
        const sp = Number(b.dataset.speed);
        game.paused = sp === 0;
        game.speed = sp === 0 ? 1 : sp;
        document.querySelectorAll("[data-speed]").forEach((x) => x.classList.toggle("on", x === b));
      });
    });

    els.sandbox.addEventListener("change", () => {
      setSandbox(game, els.sandbox.checked);
      toast(game.sandbox ? "已开启沙盒模式，资金不受限" : "已关闭沙盒模式");
    });

    els.preset.addEventListener("change", () => {
      const preset = els.preset.value;
      const sandbox = game.sandbox;
      const tut = game.tutorialDone;
      game = createGame({ preset, sandbox });
      game.tutorialDone = tut;
      ui.selectedLineId = null;
      ui.building = false;
      ui.buildMode = null;
      cam.followId = null;
      cam._fitted = false;
      fitCity(cam, viewCanvas(), game.city);
      cam._fitted = true;
      setMode("bus");
      els.buildStatus.textContent = "选择交通方式后新建线路，再点击地图站点。";
      listSig = "";
      toast(`已切换到${PRESETS[preset].name}`);
      refreshLists();
    });

    document.querySelectorAll("[data-slot]").forEach((b) => {
      b.addEventListener("click", () => {
        localStorage.setItem(SLOT_KEY(b.dataset.slot), serializeGameJson(game));
        toast(`已保存到存档 ${b.dataset.slot}`);
      });
    });
    document.querySelectorAll("[data-load]").forEach((b) => {
      b.addEventListener("click", () => {
        const raw = localStorage.getItem(SLOT_KEY(b.dataset.load));
        if (!raw) return toast("该存档为空");
        try {
          game = deserializeGame(raw);
          els.sandbox.checked = game.sandbox;
          els.preset.value = game.preset;
          ui.selectedLineId = game.lines[0]?.id || null;
          cam._fitted = false;
          fitCity(cam, viewCanvas(), game.city);
          cam._fitted = true;
          listSig = "";
          toast(`已读取存档 ${b.dataset.load}`);
          refreshLists();
        } catch (err) {
          toast("读档失败");
        }
      });
    });

    document.getElementById("exportJson").addEventListener("click", () => {
      const blob = new Blob([serializeGameJson(game)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `city-lines-${game.preset}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast("已导出 JSON");
    });

    const file = document.getElementById("importFile");
    document.getElementById("importJson").addEventListener("click", () => file.click());
    file.addEventListener("change", async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      try {
        const text = await f.text();
        game = deserializeGame(text);
        els.sandbox.checked = game.sandbox;
        els.preset.value = game.preset;
        ui.selectedLineId = game.lines[0]?.id || null;
        cam._fitted = false;
        fitCity(cam, viewCanvas(), game.city);
        cam._fitted = true;
        listSig = "";
        toast("已导入 JSON 存档");
        refreshLists();
      } catch {
        toast("JSON 无法解析");
      }
      file.value = "";
    });
  }

  function canvasPoint(ev) {
    const rect = canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  function bindCanvas() {
    canvas.addEventListener("pointerdown", (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      cam.dragging = true;
      cam.lastX = ev.clientX;
      cam.lastY = ev.clientY;
      cam._moved = false;
      canvas.classList.add("dragging");
    });
    canvas.addEventListener("pointermove", (ev) => {
      if (!cam.dragging) return;
      const dx = ev.clientX - cam.lastX;
      const dy = ev.clientY - cam.lastY;
      if (Math.hypot(dx, dy) > 3) cam._moved = true;
      panCamera(cam, dx, dy);
      cam.lastX = ev.clientX;
      cam.lastY = ev.clientY;
    });
    canvas.addEventListener("pointerup", (ev) => {
      canvas.classList.remove("dragging");
      const wasDrag = cam._moved;
      cam.dragging = false;
      if (wasDrag) return;
      const pt = canvasPoint(ev);
      const view = viewCanvas();
      const hitV = hitTestVehicle(game, cam, view, pt.x, pt.y);
      if (hitV && !ui.building) {
        cam.followId = hitV.vehicle.id;
        ui.selectedLineId = hitV.line.id;
        toast(`跟随 ${hitV.line.name}`);
        refreshLists();
        return;
      }
      const mode = ui.building ? selectedLine()?.mode : null;
      const node = hitTestNode(game, cam, view, pt.x, pt.y, mode);
      if (!node) return;
      if (ui.building && ui.selectedLineId) {
        const res = addStopToLine(game, ui.selectedLineId, node.id);
        if (!res.ok) toast(res.error);
        else {
          els.buildStatus.textContent = `${selectedLine().name}：已选 ${selectedLine().stops.length} 站，继续点击或完成选站。`;
          refreshLists();
        }
      } else {
        toast(`${node.name} · ${node.kind === "pier" ? "码头" : node.kind === "hub" ? "枢纽" : "站点"}`);
      }
    });
    canvas.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      const pt = canvasPoint(ev);
      zoomCamera(cam, ev.deltaY > 0 ? 0.92 : 1.08, pt.x, pt.y, viewCanvas());
    }, { passive: false });
  }

  let last = performance.now();
  let hudAcc = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    tick(game, dt);
    if (cam.followId) {
      let pos = null;
      for (const line of game.lines) {
        const v = line.vehicles.find((x) => x.id === cam.followId);
        if (v) pos = v;
      }
      if (pos) followVehicle(cam, viewCanvas(), pos, dt);
      else cam.followId = null;
    }
    const view = viewCanvas();
    ctx.setTransform((window.devicePixelRatio > 2 ? 2 : window.devicePixelRatio) || 1, 0, 0, (window.devicePixelRatio > 2 ? 2 : window.devicePixelRatio) || 1, 0, 0);
    renderCity(ctx, view, game, cam, ui, now / 1000);
    hudAcc += dt;
    if (hudAcc > 0.2) {
      hudAcc = 0;
      refreshStats();
      refreshLists();
    }
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", () => {
    cam._fitted = false;
    resize();
  });
  resize();
  bindUi();
  bindCanvas();
  setMode("bus");
  refreshLists();
  refreshStats();

  if (!localStorage.getItem(TUT_KEY)) {
    tutorial.show(() => {
      localStorage.setItem(TUT_KEY, "1");
      game.tutorialDone = true;
    });
  } else {
    tutorial.hide();
    game.tutorialDone = true;
  }

  requestAnimationFrame(frame);

  window.CityLines = {
    getGame: () => game,
    getCam: () => cam,
    ui,
  };
}
