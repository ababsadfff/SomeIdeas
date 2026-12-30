import { TILE_W, TILE_H, isoProject, diamond, shade } from "./iso.js";
import { worldToScreen } from "./camera.js";
import { dayPeriod, minutesToHour } from "../engine/time.js";
import { MODES } from "../engine/constants.js";

const SKY = {
  dawn: ["#f3c9a3", "#f7e3c8"],
  day: ["#9ec9e6", "#d7ecf6"],
  dusk: ["#e39a72", "#f0c9a0"],
  night: ["#1b2740", "#2c3d5c"],
};

function groundColor(tile, period) {
  if (tile.water) return period === "night" ? "#1d4d68" : "#3a8fb0";
  if (tile.bridge) return "#8b8174";
  if (tile.pier) return "#b08968";
  if (tile.road) return period === "night" ? "#5a5e66" : "#8b9098";
  if (tile.park) return "#6fa36a";
  if (tile.zone === "commercial") return "#b7c0b0";
  if (tile.zone === "cultural") return "#c5c09a";
  if (tile.zone === "waterfront") return "#cbb892";
  return "#8faf78";
}

function drawBuilding(ctx, cam, canvas, tile, period) {
  const b = tile.building;
  if (!b) return;
  const h = b.height * 6.2;
  const top = worldToScreen(cam, canvas, tile.x, tile.y, h);
  const base = worldToScreen(cam, canvas, tile.x, tile.y, 0);
  const hw = (TILE_W / 2) * cam.zoom * 0.7;
  const hh = (TILE_H / 2) * cam.zoom * 0.7;
  const left = shade(b.color, period === "night" ? -30 : -18);
  const right = shade(b.color, period === "night" ? -48 : -32);
  const roof = shade(b.roof || b.color, period === "night" ? -10 : 8);

  ctx.beginPath();
  ctx.moveTo(base.x - hw, base.y);
  ctx.lineTo(base.x, base.y + hh);
  ctx.lineTo(top.x, top.y + hh);
  ctx.lineTo(top.x - hw, top.y);
  ctx.closePath();
  ctx.fillStyle = left;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(base.x + hw, base.y);
  ctx.lineTo(base.x, base.y + hh);
  ctx.lineTo(top.x, top.y + hh);
  ctx.lineTo(top.x + hw, top.y);
  ctx.closePath();
  ctx.fillStyle = right;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(top.x, top.y - hh);
  ctx.lineTo(top.x + hw, top.y);
  ctx.lineTo(top.x, top.y + hh);
  ctx.lineTo(top.x - hw, top.y);
  ctx.closePath();
  ctx.fillStyle = roof;
  ctx.fill();

  if (b.windows && cam.zoom > 0.7) {
    const rows = Math.min(5, b.height);
    ctx.fillStyle = period === "night" ? "rgba(255, 214, 120, 0.85)" : "rgba(255, 244, 210, 0.55)";
    for (let r = 0; r < rows; r++) {
      const wy = top.y + 6 * cam.zoom + r * 8 * cam.zoom;
      ctx.fillRect(top.x - hw * 0.45, wy, 3.2 * cam.zoom, 3.4 * cam.zoom);
      ctx.fillRect(top.x + hw * 0.22, wy + 2 * cam.zoom, 3.2 * cam.zoom, 3.4 * cam.zoom);
    }
  }
}

function drawWaterAnim(ctx, cam, canvas, tile, t, period) {
  const p = worldToScreen(cam, canvas, tile.x, tile.y);
  const wave = Math.sin(t * 1.8 + tile.x * 0.45 + tile.y * 0.33);
  ctx.save();
  diamond(ctx, p.x, p.y, TILE_W * cam.zoom, TILE_H * cam.zoom);
  const base = period === "night" ? 40 : 70;
  ctx.fillStyle = `rgb(${base + wave * 8},${120 + wave * 10},${150 + wave * 12})`;
  ctx.fill();
  ctx.strokeStyle = `rgba(255,255,255,${0.08 + wave * 0.04})`;
  ctx.stroke();
  ctx.restore();
}

