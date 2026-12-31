import {
  clipRegionToBox,
  contourSegment,
  enabledConstraints,
  formatNumber,
  objectiveValue,
} from "./engine.js";

export const COLORS = [
  "#e0a15a",
  "#7ad7c4",
  "#f28b82",
  "#8ab4f8",
  "#d7aefb",
  "#f6c445",
  "#67d18d",
  "#ff9f6b",
];

export function worldToScreen(view, p) {
  return {
    x: view.width / 2 + (p.x - view.cx) * view.scale,
    y: view.height / 2 - (p.y - view.cy) * view.scale,
  };
}

export function screenToWorld(view, p) {
  return {
    x: view.cx + (p.x - view.width / 2) / view.scale,
    y: view.cy - (p.y - view.height / 2) / view.scale,
  };
}

export function viewBox(view, pad = 0) {
  const halfW = view.width / 2 / view.scale + pad;
  const halfH = view.height / 2 / view.scale + pad;
  return {
    minX: view.cx - halfW,
    maxX: view.cx + halfW,
    minY: view.cy - halfH,
    maxY: view.cy + halfH,
  };
}

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function noise(x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash2(x0, y0);
  const n10 = hash2(x0 + 1, y0);
  const n01 = hash2(x0, y0 + 1);
  const n11 = hash2(x0 + 1, y0 + 1);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fbm(x, y) {
  return (
    0.55 * noise(x, y) +
    0.3 * noise(x * 2.1, y * 2.1) +
    0.15 * noise(x * 4.3, y * 4.3)
  );
}

function drawProceduralBackdrop(ctx, view) {
  const g = ctx.createLinearGradient(0, 0, 0, view.height);
  g.addColorStop(0, "#0b222b");
  g.addColorStop(1, "#07141a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, view.width, view.height);

  ctx.save();
  ctx.globalAlpha = 0.18;
  const step = 18;
  for (let y = 0; y < view.height; y += step) {
    ctx.beginPath();
    for (let x = 0; x <= view.width; x += 8) {
      const w = screenToWorld(view, { x, y });
      const h = fbm(w.x * 0.35, w.y * 0.35);
      const yy = y + (h - 0.5) * 16;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.strokeStyle = "#8fd9c4";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function drawGrid(ctx, view) {
  const box = viewBox(view);
  const raw = 80 / view.scale;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = raw / pow < 2 ? pow : raw / pow < 5 ? 2 * pow : 5 * pow;

  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(180, 214, 204, 0.08)";
  ctx.fillStyle = "rgba(200, 220, 214, 0.45)";
  ctx.font = "11px sans-serif";

  const x0 = Math.floor(box.minX / step) * step;
  const y0 = Math.floor(box.minY / step) * step;
  for (let x = x0; x <= box.maxX; x += step) {
    const a = worldToScreen(view, { x, y: box.minY });
    const b = worldToScreen(view, { x, y: box.maxY });
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    if (Math.abs(x) > 1e-9) ctx.fillText(formatNumber(x, 2), a.x + 3, view.height / 2 + 12);
  }
  for (let y = y0; y <= box.maxY; y += step) {
    const a = worldToScreen(view, { x: box.minX, y });
    const b = worldToScreen(view, { x: box.maxX, y });
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    if (Math.abs(y) > 1e-9) ctx.fillText(formatNumber(y, 2), view.width / 2 + 6, a.y - 3);
  }

  ctx.strokeStyle = "rgba(224, 196, 148, 0.45)";
  ctx.lineWidth = 1.4;
  const originX = worldToScreen(view, { x: 0, y: box.minY });
  const originX2 = worldToScreen(view, { x: 0, y: box.maxY });
  const originY = worldToScreen(view, { x: box.minX, y: 0 });
  const originY2 = worldToScreen(view, { x: box.maxX, y: 0 });
  ctx.beginPath();
  ctx.moveTo(originX.x, originX.y);
  ctx.lineTo(originX2.x, originX2.y);
  ctx.moveTo(originY.x, originY.y);
  ctx.lineTo(originY2.x, originY2.y);
  ctx.stroke();
  ctx.fillStyle = "rgba(224, 196, 148, 0.8)";
  ctx.fillText("x", originY2.x - 14, originY2.y - 8);
  ctx.fillText("y", originX2.x + 8, originX2.y + 14);
  ctx.restore();
}

function clipLineToBox(constraint, box) {
  const hits = [];
  const edges = [
    [{ x: box.minX, y: box.minY }, { x: box.maxX, y: box.minY }],
    [{ x: box.maxX, y: box.minY }, { x: box.maxX, y: box.maxY }],
    [{ x: box.maxX, y: box.maxY }, { x: box.minX, y: box.maxY }],
    [{ x: box.minX, y: box.maxY }, { x: box.minX, y: box.minY }],
  ];
  for (const [p, q] of edges) {
    const sp = constraint.c - constraint.a * p.x - constraint.b * p.y;
    const sq = constraint.c - constraint.a * q.x - constraint.b * q.y;
    if (Math.abs(sp) <= 1e-9) hits.push(p);
    if (sp * sq < 0) {
      const t = sp / (sp - sq);
      hits.push({ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) });
    }
  }
  const uniq = [];
  for (const h of hits) {
    if (!uniq.some((u) => Math.hypot(u.x - h.x, u.y - h.y) < 1e-7)) uniq.push(h);
  }
  if (uniq.length < 2) return null;
  return [uniq[0], uniq[1]];
}

export function constraintHandles(constraint, view) {
  const box = viewBox(view, 0.2);
  const seg = clipLineToBox(constraint, box);
  if (!seg) return null;
  const mid = { x: (seg[0].x + seg[1].x) / 2, y: (seg[0].y + seg[1].y) / 2 };
  const dx = seg[1].x - seg[0].x;
  const dy = seg[1].y - seg[0].y;
  const len = Math.hypot(dx, dy) || 1;
  const along = { x: dx / len, y: dy / len };
  const rotate = {
    x: mid.x + along.x * Math.min(1.1, len * 0.22),
    y: mid.y + along.y * Math.min(1.1, len * 0.22),
  };
  return { segment: seg, move: mid, rotate };
}

function drawPolygon(ctx, view, poly, fill, stroke) {
  if (poly.length < 2) return;
  ctx.beginPath();
  poly.forEach((p, i) => {
    const s = worldToScreen(view, p);
    if (i === 0) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
  });
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawArrow(ctx, from, to, color) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(to.x, to.y);
  ctx.lineTo(to.x - ux * 12 - uy * 6, to.y - uy * 12 + ux * 6);
  ctx.lineTo(to.x - ux * 12 + uy * 6, to.y - uy * 12 - ux * 6);
  ctx.closePath();
  ctx.fill();
}

function interpolatePath(path, t) {
  if (!path.length) return null;
  if (path.length === 1) return path[0];
  const u = Math.min(1, Math.max(0, t)) * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(u));
  const f = u - i;
  const a = path[i];
  const b = path[i + 1];
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    objective: a.objective + (b.objective - a.objective) * f,
  };
}

export function drawScene(ctx, state) {
  const { view, problem, region, simplex, interior, animT, selectedId } = state;
  ctx.clearRect(0, 0, view.width, view.height);
  drawProceduralBackdrop(ctx, view);
  drawGrid(ctx, view);

  const box = viewBox(view, 0.4);
  const objNorm = Math.hypot(problem.objective.x, problem.objective.y);
  if (objNorm > 1e-9) {
    const values = [];
    const samples = region.vertices.length ? region.vertices : [{ x: view.cx, y: view.cy }];
    for (const p of samples) values.push(objectiveValue(problem, p));
    values.push(objectiveValue(problem, { x: view.cx, y: view.cy }));
    const minV = Math.min(...values) - objNorm;
    const maxV = Math.max(...values) + objNorm;
    const step = Math.max(objNorm * 0.7, (maxV - minV) / 8);
    ctx.save();
    ctx.strokeStyle = "rgba(224, 161, 90, 0.22)";
    ctx.lineWidth = 1;
    for (let v = Math.floor(minV / step) * step; v <= maxV; v += step) {
      const seg = contourSegment(problem, v, box);
      if (!seg) continue;
      const a = worldToScreen(view, seg[0]);
      const b = worldToScreen(view, seg[1]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  const feasiblePoly = clipRegionToBox(problem, box);
  if (feasiblePoly.length >= 3) {
    drawPolygon(ctx, view, feasiblePoly, "rgba(62, 207, 154, 0.18)", "rgba(62, 207, 154, 0.85)");
  }

  const constraints = problem.constraints;
  constraints.forEach((c, idx) => {
    if (!c.enabled) return;
    const handles = constraintHandles(c, view);
    if (!handles) return;
    const color = COLORS[idx % COLORS.length];
    const a = worldToScreen(view, handles.segment[0]);
    const b = worldToScreen(view, handles.segment[1]);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = c.id === selectedId ? 3.2 : 1.8;
    ctx.setLineDash(c.id === selectedId ? [] : [7, 5]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);

    const m = worldToScreen(view, handles.move);
    const r = worldToScreen(view, handles.rotate);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(m.x, m.y, c.id === selectedId ? 8 : 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
    ctx.fillStyle = "rgba(232, 240, 234, 0.9)";
    ctx.font = "12px sans-serif";
    ctx.fillText(c.label || `约束 ${idx + 1}`, m.x + 10, m.y - 10);
    ctx.restore();
  });

  if (simplex.path.length) {
    ctx.save();
    ctx.strokeStyle = "#ff7a59";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    simplex.path.forEach((p, i) => {
      const s = worldToScreen(view, p);
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.stroke();
    simplex.path.forEach((p) => {
      const s = worldToScreen(view, p);
      ctx.fillStyle = "#ff7a59";
      ctx.beginPath();
      ctx.arc(s.x, s.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  if (interior.path.length) {
    ctx.save();
    ctx.strokeStyle = "#5ec8ff";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    interior.path.forEach((p, i) => {
      const s = worldToScreen(view, p);
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.stroke();
    interior.path.forEach((p, i) => {
      if (i % 2) return;
      const s = worldToScreen(view, p);
      ctx.fillStyle = "#5ec8ff";
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  region.vertices.forEach((v) => {
    const s = worldToScreen(view, v);
    ctx.fillStyle = "#e8f0ea";
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(232,240,234,0.8)";
    ctx.font = "11px sans-serif";
    ctx.fillText(`(${formatNumber(v.x, 2)}, ${formatNumber(v.y, 2)})`, s.x + 6, s.y + 14);
  });

  if (simplex.optimalVertices?.length > 1) {
    ctx.save();
    ctx.strokeStyle = "rgba(255, 214, 102, 0.95)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    simplex.optimalVertices.forEach((p, i) => {
      const s = worldToScreen(view, p);
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.stroke();
    ctx.restore();
  }

  const origin = worldToScreen(view, { x: 0, y: 0 });
  const scaleArrow = 1.6;
  const tipWorld = {
    x: problem.objective.x * scaleArrow,
    y: problem.objective.y * scaleArrow,
  };
  const tip = worldToScreen(view, tipWorld);
  drawArrow(ctx, origin, tip, "#f0c98a");
  ctx.fillStyle = "#f0c98a";
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, 7, 0, Math.PI * 2);
  ctx.fill();

  const sNow = interpolatePath(simplex.path, animT);
  const iNow = interpolatePath(interior.path, animT);
  if (sNow) {
    const s = worldToScreen(view, sNow);
    ctx.strokeStyle = "#ffd0c4";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 9, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (iNow) {
    const s = worldToScreen(view, iNow);
    ctx.fillStyle = "#d7f3ff";
    ctx.beginPath();
    ctx.arc(s.x, s.y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    const contour = contourSegment(problem, objectiveValue(problem, iNow), box);
    if (contour) {
      const a = worldToScreen(view, contour[0]);
      const b = worldToScreen(view, contour[1]);
      ctx.strokeStyle = "rgba(240, 201, 138, 0.9)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
}

export function hitTest(state, screen) {
  const { view, problem } = state;
  const world = screenToWorld(view, screen);
  const origin = worldToScreen(view, { x: 0, y: 0 });
  const tip = worldToScreen(view, {
    x: problem.objective.x * 1.6,
    y: problem.objective.y * 1.6,
  });
  if (Math.hypot(screen.x - tip.x, screen.y - tip.y) <= 14) {
    return { type: "objective" };
  }

  for (let i = problem.constraints.length - 1; i >= 0; i -= 1) {
    const c = problem.constraints[i];
    if (!c.enabled) continue;
    const handles = constraintHandles(c, view);
    if (!handles) continue;
    const m = worldToScreen(view, handles.move);
    const r = worldToScreen(view, handles.rotate);
    if (Math.hypot(screen.x - r.x, screen.y - r.y) <= 13) {
      return { type: "rotate", id: c.id };
    }
    if (Math.hypot(screen.x - m.x, screen.y - m.y) <= 13) {
      return { type: "move", id: c.id };
    }
    const a = worldToScreen(view, handles.segment[0]);
    const b = worldToScreen(view, handles.segment[1]);
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const len2 = vx * vx + vy * vy || 1;
    let t = ((screen.x - a.x) * vx + (screen.y - a.y) * vy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = a.x + t * vx;
    const py = a.y + t * vy;
    if (Math.hypot(screen.x - px, screen.y - py) <= 8) {
      return { type: "move", id: c.id };
    }
  }

  if (Math.hypot(screen.x - origin.x, screen.y - origin.y) <= 10) {
    return { type: "objective" };
  }
  return { type: "pan", world };
}
