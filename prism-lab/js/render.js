import {
  objectVertices,
  segmentEnds,
  lensFocalLength,
  SPECTRUM_BANDS,
} from "./optics.js";
import { WORLD } from "./levels.js";

const BAND_COLOR = Object.fromEntries(SPECTRUM_BANDS.map((b) => [b.id, b.rgb]));

function rgba(rgb, a) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}

function rayColor(seg) {
  if (seg.visualBand && BAND_COLOR[seg.visualBand]) return BAND_COLOR[seg.visualBand];
  if (seg.color === "red") return [255, 78, 78];
  if (seg.color === "green") return [78, 220, 110];
  if (seg.color === "blue") return [90, 130, 255];
  if (seg.bands && seg.bands.length === 1) {
    if (seg.bands[0] === "r") return [255, 78, 78];
    if (seg.bands[0] === "g") return [78, 220, 110];
    if (seg.bands[0] === "b") return [90, 130, 255];
  }
  return [255, 236, 196];
}

function drawGrid(ctx) {
  ctx.save();
  ctx.fillStyle = "#0c1116";
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  const g = ctx.createRadialGradient(500, 300, 40, 500, 340, 620);
  g.addColorStop(0, "rgba(48, 40, 24, 0.28)");
  g.addColorStop(1, "rgba(8, 10, 14, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  ctx.strokeStyle = "rgba(126, 200, 216, 0.11)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= WORLD.width; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, WORLD.height);
    ctx.stroke();
  }
  for (let y = 0; y <= WORLD.height; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(WORLD.width, y + 0.5);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(215, 181, 109, 0.12)";
  ctx.strokeRect(10.5, 10.5, WORLD.width - 21, WORLD.height - 21);
  ctx.restore();
}