function drawTile(ctx, cam, canvas, tile, t, period) {
  if (tile.water) {
    drawWaterAnim(ctx, cam, canvas, tile, t, period);
    return;
  }
  const p = worldToScreen(cam, canvas, tile.x, tile.y);
  diamond(ctx, p.x, p.y, TILE_W * cam.zoom, TILE_H * cam.zoom);
  ctx.fillStyle = groundColor(tile, period);
  ctx.fill();
  if (tile.road && !tile.bridge) {
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.stroke();
  }
  if (tile.bridge) {
    ctx.strokeStyle = "#d9c7a4";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  if (tile.pier) {
    ctx.fillStyle = "#8d6744";
    ctx.fillRect(p.x - 5 * cam.zoom, p.y - 3 * cam.zoom, 10 * cam.zoom, 6 * cam.zoom);
  }
}

function drawLinePath(ctx, cam, canvas, line, highlight) {
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const seg of line.segments) {
    if (!seg.path || seg.path.length < 2) continue;
    ctx.beginPath();
    seg.path.forEach((pt, i) => {
      const s = worldToScreen(cam, canvas, pt.x, pt.y, line.mode === "tram" ? 3 : 1);
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.strokeStyle = highlight ? "#fff6d8" : "rgba(20,16,12,0.35)";
    ctx.lineWidth = (highlight ? 7 : 6) * cam.zoom;
    ctx.stroke();
    ctx.strokeStyle = line.color;
    ctx.lineWidth = (highlight ? 4.2 : 3.2) * cam.zoom;
    ctx.stroke();
  }
}

function drawStation(ctx, cam, canvas, game, node, selectedLine) {
  const s = worldToScreen(cam, canvas, node.x, node.y, 4);
  const st = game.stations[node.id];
  const waiting = st ? st.waiting.length : 0;
  const crowd = Math.min(1, waiting / 10);
  const r = (node.kind === "hub" ? 7.2 : 6.2) * cam.zoom;

  ctx.beginPath();
  ctx.arc(s.x, s.y, r + 2, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(20,16,12,0.35)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fillStyle = node.kind === "pier" ? "#1a9a8a" : node.kind === "hub" ? "#f4efe4" : "#efe6d4";
  ctx.fill();
  ctx.lineWidth = 1.6 * cam.zoom;
  ctx.strokeStyle = crowd > 0.6 ? "#d64545" : crowd > 0.3 ? "#d4a017" : "#3b342c";
  ctx.stroke();

  if (selectedLine && selectedLine.stops.includes(node.id)) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + 4 * cam.zoom, 0, Math.PI * 2);
    ctx.strokeStyle = selectedLine.color;
    ctx.lineWidth = 2 * cam.zoom;
    ctx.stroke();
  }

  const dots = Math.min(8, waiting);
  for (let i = 0; i < dots; i++) {
    const ang = (i / Math.max(1, dots)) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(s.x + Math.cos(ang) * (r + 5 * cam.zoom), s.y + Math.sin(ang) * (r + 5 * cam.zoom), 1.6 * cam.zoom, 0, Math.PI * 2);
    ctx.fillStyle = "#2b2118";
    ctx.fill();
  }
}

function drawVehicle(ctx, cam, canvas, line, v, followed) {
  if (v.x == null) return;
  const s = worldToScreen(cam, canvas, v.x, v.y, 8);
  const w = (line.mode === "tram" ? 16 : line.mode === "ferry" ? 15 : 13) * cam.zoom;
  const h = (line.mode === "ferry" ? 7 : 8) * cam.zoom;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fillRect(-w / 2 + 1, -h / 2 + 2, w, h);
  ctx.fillStyle = line.color;
  roundRect(ctx, -w / 2, -h / 2, w, h, 2.5 * cam.zoom);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fillRect(-w / 2 + 2 * cam.zoom, -h / 2 + 1.5 * cam.zoom, w - 4 * cam.zoom, 2.2 * cam.zoom);
  if (followed) {
    ctx.strokeStyle = "#ffe08a";
    ctx.lineWidth = 2;
    ctx.strokeRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6);
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderCity(ctx, canvas, game, cam, ui, timeSec) {
  const period = dayPeriod(minutesToHour(game.minutes));
  const sky = SKY[period];
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, sky[0]);
  g.addColorStop(1, sky[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const city = game.city;
  const selected = game.lines.find((l) => l.id === ui.selectedLineId) || null;

  const tiles = [];
  for (let y = 0; y < city.height; y++) {
    for (let x = 0; x < city.width; x++) tiles.push(city.tiles[y][x]);
  }
  tiles.sort((a, b) => a.x + a.y - (b.x + b.y) || a.x - b.x);

  for (const tile of tiles) {
    drawTile(ctx, cam, canvas, tile, timeSec, period);
  }

  for (const tile of tiles) {
    if (tile.building) drawBuilding(ctx, cam, canvas, tile, period);
  }

  for (const line of game.lines) {
    drawLinePath(ctx, cam, canvas, line, selected && selected.id === line.id);
  }
  if (ui.draftLine) {
    drawLinePath(ctx, cam, canvas, ui.draftLine, true);
  }

  for (const node of city.nodes) {
    const valid =
      !ui.buildMode ||
      (ui.buildMode === "ferry" ? node.kind === "pier" : ui.buildMode === "tram" ? node.kind !== "pier" : true);
    if (ui.buildMode && !valid) continue;
    drawStation(ctx, cam, canvas, game, node, selected);
  }

  const vehicles = [];
  for (const line of game.lines) {
    for (const v of line.vehicles) vehicles.push({ line, v });
  }
  vehicles.sort((a, b) => (a.v.x + a.v.y) - (b.v.x + b.v.y));
  for (const item of vehicles) {
    drawVehicle(ctx, cam, canvas, item.line, item.v, cam.followId === item.v.id);
  }

  if (period === "night") {
    ctx.fillStyle = "rgba(10,16,32,0.22)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

export function hitTestNode(game, cam, canvas, sx, sy, mode) {
  let best = null;
  let bestD = 16;
  for (const node of game.city.nodes) {
    if (mode === "ferry" && node.kind !== "pier") continue;
    if (mode === "tram" && node.kind === "pier") continue;
    const s = worldToScreen(cam, canvas, node.x, node.y, 4);
    const d = Math.hypot(s.x - sx, s.y - sy);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

export function hitTestVehicle(game, cam, canvas, sx, sy) {
  let best = null;
  let bestD = 18;
  for (const line of game.lines) {
    for (const v of line.vehicles) {
      if (v.x == null) continue;
      const s = worldToScreen(cam, canvas, v.x, v.y, 8);
      const d = Math.hypot(s.x - sx, s.y - sy);
      if (d < bestD) {
        bestD = d;
        best = { vehicle: v, line };
      }
    }
  }
  return best;
}

export { isoProject, MODES };
