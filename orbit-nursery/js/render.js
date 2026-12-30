function hash(n) {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

export function createBackdrop(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, width, height);
  g.addColorStop(0, "#09061c");
  g.addColorStop(0.45, "#140a2c");
  g.addColorStop(1, "#071526");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  const blobs = [
    [0.22, 0.28, 0.42, "rgba(255, 92, 168, 0.16)"],
    [0.74, 0.22, 0.36, "rgba(92, 168, 255, 0.14)"],
    [0.58, 0.72, 0.4, "rgba(168, 112, 255, 0.13)"],
    [0.18, 0.78, 0.3, "rgba(255, 186, 112, 0.08)"],
  ];
  for (const [x, y, r, color] of blobs) {
    const rg = ctx.createRadialGradient(x * width, y * height, 10, x * width, y * height, r * Math.max(width, height));
    rg.addColorStop(0, color);
    rg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, width, height);
  }

  for (let i = 0; i < 220; i++) {
    const x = hash(i + 2.2) * width;
    const y = hash(i + 8.8) * height;
    const s = hash(i + 4.4);
    ctx.fillStyle = `rgba(255,255,255,${0.25 + s * 0.7})`;
    ctx.beginPath();
    ctx.arc(x, y, s > 0.92 ? 1.6 : 0.7, 0, Math.PI * 2);
    ctx.fill();
    if (s > 0.965) {
      ctx.strokeStyle = "rgba(255, 230, 255, 0.55)";
      ctx.beginPath();
      ctx.moveTo(x - 4, y);
      ctx.lineTo(x + 4, y);
      ctx.moveTo(x, y - 4);
      ctx.lineTo(x, y + 4);
      ctx.stroke();
    }
  }
  return canvas;
}

export function worldToScreen(camera, width, height, x, y) {
  return {
    x: (x - camera.x) * camera.zoom + width / 2,
    y: (y - camera.y) * camera.zoom + height / 2,
  };
}

export function screenToWorld(camera, width, height, x, y) {
  return {
    x: (x - width / 2) / camera.zoom + camera.x,
    y: (y - height / 2) / camera.zoom + camera.y,
  };
}

