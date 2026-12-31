import {
  BOARD_W,
  BOARD_H,
  GRID,
  MODULE,
  MACHINE_LABELS,
  pitchRadius,
  dirLabel,
} from './constants.js';
import {
  diskRadius,
  isDisk,
  isToothed,
  beltTangents,
  solveFollowerAngle,
  partLayer,
} from './kinematics.js';

const GEAR_COLORS = {
  8: ['#f0c27a', '#c9843a'],
  12: ['#f2a0b5', '#d46b88'],
  16: ['#8fd0c4', '#4f9d92'],
  24: ['#c9b6f2', '#8b74c9'],
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const petals = Array.from({ length: 28 }, (_, i) => ({
    x: (i * 97) % BOARD_W,
    y: (i * 53) % BOARD_H,
    s: 4 + (i % 5),
    v: 8 + (i % 7),
    p: i * 0.7,
  }));

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function view() {
    const rect = canvas.getBoundingClientRect();
    const pad = 18;
    const scale = Math.min((rect.width - pad * 2) / BOARD_W, (rect.height - pad * 2) / BOARD_H);
    const ox = (rect.width - BOARD_W * scale) / 2;
    const oy = (rect.height - BOARD_H * scale) / 2;
    return { scale, ox, oy, width: rect.width, height: rect.height };
  }

  function screenToWorld(sx, sy) {
    const v = view();
    return { x: (sx - v.ox) / v.scale, y: (sy - v.oy) / v.scale };
  }

  function draw(state) {
    const v = view();
    ctx.clearRect(0, 0, v.width, v.height);
    drawSky(v, state.time);
    ctx.save();
    ctx.translate(v.ox, v.oy);
    ctx.scale(v.scale, v.scale);
    drawGarden(state.time);
    drawBoard();
    drawBelts(state);
    drawRods(state);
    drawDisks(state);
    drawGearLabels(state);
    drawCranks(state);
    drawGhost(state);
    ctx.restore();
    drawPetals(v, state.time);
  }

  function drawSky(v, time) {
    const g = ctx.createLinearGradient(0, 0, 0, v.height);
    g.addColorStop(0, '#ffe0ec');
    g.addColorStop(0.45, '#f7efe4');
    g.addColorStop(1, '#cfe8e1');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, v.width, v.height);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    cloud(v.width * 0.18, 36 + Math.sin(time * 0.2) * 4, 46);
    cloud(v.width * 0.72, 52 + Math.cos(time * 0.16) * 5, 58);
  }

  function cloud(x, y, s) {
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.55, 0, 0, Math.PI * 2);
    ctx.ellipse(x + s * 0.6, y + 4, s * 0.7, s * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawGarden(time) {
    ctx.fillStyle = '#b7d9a8';
    ctx.beginPath();
    ctx.ellipse(BOARD_W * 0.5, BOARD_H + 40, BOARD_W * 0.7, 120, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 9; i += 1) {
      const x = 40 + i * 110;
      flower(x, BOARD_H - 18, 10 + (i % 3), time + i);
    }
  }

  function flower(x, y, r, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t) * 0.08);
    ctx.fillStyle = '#f4a0b8';
    for (let i = 0; i < 5; i += 1) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(0, -r, r * 0.45, r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f6d36b';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBoard() {
    ctx.fillStyle = 'rgba(255, 248, 240, 0.78)';
    roundRect(16, 16, BOARD_W - 32, BOARD_H - 32, 28);
    ctx.fill();
    ctx.strokeStyle = 'rgba(196, 140, 110, 0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(180, 130, 110, 0.18)';
    for (let x = GRID; x < BOARD_W; x += GRID) {
      for (let y = GRID; y < BOARD_H; y += GRID) {
        ctx.beginPath();
        ctx.arc(x, y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawDisks(state) {
    const { world, analysis, angles, selectedId, hover } = state;
    const meshIds = new Set();
    for (const m of analysis.meshes) {
      meshIds.add(m.a);
      meshIds.add(m.b);
    }
    const collideIds = new Set();
    for (const c of analysis.collisions) {
      collideIds.add(c.a);
      collideIds.add(c.b);
    }

    const disks = world.parts.filter(isDisk).slice().sort((a, b) => partLayer(a) - partLayer(b));
    for (const part of disks) {
      const angle = angles[part.id] || 0;
      const selected = part.id === selectedId;
      if (part.type === 'pulley') drawPulley(part, angle, selected, collideIds.has(part.id));
      else drawGear(part, angle, selected, meshIds.has(part.id), collideIds.has(part.id), analysis);
      if (part.type === 'machine') drawMachineOrnament(part, analysis, state.time);
      if (part.type === 'drive') drawDriveKey(part, angle);
      if (partLayer(part) > 0) {
        ctx.fillStyle = '#6b4a58';
        ctx.font = '12px sans-serif';
        ctx.fillText(`L${partLayer(part)}`, part.x + 8, part.y - diskRadius(part) - 8);
      }
    }

    if (hover?.meshWith) {
      ctx.strokeStyle = 'rgba(80, 180, 150, 0.8)';
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(hover.x, hover.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawGear(part, angle, selected, meshing, colliding, analysis) {
    const teeth = part.teeth;
    const r = pitchRadius(teeth);
    const [light, dark] = GEAR_COLORS[teeth] || GEAR_COLORS[16];
    ctx.save();
    ctx.translate(part.x, part.y);
    ctx.rotate(angle);
    ctx.beginPath();
    for (let i = 0; i < teeth; i += 1) {
      const a0 = (i / teeth) * Math.PI * 2;
      const a1 = ((i + 0.32) / teeth) * Math.PI * 2;
      const a2 = ((i + 0.68) / teeth) * Math.PI * 2;
      const a3 = ((i + 1) / teeth) * Math.PI * 2;
      const ro = r + MODULE * 0.42;
      const ri = r - MODULE * 0.18;
      if (i === 0) ctx.moveTo(Math.cos(a0) * ri, Math.sin(a0) * ri);
      ctx.lineTo(Math.cos(a1) * ro, Math.sin(a1) * ro);
      ctx.lineTo(Math.cos(a2) * ro, Math.sin(a2) * ro);
      ctx.lineTo(Math.cos(a3) * ri, Math.sin(a3) * ri);
    }
    ctx.closePath();
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 4, 0, 0, r + 8);
    grad.addColorStop(0, light);
    grad.addColorStop(1, dark);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = selected ? 4 : 2;
    ctx.strokeStyle = colliding ? '#d64555' : meshing ? '#2f9d78' : 'rgba(90,50,40,0.35)';
    ctx.stroke();

    ctx.fillStyle = '#fff6e8';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(10, r * 0.28), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.stroke();
    ctx.fillStyle = dark;
    ctx.font = `bold ${Math.max(12, r * 0.28)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(teeth), 0, 1);
    ctx.restore();
  }

  function drawGearLabels(state) {
    const { world, analysis } = state;
    for (const part of world.parts.filter(isToothed)) {
      const teeth = part.teeth;
      const r = pitchRadius(teeth);
      const [, dark] = GEAR_COLORS[teeth] || GEAR_COLORS[16];
      ctx.fillStyle = '#fffaf2';
      ctx.beginPath();
      ctx.arc(part.x, part.y, Math.max(11, r * 0.3), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = dark;
      ctx.font = `bold ${Math.max(12, r * 0.28)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(teeth), part.x, part.y + 1);

      if (part.type === 'machine' || part.type === 'drive') {
        const st = analysis.partsState[part.id];
        if (st?.driven) {
          ctx.fillStyle = 'rgba(74,49,64,0.82)';
          ctx.font = '12px sans-serif';
          ctx.fillText(`${st.rpm.toFixed(0)}转 ${dirLabel(st.dir)}`, part.x, part.y + r + 18);
        }
      }
    }
  }

  function drawPulley(part, angle, selected, colliding) {
    const r = part.radius;
    ctx.save();
    ctx.translate(part.x, part.y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = '#d9a066';
    ctx.fill();
    ctx.lineWidth = selected ? 4 : 2;
    ctx.strokeStyle = colliding ? '#d64555' : '#8a5a32';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = '#f3ddb8';
    ctx.fill();
    ctx.strokeStyle = '#a56b3c';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r * 0.55, 0);
    ctx.stroke();
    ctx.restore();
  }

  function drawDriveKey(part, angle) {
    ctx.save();
    ctx.translate(part.x, part.y);
    ctx.rotate(angle);
    ctx.fillStyle = '#f2c14e';
    roundRect(-6, -diskRadius(part) - 16, 12, 18, 4);
    ctx.fill();
    ctx.restore();
  }

  function drawMachineOrnament(part, analysis, time) {
    const st = analysis.machines.find((m) => m.id === part.id);
    const spin = (st?.rpm || 0) * time * 0.08 * (st?.dir || 1);
    ctx.save();
    ctx.translate(part.x, part.y - diskRadius(part) - 28);
    if (part.kind === 'fountain') {
      ctx.fillStyle = '#7ec8e3';
      ctx.beginPath();
      ctx.ellipse(0, 10, 22, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4aa3c7';
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.quadraticCurveTo(8, -10 - Math.sin(time * 4) * 4, 0, -18);
      ctx.stroke();
    } else if (part.kind === 'clock') {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d46b88';
      ctx.stroke();
      ctx.rotate(spin);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -10);
      ctx.stroke();
    } else if (part.kind === 'mill') {
      ctx.rotate(spin);
      ctx.strokeStyle = '#c9843a';
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i += 1) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -18);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#8fd0c4';
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4f9d92';
      for (let i = 0; i < 6; i += 1) {
        const a = spin + (i * Math.PI) / 3;
        ctx.fillRect(Math.cos(a) * 14, Math.sin(a) * 14, 3, 3);
      }
    }
    ctx.restore();

    ctx.fillStyle = '#5a3d4a';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(MACHINE_LABELS[part.kind], part.x, part.y + diskRadius(part) + 36);
    if (st) {
      ctx.fillStyle = st.satisfied ? '#2f9d78' : '#a15b68';
      ctx.fillText(`目标 ${part.targetRpm}转 ${dirLabel(part.targetDir)}`, part.x, part.y + diskRadius(part) + 52);
    }
  }

  function drawBelts(state) {
    const { world, angles } = state;
    for (const belt of world.parts.filter((p) => p.type === 'belt')) {
      const a = world.parts.find((p) => p.id === belt.a);
      const b = world.parts.find((p) => p.id === belt.b);
      if (!a || !b) continue;
      const tangents = beltTangents(a.x, a.y, a.radius, b.x, b.y, b.radius, belt.crossed);
      if (!tangents) continue;
      ctx.strokeStyle = belt.crossed ? '#c45d7a' : '#6b4a32';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (const t of tangents) {
        ctx.beginPath();
        ctx.moveTo(t.a.x, t.a.y);
        ctx.lineTo(t.b.x, t.b.y);
        ctx.stroke();
      }
      const mark = angles[a.id] || 0;
      ctx.fillStyle = '#f6d36b';
      const px = a.x + Math.cos(mark) * a.radius;
      const py = a.y + Math.sin(mark) * a.radius;
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCranks(state) {
    for (const crank of state.world.parts.filter((p) => p.type === 'crank')) {
      const mount = state.world.parts.find((p) => p.id === crank.mountId);
      if (!mount) continue;
      const angle = state.angles[mount.id] || 0;
      const px = mount.x + Math.cos(angle) * crank.length;
      const py = mount.y + Math.sin(angle) * crank.length;
      ctx.strokeStyle = '#8b74c9';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(mount.x, mount.y);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.fillStyle = '#f2a0b5';
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRods(state) {
    for (const rod of state.world.parts.filter((p) => p.type === 'rod')) {
      const ca = state.world.parts.find((p) => p.id === rod.a);
      const cb = state.world.parts.find((p) => p.id === rod.b);
      if (!ca || !cb) continue;
      const ma = state.world.parts.find((p) => p.id === ca.mountId);
      const mb = state.world.parts.find((p) => p.id === cb.mountId);
      if (!ma || !mb) continue;
      const angA = state.angles[ma.id] || 0;
      const pose = solveFollowerAngle(ma.x, ma.y, mb.x, mb.y, ca.length, cb.length, rod.length, angA, rod.crossed);
      ctx.strokeStyle = rod.crossed ? '#c45d7a' : '#5b4a78';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pose.pinAx, pose.pinAy);
      ctx.lineTo(pose.pinBx, pose.pinBy);
      ctx.stroke();
    }
  }

  function drawGhost(state) {
    if (!state.ghost) return;
    ctx.globalAlpha = 0.55;
    if (state.ghost.type === 'pulley') drawPulley(state.ghost, 0, true, state.ghostBad);
    else if (state.ghost.teeth) drawGear(state.ghost, 0, true, state.ghostMesh, state.ghostBad, { partsState: {}, machines: [] });
    ctx.globalAlpha = 1;
  }

  function drawPetals(v, time) {
    ctx.fillStyle = 'rgba(244, 160, 184, 0.7)';
    for (const p of petals) {
      const x = ((p.x + time * p.v) % (v.width + 20)) - 10;
      const y = (p.y + Math.sin(time + p.p) * 12 + time * 10) % (v.height + 20);
      ctx.beginPath();
      ctx.ellipse(x, y, p.s, p.s * 0.55, time + p.p, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  resize();
  return { resize, draw, screenToWorld, view };
}
