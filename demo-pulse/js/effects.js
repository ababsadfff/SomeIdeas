/** 五种原创 Canvas Demoscene 效果，由低/中/高频能量驱动。 */

import { interpolatePalette, paletteCss, mixTowardWhite } from "./palettes.js";

function rgba(paletteId, t, a) {
  return paletteCss(paletteId, t, a);
}

function fillBackground(ctx, w, h, paletteId, glow) {
  const g = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  g.addColorStop(0, rgba(paletteId, 0.18, 1));
  g.addColorStop(1, rgba(paletteId, 0.02, 1));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  if (glow > 0.05) {
    ctx.fillStyle = rgba(paletteId, 0.55, 0.04 + glow * 0.05);
    ctx.fillRect(0, 0, w, h);
  }
}

export function createEffectState() {
  return {
    stars: [],
    plasma: null,
    tunnelPhase: 0,
    horizonOffset: 0,
    kaleidoAngle: 0,
  };
}

function ensureStars(state, count, w, h) {
  while (state.stars.length < count) {
    state.stars.push({
      x: (Math.random() - 0.5) * w,
      y: (Math.random() - 0.5) * h,
      z: Math.random() * w,
    });
  }
  if (state.stars.length > count) state.stars.length = count;
}

export function drawStarfield(ctx, w, h, frame, state) {
  const { palette, speed, density, glow, bass, mid, high, dt } = frame;
  fillBackground(ctx, w, h, palette, glow);
  const count = Math.floor(180 + density * 520);
  ensureStars(state, count, w, h);
  const cx = w / 2;
  const cy = h / 2;
  const warp = (0.8 + speed * 1.6 + bass * 4.2) * (dt * 60);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = "lighter";
  for (const star of state.stars) {
    star.z -= warp * (8 + star.z * 0.015);
    if (star.z <= 1) {
      star.x = (Math.random() - 0.5) * w;
      star.y = (Math.random() - 0.5) * h;
      star.z = w;
    }
    const k = 128 / star.z;
    const x = star.x * k;
    const y = star.y * k;
    const px = star.x * (128 / (star.z + warp * 10));
    const py = star.y * (128 / (star.z + warp * 10));
    const size = Math.max(0.6, (1 - star.z / w) * (2.2 + high * 2.4));
    ctx.strokeStyle = rgba(palette, 0.45 + high * 0.4, 0.35 + bass * 0.5);
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.fillStyle = rgba(palette, 0.75 + mid * 0.2, 0.7);
    ctx.beginPath();
    ctx.arc(x, y, size * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawPlasma(ctx, w, h, frame, state) {
  const { palette, speed, glow, bass, mid, high, time } = frame;
  const scale = Math.max(2, Math.floor(Math.min(w, h) / 180));
  const pw = Math.max(80, Math.floor(w / scale));
  const ph = Math.max(45, Math.floor(h / scale));
  if (!state.plasma || state.plasma.width !== pw || state.plasma.height !== ph) {
    state.plasma = ctx.createImageData(pw, ph);
  }
  const data = state.plasma.data;
  const t = time * (0.6 + speed);
  const f1 = 0.045 + mid * 0.03;
  const f2 = 0.038 + high * 0.04;
  const f3 = 0.03 + bass * 0.05;
  for (let y = 0; y < ph; y += 1) {
    for (let x = 0; x < pw; x += 1) {
      const dx = x - pw / 2;
      const dy = y - ph / 2;
      const v =
        Math.sin(x * f1 + t) +
        Math.sin(y * f2 - t * 1.2) +
        Math.sin((x + y) * f3 + t * 0.7) +
        Math.sin(Math.sqrt(dx * dx + dy * dy) * (0.08 + bass * 0.05) - t * 1.8);
      const n = (v + 4) / 8;
      const rgb = interpolatePalette(palette, n);
      const lit = mixTowardWhite(rgb, glow * 0.18 + bass * 0.12);
      const i = (y * pw + x) * 4;
      data[i] = lit.r;
      data[i + 1] = lit.g;
      data[i + 2] = lit.b;
      data[i + 3] = 255;
    }
  }
  const off = drawPlasma._canvas || (drawPlasma._canvas = document.createElement("canvas"));
  off.width = pw;
  off.height = ph;
  off.getContext("2d").putImageData(state.plasma, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, 0, 0, w, h);
}

export function drawTunnel(ctx, w, h, frame, state) {
  const { palette, speed, density, symmetry, glow, bass, mid, high, time, dt } = frame;
  fillBackground(ctx, w, h, palette, glow * 0.6);
  state.tunnelPhase += dt * (0.8 + speed * 1.8 + bass * 2.4);
  const rings = Math.floor(16 + density * 28);
  const sides = Math.max(3, Math.round(symmetry));
  const cx = w / 2;
  const cy = h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(time * 0.15 * speed + mid * 0.2);
  ctx.globalCompositeOperation = "lighter";
  for (let i = rings; i >= 1; i -= 1) {
    const z = ((i / rings + state.tunnelPhase * 0.08) % 1);
    const radius = (0.08 + z * 0.92) * Math.min(w, h) * (0.48 + bass * 0.12);
    const rot = z * 1.8 + time * 0.4 + high;
    ctx.beginPath();
    for (let s = 0; s <= sides; s += 1) {
      const a = rot + (s / sides) * Math.PI * 2;
      const wobble = 1 + Math.sin(a * 3 + time * 2) * 0.04 * mid;
      const x = Math.cos(a) * radius * wobble;
      const y = Math.sin(a) * radius * wobble;
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = rgba(palette, 0.25 + z * 0.7, 0.18 + (1 - z) * 0.7);
    ctx.lineWidth = 1.2 + (1 - z) * (2.5 + glow * 6 + bass * 4);
    if (glow > 0.05) {
      ctx.save();
      ctx.globalAlpha = 0.28 + glow * 0.25;
      ctx.lineWidth += 4 + glow * 8;
      ctx.stroke();
      ctx.restore();
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function drawHorizon(ctx, w, h, frame, state) {
  const { palette, speed, density, glow, bass, mid, high, time, dt } = frame;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, rgba(palette, 0.05, 1));
  sky.addColorStop(0.55, rgba(palette, 0.22, 1));
  sky.addColorStop(1, rgba(palette, 0.08, 1));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = rgba(palette, 0.9, 0.55);
  for (let i = 0; i < 48; i += 1) {
    const sx = ((i * 97) % 1000) / 1000 * w;
    const sy = ((i * 53) % 420) / 1000 * h;
    const tw = 0.4 + high * 1.4 * ((i % 5) / 5);
    ctx.fillRect(sx, sy, tw, tw);
  }

  const horizon = h * 0.58;
  const sunR = Math.min(w, h) * (0.13 + bass * 0.045);
  const sunY = horizon - sunR * 0.08;
  const sunGrad = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
  sunGrad.addColorStop(0, rgba(palette, 0.98, 1));
  sunGrad.addColorStop(1, rgba(palette, 0.52, 1));
  ctx.fillStyle = rgba(palette, 0.7, 0.18 + glow * 0.2);
  ctx.beginPath();
  ctx.arc(w * 0.5, sunY, sunR * (1.18 + glow * 0.12), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(w * 0.5, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, horizon);
  ctx.clip();
  ctx.fillStyle = rgba(palette, 0.08, 0.55);
  for (let i = 0; i < 9; i += 1) {
    const y = sunY - sunR + i * (sunR * 0.22);
    ctx.fillRect(w * 0.5 - sunR, y, sunR * 2, 3 + glow * 2);
  }
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(0, horizon);
  const peaks = Math.floor(18 + density * 36);
  for (let i = 0; i <= peaks; i += 1) {
    const x = (i / peaks) * w;
    const n = Math.sin(i * 0.55 + time * 0.4) * 0.5 + Math.sin(i * 1.3 - time) * 0.3;
    const band = i / peaks < 0.33 ? bass : i / peaks < 0.66 ? mid : high;
    const centerDip = 1 - Math.exp(-((i / peaks - 0.5) ** 2) / 0.018);
    const y = horizon - (10 + Math.abs(n) * 46 + band * 70) * (0.35 + centerDip * 0.9);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, horizon);
  ctx.closePath();
  ctx.fillStyle = rgba(palette, 0.12, 0.95);
  ctx.fill();
  ctx.strokeStyle = rgba(palette, 0.75, 0.7);
  ctx.lineWidth = 1.5;
  ctx.stroke();

  state.horizonOffset = (state.horizonOffset + dt * (40 + speed * 90 + bass * 80)) % 40;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, horizon, w, h - horizon);
  ctx.clip();
  ctx.strokeStyle = rgba(palette, 0.7, 0.35 + glow * 0.4);
  ctx.lineWidth = 1;
  const rows = 18;
  for (let i = 0; i < rows; i += 1) {
    const p = (i + state.horizonOffset / 40) / rows;
    const y = horizon + p * p * (h - horizon);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  const cols = 16;
  for (let i = -cols; i <= cols; i += 1) {
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + i * 8, horizon);
    ctx.lineTo(w * 0.5 + i * (w / 10), h);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = rgba(palette, 0.9, 0.08 + high * 0.1);
  ctx.fillRect(0, horizon - 2, w, 4);
}

export function drawKaleidoscope(ctx, w, h, frame, state) {
  const { palette, speed, density, symmetry, glow, bass, mid, high, time, dt } = frame;
  fillBackground(ctx, w, h, palette, glow);
  state.kaleidoAngle += dt * (0.25 + speed * 0.7 + mid * 0.4);
  const slices = Math.max(3, Math.round(symmetry));
  const cx = w / 2;
  const cy = h / 2;
  const shards = Math.floor(8 + density * 18);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < slices; i += 1) {
    ctx.save();
    ctx.rotate((i / slices) * Math.PI * 2 + state.kaleidoAngle);
    ctx.scale(1, i % 2 === 0 ? 1 : -1);
    for (let s = 0; s < shards; s += 1) {
      const p = s / shards;
      const radius = (0.08 + p * 0.42) * Math.min(w, h) * (0.85 + bass * 0.25);
      const size = 10 + density * 28 + high * 18;
      const ang = time * (0.6 + p) + s;
      const x = Math.cos(ang) * radius * 0.35 + radius * 0.4;
      const y = Math.sin(ang * 1.3) * radius * 0.18;
      ctx.beginPath();
      ctx.moveTo(x, y - size);
      ctx.lineTo(x + size * 0.7, y + size * 0.5);
      ctx.lineTo(x - size * 0.7, y + size * 0.5);
      ctx.closePath();
      ctx.fillStyle = rgba(palette, 0.3 + p * 0.6, 0.18 + glow * 0.25);
      ctx.strokeStyle = rgba(palette, 0.85, 0.55);
      ctx.lineWidth = 1 + glow * 1.5;
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

const DRAWERS = {
  starfield: drawStarfield,
  plasma: drawPlasma,
  tunnel: drawTunnel,
  horizon: drawHorizon,
  kaleidoscope: drawKaleidoscope,
};

export function drawEffect(ctx, w, h, frame, state) {
  const drawer = DRAWERS[frame.effect] || drawHorizon;
  drawer(ctx, w, h, frame, state);
}