function drawTrail(ctx, camera, width, height, body) {
  const trail = body.trail || [];
  if (trail.length < 2) return;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let i = 1; i < trail.length; i++) {
    const a = worldToScreen(camera, width, height, trail[i - 1].x, trail[i - 1].y);
    const b = worldToScreen(camera, width, height, trail[i].x, trail[i].y);
    const t = i / trail.length;
    ctx.strokeStyle = body.type === "star" ? `rgba(255, 210, 140, ${0.05 + t * 0.55})` : `rgba(170, 220, 255, ${0.04 + t * 0.5})`;
    ctx.lineWidth = Math.max(1, (body.radius * 0.18 + 1.1) * camera.zoom * t);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

function drawStar(ctx, x, y, r, body, time) {
  const pulse = 1 + Math.sin(time * 2.2 + body.id) * 0.04;
  const corona = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 4.2 * pulse);
  const hot = body.style === "crimson" ? "255,120,150" : body.style === "azure" ? "130,210,255" : "255,206,120";
  corona.addColorStop(0, `rgba(${hot}, 0.95)`);
  corona.addColorStop(0.25, `rgba(${hot}, 0.35)`);
  corona.addColorStop(1, `rgba(${hot}, 0)`);
  ctx.fillStyle = corona;
  ctx.beginPath();
  ctx.arc(x, y, r * 4.2 * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(time * 0.15 + body.id);
  ctx.strokeStyle = `rgba(${hot}, 0.35)`;
  ctx.lineWidth = Math.max(1, r * 0.08);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(r * 1.1, 0);
    ctx.lineTo(r * 2.3, 0);
    ctx.stroke();
  }
  ctx.restore();

  const core = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  core.addColorStop(0, "#fffdf4");
  core.addColorStop(0.45, body.color || "#ffd27a");
  core.addColorStop(1, "#ff8a4a");
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlanet(ctx, x, y, r, body) {
  if (body.style === "ringed") {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.5);
    ctx.strokeStyle = "rgba(255, 226, 170, 0.7)";
    ctx.lineWidth = Math.max(1.5, r * 0.22);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.85, r * 0.55, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const palette = {
    ocean: ["#d9f6ff", "#3aa0e8", "#14508a"],
    lava: ["#ffe0a3", "#ff6a3a", "#6a1b12"],
    ringed: ["#fff1cc", "#d7b06a", "#6d4b28"],
    ice: ["#ffffff", "#b9ecff", "#5d88b8"],
    forest: ["#e7ffd8", "#4fbf78", "#1d5a38"],
    luna: ["#ffffff", "#d9d0ea", "#7d7394"],
    rose: ["#ffe6f1", "#f0a0c0", "#8a4a68"],
    mint: ["#e9fff6", "#8fe0c0", "#3d7a68"],
    rock: ["#f0e2d0", "#b89a78", "#5c4634"],
    iron: ["#f4efe6", "#b7b1a6", "#5a564e"],
  };
  const colors = palette[body.style] || palette.ocean;
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, colors[0]);
  g.addColorStop(0.45, colors[1]);
  g.addColorStop(1, colors[2]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  if (body.style === "ocean" || body.style === "forest") {
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.beginPath();
    ctx.ellipse(x - r * 0.1, y - r * 0.15, r * 0.7, r * 0.18, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + r * 0.2, y + r * 0.25, r * 0.5, r * 0.12, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (body.style === "lava") {
    ctx.strokeStyle = "rgba(80, 10, 8, 0.55)";
    ctx.lineWidth = Math.max(1, r * 0.08);
    ctx.beginPath();
    ctx.moveTo(x - r * 0.6, y - r * 0.1);
    ctx.quadraticCurveTo(x, y + r * 0.2, x + r * 0.5, y - r * 0.3);
    ctx.stroke();
  }
  if (body.style === "ice" || body.type === "moon") {
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.beginPath();
    ctx.arc(x + r * 0.25, y + r * 0.1, r * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - r * 0.2, y + r * 0.3, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath();
  ctx.ellipse(x - r * 0.32, y - r * 0.34, r * 0.22, r * 0.12, -0.6, 0, Math.PI * 2);
  ctx.fill();

  if (body.style === "ringed") {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.5);
    ctx.strokeStyle = "rgba(255, 236, 196, 0.9)";
    ctx.lineWidth = Math.max(1.5, r * 0.22);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.85, r * 0.55, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  }
}

function drawAsteroid(ctx, x, y, r, body) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(body.id * 0.7);
  ctx.fillStyle = body.color || "#c9b39a";
  ctx.beginPath();
  const pts = 7;
  for (let i = 0; i < pts; i++) {
    const ang = (i / pts) * Math.PI * 2;
    const rad = r * (0.72 + hash(body.id * 10 + i) * 0.4);
    const px = Math.cos(ang) * rad;
    const py = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawScene(ctx, state) {
  const { width, height, camera, world, selectedId, aim, prediction, challenge, backdrop, time } = state;
  ctx.clearRect(0, 0, width, height);
  if (backdrop) {
    const ox = ((-camera.x * 0.08) % width + width) % width;
    const oy = ((-camera.y * 0.08) % height + height) % height;
    ctx.drawImage(backdrop, ox - width, oy - height);
    ctx.drawImage(backdrop, ox, oy - height);
    ctx.drawImage(backdrop, ox - width, oy);
    ctx.drawImage(backdrop, ox, oy);
  } else {
    ctx.fillStyle = "#09061c";
    ctx.fillRect(0, 0, width, height);
  }

  if (challenge && challenge.id === "slingshot" && challenge.target) {
    const t = worldToScreen(camera, width, height, challenge.target.x, challenge.target.y);
    ctx.strokeStyle = "rgba(255, 140, 210, 0.9)";
    ctx.fillStyle = "rgba(255, 140, 210, 0.12)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(t.x, t.y, challenge.target.r * camera.zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffd0ef";
    ctx.font = "13px sans-serif";
    ctx.fillText("目标轨道区", t.x + 10, t.y - 10);
  }

  for (const body of world.bodies) drawTrail(ctx, camera, width, height, body);

  if (prediction && prediction.length > 1) {
    ctx.strokeStyle = "rgba(255, 214, 140, 0.85)";
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    prediction.forEach((p, i) => {
      const s = worldToScreen(camera, width, height, p.x, p.y);
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const ordered = [...world.bodies].sort((a, b) => a.radius - b.radius);
  for (const body of ordered) {
    const s = worldToScreen(camera, width, height, body.x, body.y);
    const r = Math.max(2.2, body.radius * camera.zoom);
    if (body.type === "star") drawStar(ctx, s.x, s.y, r, body, time);
    else if (body.type === "asteroid") drawAsteroid(ctx, s.x, s.y, r, body);
    else drawPlanet(ctx, s.x, s.y, r, body);

    if (body.id === selectedId) {
      ctx.strokeStyle = "rgba(255, 230, 160, 0.95)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r + 7, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(247, 239, 255, 0.86)";
    ctx.font = "12px sans-serif";
    ctx.fillText(body.name, s.x + r + 6, s.y - r - 2);
  }

  if (aim) {
    const a = worldToScreen(camera, width, height, aim.x, aim.y);
    const b = worldToScreen(camera, width, height, aim.x + aim.vx * 2.4, aim.y + aim.vy * 2.4);
    ctx.strokeStyle = "#ffe08a";
    ctx.fillStyle = "#ffe08a";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - 10 * Math.cos(ang - 0.4), b.y - 10 * Math.sin(ang - 0.4));
    ctx.lineTo(b.x - 10 * Math.cos(ang + 0.4), b.y - 10 * Math.sin(ang + 0.4));
    ctx.closePath();
    ctx.fill();
  }
}
