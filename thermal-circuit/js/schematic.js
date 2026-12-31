function tempColor(temp, ambient, setpoint) {
  const t = Math.max(0, Math.min(1, (temp - ambient) / Math.max(8, setpoint - ambient + 18)));
  const r = Math.round(70 + t * 185);
  const g = Math.round(120 + t * 40 - t * t * 70);
  const b = Math.round(170 - t * 130);
  return `rgb(${r},${g},${b})`;
}

function resizeCanvas(canvas) {
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(320, Math.floor(rect.width));
  const height = Math.max(240, Math.floor(rect.width * 0.64));
  if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.height = `${height}px`;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width, height };
}

function drawHatch(ctx, x, y, w, h) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = "rgba(212,120,58,0.18)";
  ctx.lineWidth = 1;
  for (let i = -h; i < w + h; i += 8) {
    ctx.beginPath();
    ctx.moveTo(x + i, y);
    ctx.lineTo(x + i + h, y + h);
    ctx.stroke();
  }
  ctx.restore();
}

function drawArrow(ctx, x, y, dx, dy, color) {
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + dx, y + dy);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + dx, y + dy);
  ctx.lineTo(x + dx - ux * 8 - uy * 4, y + dy - uy * 8 + ux * 4);
  ctx.lineTo(x + dx - ux * 8 + uy * 4, y + dy - uy * 8 - ux * 4);
  ctx.closePath();
  ctx.fill();
}