function drawDust(ctx, t) {
  ctx.save();
  for (let i = 0; i < 28; i++) {
    const x = (i * 97 + t * 8) % WORLD.width;
    const y = (i * 53 + Math.sin(t * 0.3 + i) * 12 + 40) % WORLD.height;
    ctx.fillStyle = `rgba(232, 214, 170, ${0.04 + (i % 5) * 0.012})`;
    ctx.beginPath();
    ctx.arc(x, y, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRays(ctx, segments, time) {
  ctx.save();
  ctx.lineCap = "round";
  for (const seg of segments) {
    const rgb = rayColor(seg);
    const alpha = 0.22 + 0.55 * (seg.intensity || 1);
    ctx.strokeStyle = rgba(rgb, Math.min(0.55, alpha * 0.55));
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x2, seg.y2);
    ctx.stroke();

    ctx.strokeStyle = rgba(rgb, 0.98);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x2, seg.y2);
    ctx.stroke();

    const dx = seg.x2 - seg.x1;
    const dy = seg.y2 - seg.y1;
    const L = Math.hypot(dx, dy) || 1;
    const u = ((time * 0.18) % 1 + (seg.x1 + seg.y1) * 0.001) % 1;
    const px = seg.x1 + dx * u;
    const py = seg.y1 + dy * u;
    ctx.fillStyle = rgba(rgb, 0.9);
    ctx.beginPath();
    ctx.arc(px, py, 2.1, 0, Math.PI * 2);
    ctx.fill();
    void L;
  }
  ctx.restore();
}

function drawMirror(ctx, obj, selected) {
  const [a, b] = segmentEnds(obj);
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = selected ? "#f0d7a2" : "#e4edf4";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.strokeStyle = "#6d7c88";
  ctx.lineWidth = 2;
  const nx = -(b.y - a.y);
  const ny = b.x - a.x;
  const nl = Math.hypot(nx, ny) || 1;
  ctx.beginPath();
  ctx.moveTo(a.x + (nx / nl) * 6, a.y + (ny / nl) * 6);
  ctx.lineTo(b.x + (nx / nl) * 6, b.y + (ny / nl) * 6);
  ctx.stroke();
  ctx.restore();
}

function drawSegmentBar(ctx, obj, fill, selected) {
  const [a, b] = segmentEnds(obj);
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = selected ? "#f0d7a2" : fill;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.restore();
}

function filterFill(color) {
  return {
    red: "rgba(220, 70, 70, 0.85)",
    green: "rgba(70, 190, 100, 0.85)",
    blue: "rgba(70, 110, 230, 0.85)",
    yellow: "rgba(220, 190, 60, 0.85)",
    cyan: "rgba(60, 190, 200, 0.85)",
    magenta: "rgba(200, 80, 180, 0.85)",
  }[color] || "rgba(220, 70, 70, 0.85)";
}

function drawPolygonGlass(ctx, obj, selected) {
  const verts = objectVertices(obj);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(verts[0].x, verts[0].y);
  for (let i = 1; i < verts.length; i++) ctx.lineTo(verts[i].x, verts[i].y);
  ctx.closePath();
  const fill = ctx.createLinearGradient(obj.x - 40, obj.y - 40, obj.x + 50, obj.y + 50);
  fill.addColorStop(0, "rgba(150, 210, 230, 0.16)");
  fill.addColorStop(1, "rgba(90, 150, 190, 0.10)");
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = selected ? "#f0d7a2" : "rgba(186, 226, 240, 0.85)";
  ctx.lineWidth = selected ? 2.4 : 1.6;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(verts[0].x, verts[0].y);
  ctx.lineTo(verts[1].x, verts[1].y);
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function drawLens(ctx, obj, selected) {
  const [a, b] = segmentEnds(obj);
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const tx = b.x - a.x;
  const ty = b.y - a.y;
  const tl = Math.hypot(tx, ty) || 1;
  const nx = -ty / tl;
  const ny = tx / tl;
  const bulge = obj.lensKind === "concave" ? -16 : 16;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(mx + nx * bulge, my + ny * bulge, b.x, b.y);
  ctx.quadraticCurveTo(mx - nx * bulge, my - ny * bulge, a.x, a.y);
  ctx.closePath();
  ctx.fillStyle = "rgba(150, 210, 230, 0.16)";
  ctx.fill();
  ctx.strokeStyle = selected ? "#f0d7a2" : "rgba(186, 226, 240, 0.9)";
  ctx.lineWidth = 2;
  ctx.stroke();

  const f = lensFocalLength(obj);
  ctx.fillStyle = "rgba(215, 181, 109, 0.8)";
  ctx.font = "11px sans-serif";
  ctx.fillText(`f=${f.toFixed(0)}`, obj.x + 10, obj.y - obj.length / 2 - 8);
  ctx.restore();
}

function drawSource(ctx, obj, selected) {
  ctx.save();
  ctx.translate(obj.x, obj.y);
  ctx.rotate(obj.rotation || 0);
  ctx.fillStyle = selected ? "#f0d7a2" : "#d7b56d";
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-10, -11);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#2a2116";
  ctx.fillRect(-18, -8, 10, 16);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = "#efe6d4";
  ctx.font = "11px sans-serif";
  const label = { white: "白光", red: "红光", green: "绿光", blue: "蓝光" }[obj.color] || "光源";
  ctx.fillText(label, obj.x - 14, obj.y + 26);
  ctx.restore();
}

function drawTarget(ctx, obj, hit) {
  const r = obj.radius || 16;
  const colors = {
    any: "#efe6d4",
    white: "#efe6d4",
    red: "#ff6b6b",
    green: "#5adf86",
    blue: "#6d93ff",
  };
  ctx.save();
  ctx.beginPath();
  ctx.arc(obj.x, obj.y, r, 0, Math.PI * 2);
  ctx.fillStyle = hit ? "rgba(143, 209, 138, 0.28)" : "rgba(20, 26, 32, 0.8)";
  ctx.fill();
  ctx.strokeStyle = hit ? "#8fd18a" : colors[obj.require] || "#efe6d4";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(obj.x, obj.y, 4, 0, Math.PI * 2);
  ctx.fillStyle = hit ? "#8fd18a" : colors[obj.require] || "#efe6d4";
  ctx.fill();
  ctx.restore();
}

function drawSelection(ctx, obj) {
  const handle = rotateHandle(obj);
  ctx.save();
  ctx.strokeStyle = "rgba(240, 215, 162, 0.7)";
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(obj.x, obj.y, 28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(obj.x, obj.y);
  ctx.lineTo(handle.x, handle.y);
  ctx.stroke();
  ctx.fillStyle = "#f0d7a2";
  ctx.beginPath();
  ctx.arc(handle.x, handle.y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function rotateHandle(obj) {
  const ang = (obj.rotation || 0) - Math.PI / 2;
  return { x: obj.x + Math.cos(ang) * 42, y: obj.y + Math.sin(ang) * 42 };
}

function drawInteractions(ctx, interactions, showAngles, showNormals) {
  if (!showAngles && !showNormals) return;
  ctx.save();
  ctx.font = "11px sans-serif";
  const drawn = new Set();
  const placed = [];
  for (const it of interactions) {
    if (!it.normal || !it.point) continue;
    if (it.type === "target" || it.type === "absorb" || it.type === "filter") continue;
    const n = it.normal;
    if (showNormals) {
      ctx.strokeStyle = "rgba(126, 200, 216, 0.75)";
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(it.point.x - n.x * 28, it.point.y - n.y * 28);
      ctx.lineTo(it.point.x + n.x * 28, it.point.y + n.y * 28);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (showAngles && it.incidenceDeg != null) {
      const key = `${Math.round(it.point.x / 10)}:${Math.round(it.point.y / 10)}:${it.type}`;
      if (drawn.has(key)) continue;
      drawn.add(key);
      const lines = [`入射 ${it.incidenceDeg.toFixed(1)}°`];
      if (it.reflectionDeg != null) lines.push(`反射 ${it.reflectionDeg.toFixed(1)}°`);
      if (it.refractionDeg != null) lines.push(`折射 ${it.refractionDeg.toFixed(1)}°`);
      if (it.tir) lines.push("全反射");
      ctx.fillStyle = "rgba(16, 20, 26, 0.78)";
      const w = 78;
      const h = 12 + lines.length * 13;
      let lx = it.point.x + 10;
      let ly = it.point.y - h - 6;
      for (const prev of placed) {
        if (Math.abs(lx - prev.x) < 70 && Math.abs(ly - prev.y) < 36) {
          ly = prev.y - h - 4;
        }
      }
      placed.push({ x: lx, y: ly });
      ctx.fillRect(lx, ly, w, h);
      ctx.fillStyle = "#f0d7a2";
      lines.forEach((line, i) => {
        ctx.fillText(line, lx + 4, ly + 12 + i * 13);
      });
    }
  }
  ctx.restore();
}

export function drawScene(ctx, state) {
  const { objects, trace, selectedId, showAngles, showNormals, time } = state;
  drawGrid(ctx);
  drawDust(ctx, time);
  drawRays(ctx, trace.segments, time);

  const hitMap = {};
  for (const t of trace.targets) hitMap[t.id] = t.satisfied;

  for (const obj of objects) {
    if (obj.type === "glass" || obj.type === "prism") drawPolygonGlass(ctx, obj, obj.id === selectedId);
    else if (obj.type === "mirror") drawMirror(ctx, obj, obj.id === selectedId);
    else if (obj.type === "lens") drawLens(ctx, obj, obj.id === selectedId);
    else if (obj.type === "filter") drawSegmentBar(ctx, obj, filterFill(obj.filterColor), obj.id === selectedId);
    else if (obj.type === "blocker") drawSegmentBar(ctx, obj, "#3a3330", obj.id === selectedId);
    else if (obj.type === "source") drawSource(ctx, obj, obj.id === selectedId);
    else if (obj.type === "target") drawTarget(ctx, obj, hitMap[obj.id]);
  }

  drawInteractions(ctx, trace.interactions, showAngles, showNormals);

  const selected = objects.find((o) => o.id === selectedId);
  if (selected && !selected.locked) drawSelection(ctx, selected);
}

export function hitTest(objects, x, y) {
  for (let i = objects.length - 1; i >= 0; i--) {
    const obj = objects[i];
    if (obj.type === "source" || obj.type === "target") {
      if (Math.hypot(x - obj.x, y - obj.y) <= (obj.radius || 18) + 8) return obj;
    } else if (obj.type === "glass" || obj.type === "prism") {
      if (pointInPoly({ x, y }, objectVertices(obj))) return obj;
    } else {
      const [a, b] = segmentEnds(obj);
      if (distToSegment(x, y, a, b) <= 12) return obj;
    }
  }
  return null;
}

function pointInPoly(p, verts) {
  let inside = false;
  for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
    const xi = verts[i].x;
    const yi = verts[i].y;
    const xj = verts[j].x;
    const yj = verts[j].y;
    const intersect = yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi + 0.0) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToSegment(x, y, a, b) {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const wx = x - a.x;
  const wy = y - a.y;
  const c1 = vx * wx + vy * wy;
  if (c1 <= 0) return Math.hypot(x - a.x, y - a.y);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return Math.hypot(x - b.x, y - b.y);
  const t = c1 / c2;
  return Math.hypot(x - (a.x + t * vx), y - (a.y + t * vy));
}
