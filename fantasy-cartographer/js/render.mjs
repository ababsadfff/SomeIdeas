import { chaikin, extractContours, offsetPolyline } from './contour.mjs';
import { idx, isSea } from './generate.mjs';
import { createRng } from './rng.mjs';
import { getStyle } from './styles.mjs';

const parchmentCache = new Map();

function mixRgb(a, b, t) {
  return {
    r: Math.round(a.r + (b.r - a.r) * t),
    g: Math.round(a.g + (b.g - a.g) * t),
    b: Math.round(a.b + (b.b - a.b) * t),
  };
}

function sampleField(field, width, height, x, y) {
  const x0 = Math.max(0, Math.min(width - 1, Math.floor(x)));
  const y0 = Math.max(0, Math.min(height - 1, Math.floor(y)));
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const tx = x - x0;
  const ty = y - y0;
  const v00 = field[y0 * width + x0];
  const v10 = field[y0 * width + x1];
  const v01 = field[y1 * width + x0];
  const v11 = field[y1 * width + x1];
  return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function mix(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const r = Math.round(A.r + (B.r - A.r) * t);
  const g = Math.round(A.g + (B.g - A.g) * t);
  const bl = Math.round(A.b + (B.b - A.b) * t);
  return `rgb(${r},${g},${bl})`;
}

function drawPolyline(ctx, points, close = false) {
  if (!points.length) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  if (close) ctx.closePath();
}

function jitterLine(points, rng, amp) {
  return points.map((p, i) => {
    if (i === 0 || i === points.length - 1) return p;
    return {
      x: p.x + (rng() - 0.5) * amp,
      y: p.y + (rng() - 0.5) * amp,
    };
  });
}

function paintParchment(ctx, w, h, style, rng, cacheKey) {
  if (parchmentCache.has(cacheKey)) {
    ctx.drawImage(parchmentCache.get(cacheKey), 0, 0);
    return;
  }

  const off = typeof OffscreenCanvas !== 'undefined'
    ? new OffscreenCanvas(w, h)
    : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const pctx = off.getContext('2d');
  const g = pctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, style.paper);
  g.addColorStop(0.5, mix(style.paper, style.paperDark, 0.18));
  g.addColorStop(1, style.paperDark);
  pctx.fillStyle = g;
  pctx.fillRect(0, 0, w, h);

  const image = pctx.getImageData(0, 0, w, h);
  const data = image.data;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const n = (rng() - 0.5) * 16;
      const fiber = Math.sin(x * 0.07 + y * 0.013) * 4 + Math.sin(y * 0.11) * 3;
      data[i] = Math.max(0, Math.min(255, data[i] + n + fiber));
      data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n * 0.9 + fiber * 0.8));
      data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n * 0.7 + fiber * 0.5));
    }
  }
  pctx.putImageData(image, 0, 0);

  for (let s = 0; s < 9; s++) {
    const sx = rng() * w;
    const sy = rng() * h;
    const rx = 40 + rng() * 120;
    const ry = 24 + rng() * 80;
    const stain = pctx.createRadialGradient(sx, sy, 4, sx, sy, Math.max(rx, ry));
    stain.addColorStop(0, style.stain);
    stain.addColorStop(1, 'rgba(0,0,0,0)');
    pctx.fillStyle = stain;
    pctx.beginPath();
    pctx.ellipse(sx, sy, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    pctx.fill();
  }

  if (parchmentCache.size > 8) parchmentCache.clear();
  parchmentCache.set(cacheKey, off);
  ctx.drawImage(off, 0, 0);
}

function paintVignette(ctx, w, h, style) {
  const vg = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, style.vignette);
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
}

function cellToCanvas(x, y, map, layout) {
  return {
    x: layout.ox + (x / map.width) * layout.mw,
    y: layout.oy + (y / map.height) * layout.mh,
  };
}