export function drawChamber(canvas, state, timeMs) {
  const { ctx, width, height } = resizeCanvas(canvas);
  ctx.clearRect(0, 0, width, height);

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#101820");
  bg.addColorStop(1, "#0b1014");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const pad = 18;
  const chamber = {
    x: pad + 22,
    y: pad + 18,
    w: Math.max(180, width * 0.56),
    h: height - pad * 2 - 28,
  };

  // Bench grid
  ctx.strokeStyle = "rgba(80,100,120,0.12)";
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  // Ambient wind
  const wind = state.windowOpen ? 1 : 0.18 + 0.08 * Math.sin(timeMs / 700);
  ctx.strokeStyle = `rgba(126,200,255,${0.18 + wind * 0.45})`;
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 7; i += 1) {
    const y = 28 + i * ((height - 50) / 7);
    const drift = ((timeMs / (state.windowOpen ? 8 : 22) + i * 30) % (width * 0.28));
    ctx.beginPath();
    ctx.moveTo(width - 18 - drift, y);
    ctx.quadraticCurveTo(width - 40 - drift, y - 6, width - 70 - drift, y);
    ctx.stroke();
  }
  ctx.fillStyle = "#8fb7d4";
  ctx.font = "12px sans-serif";
  ctx.fillText(state.windowOpen ? "开窗冷风" : "环境气流", pad, 16);

  // Chamber shell
  ctx.fillStyle = "#1a232d";
  ctx.strokeStyle = "#c9844a";
  ctx.lineWidth = 3;
  roundRect(ctx, chamber.x, chamber.y, chamber.w, chamber.h, 16);
  ctx.fill();
  ctx.stroke();
  drawHatch(ctx, chamber.x, chamber.y, chamber.w, 16);
  drawHatch(ctx, chamber.x, chamber.y + chamber.h - 16, chamber.w, 16);
  drawHatch(ctx, chamber.x, chamber.y, 16, chamber.h);
  drawHatch(ctx, chamber.x + chamber.w - 16, chamber.y, 16, chamber.h);

  const inner = {
    x: chamber.x + 18,
    y: chamber.y + 18,
    w: chamber.w - 36,
    h: chamber.h - 36,
  };
  const air = ctx.createLinearGradient(inner.x, inner.y + inner.h, inner.x, inner.y);
  air.addColorStop(0, tempColor(state.T + 4, state.ambient, state.setpoint));
  air.addColorStop(1, tempColor(state.T - 2, state.ambient, state.setpoint));
  ctx.fillStyle = air;
  roundRect(ctx, inner.x, inner.y, inner.w, inner.h, 10);
  ctx.fill();

  // Heat shimmer particles
  const particles = 18;
  for (let i = 0; i < particles; i += 1) {
    const px = inner.x + ((i * 47 + timeMs / 18) % inner.w);
    const py = inner.y + inner.h - ((timeMs / (22 - state.duty * 10) + i * 19) % inner.h);
    ctx.fillStyle = `rgba(255, 210, 140, ${0.08 + state.duty * 0.18})`;
    ctx.beginPath();
    ctx.arc(px, py, 1.4 + state.duty * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Heater coil
  const coilY = inner.y + inner.h - 28;
  const glow = 0.15 + state.duty * 0.85;
  ctx.save();
  ctx.shadowColor = `rgba(255,90,30,${glow})`;
  ctx.shadowBlur = 18 + state.duty * 22;
  ctx.strokeStyle = `rgba(255,${120 + state.duty * 80},40,${0.45 + glow * 0.55})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = inner.x + 16; x < inner.x + inner.w - 16; x += 10) {
    const yy = coilY + Math.sin((x + timeMs / 8) / 8) * 5;
    if (x === inner.x + 16) ctx.moveTo(x, yy);
    else ctx.lineTo(x, yy);
  }
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#f0c9a0";
  ctx.font = "12px sans-serif";
  ctx.fillText(`加热器  ${(state.duty * 100).toFixed(0)}%`, inner.x + 12, coilY - 12);

  // Sensor probe
  const probeX = inner.x + inner.w * 0.62;
  ctx.strokeStyle = "#7ec8ff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(probeX, inner.y + 8);
  ctx.lineTo(probeX, inner.y + inner.h * 0.42);
  ctx.stroke();
  ctx.fillStyle = "#5ec8ff";
  ctx.beginPath();
  ctx.arc(probeX, inner.y + inner.h * 0.42, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#cfefff";
  ctx.fillText("传感器", probeX + 10, inner.y + inner.h * 0.42 + 4);

  // Heat dissipation arrows
  const loss = Math.max(0, state.heatLoss);
  const arrow = 10 + Math.min(36, loss * 0.45);
  const alpha = 0.25 + Math.min(0.7, loss / 80);
  const arrowColor = `rgba(255,176,90,${alpha})`;
  drawArrow(ctx, chamber.x + chamber.w / 2, chamber.y, 0, -arrow, arrowColor);
  drawArrow(ctx, chamber.x + chamber.w / 2, chamber.y + chamber.h, 0, arrow, arrowColor);
  drawArrow(ctx, chamber.x, chamber.y + chamber.h / 2, -arrow, 0, arrowColor);
  drawArrow(ctx, chamber.x + chamber.w, chamber.y + chamber.h / 2, arrow, 0, arrowColor);

  if (state.loadOn) {
    ctx.fillStyle = "#ff8d6b";
    ctx.fillText("散热负载接入", inner.x + 12, inner.y + 20);
  }

  // Thermometer gauge
  const gx = chamber.x + chamber.w + 28;
  const gy = chamber.y + 22;
  const gh = chamber.h - 58;
  ctx.fillStyle = "#243140";
  roundRect(ctx, gx, gy, 18, gh, 9);
  ctx.fill();
  const tMin = Math.min(state.ambient - 4, 0);
  const tMax = Math.max(state.setpoint + 25, 90);
  const fill = Math.max(0, Math.min(1, (state.T - tMin) / (tMax - tMin)));
  const fh = gh * fill;
  const mercury = ctx.createLinearGradient(gx, gy + gh, gx, gy);
  mercury.addColorStop(0, "#4aa3ff");
  mercury.addColorStop(0.55, "#ffb347");
  mercury.addColorStop(1, "#ff5a32");
  ctx.fillStyle = mercury;
  roundRect(ctx, gx + 3, gy + gh - fh, 12, fh, 6);
  ctx.fill();
  ctx.fillStyle = "#ff6a32";
  ctx.beginPath();
  ctx.arc(gx + 9, gy + gh + 16, 14, 0, Math.PI * 2);
  ctx.fill();

  const setY = gy + gh - gh * Math.max(0, Math.min(1, (state.setpoint - tMin) / (tMax - tMin)));
  ctx.strokeStyle = "#7dffb3";
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(gx - 8, setY);
  ctx.lineTo(gx + 26, setY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#e8eef4";
  ctx.font = "13px sans-serif";
  ctx.fillText(`${state.T.toFixed(1)} °C`, gx - 6, Math.min(height - 10, gy + gh + 40));
  ctx.fillStyle = "#7dffb3";
  ctx.font = "12px sans-serif";
  if (width < 460) {
    ctx.fillText(`目标 ${state.setpoint.toFixed(1)}`, gx - 8, gy - 6);
  } else {
    ctx.fillText(`目标 ${state.setpoint.toFixed(1)}`, gx + 28, setY + 4);
  }

  ctx.fillStyle = "#93a4b5";
  ctx.fillText(`环境 ${state.ambient.toFixed(1)} °C`, pad, height - 8);
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
