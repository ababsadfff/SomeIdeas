import { formatCompact, formatFactors, log10BigInt, mulberry32 } from "./format.js";
import { allowedTwinStartResidues } from "./primes.js";

export const FONT = '"WenQuanYi Micro Hei", "Noto Sans SC", "Source Han Sans SC", sans-serif';
export const MONO = '"Cascadia Mono", "JetBrains Mono", ui-monospace, monospace';

const STAR_CACHE = new WeakMap();

export function drawStarfield(ctx, width, height, seed = 17) {
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, width, height);
  g.addColorStop(0, "#070b14");
  g.addColorStop(0.55, "#0c1220");
  g.addColorStop(1, "#101826");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  let stars = STAR_CACHE.get(ctx.canvas);
  if (!stars || stars.width !== width || stars.height !== height) {
    const rand = mulberry32(seed);
    stars = {
      width,
      height,
      pts: Array.from({ length: Math.floor((width * height) / 1800) }, () => ({
        x: rand() * width,
        y: rand() * height,
        r: rand() * 1.3 + 0.2,
        a: 0.18 + rand() * 0.55,
      })),
    };
    STAR_CACHE.set(ctx.canvas, stars);
  }
  for (const s of stars.pts) {
    ctx.fillStyle = `rgba(232, 220, 186, ${s.a})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    Math.min(width, height) * 0.2,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72
  );
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,0.38)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function applyWorld(ctx, viewport) {
  ctx.translate(viewport.ox, viewport.oy);
  ctx.scale(viewport.scale, viewport.scale);
}

export function drawTrajectory(ctx, width, height, traj, viewport, options = {}) {
  drawStarfield(ctx, width, height, 21);
  if (!traj) return { points: [] };

  const logScale = options.logScale !== false;
  const pad = { l: 58, r: 24, t: 28, b: 42 };
  const plotW = Math.max(40, width - pad.l - pad.r);
  const plotH = Math.max(40, height - pad.t - pad.b);
  const seq = traj.sequence;
  const ys = seq.map((n) => (logScale ? log10BigInt(n) : Number(n > 1_000_000_000n ? 1_000_000_000n : n)));
  let minY = Math.min(...ys);
  let maxY = Math.max(...ys);
  if (minY === maxY) {
    minY -= 1;
    maxY += 1;
  }
  const yPad = (maxY - minY) * 0.08;
  minY -= yPad;
  maxY += yPad;

  const points = seq.map((n, i) => {
    const x = pad.l + (seq.length === 1 ? plotW / 2 : (i / (seq.length - 1)) * plotW);
    const y = pad.t + (1 - (ys[i] - minY) / (maxY - minY)) * plotH;
    return { i, n, x, y };
  });

  ctx.save();
  applyWorld(ctx, viewport);

  ctx.strokeStyle = "rgba(228, 194, 122, 0.12)";
  ctx.lineWidth = 1 / viewport.scale;
  for (let g = 0; g <= 4; g += 1) {
    const y = pad.t + (plotH * g) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + plotW, y);
    ctx.stroke();
    const value = maxY - ((maxY - minY) * g) / 4;
    ctx.fillStyle = "rgba(186, 198, 220, 0.8)";
    ctx.font = `${11 / viewport.scale}px ${MONO}`;
    ctx.textAlign = "right";
    ctx.fillText(logScale ? `1e${value.toFixed(1)}` : value.toFixed(0), pad.l - 8, y + 4);
  }

  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.strokeStyle = "rgba(94, 234, 212, 0.95)";
  ctx.lineWidth = 2.2 / viewport.scale;
  ctx.shadowColor = "rgba(94, 234, 212, 0.55)";
  ctx.shadowBlur = 12;
  ctx.stroke();
  ctx.shadowBlur = 0;

  const step = Math.max(1, Math.ceil(points.length / 180));
  for (let i = 0; i < points.length; i += step) {
    const p = points[i];
    const odd = (p.n & 1n) === 1n;
    ctx.fillStyle = odd ? "#fb7185" : "#5eead4";
    ctx.beginPath();
    ctx.arc(p.x, p.y, (odd ? 3.1 : 2.3) / Math.sqrt(viewport.scale), 0, Math.PI * 2);
    ctx.fill();
  }

  const peak = points[traj.peakIndex] || points[0];
  ctx.fillStyle = "#e4c27a";
  ctx.beginPath();
  ctx.arc(peak.x, peak.y, 5 / Math.sqrt(viewport.scale), 0, Math.PI * 2);
  ctx.fill();

  if (options.hoverIndex != null && points[options.hoverIndex]) {
    const p = points[options.hoverIndex];
    ctx.strokeStyle = "#e4c27a";
    ctx.lineWidth = 1.4 / viewport.scale;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 8 / viewport.scale, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = "rgba(232, 220, 186, 0.9)";
  ctx.font = `${13 / viewport.scale}px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText(logScale ? "冰雹轨迹 · 对数纵轴" : "冰雹轨迹 · 线性纵轴", pad.l, 18);
  ctx.restore();
  return { points };
}