function paintTerrainWash(ctx, map, layout, style) {
  const { width, height, elevation, seaLevel, forest, mountain } = map;
  const canvas = ctx.canvas;
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  const sea = hexToRgb(style.sea);
  const seaDeep = hexToRgb(style.seaDeep);
  const land = hexToRgb(style.land);
  const landHigh = hexToRgb(style.landHigh);
  const forestRgb = hexToRgb(style.forest);
  const mountainRgb = hexToRgb(style.mountain);
  const x0 = Math.max(0, Math.floor(layout.ox));
  const y0 = Math.max(0, Math.floor(layout.oy));
  const x1 = Math.min(canvas.width - 1, Math.ceil(layout.ox + layout.mw));
  const y1 = Math.min(canvas.height - 1, Math.ceil(layout.oy + layout.mh));

  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const fx = ((px - layout.ox) / layout.mw) * width;
      const fy = ((py - layout.oy) / layout.mh) * height;
      if (fx < 0 || fy < 0 || fx > width || fy > height) continue;
      const e = sampleField(elevation, width, height, fx, fy);
      let rgb;
      if (e < seaLevel) {
        const depth = Math.min(1, (seaLevel - e) / seaLevel);
        rgb = mixRgb(sea, seaDeep, depth * 0.9);
      } else {
        const t = Math.min(1, (e - seaLevel) / (1 - seaLevel));
        rgb = mixRgb(land, landHigh, t);
        const shade = sampleField(elevation, width, height, fx + 0.7, fy + 0.7) - e;
        const light = Math.max(-0.12, Math.min(0.12, -shade * 1.8));
        rgb = {
          r: Math.max(0, Math.min(255, rgb.r + light * 90)),
          g: Math.max(0, Math.min(255, rgb.g + light * 80)),
          b: Math.max(0, Math.min(255, rgb.b + light * 60)),
        };
        const forestAmt = forest ? sampleField(forest, width, height, fx, fy) : 0;
        const mountainAmt = mountain ? sampleField(mountain, width, height, fx, fy) : 0;
        if (forestAmt > 0.05) rgb = mixRgb(rgb, forestRgb, 0.12 * forestAmt);
        if (mountainAmt > 0.05) rgb = mixRgb(rgb, mountainRgb, 0.08 * mountainAmt);
      }
      const di = (py * canvas.width + px) * 4;
      data[di] = rgb.r;
      data[di + 1] = rgb.g;
      data[di + 2] = rgb.b;
      data[di + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

function mapContours(map, layout, level) {
  const raw = extractContours(map.elevation, map.width, map.height, level);
  return raw.map((line) => {
    const smoothed = chaikin(line, 2);
    return smoothed.map((p) => cellToCanvas(p.x, p.y, map, layout));
  });
}

function paintCoasts(ctx, map, layout, style, rng) {
  const coasts = mapContours(map, layout, map.seaLevel);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (const line of coasts) {
    const ripple1 = offsetPolyline(line, 3.2);
    const ripple2 = offsetPolyline(line, 6.4);
    ctx.strokeStyle = style.wave;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    drawPolyline(ctx, ripple1);
    ctx.stroke();
    ctx.setLineDash([2, 6]);
    drawPolyline(ctx, ripple2);
    ctx.stroke();
    ctx.setLineDash([]);

    const inked = jitterLine(line, rng, 0.7);
    ctx.strokeStyle = style.coast;
    ctx.lineWidth = 2.4;
    drawPolyline(ctx, inked);
    ctx.stroke();
    ctx.strokeStyle = style.inkSoft;
    ctx.lineWidth = 1;
    drawPolyline(ctx, offsetPolyline(inked, -1.6));
    ctx.stroke();
  }
  return coasts;
}

function paintRivers(ctx, map, layout, style) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const river of map.rivers || []) {
    const pts = river.points.map((p) => cellToCanvas(p.x, p.y, map, layout));
    if (pts.length < 2) continue;
    const smooth = chaikin(pts, 3).map((p, i, arr) => {
      if (i === 0 || i === arr.length - 1) return p;
      const prev = arr[i - 1];
      const next = arr[i + 1];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const wobble = Math.sin(i * 0.85) * 1.6;
      return { x: p.x + (-dy / len) * wobble, y: p.y + (dx / len) * wobble };
    });
    ctx.strokeStyle = style.river;
    ctx.lineWidth = 1.8;
    drawPolyline(ctx, smooth);
    ctx.stroke();
  }
}

