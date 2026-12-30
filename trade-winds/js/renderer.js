import { WORLD } from "./worlds.js";
import { currentMark, markAim } from "./course.js";
import { NO_GO_HALF } from "./physics.js";

function resizeCanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(320, Math.floor(rect.width));
  const h = Math.max(240, Math.floor(rect.height));
  if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

export function createRenderer(canvas) {
  const wake = [];
  const streaks = Array.from({ length: 70 }, () => ({
    x: Math.random() * WORLD.width,
    y: Math.random() * WORLD.height,
    len: 18 + Math.random() * 28,
    spd: 0.6 + Math.random() * 0.8,
  }));

  function camera(session, w, h) {
    const scale = Math.min(w / 920, h / 680);
    return {
      scale,
      x: w / 2 - session.boat.x * scale,
      y: h / 2 - session.boat.y * scale,
    };
  }

  function toScreen(cam, x, y) {
    return { x: cam.x + x * cam.scale, y: cam.y + y * cam.scale };
  }

  function drawOcean(ctx, w, h, t, session) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#0d5b6c");
    g.addColorStop(0.45, "#0a4658");
    g.addColorStop(1, "#073544");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = "#d7f3ea";
    ctx.lineWidth = 1.2;
    const chop = session.sea === "calm" ? 1 : session.sea === "chop" ? 1.6 : 2.1;
    for (let i = 0; i < 18; i += 1) {
      ctx.beginPath();
      const y0 = ((i * 47 + t * 18 * chop) % (h + 40)) - 20;
      for (let x = 0; x <= w; x += 12) {
        const y = y0 + Math.sin(x * 0.018 + t * 1.4 + i) * 6 * chop;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWind(ctx, cam, session, dt) {
    const windTo = session.boat.windFrom + Math.PI;
    const vx = Math.sin(windTo);
    const vy = -Math.cos(windTo);
    ctx.save();
    ctx.strokeStyle = "rgba(232, 246, 240, 0.46)";
    ctx.lineWidth = 1.8;
    for (const s of streaks) {
      s.x += vx * session.boat.windSpeed * 18 * s.spd * dt;
      s.y += vy * session.boat.windSpeed * 18 * s.spd * dt;
      if (s.x < -WORLD.originX) s.x += WORLD.width;
      if (s.x > WORLD.originX) s.x -= WORLD.width;
      if (s.y < -WORLD.originY) s.y += WORLD.height;
      if (s.y > WORLD.originY) s.y -= WORLD.height;
      const a = toScreen(cam, s.x, s.y);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(a.x + vx * s.len, a.y + vy * s.len);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawIslands(ctx, cam, session) {
    for (const isle of session.islands) {
      const p = toScreen(cam, isle.x, isle.y);
      const r = isle.r * cam.scale;
      ctx.beginPath();
      ctx.fillStyle = "#c2b07a";
      ctx.ellipse(p.x, p.y + r * 0.08, r * 1.08, r * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = "#3f7a4a";
      ctx.ellipse(p.x, p.y - r * 0.06, r * 0.82, r * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = "#2f5d38";
      ctx.ellipse(p.x - r * 0.12, p.y - r * 0.16, r * 0.28, r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawMarks(ctx, cam, session, t) {
    session.marks.forEach((mark, i) => {
      const active = i === session.nextIndex;
      const done = i < session.nextIndex;
      if (mark.type === "gate") {
        const a = toScreen(cam, mark.x, mark.y);
        const b = toScreen(cam, mark.x2, mark.y2);
        ctx.strokeStyle = active ? "#f0c14a" : done ? "#6fd3a4" : "rgba(215,243,234,0.55)";
        ctx.lineWidth = active ? 3 : 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.setLineDash([]);
        for (const p of [a, b]) {
          ctx.beginPath();
          ctx.fillStyle = mark.color;
          ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
          ctx.fill();
        }
        const mid = toScreen(cam, (mark.x + mark.x2) / 2, (mark.y + mark.y2) / 2);
        ctx.fillStyle = "#f4efe2";
        ctx.font = "12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(mark.label, mid.x, mid.y - 12);
      } else {
        const p = toScreen(cam, mark.x, mark.y);
        const bob = Math.sin(t * 2 + i) * 2;
        ctx.beginPath();
        ctx.fillStyle = done ? "#6fd3a4" : mark.color;
        ctx.arc(p.x, p.y + bob, (active ? 11 : 9) * Math.max(0.85, cam.scale), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#1b2420";
        ctx.stroke();
        ctx.fillStyle = "#f4efe2";
        ctx.font = "12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(mark.label, p.x, p.y - 16 + bob);
        if (active) {
          ctx.strokeStyle = "rgba(240,193,74,0.7)";
          ctx.beginPath();
          ctx.arc(p.x, p.y, mark.r * cam.scale, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    });

    const next = currentMark(session);
    if (next) {
      const aim = markAim(next);
      const boat = toScreen(cam, session.boat.x, session.boat.y);
      const tgt = toScreen(cam, aim.x, aim.y);
      const ang = Math.atan2(tgt.y - boat.y, tgt.x - boat.x);
      const ax = boat.x + Math.cos(ang) * 46;
      const ay = boat.y + Math.sin(ang) * 46;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.fillStyle = "#f0c14a";
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-8, 7);
      ctx.lineTo(-8, -7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawBoat(ctx, cam, session, t) {
    const boat = session.boat;
    const p = toScreen(cam, boat.x, boat.y);
    wake.push({ x: boat.x, y: boat.y, life: 1 });
    if (wake.length > 48) wake.shift();
    for (const w of wake) {
      w.life -= 0.018;
      if (w.life <= 0) continue;
      const s = toScreen(cam, w.x, w.y);
      ctx.beginPath();
      ctx.fillStyle = `rgba(215, 243, 234, ${0.18 * w.life})`;
      ctx.arc(s.x, s.y, 7 + (1 - w.life) * 10, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(boat.heading);
    const sc = Math.max(1.15, cam.scale * 1.15);

    ctx.fillStyle = "#f3ead7";
    ctx.beginPath();
    ctx.moveTo(0, -18 * sc);
    ctx.quadraticCurveTo(9 * sc, -4 * sc, 7 * sc, 16 * sc);
    ctx.lineTo(-7 * sc, 16 * sc);
    ctx.quadraticCurveTo(-9 * sc, -4 * sc, 0, -18 * sc);
    ctx.fill();
    ctx.strokeStyle = "#8d7330";
    ctx.stroke();

    const sailAng = boat.sheet * 1.15 * boat.sailSide;
    const luff = boat.luffing ? Math.sin(t * 18) * 0.18 : 0;
    const billow = 0.35 + boat.efficiency * 0.55;
    ctx.save();
    ctx.rotate(sailAng + luff);
    ctx.fillStyle = boat.luffing ? "rgba(243,234,215,0.72)" : "#fff8ea";
    ctx.beginPath();
    ctx.moveTo(0, -10 * sc);
    ctx.quadraticCurveTo(16 * sc * billow * boat.sailSide, 2 * sc, 2 * sc, 14 * sc);
    ctx.quadraticCurveTo(4 * sc * boat.sailSide, 2 * sc, 0, -10 * sc);
    ctx.fill();
    ctx.strokeStyle = "#c9b48a";
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "#d4b15a";
    ctx.fillRect(-1.2 * sc, -12 * sc, 2.4 * sc, 22 * sc);
    ctx.restore();
  }

  function draw(session, t, dt) {
    const { ctx, w, h } = resizeCanvas(canvas);
    const cam = camera(session, w, h);
    drawOcean(ctx, w, h, t, session);
    drawWind(ctx, cam, session, dt);
    drawIslands(ctx, cam, session);
    drawMarks(ctx, cam, session, t);
    drawBoat(ctx, cam, session, t);

    if (Math.abs(session.boat.twa) < NO_GO_HALF) {
      const label = "顶风禁航 · 请转向迎风角";
      ctx.font = "16px sans-serif";
      ctx.textAlign = "center";
      const tw = ctx.measureText(label).width;
      const bx = w / 2 - tw / 2 - 14;
      const by = 108;
      ctx.fillStyle = "rgba(48, 16, 12, 0.88)";
      ctx.strokeStyle = "rgba(227, 107, 79, 0.95)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw + 28, 30, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffd2c6";
      ctx.fillText(label, w / 2, by + 20);
    }
    return cam;
  }

  return { draw, resizeCanvas };
}

export function drawCompass(canvas, boat) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  const cx = w / 2;
  const cy = h / 2;
  const r = 68;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0a2c36";
  ctx.beginPath();
  ctx.arc(cx, cy, r + 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-boat.heading);

  const noGoCenter = boat.windFrom - Math.PI / 2;
  ctx.beginPath();
  ctx.fillStyle = "rgba(227, 107, 79, 0.35)";
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r, noGoCenter - NO_GO_HALF, noGoCenter + NO_GO_HALF);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(212,177,90,0.7)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 12; i += 1) {
    const a = (i * Math.PI) / 6;
    ctx.strokeStyle = i % 3 === 0 ? "#d4b15a" : "rgba(215,243,234,0.4)";
    ctx.beginPath();
    ctx.moveTo(Math.sin(a) * (r - 8), -Math.cos(a) * (r - 8));
    ctx.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
    ctx.stroke();
  }

  const wf = boat.windFrom;
  ctx.strokeStyle = "#7ad0ff";
  ctx.fillStyle = "#7ad0ff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(Math.sin(wf) * (r - 4), -Math.cos(wf) * (r - 4));
  ctx.lineTo(Math.sin(wf) * 18, -Math.cos(wf) * 18);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(Math.sin(wf) * (r - 4), -Math.cos(wf) * (r - 4), 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#d4b15a";
  ctx.font = "11px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("N", 0, -r - 4);
  ctx.restore();

  const awa = boat.awa;
  ctx.strokeStyle = "#6fd3a4";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.sin(awa) * 28, cy - Math.cos(awa) * 28);
  ctx.stroke();

  ctx.fillStyle = "#f3ead7";
  ctx.beginPath();
  ctx.moveTo(cx, cy - 16);
  ctx.lineTo(cx + 7, cy + 12);
  ctx.lineTo(cx - 7, cy + 12);
  ctx.closePath();
  ctx.fill();
}

export function drawMinimap(canvas, session) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0a3340";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(212,177,90,0.35)";
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);

  const pad = 10;
  const sx = (w - pad * 2) / WORLD.width;
  const sy = (h - pad * 2) / WORLD.height;
  const scale = Math.min(sx, sy);
  const ox = w / 2;
  const oy = h / 2;
  const map = (x, y) => ({ x: ox + x * scale, y: oy + y * scale });

  for (const isle of session.islands) {
    const p = map(isle.x, isle.y);
    ctx.fillStyle = "#3f7a4a";
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(3, isle.r * scale), 0, Math.PI * 2);
    ctx.fill();
  }
  session.marks.forEach((mark, i) => {
    const aim = mark.type === "gate" ? { x: (mark.x + mark.x2) / 2, y: (mark.y + mark.y2) / 2 } : mark;
    const p = map(aim.x, aim.y);
    ctx.fillStyle = i === session.nextIndex ? "#f0c14a" : i < session.nextIndex ? "#6fd3a4" : "#d7f3ea";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  });
  const b = map(session.boat.x, session.boat.y);
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(session.boat.heading);
  ctx.fillStyle = "#f3ead7";
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(4, 5);
  ctx.lineTo(-4, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