export function hitTrajectory(points, viewport, sx, sy) {
  if (!points?.length) return null;
  let best = null;
  let bestD = 18;
  for (const p of points) {
    const screen = viewport.worldToScreen(p.x, p.y);
    const d = Math.hypot(screen.x - sx, screen.y - sy);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function drawCoral(ctx, width, height, tree, viewport, options = {}) {
  drawStarfield(ctx, width, height, 29);
  if (!tree) return;

  ctx.save();
  applyWorld(ctx, viewport);

  const glow = tree.nodes.length < 2800;
  ctx.lineCap = "round";
  for (const node of tree.nodes) {
    if (!node.parent) continue;
    const hot =
      options.highlight &&
      (options.highlight === node || options.highlight === node.parent || isAncestor(options.highlight, node));
    ctx.beginPath();
    const mx = (node.parent.x + node.x) / 2 + Math.cos(node.angle + 0.8) * 8;
    const my = (node.parent.y + node.y) / 2 + Math.sin(node.angle + 0.8) * 8;
    ctx.moveTo(node.parent.x, node.parent.y);
    ctx.quadraticCurveTo(mx, my, node.x, node.y);
    ctx.strokeStyle = node.kind === "odd" ? "rgba(251, 113, 133, 0.82)" : "rgba(94, 234, 212, 0.7)";
    ctx.lineWidth = ((hot ? 2.6 : 1.35) + Math.max(0, 3 - node.depth * 0.08)) / viewport.scale;
    if (glow) {
      ctx.shadowColor = node.kind === "odd" ? "rgba(251,113,133,0.55)" : "rgba(94,234,212,0.45)";
      ctx.shadowBlur = hot ? 16 : 8;
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  const labelAll = tree.nodes.length <= 36 || viewport.scale > 2.2;
  for (const node of tree.nodes) {
    const target = options.targetDepth != null && node.depth === options.targetDepth;
    const hover = options.highlight === node;
    const r = (node.depth === 0 ? 7 : target ? 4.4 : 2.8) / Math.sqrt(viewport.scale);
    ctx.beginPath();
    ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
    ctx.fillStyle = node.depth === 0 ? "#e4c27a" : target ? "#f9a8d4" : node.kind === "odd" ? "#fb7185" : "#5eead4";
    ctx.fill();
    if (hover) {
      ctx.strokeStyle = "#fff4d2";
      ctx.lineWidth = 1.6 / viewport.scale;
      ctx.stroke();
    }
    if (labelAll || hover || node.depth === 0 || (options.targetDepth != null && node.depth === options.targetDepth && tree.nodes.length <= 220)) {
      ctx.fillStyle = "rgba(244, 236, 214, 0.92)";
      ctx.font = `${11 / viewport.scale}px ${MONO}`;
      ctx.textAlign = "left";
      ctx.fillText(formatCompact(node.value), node.x + 6 / viewport.scale, node.y - 6 / viewport.scale);
    }
  }

  ctx.restore();

  ctx.fillStyle = "rgba(232, 220, 186, 0.9)";
  ctx.font = `13px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText("考拉兹逆树珊瑚 · 青枝为加倍，玫枝为奇数前驱", 16, 22);
}

function isAncestor(maybeAncestor, node) {
  let cur = node.parent;
  while (cur) {
    if (cur === maybeAncestor) return true;
    cur = cur.parent;
  }
  return false;
}

export function coralBounds(tree) {
  let minX = 0;
  let maxX = 0;
  let minY = 0;
  let maxY = 0;
  for (const node of tree.nodes) {
    minX = Math.min(minX, node.x);
    maxX = Math.max(maxX, node.x);
    minY = Math.min(minY, node.y);
    maxY = Math.max(maxY, node.y);
  }
  return { minX, maxX, minY, maxY };
}

export function drawSpiral(ctx, width, height, model, viewport, options = {}) {
  drawStarfield(ctx, width, height, 41);
  if (!model) return;

  const { points, isPrime, limit, kind } = model;
  const pairs = model.pairs || model.twins?.pairs || [];
  const partner = model.twins?.partner || new Map();
  ctx.save();
  applyWorld(ctx, viewport);

  if (kind === "sacks") {
    ctx.strokeStyle = "rgba(228, 194, 122, 0.22)";
    ctx.lineWidth = 1 / viewport.scale;
    ctx.beginPath();
    for (let n = 1; n <= limit; n += 1) {
      const p = points[n];
      if (n === 1) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  } else {
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = 1 / viewport.scale;
    ctx.beginPath();
    for (let n = 1; n <= limit; n += 1) {
      const p = points[n];
      if (n === 1) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(251, 191, 136, 0.55)";
  ctx.lineWidth = 1.4 / viewport.scale;
  for (const [a, b] of pairs) {
    if (b > limit) continue;
    const pa = points[a];
    const pb = points[b];
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }

  const primeR = Math.max(1.8, 3.4 / Math.sqrt(viewport.scale));
  const twinR = primeR + 1.3;
  for (let n = 1; n <= limit; n += 1) {
    const p = points[n];
    if (isPrime[n]) {
      const twin = partner.has(n);
      ctx.fillStyle = twin ? "#fbbf77" : "#5eead4";
      ctx.beginPath();
      ctx.arc(p.x, p.y, twin ? twinR : primeR, 0, Math.PI * 2);
      ctx.fill();
    } else if (viewport.scale > 2.4) {
      ctx.fillStyle = "rgba(148, 163, 184, 0.28)";
      ctx.fillRect(p.x - 0.6, p.y - 0.6, 1.2, 1.2);
    }
  }

  if (options.hoverN) {
    const p = points[options.hoverN];
    ctx.strokeStyle = "#fff4d2";
    ctx.lineWidth = 1.6 / viewport.scale;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 8 / viewport.scale, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
  ctx.fillStyle = "rgba(232, 220, 186, 0.9)";
  ctx.font = `13px ${FONT}`;
  ctx.fillText(kind === "sacks" ? "萨克斯阿基米德螺旋" : "乌拉姆方螺旋", 16, 22);
}

export function spiralBounds(points, limit) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let n = 1; n <= limit; n += 1) {
    const p = points[n];
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, maxX, minY, maxY };
}

export function drawResidueRings(ctx, width, height, report, viewport, options = {}) {
  drawStarfield(ctx, width, height, 53);
  const modulus = report.modulus;
  const cx = width / 2;
  const cy = height / 2 + 6;
  const outer = Math.min(width, height) * 0.38;
  const inner = outer * 0.62;
  const allowed = new Set(allowedTwinStartResidues(modulus));
  const maxHist = Math.max(1, ...report.histogram);

  ctx.save();
  applyWorld(ctx, viewport);
  const origin = viewport.screenToWorld(cx, cy);
  const ox = origin.x;
  const oy = origin.y;
  const scaleFix = 1; // rings drawn in screen-fitted world after fit

  const ringOuter = outer;
  const ringInner = inner;

  for (let r = 0; r < modulus; r += 1) {
    const a0 = (r / modulus) * Math.PI * 2 - Math.PI / 2;
    const a1 = ((r + 1) / modulus) * Math.PI * 2 - Math.PI / 2;
    const twin = allowed.has(r);
    const hist = report.histogram[r] / maxHist;
    ctx.beginPath();
    ctx.arc(ox, oy, ringOuter, a0, a1);
    ctx.arc(ox, oy, ringInner, a1, a0, true);
    ctx.closePath();
    ctx.fillStyle = twin
      ? `rgba(251, 191, 136, ${0.28 + hist * 0.62})`
      : "rgba(94, 234, 212, 0.08)";
    ctx.fill();
    ctx.strokeStyle = twin ? "rgba(251, 191, 136, 0.85)" : "rgba(148, 163, 184, 0.18)";
    ctx.lineWidth = (twin ? 1.4 : 0.6) / viewport.scale;
    ctx.stroke();

    if (modulus === 30 || twin || r % 20 === 0) {
      const mid = (a0 + a1) / 2;
      const lx = ox + Math.cos(mid) * (ringOuter + 16);
      const ly = oy + Math.sin(mid) * (ringOuter + 16);
      ctx.fillStyle = twin ? "#fde7c7" : "rgba(186,198,220,0.7)";
      ctx.font = `${(modulus === 30 ? 11 : 9) / viewport.scale}px ${MONO}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(r), lx, ly);
    }
  }

  ctx.beginPath();
  ctx.arc(ox, oy, ringInner - 10, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(8, 12, 22, 0.72)";
  ctx.fill();
  ctx.fillStyle = "#e4c27a";
  ctx.font = `${16 / viewport.scale}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText(`模 ${modulus}`, ox, oy - 10 / viewport.scale);
  ctx.fillStyle = "rgba(226, 232, 240, 0.86)";
  ctx.font = `${12 / viewport.scale}px ${FONT}`;
  ctx.fillText(`${allowed.size} 条孪生通道`, ox, oy + 12 / viewport.scale);

  if (options.hoverResidue != null) {
    const r = options.hoverResidue;
    const mid = ((r + 0.5) / modulus) * Math.PI * 2 - Math.PI / 2;
    ctx.strokeStyle = "#fff4d2";
    ctx.lineWidth = 2 / viewport.scale;
    ctx.beginPath();
    ctx.arc(ox, oy, (ringOuter + ringInner) / 2, mid - Math.PI / modulus, mid + Math.PI / modulus);
    ctx.stroke();
  }

  ctx.restore();
  void scaleFix;
  ctx.fillStyle = "rgba(232, 220, 186, 0.9)";
  ctx.font = `13px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText("剩余类圆环 · 高亮扇区可容纳孪生素数起点", 16, 22);
}

export function hitResidue(report, viewport, width, height, sx, sy) {
  const cx = width / 2;
  const cy = height / 2 + 6;
  const outer = Math.min(width, height) * 0.38;
  const inner = outer * 0.62;
  const world = viewport.screenToWorld(sx, sy);
  const origin = viewport.screenToWorld(cx, cy);
  const dx = world.x - origin.x;
  const dy = world.y - origin.y;
  const rad = Math.hypot(dx, dy);
  if (rad < inner || rad > outer + 18) return null;
  let angle = Math.atan2(dy, dx) + Math.PI / 2;
  if (angle < 0) angle += Math.PI * 2;
  const residue = Math.floor((angle / (Math.PI * 2)) * report.modulus) % report.modulus;
  return residue;
}

export function drawPrimeCharts(ctx, width, height, atlas, series, viewport, options = {}) {
  drawStarfield(ctx, width, height, 67);
  if (!atlas) return { plot: null };

  const pad = { l: 56, r: 20, t: 36, b: 36 };
  const gap = 28;
  const topH = Math.max(80, (height - pad.t - pad.b - gap) * 0.56);
  const botY = pad.t + topH + gap;
  const botH = Math.max(70, height - botY - pad.b);
  const plotW = width - pad.l - pad.r;

  const maxY = Math.max(...series.map((p) => Math.max(p.pi, p.approx)), 1);
  const mapX = (x) => pad.l + ((x - 2) / Math.max(1, atlas.limit - 2)) * plotW;
  const mapY = (y) => pad.t + (1 - y / maxY) * topH;

  ctx.save();
  applyWorld(ctx, viewport);

  ctx.strokeStyle = "rgba(228, 194, 122, 0.12)";
  ctx.lineWidth = 1 / viewport.scale;
  ctx.strokeRect(pad.l, pad.t, plotW, topH);
  ctx.strokeRect(pad.l, botY, plotW, botH);

  ctx.beginPath();
  series.forEach((p, i) => {
    const x = mapX(p.x);
    const y = mapY(p.approx);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = "rgba(167, 139, 250, 0.95)";
  ctx.lineWidth = 2 / viewport.scale;
  ctx.stroke();

  ctx.beginPath();
  series.forEach((p, i) => {
    const x = mapX(p.x);
    const y = mapY(p.pi);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = "rgba(94, 234, 212, 0.98)";
  ctx.lineWidth = 2.2 / viewport.scale;
  ctx.shadowColor = "rgba(94,234,212,0.4)";
  ctx.shadowBlur = 10;
  ctx.stroke();
  ctx.shadowBlur = 0;

  const hist = options.histogram || [];
  const maxCount = Math.max(1, ...hist.map((b) => b.count));
  const slot = plotW / Math.max(hist.length, 1);
  const barW = Math.max(2, slot * 0.72);
  hist.forEach((bin, i) => {
    const x = pad.l + i * slot + (slot - barW) / 2;
    const h = (bin.count / maxCount) * (botH - 18);
    ctx.fillStyle = bin.gap === atlas.maxGap.gap ? "#fbbf77" : "rgba(251, 113, 133, 0.78)";
    ctx.fillRect(x, botY + botH - h - 12, barW, h);
    if (hist.length <= 18 || i % Math.ceil(hist.length / 12) === 0) {
      ctx.fillStyle = "rgba(226, 232, 240, 0.78)";
      ctx.font = `${10 / viewport.scale}px ${MONO}`;
      ctx.textAlign = "center";
      ctx.fillText(String(bin.gap), x + barW / 2, botY + botH - 2);
    }
  });

  if (options.hoverX) {
    const x = mapX(options.hoverX);
    ctx.strokeStyle = "rgba(255, 244, 210, 0.7)";
    ctx.lineWidth = 1 / viewport.scale;
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, pad.t + topH);
    ctx.stroke();
  }

  ctx.fillStyle = "rgba(232, 220, 186, 0.92)";
  ctx.font = `${13 / viewport.scale}px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText("π(x) 青绿  ·  x / ln(x) 紫线", pad.l, pad.t - 12);
  ctx.fillText("素数间隔直方图", pad.l, botY - 10);
  ctx.restore();

  return {
    plot: { pad, topH, botY, botH, plotW, mapX, mapY },
  };
}

export function hitPrimeChart(atlas, viewport, plot, sx, sy) {
  if (!atlas || !plot) return null;
  const world = viewport.screenToWorld(sx, sy);
  if (world.x < plot.pad.l || world.x > plot.pad.l + plot.plotW) return null;
  const t = (world.x - plot.pad.l) / plot.plotW;
  const x = Math.max(2, Math.min(atlas.limit, Math.round(2 + t * (atlas.limit - 2))));
  return x;
}

export function inspectNumber(n, extras = {}) {
  const value = typeof n === "bigint" ? n : BigInt(n);
  return {
    value,
    compact: formatCompact(value),
    factors: formatFactors(value),
    ...extras,
  };
}

export async function canvasesToPng(canvases, title) {
  const visible = canvases.filter((c) => c && c.width && c.height);
  if (!visible.length) throw new Error("没有可导出的画布");
  const width = Math.max(...visible.map((c) => c.width));
  const header = 72;
  const height = header + visible.reduce((sum, c) => sum + c.height, 0) + 16 * (visible.length - 1);
  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const ctx = out.getContext("2d");
  ctx.fillStyle = "#070b14";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#e4c27a";
  ctx.font = `28px ${FONT}`;
  ctx.fillText(title, 24, 46);
  let y = header;
  for (const canvas of visible) {
    ctx.drawImage(canvas, 0, y);
    y += canvas.height + 16;
  }
  return new Promise((resolve, reject) => {
    out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG 导出失败"))), "image/png");
  });
}
