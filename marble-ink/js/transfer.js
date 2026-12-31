import { drawBlobs, roundRect } from "./render.js";
import { TRAY_SIZE } from "./engine.js";

export const TRANSFER_KINDS = [
  { id: "bookmark", name: "书签" },
  { id: "postcard", name: "明信片" },
  { id: "notebook", name: "笔记本封面" },
];

export function drawTransferPreview(canvas, engine, kind) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = canvas.clientWidth || 640;
  const cssH = canvas.clientHeight || 480;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  paintTransfer(ctx, engine, kind, cssW, cssH);
}

export function exportTransferPng(engine, kind, pixelScale = 2) {
  const sizes = {
    bookmark: { w: 420, h: 980 },
    postcard: { w: 1050, h: 700 },
    notebook: { w: 780, h: 1040 },
  };
  const base = sizes[kind] || sizes.postcard;
  const canvas = document.createElement("canvas");
  canvas.width = base.w * pixelScale;
  canvas.height = base.h * pixelScale;
  const ctx = canvas.getContext("2d");
  ctx.scale(pixelScale, pixelScale);
  paintProduct(ctx, engine, kind, base.w, base.h, true);
  return canvas.toDataURL("image/png");
}

function paintTransfer(ctx, engine, kind, w, h) {
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#3b2a20");
  bg.addColorStop(1, "#1d1612");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  paintDeskGrain(ctx, w, h);

  const layout = productLayout(kind, w, h);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 16;
  paintProduct(ctx, engine, kind, w, h, false, layout);
  ctx.restore();
}

function productLayout(kind, w, h) {
  if (kind === "bookmark") {
    const ph = Math.min(h * 0.86, 560);
    const pw = ph * 0.28;
    return { x: (w - pw) / 2, y: Math.max(78, (h - ph) / 2 + 28), w: pw, h: ph };
  }
  if (kind === "notebook") {
    const ph = Math.min(h * 0.84, 520);
    const pw = ph * 0.74;
    return { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph };
  }
  const pw = Math.min(w * 0.82, 640);
  const ph = pw * 0.64;
  return { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph };
}

function paintProduct(ctx, engine, kind, w, h, tight, layout) {
  const box = layout || { x: 0, y: 0, w, h };
  if (kind === "bookmark") paintBookmark(ctx, engine, box, tight);
  else if (kind === "notebook") paintNotebook(ctx, engine, box, tight);
  else paintPostcard(ctx, engine, box, tight);
}

function paintBookmark(ctx, engine, box, tight) {
  const { x, y, w, h } = box;
  ctx.save();
  roundRect(ctx, x, y, w, h, 10);
  ctx.clip();
  drawMappedArt(ctx, engine, x, y, w, h, 0.18);
  ctx.restore();

  ctx.strokeStyle = "rgba(80, 50, 24, 0.45)";
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();

  if (!tight) {
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 18, 6, 0, Math.PI * 2);
    ctx.fillStyle = "#f3e6c8";
    ctx.fill();
    ctx.strokeStyle = "#8a6238";
    ctx.stroke();
    drawTassel(ctx, x + w / 2, y + 16);
  } else {
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 22, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#f7edd8";
    ctx.fill();
  }
}

function paintPostcard(ctx, engine, box) {
  const { x, y, w, h } = box;
  ctx.fillStyle = "#f7f0e2";
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  const m = Math.max(14, w * 0.045);
  ctx.save();
  roundRect(ctx, x + m, y + m, w - m * 2, h - m * 2, 4);
  ctx.clip();
  drawMappedArt(ctx, engine, x + m, y + m, w - m * 2, h - m * 2, 0.08);
  ctx.restore();
  ctx.strokeStyle = "rgba(90, 60, 30, 0.25)";
  ctx.strokeRect(x + m, y + m, w - m * 2, h - m * 2);
}

function paintNotebook(ctx, engine, box) {
  const { x, y, w, h } = box;
  ctx.fillStyle = "#2c2118";
  roundRect(ctx, x - 10, y + 8, 18, h - 16, 4);
  ctx.fill();
  ctx.save();
  roundRect(ctx, x, y, w, h, 8);
  ctx.clip();
  drawMappedArt(ctx, engine, x, y, w, h, 0.04);
  ctx.restore();
  ctx.fillStyle = "rgba(20, 12, 8, 0.18)";
  ctx.fillRect(x, y, 16, h);
  ctx.strokeStyle = "rgba(255, 230, 190, 0.25)";
  roundRect(ctx, x, y, w, h, 8);
  ctx.stroke();
}

function drawMappedArt(ctx, engine, x, y, w, h, inset) {
  const art = document.createElement("canvas");
  art.width = TRAY_SIZE;
  art.height = TRAY_SIZE;
  const actx = art.getContext("2d");
  drawBlobs(actx, engine.blobs, engine.bath, TRAY_SIZE);
  const side = TRAY_SIZE * (1 - inset * 2);
  const sx = TRAY_SIZE * inset;
  ctx.drawImage(art, sx, sx, side, side, x, y, w, h);
  const gloss = ctx.createLinearGradient(x, y, x + w, y + h);
  gloss.addColorStop(0, "rgba(255,255,255,0.16)");
  gloss.addColorStop(0.4, "rgba(255,255,255,0)");
  gloss.addColorStop(1, "rgba(40,20,10,0.08)");
  ctx.fillStyle = gloss;
  ctx.fillRect(x, y, w, h);
}

function drawTassel(ctx, x, y) {
  ctx.save();
  ctx.strokeStyle = "#b23a48";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + 16, y - 36, x + 4, y - 68);
  ctx.stroke();
  ctx.fillStyle = "#c94b58";
  for (let i = 0; i < 9; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x + 4, y - 68);
    ctx.lineTo(x - 12 + i * 4, y - 112 - (i % 3) * 5);
    ctx.lineTo(x - 6 + i * 4, y - 68);
    ctx.fill();
  }
  ctx.restore();
}

function paintDeskGrain(ctx, w, h) {
  ctx.save();
  ctx.globalAlpha = 0.08;
  for (let i = 0; i < 40; i += 1) {
    ctx.strokeStyle = i % 2 ? "#d7b48a" : "#000";
    ctx.beginPath();
    ctx.moveTo(0, (i / 40) * h);
    ctx.bezierCurveTo(w * 0.3, (i / 40) * h + 8, w * 0.7, (i / 40) * h - 8, w, (i / 40) * h);
    ctx.stroke();
  }
  ctx.restore();
}
