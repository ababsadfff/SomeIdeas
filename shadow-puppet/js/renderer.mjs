import { forwardKinematics, JOINT_IDS } from './kinematics.mjs';
import { PUPPET_TYPES } from './puppets.mjs';

export const STAGE_WIDTH = 960;
export const STAGE_HEIGHT = 540;

function hash(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function rgba(rgb, a = 1) {
  return `rgba(${rgb[0] | 0}, ${rgb[1] | 0}, ${rgb[2] | 0}, ${a})`;
}

function drawSky(ctx, top, bottom) {
  const g = ctx.createLinearGradient(0, 0, 0, STAGE_HEIGHT);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
}

function drawBambooMoon(ctx) {
  drawSky(ctx, '#1a2744', '#2c3d38');
  ctx.fillStyle = 'rgba(232, 226, 196, 0.92)';
  ctx.beginPath();
  ctx.arc(710, 92, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(26, 39, 68, 0.28)';
  ctx.beginPath();
  ctx.arc(728, 84, 40, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1b2a28';
  ctx.beginPath();
  ctx.moveTo(0, 360);
  ctx.quadraticCurveTo(180, 300, 340, 350);
  ctx.quadraticCurveTo(520, 400, 700, 330);
  ctx.quadraticCurveTo(840, 290, 960, 340);
  ctx.lineTo(960, 540);
  ctx.lineTo(0, 540);
  ctx.fill();

  for (let i = 0; i < 14; i += 1) {
    const x = 40 + i * 68 + (i % 3) * 8;
    const h = 280 + (i % 5) * 18;
    ctx.strokeStyle = i % 2 ? '#1f3b2c' : '#274a36';
    ctx.lineWidth = 7 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(x, 540);
    ctx.quadraticCurveTo(x + 10, 540 - h * 0.5, x - 6, 540 - h);
    ctx.stroke();
    ctx.fillStyle = 'rgba(46, 92, 64, 0.85)';
    for (let k = 0; k < 5; k += 1) {
      const ly = 540 - h + 30 + k * 38;
      ctx.beginPath();
      ctx.ellipse(x + (k % 2 ? 16 : -14), ly, 18, 6, k % 2 ? 0.6 : -0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = 'rgba(180, 210, 196, 0.12)';
  ctx.fillRect(0, 400, 960, 140);
}

function drawTownLanterns(ctx) {
  drawSky(ctx, '#3d2a52', '#6a4450');
  ctx.fillStyle = '#1a1218';
  const roofs = [0, 140, 280, 430, 590, 740, 880];
  roofs.forEach((x, i) => {
    const w = 150 + (i % 3) * 20;
    const h = 150 + (i % 4) * 18;
    ctx.fillRect(x, 540 - h, w, h);
    ctx.beginPath();
    ctx.moveTo(x - 12, 540 - h);
    ctx.lineTo(x + w / 2, 540 - h - 36);
    ctx.lineTo(x + w + 12, 540 - h);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 186, 92, 0.35)';
    ctx.fillRect(x + 28, 540 - h + 40, 22, 28);
    ctx.fillRect(x + 78, 540 - h + 40, 22, 28);
    ctx.fillStyle = '#1a1218';
  });

  for (let i = 0; i < 7; i += 1) {
    const x = 80 + i * 130;
    ctx.strokeStyle = '#3a2418';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 78);
    ctx.stroke();
    ctx.fillStyle = i % 2 ? '#e25a3a' : '#f0b24a';
    ctx.beginPath();
    ctx.ellipse(x, 104, 16, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 220, 140, 0.35)';
    ctx.beginPath();
    ctx.arc(x, 104, 28, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#2a201c';
  ctx.fillRect(0, 470, 960, 70);
  ctx.strokeStyle = 'rgba(255, 214, 150, 0.12)';
  for (let x = 0; x < 960; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 470);
    ctx.lineTo(x + 20, 540);
    ctx.stroke();
  }
}

function drawCloudPavilion(ctx) {
  drawSky(ctx, '#7ea0c4', '#e4c8a0');
  ctx.fillStyle = '#5a7088';
  ctx.beginPath();
  ctx.moveTo(0, 310);
  ctx.lineTo(150, 168);
  ctx.lineTo(270, 250);
  ctx.lineTo(430, 118);
  ctx.lineTo(610, 246);
  ctx.lineTo(790, 142);
  ctx.lineTo(960, 230);
  ctx.lineTo(960, 540);
  ctx.lineTo(0, 540);
  ctx.fill();
  ctx.fillStyle = '#3f5568';
  ctx.beginPath();
  ctx.moveTo(0, 360);
  ctx.lineTo(220, 250);
  ctx.lineTo(400, 340);
  ctx.lineTo(620, 230);
  ctx.lineTo(960, 330);
  ctx.lineTo(960, 540);
  ctx.lineTo(0, 540);
  ctx.fill();

  ctx.fillStyle = 'rgba(248, 244, 234, 0.62)';
  for (let i = 0; i < 10; i += 1) {
    const y = 268 + (i % 5) * 18;
    ctx.beginPath();
    ctx.ellipse(40 + i * 100, y, 120, 24, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#2f4a38';
  for (let i = 0; i < 6; i += 1) {
    const x = 70 + i * 150;
    ctx.beginPath();
    ctx.moveTo(x, 430);
    ctx.lineTo(x + 18, 330);
    ctx.lineTo(x + 36, 430);
    ctx.fill();
  }

  ctx.fillStyle = '#6b3a2a';
  ctx.fillRect(430, 248, 100, 78);
  ctx.fillStyle = '#9a3428';
  ctx.beginPath();
  ctx.moveTo(404, 250);
  ctx.lineTo(480, 206);
  ctx.lineTo(556, 250);
  ctx.fill();
  ctx.fillStyle = '#d8b46a';
  ctx.fillRect(424, 246, 112, 6);
  ctx.fillStyle = '#3a2418';
  ctx.fillRect(468, 286, 24, 40);
  ctx.fillStyle = '#c9a15a';
  ctx.fillRect(438, 268, 16, 18);
  ctx.fillRect(506, 268, 16, 18);
  ctx.fillStyle = '#5a4030';
  ctx.fillRect(392, 324, 176, 12);
  ctx.fillStyle = '#6a8a62';
  ctx.fillRect(0, 430, 960, 110);
}

function drawLotusBridge(ctx) {
  drawSky(ctx, '#7aa0b8', '#c9d8b8');
  ctx.fillStyle = '#3d6a62';
  ctx.fillRect(0, 300, 960, 240);
  ctx.fillStyle = 'rgba(90, 150, 140, 0.45)';
  for (let i = 0; i < 18; i += 1) {
    ctx.beginPath();
    ctx.ellipse(40 + i * 54, 360 + (i % 3) * 28, 34, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#d9788a';
  for (let i = 0; i < 6; i += 1) {
    const x = 90 + i * 70;
    const y = 348 + (i % 2) * 20;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = '#6b4a32';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(250, 400);
  ctx.quadraticCurveTo(480, 250, 710, 400);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(250, 400);
  ctx.quadraticCurveTo(480, 268, 710, 400);
  ctx.stroke();
  ctx.fillStyle = '#5a3c28';
  ctx.fillRect(236, 396, 22, 70);
  ctx.fillRect(702, 396, 22, 70);
}

const BACKDROP_DRAW = {
  bambooMoon: drawBambooMoon,
  townLanterns: drawTownLanterns,
  cloudPavilion: drawCloudPavilion,
  lotusBridge: drawLotusBridge,
};

function drawParchment(ctx) {
  ctx.fillStyle = 'rgba(255, 236, 196, 0.16)';
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  ctx.fillStyle = 'rgba(90, 60, 30, 0.05)';
  for (let i = 0; i < 220; i += 1) {
    const x = hash(i, 2) * STAGE_WIDTH;
    const y = hash(i, 9) * STAGE_HEIGHT;
    ctx.fillRect(x, y, 1.4, 1.4);
  }
}

function capsule(ctx, x1, y1, x2, y2, r1, r2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  ctx.beginPath();
  ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
  ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
  ctx.arc(x2, y2, r2, Math.atan2(ny, nx), Math.atan2(-ny, -nx));
  ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
  ctx.arc(x1, y1, r1, Math.atan2(-ny, -nx), Math.atan2(ny, nx));
  ctx.closePath();
}

function drawBone(ctx, joint, r1, r2, fill, stroke) {
  if (!joint || joint.length <= 0) return;
  capsule(ctx, joint.x, joint.y, joint.tipX, joint.tipY, r1, r2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawCutouts(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHead(ctx, puppet, fk, style) {
  const head = fk.head;
  const s = puppet.scale;
  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(head.angle + Math.PI / 2);
  ctx.fillStyle = style.fill;
  ctx.strokeStyle = style.shade;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, -12 * s, 15 * s, 17 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = style.shade;
  if (puppet.type === 'hero') {
    ctx.beginPath();
    ctx.moveTo(-12 * s, -16 * s);
    ctx.quadraticCurveTo(0, -34 * s, 12 * s, -16 * s);
    ctx.lineTo(8 * s, -12 * s);
    ctx.quadraticCurveTo(0, -20 * s, -8 * s, -12 * s);
    ctx.fill();
    ctx.fillRect(-2 * s, -36 * s, 4 * s, 10 * s);
  } else if (puppet.type === 'fairy') {
    ctx.beginPath();
    ctx.ellipse(0, -22 * s, 16 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -30 * s, 6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = style.accent;
    ctx.fillRect(-10 * s, -18 * s, 20 * s, 3 * s);
  } else if (puppet.type === 'fox') {
    ctx.beginPath();
    ctx.moveTo(-12 * s, -16 * s);
    ctx.lineTo(-16 * s, -34 * s);
    ctx.lineTo(-4 * s, -20 * s);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(12 * s, -16 * s);
    ctx.lineTo(16 * s, -34 * s);
    ctx.lineTo(4 * s, -20 * s);
    ctx.fill();
    ctx.fillStyle = style.accent;
    ctx.beginPath();
    ctx.moveTo(-4 * s, -6 * s);
    ctx.lineTo(0, 2 * s);
    ctx.lineTo(4 * s, -6 * s);
    ctx.fill();
  } else {
    ctx.fillStyle = style.shade;
    ctx.fillRect(-14 * s, -26 * s, 28 * s, 8 * s);
    ctx.fillRect(-8 * s, -32 * s, 16 * s, 8 * s);
  }

  ctx.fillStyle = 'rgba(20, 12, 10, 0.85)';
  ctx.beginPath();
  ctx.arc(-4.5 * s, -12 * s, 1.6 * s, 0, Math.PI * 2);
  ctx.arc(4.5 * s, -12 * s, 1.6 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawProp(ctx, puppet, fk, style) {
  const prop = fk.prop;
  if (!prop || prop.length <= 0) return;
  const s = puppet.scale;
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.rotate(prop.angle);
  ctx.fillStyle = style.accent;
  ctx.strokeStyle = style.shade;
  ctx.lineWidth = 1.3;
  if (puppet.type === 'hero') {
    ctx.fillRect(0, -2.2 * s, 40 * s, 4.4 * s);
    ctx.fillStyle = style.trim;
    ctx.fillRect(-4 * s, -6 * s, 6 * s, 12 * s);
  } else if (puppet.type === 'fairy') {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 22 * s, -0.9, 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = style.trim;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(i * 0.28) * 22 * s, Math.sin(i * 0.28) * 22 * s);
      ctx.stroke();
    }
  } else if (puppet.type === 'fox') {
    ctx.beginPath();
    ctx.arc(10 * s, 0, 6 * s, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#e25a3a';
    ctx.beginPath();
    ctx.ellipse(12 * s, 8 * s, 8 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = style.trim;
    ctx.beginPath();
    ctx.moveTo(12 * s, -4 * s);
    ctx.lineTo(12 * s, 0);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 210, 120, 0.45)';
    ctx.beginPath();
    ctx.arc(12 * s, 8 * s, 16 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRobe(ctx, puppet, fk, style) {
  const s = puppet.scale;
  const hip = fk.torso;
  const neck = { x: fk.torso.tipX, y: fk.torso.tipY };
  ctx.save();
  ctx.fillStyle = style.fill;
  ctx.strokeStyle = style.shade;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(neck.x - 16 * s, neck.y);
  ctx.lineTo(neck.x + 16 * s, neck.y);
  ctx.lineTo(hip.x + 22 * s, hip.y + 18 * s);
  ctx.quadraticCurveTo(hip.x, hip.y + 28 * s, hip.x - 22 * s, hip.y + 18 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  drawCutouts(ctx, (hip.x + neck.x) / 2, (hip.y + neck.y) / 2 + 6 * s, 16 * s, 'rgba(255, 230, 180, 0.18)');
  ctx.fillStyle = style.accent;
  ctx.fillRect(neck.x - 14 * s, neck.y + 8 * s, 28 * s, 4 * s);
  ctx.restore();
}

export function drawPuppet(ctx, puppet, selected = false) {
  const fk = forwardKinematics(puppet);
  const style = PUPPET_TYPES[puppet.type] || PUPPET_TYPES.scholar;
  const s = puppet.scale;
  const fill = style.fill;
  const shade = style.shade;

  ctx.save();
  ctx.globalAlpha = 0.96;

  if (puppet.type === 'fox') {
    drawBone(ctx, fk.tail, 8 * s, 3 * s, fill, shade);
  }

  drawBone(ctx, fk.leftUpperLeg, 7 * s, 6 * s, fill, shade);
  drawBone(ctx, fk.leftLowerLeg, 6 * s, 4.5 * s, fill, shade);
  drawBone(ctx, fk.leftUpperArm, 6.5 * s, 5.5 * s, fill, shade);
  drawBone(ctx, fk.leftLowerArm, 5.5 * s, 4.5 * s, fill, shade);

  drawRobe(ctx, puppet, fk, style);
  drawBone(ctx, fk.torso, 11 * s, 9 * s, fill, shade);

  drawBone(ctx, fk.rightUpperLeg, 7.2 * s, 6 * s, fill, shade);
  drawBone(ctx, fk.rightLowerLeg, 6 * s, 4.5 * s, fill, shade);
  drawBone(ctx, fk.rightUpperArm, 6.5 * s, 5.5 * s, fill, shade);
  drawBone(ctx, fk.rightLowerArm, 5.5 * s, 4.5 * s, fill, shade);

  if (puppet.type === 'fairy') {
    drawBone(ctx, fk.leftLowerArm, 10 * s, 12 * s, 'rgba(244, 180, 196, 0.55)', shade);
    drawBone(ctx, fk.rightLowerArm, 10 * s, 12 * s, 'rgba(244, 180, 196, 0.55)', shade);
  }

  drawHead(ctx, puppet, fk, style);
  drawProp(ctx, puppet, fk, style);

  ctx.fillStyle = shade;
  for (const id of JOINT_IDS) {
    const j = fk[id];
    if (!j || (j.length === 0 && id !== 'torso')) continue;
    ctx.beginPath();
    ctx.arc(j.x, j.y, 2.4 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  if (selected) {
    ctx.strokeStyle = 'rgba(255, 214, 120, 0.95)';
    ctx.fillStyle = 'rgba(255, 236, 180, 0.95)';
    ctx.lineWidth = 1.5;
    for (const id of JOINT_IDS) {
      const j = fk[id];
      if (!j || (j.length === 0 && id !== 'torso' && id !== 'prop')) continue;
      ctx.beginPath();
      ctx.arc(j.x, j.y, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
  return fk;
}

function drawLighting(ctx, lighting) {
  const lx = lighting.x * STAGE_WIDTH;
  const ly = lighting.y * STAGE_HEIGHT;
  ctx.fillStyle = rgba(lighting.ambient, 0.2);
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  ctx.fillStyle = rgba(lighting.color, 0.1 * lighting.intensity);
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

  const glow = ctx.createRadialGradient(lx, ly, 16, lx, ly, 460);
  glow.addColorStop(0, rgba(lighting.color, 0.5 * lighting.intensity));
  glow.addColorStop(0.4, rgba(lighting.color, 0.2 * lighting.intensity));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
}

function drawVignette(ctx, lighting) {
  const vig = ctx.createRadialGradient(
    STAGE_WIDTH / 2, STAGE_HEIGHT / 2, 180,
    STAGE_WIDTH / 2, STAGE_HEIGHT / 2, 540,
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, `rgba(12, 6, 4, ${Math.min(0.55, lighting.vignette * 0.7)})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
}

function drawSubtitle(ctx, text) {
  if (!text) return;
  ctx.fillStyle = 'rgba(18, 10, 8, 0.55)';
  ctx.fillRect(70, STAGE_HEIGHT - 62, STAGE_WIDTH - 140, 42);
  ctx.strokeStyle = 'rgba(232, 196, 112, 0.45)';
  ctx.strokeRect(70, STAGE_HEIGHT - 62, STAGE_WIDTH - 140, 42);
  ctx.fillStyle = '#fff4dc';
  ctx.font = '22px "Noto Serif CJK SC", "Source Han Serif SC", "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, STAGE_WIDTH / 2, STAGE_HEIGHT - 41, STAGE_WIDTH - 170);
}

function drawLightHandle(ctx, lighting) {
  const x = lighting.x * STAGE_WIDTH;
  const y = lighting.y * STAGE_HEIGHT;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 230, 170, 0.9)';
  ctx.fillStyle = rgba(lighting.color, 0.9);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function renderStage(ctx, scene, options = {}) {
  const backdrop = BACKDROP_DRAW[scene.backdrop] || drawBambooMoon;
  backdrop(ctx);
  drawParchment(ctx);
  drawLighting(ctx, scene.lighting);

  const puppets = [...(scene.puppets || [])].sort((a, b) => (a.layer || 0) - (b.layer || 0));
  const transforms = {};
  for (const puppet of puppets) {
    transforms[puppet.id] = drawPuppet(ctx, puppet, puppet.id === options.selectedId);
  }

  drawVignette(ctx, scene.lighting);
  if (options.showLightHandle) drawLightHandle(ctx, scene.lighting);
  drawSubtitle(ctx, scene.subtitle);
  return transforms;
}

export function canvasPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
  const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
  return { x, y };
}

export function hitLight(lighting, x, y, radius = 16) {
  const lx = lighting.x * STAGE_WIDTH;
  const ly = lighting.y * STAGE_HEIGHT;
  return Math.hypot(lx - x, ly - y) <= radius;
}