function drawTree(ctx, x, y, s, style, pine) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = style.ink;
  ctx.fillStyle = style.forest;
  ctx.lineWidth = Math.max(0.7, s * 0.08);
  if (pine) {
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.15);
    ctx.lineTo(s * 0.55, -s * 0.15);
    ctx.lineTo(s * 0.28, -s * 0.15);
    ctx.lineTo(s * 0.62, s * 0.45);
    ctx.lineTo(-s * 0.62, s * 0.45);
    ctx.lineTo(-s * 0.28, -s * 0.15);
    ctx.lineTo(-s * 0.55, -s * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.25, s * 0.62, s * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, s * 0.15);
    ctx.lineTo(0, s * 0.7);
    ctx.stroke();
  }
  ctx.restore();
}

function paintForests(ctx, map, layout, style, rng) {
  const { width, height, forest, elevation, seaLevel } = map;
  const placed = [];
  for (let y = 2; y < height - 2; y += 2) {
    for (let x = 2; x < width - 2; x += 2) {
      const i = idx(x, y, width);
      if (!forest?.[i] || elevation[i] < seaLevel) continue;
      if (rng() < 0.16) continue;
      const jx = x + (rng() - 0.5) * 1.1;
      const jy = y + (rng() - 0.5) * 1.1;
      if (isSea(map, Math.floor(jx), Math.floor(jy))) continue;
      if (placed.some((p) => Math.hypot(p.x - jx, p.y - jy) < 1.7)) continue;
      placed.push({ x: jx, y: jy });
      const p = cellToCanvas(jx, jy, map, layout);
      const s = 4.2 + rng() * 2.2;
      drawTree(ctx, p.x, p.y, s, style, rng() > 0.42);
      if (rng() > 0.55) {
        const q = cellToCanvas(jx + 0.7, jy + 0.45, map, layout);
        drawTree(ctx, q.x, q.y, s * 0.78, style, rng() > 0.5);
      }
    }
  }
}

function drawMountain(ctx, x, y, s, style, snow) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = style.ink;
  ctx.fillStyle = style.landHigh;
  ctx.lineWidth = 1.1;

  ctx.beginPath();
  ctx.moveTo(-s * 1.15, s * 0.55);
  ctx.lineTo(-s * 0.15, -s * 0.95);
  ctx.lineTo(s * 0.55, s * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-s * 0.2, s * 0.55);
  ctx.lineTo(s * 0.45, -s * 0.7);
  ctx.lineTo(s * 1.2, s * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = style.inkSoft;
  ctx.lineWidth = 0.7;
  for (let i = 0; i < 4; i++) {
    const t = 0.15 + i * 0.16;
    ctx.beginPath();
    ctx.moveTo(s * 0.1 + t * s * 0.2, -s * 0.2 + t * s * 0.7);
    ctx.lineTo(s * 0.55 + t * s * 0.15, s * 0.15 + t * s * 0.4);
    ctx.stroke();
  }

  if (snow) {
    ctx.fillStyle = style.id === 'moonlit' ? '#eef4ff' : '#f4efe2';
    ctx.beginPath();
    ctx.moveTo(-s * 0.15, -s * 0.95);
    ctx.lineTo(-s * 0.38, -s * 0.48);
    ctx.lineTo(0.02 * s, -s * 0.55);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function paintMountains(ctx, map, layout, style, rng) {
  const { width, height, mountain, elevation } = map;
  const peaks = [];
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const i = idx(x, y, width);
      if (!mountain?.[i]) continue;
      let peak = true;
      for (let oy = -1; oy <= 1 && peak; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (!ox && !oy) continue;
          if (elevation[idx(x + ox, y + oy, width)] > elevation[i] + 0.004) peak = false;
        }
      }
      if (peak || rng() > 0.82) peaks.push({ x, y, e: elevation[i] });
    }
  }
  peaks.sort((a, b) => b.e - a.e);
  const placed = [];
  for (const peak of peaks) {
    if (placed.some((p) => Math.hypot(p.x - peak.x, p.y - peak.y) < 3.4)) continue;
    placed.push(peak);
    const p = cellToCanvas(peak.x + 0.5, peak.y + 0.5, map, layout);
    const s = 7 + (peak.e - 0.64) * 14 + rng() * 1.6;
    drawMountain(ctx, p.x, p.y, Math.max(6.5, s), style, peak.e > 0.82);
  }
}

