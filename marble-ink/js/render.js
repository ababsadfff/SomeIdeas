import { TRAY_SIZE } from "./engine.js";

export function drawBlobs(ctx, blobs, bath, size = TRAY_SIZE) {
  ctx.save();
  ctx.fillStyle = bath;
  ctx.fillRect(0, 0, size, size);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const blob of blobs) {
    const pts = blob.points;
    if (!pts.length) continue;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = blob.color;
    ctx.fill();
  }
  ctx.restore();
}

export function drawTrayScene(ctx, engine, view, cssWidth, cssHeight, extras = {}) {
  const { scale, ox, oy } = view;
  ctx.save();
  ctx.clearRect(0, 0, cssWidth, cssHeight);
  ctx.fillStyle = extras.backdrop || "#2a2118";
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  ctx.translate(ox, oy);
  ctx.scale(scale, scale);

  ctx.save();
  ctx.shadowColor = "rgba(20, 12, 6, 0.45)";
  ctx.shadowBlur = 28 / scale;
  ctx.shadowOffsetY = 10 / scale;
  roundRect(ctx, -18, -18, TRAY_SIZE + 36, TRAY_SIZE + 36, 28);
  ctx.fillStyle = "#6b4a2b";
  ctx.fill();
  ctx.restore();

  roundRect(ctx, -10, -10, TRAY_SIZE + 20, TRAY_SIZE + 20, 22);
  ctx.fillStyle = "#8a6238";
  ctx.fill();

  ctx.save();
  roundRect(ctx, 0, 0, TRAY_SIZE, TRAY_SIZE, 10);
  ctx.clip();
  drawBlobs(ctx, engine.blobs, engine.bath, TRAY_SIZE);
  paintWaterSheen(ctx, TRAY_SIZE);
  ctx.restore();

  ctx.strokeStyle = "rgba(255, 236, 200, 0.28)";
  ctx.lineWidth = 2 / scale;
  roundRect(ctx, 0, 0, TRAY_SIZE, TRAY_SIZE, 10);
  ctx.stroke();

  if (extras.previewDrop) {
    const d = extras.previewDrop;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.strokeStyle = d.color;
    ctx.lineWidth = 2 / scale;
    ctx.setLineDash([8 / scale, 6 / scale]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = d.color;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  if (extras.combGuide) {
    drawCombGuide(ctx, extras.combGuide, scale);
  }

  if (extras.vortexGuide) {
    const v = extras.vortexGuide;
    ctx.beginPath();
    ctx.arc(v.x, v.y, 18, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.lineWidth = 1.5 / scale;
    ctx.stroke();
  }

  ctx.restore();
}

function paintWaterSheen(ctx, size) {
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, "rgba(255,255,255,0.10)");
  g.addColorStop(0.45, "rgba(255,255,255,0.00)");
  g.addColorStop(1, "rgba(40, 70, 90, 0.06)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
}

function drawCombGuide(ctx, guide, scale) {
  const { ox, oy, dx, dy, spacing } = guide;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  ctx.save();
  ctx.strokeStyle = "rgba(255, 248, 230, 0.55)";
  ctx.lineWidth = 1.2 / scale;
  for (let k = -8; k <= 8; k += 1) {
    const px = ox + nx * spacing * k;
    const py = oy + ny * spacing * k;
    ctx.beginPath();
    ctx.moveTo(px - ux * 40, py - uy * 40);
    ctx.lineTo(px + ux * 40, py + uy * 40);
    ctx.stroke();
  }
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function fitView(cssWidth, cssHeight, padding = 36) {
  const availW = Math.max(80, cssWidth - padding * 2);
  const availH = Math.max(80, cssHeight - padding * 2);
  const scale = Math.min(availW / (TRAY_SIZE + 40), availH / (TRAY_SIZE + 40));
  const ox = (cssWidth - TRAY_SIZE * scale) / 2;
  const oy = (cssHeight - TRAY_SIZE * scale) / 2;
  return { scale, ox, oy };
}

export function screenToTray(sx, sy, view) {
  return {
    x: (sx - view.ox) / view.scale,
    y: (sy - view.oy) / view.scale,
  };
}

export function renderToCanvas(engine, pixelSize) {
  const canvas = document.createElement("canvas");
  canvas.width = pixelSize;
  canvas.height = pixelSize;
  const ctx = canvas.getContext("2d");
  const scale = pixelSize / TRAY_SIZE;
  ctx.scale(scale, scale);
  drawBlobs(ctx, engine.blobs, engine.bath, TRAY_SIZE);
  return canvas;
}

export function exportPng(engine, pixelSize = 2400) {
  const canvas = renderToCanvas(engine, pixelSize);
  return canvas.toDataURL("image/png");
}

function pathFromPoints(points) {
  if (!points.length) return "";
  const cmds = [`M ${fmt(points[0].x)} ${fmt(points[0].y)}`];
  for (let i = 1; i < points.length; i += 1) {
    cmds.push(`L ${fmt(points[i].x)} ${fmt(points[i].y)}`);
  }
  cmds.push("Z");
  return cmds.join(" ");
}

function fmt(n) {
  return Number(n.toFixed(3));
}

export function exportSvg(engine) {
  const parts = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${TRAY_SIZE}" height="${TRAY_SIZE}" viewBox="0 0 ${TRAY_SIZE} ${TRAY_SIZE}">`,
    `<rect width="100%" height="100%" fill="${engine.bath}"/>`,
  ];
  for (const blob of engine.blobs) {
    parts.push(`<path d="${pathFromPoints(blob.points)}" fill="${blob.color}"/>`);
  }
  parts.push("</svg>");
  return parts.join("\n");
}

export function downloadUrl(filename, url) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function downloadText(filename, text, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  downloadUrl(filename, url);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
