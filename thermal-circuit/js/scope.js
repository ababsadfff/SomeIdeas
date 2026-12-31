const CHANNELS = {
  setpoint: { color: "#7dffb3", label: "目标温度", axis: "temp" },
  T: { color: "#ffb347", label: "腔室温度", axis: "temp" },
  T_sens: { color: "#5ec8ff", label: "传感器读数", axis: "temp" },
  duty: { color: "#c792ea", label: "加热占空比", axis: "duty" },
  p: { color: "#ff7b9c", label: "P", axis: "pid" },
  i: { color: "#f0a15a", label: "I", axis: "pid" },
  d: { color: "#9ad0ff", label: "D", axis: "pid" },
};

function resizeCanvas(canvas) {
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(320, Math.floor(rect.width));
  const height = Math.max(240, Math.floor(rect.width * 0.48));
  if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.height = `${height}px`;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width, height };
}

function valueOf(sample, key) {
  if (key === "duty") return sample.duty * 100;
  return sample[key];
}

export function drawScope(canvas, history, enabled, viewSeconds = 48) {
  const { ctx, width, height } = resizeCanvas(canvas);
  ctx.clearRect(0, 0, width, height);

  ctx.fillStyle = "#071016";
  ctx.fillRect(0, 0, width, height);

  const plot = { x: 52, y: 16, w: width - 92, h: height - 42 };
  ctx.fillStyle = "#0b1714";
  ctx.fillRect(plot.x, plot.y, plot.w, plot.h);

  const latest = history[history.length - 1];
  const t1 = latest ? latest.t : viewSeconds;
  const t0 = Math.max(0, t1 - viewSeconds);

  ctx.strokeStyle = "rgba(90, 160, 120, 0.16)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 8; i += 1) {
    const x = plot.x + (plot.w * i) / 8;
    ctx.beginPath();
    ctx.moveTo(x, plot.y);
    ctx.lineTo(x, plot.y + plot.h);
    ctx.stroke();
  }
  for (let i = 0; i <= 6; i += 1) {
    const y = plot.y + (plot.h * i) / 6;
    ctx.beginPath();
    ctx.moveTo(plot.x, y);
    ctx.lineTo(plot.x + plot.w, y);
    ctx.stroke();
  }

  const visible = history.filter((s) => s.t >= t0);
  let tMin = 0;
  let tMax = 80;
  if (visible.length) {
    tMin = Math.min(...visible.map((s) => Math.min(s.T, s.T_sens, s.setpoint))) - 4;
    tMax = Math.max(...visible.map((s) => Math.max(s.T, s.T_sens, s.setpoint))) + 4;
  }
  if (tMax - tMin < 8) {
    const mid = (tMax + tMin) / 2;
    tMin = mid - 4;
    tMax = mid + 4;
  }

  const pidOn = enabled.p || enabled.i || enabled.d;
  let pMin = -0.4;
  let pMax = 0.8;
  if (pidOn && visible.length) {
    const vals = [];
    for (const s of visible) {
      if (enabled.p) vals.push(s.p);
      if (enabled.i) vals.push(s.i);
      if (enabled.d) vals.push(s.d);
    }
    if (vals.length) {
      pMin = Math.min(...vals, -0.05);
      pMax = Math.max(...vals, 0.05);
      const pad = (pMax - pMin) * 0.15 || 0.1;
      pMin -= pad;
      pMax += pad;
    }
  }

  const xOf = (t) => plot.x + ((t - t0) / Math.max(1e-6, t1 - t0 || viewSeconds)) * plot.w;
  const yTemp = (v) => plot.y + plot.h - ((v - tMin) / (tMax - tMin)) * plot.h;
  const yDuty = (v) => plot.y + plot.h - (v / 100) * plot.h;
  const yPid = (v) => plot.y + plot.h - ((v - pMin) / (pMax - pMin)) * plot.h;

  ctx.fillStyle = "#8fb7a4";
  ctx.font = "11px sans-serif";
  ctx.textAlign = "right";
  for (let i = 0; i <= 4; i += 1) {
    const v = tMin + ((tMax - tMin) * (4 - i)) / 4;
    const y = plot.y + (plot.h * i) / 4;
    ctx.fillText(v.toFixed(0), plot.x - 6, y + 3);
  }
  ctx.textAlign = "left";
  ctx.fillStyle = "#c792ea";
  ctx.fillText("100%", plot.x + plot.w + 6, plot.y + 10);
  ctx.fillText("0%", plot.x + plot.w + 6, plot.y + plot.h);

  ctx.fillStyle = "#6f8b7c";
  ctx.textAlign = "left";
  ctx.fillText(`${t0.toFixed(1)} s`, plot.x, height - 10);
  ctx.textAlign = "right";
  ctx.fillText(`${t1.toFixed(1)} s`, plot.x + plot.w, height - 10);
  ctx.textAlign = "left";
  ctx.fillText("°C", 8, 14);

  for (const [key, meta] of Object.entries(CHANNELS)) {
    if (!enabled[key] || visible.length < 2) continue;
    ctx.beginPath();
    ctx.strokeStyle = meta.color;
    ctx.lineWidth = key === "T" ? 2.2 : 1.6;
    ctx.shadowColor = meta.color;
    ctx.shadowBlur = 6;
    visible.forEach((sample, index) => {
      const raw = valueOf(sample, key);
      const y = meta.axis === "temp" ? yTemp(raw) : meta.axis === "duty" ? yDuty(raw) : yPid(raw);
      const x = xOf(sample.t);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  ctx.strokeStyle = "rgba(125,255,179,0.35)";
  ctx.strokeRect(plot.x, plot.y, plot.w, plot.h);
}

export function scopePngBlob(canvas) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}