function paintSeaWaves(ctx, map, layout, style, rng) {
  ctx.strokeStyle = style.wave;
  ctx.lineWidth = 1.1;
  ctx.lineCap = 'round';
  const count = 28;
  for (let i = 0; i < count; i++) {
    const x = 1 + rng() * (map.width - 2);
    const y = 1 + rng() * (map.height - 2);
    if (!isSea(map, Math.floor(x), Math.floor(y))) continue;
    const p = cellToCanvas(x, y, map, layout);
    const w = 8 + rng() * 10;
    ctx.beginPath();
    ctx.moveTo(p.x - w, p.y);
    ctx.quadraticCurveTo(p.x - w * 0.4, p.y - 3, p.x, p.y);
    ctx.quadraticCurveTo(p.x + w * 0.4, p.y + 3, p.x + w, p.y);
    ctx.stroke();
  }
}

function drawCastle(ctx, s, style) {
  ctx.fillStyle = style.banner;
  ctx.strokeStyle = style.ink;
  ctx.lineWidth = 1.2;
  ctx.fillRect(-s * 0.7, -s * 0.15, s * 1.4, s * 0.85);
  ctx.strokeRect(-s * 0.7, -s * 0.15, s * 1.4, s * 0.85);
  ctx.fillRect(-s * 0.95, -s * 0.7, s * 0.4, s * 1.4);
  ctx.strokeRect(-s * 0.95, -s * 0.7, s * 0.4, s * 1.4);
  ctx.fillRect(s * 0.55, -s * 0.7, s * 0.4, s * 1.4);
  ctx.strokeRect(s * 0.55, -s * 0.7, s * 0.4, s * 1.4);
  ctx.beginPath();
  ctx.moveTo(-s * 0.95, -s * 0.7);
  ctx.lineTo(-s * 0.75, -s * 1.05);
  ctx.lineTo(-s * 0.55, -s * 0.7);
  ctx.moveTo(s * 0.55, -s * 0.7);
  ctx.lineTo(s * 0.75, -s * 1.05);
  ctx.lineTo(s * 0.95, -s * 0.7);
  ctx.stroke();
  ctx.fillStyle = style.accent;
  ctx.fillRect(-s * 0.12, s * 0.2, s * 0.24, s * 0.5);
}

function drawRuins(ctx, s, style) {
  ctx.strokeStyle = style.ink;
  ctx.fillStyle = style.landHigh;
  ctx.lineWidth = 1.2;
  ctx.fillRect(-s * 0.7, -s * 0.1, s * 0.28, s * 0.9);
  ctx.strokeRect(-s * 0.7, -s * 0.1, s * 0.28, s * 0.9);
  ctx.fillRect(-s * 0.15, -s * 0.55, s * 0.28, s * 1.35);
  ctx.strokeRect(-s * 0.15, -s * 0.55, s * 0.28, s * 1.35);
  ctx.beginPath();
  ctx.moveTo(s * 0.3, s * 0.8);
  ctx.lineTo(s * 0.42, -s * 0.2);
  ctx.lineTo(s * 0.7, s * 0.8);
  ctx.stroke();
}

function drawHarbor(ctx, s, style) {
  ctx.strokeStyle = style.ink;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0, -s * 0.15, s * 0.22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, s * 0.05);
  ctx.lineTo(0, s * 0.7);
  ctx.moveTo(-s * 0.45, s * 0.28);
  ctx.quadraticCurveTo(0, s * 0.95, s * 0.45, s * 0.28);
  ctx.stroke();
}

function drawTower(ctx, s, style) {
  ctx.fillStyle = style.banner;
  ctx.strokeStyle = style.ink;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-s * 0.32, s * 0.75);
  ctx.lineTo(-s * 0.22, -s * 0.45);
  ctx.lineTo(s * 0.22, -s * 0.45);
  ctx.lineTo(s * 0.32, s * 0.75);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-s * 0.34, -s * 0.45);
  ctx.lineTo(0, -s * 1.05);
  ctx.lineTo(s * 0.34, -s * 0.45);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = style.accent;
  ctx.beginPath();
  ctx.arc(0, -s * 0.18, s * 0.12, 0, Math.PI * 2);
  ctx.fill();
}

