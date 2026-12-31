/**
 * Pseudo-3D Bloch sphere renderer on Canvas 2D.
 */

function rotate(x, y, z, yaw, pitch) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const y1 = y * cp - z1 * sp;
  const z2 = y * sp + z1 * cp;
  return { x: x1, y: y1, z: z2 };
}

function project(p, cx, cy, radius) {
  const depth = 0.72 + 0.28 * ((p.z + 1) / 2);
  return {
    x: cx + p.x * radius,
    y: cy - p.y * radius,
    z: p.z,
    depth,
  };
}

function strokeSphereCurve(ctx, points, cx, cy, radius, yaw, pitch, color) {
  ctx.beginPath();
  let started = false;
  for (const [x, y, z] of points) {
    const p = project(rotate(x, y, z, yaw, pitch), cx, cy, radius);
    if (p.z < -0.02) {
      started = false;
      continue;
    }
    if (!started) {
      ctx.moveTo(p.x, p.y);
      started = true;
    } else {
      ctx.lineTo(p.x, p.y);
    }
  }
  ctx.strokeStyle = color;
  ctx.stroke();
}

export function drawBlochSphere(ctx, width, height, bloch, options = {}) {
  const yaw = options.yaw ?? 0.7;
  const pitch = options.pitch ?? 0.42;
  const label = options.label ?? `q${bloch.qubit}`;
  ctx.clearRect(0, 0, width, height);

  const cx = width / 2;
  const cy = height / 2 + 4;
  const radius = Math.min(width, height) * 0.34;

  const glow = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius * 1.35);
  glow.addColorStop(0, "rgba(94, 234, 212, 0.16)");
  glow.addColorStop(1, "rgba(7, 11, 22, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  const body = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.35, radius * 0.1, cx, cy, radius);
  body.addColorStop(0, "rgba(186, 230, 253, 0.28)");
  body.addColorStop(0.55, "rgba(30, 58, 95, 0.55)");
  body.addColorStop(1, "rgba(8, 15, 30, 0.92)");
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = "rgba(165, 243, 252, 0.55)";
  ctx.stroke();

  ctx.lineWidth = 1;
  for (let i = 1; i <= 3; i += 1) {
    const lat = (i / 4) * Math.PI - Math.PI / 2;
    const r = Math.cos(lat);
    const yy = Math.sin(lat);
    const pts = [];
    for (let a = 0; a <= 48; a += 1) {
      const t = (a / 48) * Math.PI * 2;
      pts.push([r * Math.cos(t), yy, r * Math.sin(t)]);
    }
    strokeSphereCurve(ctx, pts, cx, cy, radius, yaw, pitch, "rgba(148, 163, 184, 0.28)");
  }
  for (let m = 0; m < 6; m += 1) {
    const lon = (m / 6) * Math.PI * 2;
    const pts = [];
    for (let a = 0; a <= 36; a += 1) {
      const t = (a / 36) * Math.PI - Math.PI / 2;
      pts.push([Math.cos(t) * Math.cos(lon), Math.sin(t), Math.cos(t) * Math.sin(lon)]);
    }
    strokeSphereCurve(ctx, pts, cx, cy, radius, yaw, pitch, "rgba(148, 163, 184, 0.22)");
  }

  const axes = [
    { v: [1.25, 0, 0], color: "#fb7185", name: "x" },
    { v: [0, 1.25, 0], color: "#86efac", name: "y" },
    { v: [0, 0, 1.25], color: "#93c5fd", name: "z" },
  ];
  ctx.font = "11px 'Noto Sans SC', 'PingFang SC', sans-serif";
  for (const axis of axes) {
    const p0 = project(rotate(0, 0, 0, yaw, pitch), cx, cy, radius);
    const p1 = project(rotate(...axis.v, yaw, pitch), cx, cy, radius);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.strokeStyle = axis.color;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = axis.color;
    ctx.fillText(axis.name, p1.x + 3, p1.y - 3);
  }

  const tip = rotate(bloch.x, bloch.y, bloch.z, yaw, pitch);
  const origin = project(rotate(0, 0, 0, yaw, pitch), cx, cy, radius);
  const end = project(tip, cx, cy, radius);
  ctx.beginPath();
  ctx.moveTo(origin.x, origin.y);
  ctx.lineTo(end.x, end.y);
  ctx.strokeStyle = bloch.mixed ? "#fbbf24" : "#5eead4";
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(end.x, end.y, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = bloch.mixed ? "#f59e0b" : "#99f6e4";
  ctx.fill();

  ctx.fillStyle = "#e2e8f0";
  ctx.font = "12px 'Noto Sans SC', 'PingFang SC', sans-serif";
  ctx.fillText(label, 8, 16);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(
    `(${bloch.x.toFixed(2)}, ${bloch.y.toFixed(2)}, ${bloch.z.toFixed(2)})`,
    8,
    height - 8,
  );
}

export function attachBlochDrag(canvas, state, redraw) {
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  const onDown = (event) => {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture?.(event.pointerId);
  };
  const onMove = (event) => {
    if (!dragging) return;
    state.yaw += (event.clientX - lastX) * 0.01;
    state.pitch = Math.max(-1.2, Math.min(1.2, state.pitch + (event.clientY - lastY) * 0.01));
    lastX = event.clientX;
    lastY = event.clientY;
    redraw();
  };
  const onUp = () => {
    dragging = false;
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
}