function drawVillage(ctx, s, style) {
  ctx.fillStyle = style.banner;
  ctx.strokeStyle = style.ink;
  ctx.lineWidth = 1.1;
  const house = (x, y, sc) => {
    ctx.fillRect(x - s * 0.28 * sc, y, s * 0.56 * sc, s * 0.4 * sc);
    ctx.strokeRect(x - s * 0.28 * sc, y, s * 0.56 * sc, s * 0.4 * sc);
    ctx.beginPath();
    ctx.moveTo(x - s * 0.34 * sc, y);
    ctx.lineTo(x, y - s * 0.32 * sc);
    ctx.lineTo(x + s * 0.34 * sc, y);
    ctx.closePath();
    ctx.stroke();
  };
  house(-s * 0.35, s * 0.05, 1);
  house(s * 0.32, s * 0.12, 0.85);
}

function drawLighthouse(ctx, s, style) {
  ctx.fillStyle = style.banner;
  ctx.strokeStyle = style.ink;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-s * 0.22, s * 0.75);
  ctx.lineTo(-s * 0.14, -s * 0.45);
  ctx.lineTo(s * 0.14, -s * 0.45);
  ctx.lineTo(s * 0.22, s * 0.75);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = style.accent;
  ctx.fillRect(-s * 0.2, -s * 0.7, s * 0.4, s * 0.25);
  ctx.strokeRect(-s * 0.2, -s * 0.7, s * 0.4, s * 0.25);
  ctx.strokeStyle = style.accent;
  ctx.beginPath();
  ctx.moveTo(s * 0.2, -s * 0.58);
  ctx.lineTo(s * 0.7, -s * 0.78);
  ctx.moveTo(s * 0.2, -s * 0.58);
  ctx.lineTo(s * 0.72, -s * 0.42);
  ctx.stroke();
}

const STAMP_DRAW = {
  castle: drawCastle,
  ruins: drawRuins,
  harbor: drawHarbor,
  tower: drawTower,
  village: drawVillage,
  lighthouse: drawLighthouse,
};

function paintLandmarks(ctx, map, layout, style) {
  ctx.font = `600 ${Math.max(11, layout.mw * 0.016)}px "Songti SC", "Noto Serif SC", "STSong", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const lm of map.landmarks || []) {
    const p = cellToCanvas(lm.x, lm.y, map, layout);
    ctx.save();
    ctx.translate(p.x, p.y);
    const draw = STAMP_DRAW[lm.type] || drawVillage;
    draw(ctx, 9.5, style);
    ctx.restore();
    if (lm.label) {
      ctx.fillStyle = style.lettering;
      ctx.strokeStyle = style.paper;
      ctx.lineWidth = 3;
      ctx.strokeText(lm.label, p.x, p.y + 12);
      ctx.fillText(lm.label, p.x, p.y + 12);
    }
  }
}

function paintCompass(ctx, layout, style) {
  const cx = layout.ox + layout.mw * 0.9;
  const cy = layout.oy + layout.mh * 0.16;
  const r = Math.min(layout.mw, layout.mh) * 0.07;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = style.ink;
  ctx.fillStyle = style.banner;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
  ctx.stroke();

  const spike = (angle, long) => {
    ctx.save();
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, -r * long);
    ctx.lineTo(r * 0.16, 0);
    ctx.lineTo(0, r * long * 0.28);
    ctx.lineTo(-r * 0.16, 0);
    ctx.closePath();
    ctx.fillStyle = long > 1 ? style.accent : style.ink;
    ctx.fill();
    ctx.restore();
  };
  spike(0, 1.05);
  spike(Math.PI, 0.78);
  spike(Math.PI / 2, 0.78);
  spike(-Math.PI / 2, 0.78);
  spike(Math.PI / 4, 0.5);
  spike(-Math.PI / 4, 0.5);
  spike((3 * Math.PI) / 4, 0.5);
  spike((-3 * Math.PI) / 4, 0.5);

  ctx.fillStyle = style.ink;
  ctx.font = `700 ${Math.max(10, r * 0.38)}px "Songti SC", "Noto Serif SC", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('北', 0, -r * 1.38);
  ctx.restore();
}

function paintScaleBar(ctx, layout, style) {
  const x = layout.ox + layout.mw * 0.08;
  const y = layout.oy + layout.mh * 0.92;
  const w = layout.mw * 0.16;
  ctx.strokeStyle = style.ink;
  ctx.fillStyle = style.ink;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.moveTo(x, y - 5);
  ctx.lineTo(x, y + 5);
  ctx.moveTo(x + w / 2, y - 4);
  ctx.lineTo(x + w / 2, y + 4);
  ctx.moveTo(x + w, y - 5);
  ctx.lineTo(x + w, y + 5);
  ctx.stroke();
  ctx.font = `600 ${Math.max(10, layout.mw * 0.014)}px "Songti SC", "Noto Serif SC", serif`;
  ctx.textAlign = 'center';
  ctx.fillText('二十里', x + w / 2, y + 16);
}

function paintTitle(ctx, map, layout, style) {
  const title = map.title || { text: '未名舆图', x: 0.5, y: 0.08 };
  const cx = layout.ox + title.x * layout.mw;
  const cy = layout.oy + title.y * layout.mh;
  const text = title.text || '未名舆图';
  ctx.font = `700 ${Math.max(18, layout.mw * 0.032)}px "Songti SC", "Noto Serif SC", "STSong", serif`;
  const tw = Math.max(140, ctx.measureText(text).width + 48);
  const th = 36;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = style.banner;
  ctx.strokeStyle = style.bannerEdge;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-tw / 2, -th / 2);
  ctx.lineTo(tw / 2, -th / 2);
  ctx.lineTo(tw / 2 + 10, 0);
  ctx.lineTo(tw / 2, th / 2);
  ctx.lineTo(-tw / 2, th / 2);
  ctx.lineTo(-tw / 2 - 10, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = style.lettering;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);
  ctx.restore();
  return { cx, cy, tw, th };
}

function paintBorder(ctx, w, h, style) {
  ctx.strokeStyle = style.ink;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.lineWidth = 1.4;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.lineWidth = 1;
  ctx.strokeRect(24, 24, w - 48, h - 48);
}

export function computeLayout(canvasW, canvasH, map) {
  const padX = canvasW * 0.06;
  const padY = canvasH * 0.07;
  const availW = canvasW - padX * 2;
  const availH = canvasH - padY * 2;
  const scale = Math.min(availW / map.width, availH / map.height);
  const mw = map.width * scale;
  const mh = map.height * scale;
  return {
    ox: (canvasW - mw) / 2,
    oy: (canvasH - mh) / 2,
    mw,
    mh,
    scale,
  };
}

export function canvasToCell(px, py, map, layout) {
  return {
    x: ((px - layout.ox) / layout.mw) * map.width,
    y: ((py - layout.oy) / layout.mh) * map.height,
  };
}

export function hitTitle(px, py, map, layout) {
  const title = map.title || { x: 0.5, y: 0.08, text: '' };
  const cx = layout.ox + title.x * layout.mw;
  const cy = layout.oy + title.y * layout.mh;
  return Math.abs(px - cx) < 110 && Math.abs(py - cy) < 24;
}

export function renderMap(ctx, map, options = {}) {
  const canvas = ctx.canvas;
  const w = canvas.width;
  const h = canvas.height;
  const style = { ...getStyle(map.style), id: map.style };
  const rng = createRng(`${map.seed}:ink:${map.style}`);
  const layout = computeLayout(w, h, map);

  ctx.clearRect(0, 0, w, h);
  paintParchment(ctx, w, h, style, rng, `${w}x${h}:${map.seed}:${map.style}`);
  paintTerrainWash(ctx, map, layout, style);
  paintSeaWaves(ctx, map, layout, style, createRng(`${map.seed}:waves`));
  paintCoasts(ctx, map, layout, style, createRng(`${map.seed}:coast`));
  paintForests(ctx, map, layout, style, createRng(`${map.seed}:forest`));
  paintMountains(ctx, map, layout, style, createRng(`${map.seed}:mount`));
  paintRivers(ctx, map, layout, style);
  paintLandmarks(ctx, map, layout, style);
  paintCompass(ctx, layout, style);
  paintScaleBar(ctx, layout, style);
  const titleBox = paintTitle(ctx, map, layout, style);
  paintVignette(ctx, w, h, style);
  paintBorder(ctx, w, h, style);

  if (options.brushPreview) {
    const { x, y, radius } = options.brushPreview;
    const p = cellToCanvas(x, y, map, layout);
    ctx.strokeStyle = style.accent;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius * layout.scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  return { layout, titleBox };
}

export function renderToCanvas(map, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  renderMap(ctx, map);
  return canvas;
}
