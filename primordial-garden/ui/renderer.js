import {
  CELL_SIZE,
  GRID_COLS,
  GRID_ROWS,
  SEASON_INFO,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  ZONE_FERTILE,
  ZONE_HARSH,
} from '../src/world.js';

function hsl(h, s, l, a = 1) {
  return `hsla(${h}, ${s}%, ${l}%, ${a})`;
}

function wrapHue(h) {
  return ((h % 360) + 360) % 360;
}

export class GardenRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.trails = new Map();
    this.particles = [];
    this.time = 0;
    this.resize();
    this.seedParticles(70);
  }

  resize() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    this.dpr = dpr;
    this.canvas.width = Math.round(WORLD_WIDTH * dpr);
    this.canvas.height = Math.round(WORLD_HEIGHT * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  seedParticles(count) {
    this.particles = [];
    for (let i = 0; i < count; i += 1) {
      this.particles.push({
        x: Math.random() * WORLD_WIDTH,
        y: Math.random() * WORLD_HEIGHT,
        r: 0.6 + Math.random() * 1.8,
        vx: -0.15 + Math.random() * 0.3,
        vy: -0.25 - Math.random() * 0.25,
        hue: 70 + Math.random() * 80,
        a: 0.15 + Math.random() * 0.4,
      });
    }
  }

  rememberTrail(creature) {
    let trail = this.trails.get(creature.id);
    if (!trail) {
      trail = [];
      this.trails.set(creature.id, trail);
    }
    trail.push({ x: creature.x, y: creature.y });
    if (trail.length > 10) trail.shift();
  }

  pruneTrails(world) {
    const live = new Set(world.living().map((c) => c.id));
    for (const id of this.trails.keys()) {
      if (!live.has(id)) this.trails.delete(id);
    }
  }

  draw(world, selectedId) {
    const ctx = this.ctx;
    this.time += 0.016;
    this.pruneTrails(world);

    this.drawBackdrop(world);
    this.drawZones(world);
    this.drawObstacles(world);
    this.drawFood(world);
    this.drawParticles(world);

    const living = world.living().slice().sort((a, b) => a.traits.size - b.traits.size);
    for (const creature of living) {
      this.rememberTrail(creature);
      this.drawTrail(creature);
    }
    for (const creature of living) {
      this.drawCreature(creature, creature.id === selectedId);
    }

    this.drawSeasonWash(world);
  }

  drawBackdrop(world) {
    const ctx = this.ctx;
    const season = world.season;
    const g = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    if (season === 'winter') {
      g.addColorStop(0, '#102028');
      g.addColorStop(1, '#0b1714');
    } else if (season === 'autumn') {
      g.addColorStop(0, '#1a2214');
      g.addColorStop(1, '#12180f');
    } else if (season === 'summer') {
      g.addColorStop(0, '#123026');
      g.addColorStop(1, '#0b1c16');
    } else {
      g.addColorStop(0, '#143328');
      g.addColorStop(1, '#0c1d17');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    ctx.save();
    ctx.globalAlpha = 0.08;
    for (let i = 0; i < 18; i += 1) {
      const x = ((i * 97 + this.time * 8) % (WORLD_WIDTH + 40)) - 20;
      ctx.fillStyle = '#d9ffe9';
      ctx.beginPath();
      ctx.ellipse(x, 40 + (i % 5) * 18, 50, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawZones(world) {
    const ctx = this.ctx;
    for (let cy = 0; cy < GRID_ROWS; cy += 1) {
      for (let cx = 0; cx < GRID_COLS; cx += 1) {
        const z = world.zones[cy * GRID_COLS + cx];
        if (!z) continue;
        const x = cx * CELL_SIZE;
        const y = cy * CELL_SIZE;
        if (z === ZONE_FERTILE) {
          ctx.fillStyle = 'rgba(92, 186, 112, 0.16)';
        } else if (z === ZONE_HARSH) {
          ctx.fillStyle = world.season === 'winter'
            ? 'rgba(140, 190, 220, 0.18)'
            : 'rgba(196, 150, 78, 0.16)';
        }
        ctx.fillRect(x, y, CELL_SIZE + 0.5, CELL_SIZE + 0.5);
      }
    }
  }

  drawObstacles(world) {
    const ctx = this.ctx;
    for (let cy = 0; cy < GRID_ROWS; cy += 1) {
      for (let cx = 0; cx < GRID_COLS; cx += 1) {
        if (!world.obstacles[cy * GRID_COLS + cx]) continue;
        const x = cx * CELL_SIZE;
        const y = cy * CELL_SIZE;
        const shade = 28 + ((cx * 13 + cy * 7) % 10);
        ctx.fillStyle = `rgb(${shade + 18}, ${shade + 22}, ${shade + 16})`;
        ctx.fillRect(x, y, CELL_SIZE + 0.4, CELL_SIZE + 0.4);
        ctx.fillStyle = 'rgba(180, 210, 190, 0.12)';
        ctx.fillRect(x + 1, y + 1, 3, 2);
      }
    }
  }

  drawFood(world) {
    const ctx = this.ctx;
    for (const food of world.foods) {
      const pulse = 0.75 + Math.sin(this.time * 3 + food.id) * 0.25;
      ctx.save();
      ctx.translate(food.x, food.y);
      ctx.shadowColor = hsl(food.hue, 80, 60, 0.8);
      ctx.shadowBlur = 10 * pulse;
      for (let i = 0; i < 5; i += 1) {
        const a = (Math.PI * 2 * i) / 5 + this.time * 0.4;
        ctx.fillStyle = hsl(food.hue + i * 6, 70, 62, 0.9);
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * 2.4, Math.sin(a) * 2.4, food.radius * 0.7, food.radius * 0.38, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = hsl(48, 90, 72, 0.95);
      ctx.beginPath();
      ctx.arc(0, 0, food.radius * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawParticles(world) {
    const ctx = this.ctx;
    const winter = world.season === 'winter';
    for (const p of this.particles) {
      p.x += p.vx + Math.sin(this.time + p.y * 0.01) * 0.12;
      p.y += winter ? Math.abs(p.vy) * 0.7 : p.vy;
      if (p.y < -4) p.y = WORLD_HEIGHT + 4;
      if (p.y > WORLD_HEIGHT + 4) p.y = -4;
      if (p.x < -4) p.x = WORLD_WIDTH + 4;
      if (p.x > WORLD_WIDTH + 4) p.x = -4;
      ctx.fillStyle = winter ? `rgba(220, 236, 255, ${p.a})` : hsl(p.hue, 70, 78, p.a);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawTrail(creature) {
    const trail = this.trails.get(creature.id);
    if (!trail || trail.length < 2) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 1; i < trail.length; i += 1) {
      const t = i / trail.length;
      ctx.strokeStyle = hsl(creature.traits.hue, 70, 62, 0.08 + t * 0.22);
      ctx.lineWidth = creature.traits.size * 0.28 * t;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawCreature(creature, selected) {
    const ctx = this.ctx;
    const { traits } = creature;
    const size = traits.size;
    const hue = wrapHue(traits.hue);
    const predator = creature.role === 'predator';
    const flap = Math.sin(this.time * (6 + traits.speed * 2) + creature.id) * 0.45;

    ctx.save();
    ctx.translate(creature.x, creature.y);
    ctx.rotate(creature.angle);

    ctx.shadowColor = hsl(hue, 85, 62, 0.85);
    ctx.shadowBlur = 12 + size * 0.4;

    // fins / wings
    ctx.fillStyle = hsl(hue + 18, 70, predator ? 42 : 62, 0.85);
    ctx.beginPath();
    ctx.ellipse(-size * 0.1, -size * 0.72, size * 0.55, size * (0.22 + flap * 0.08), -0.6, 0, Math.PI * 2);
    ctx.ellipse(-size * 0.1, size * 0.72, size * 0.55, size * (0.22 - flap * 0.08), 0.6, 0, Math.PI * 2);
    ctx.fill();

    // body
    const body = ctx.createRadialGradient(-size * 0.2, -size * 0.2, size * 0.1, 0, 0, size);
    body.addColorStop(0, hsl(hue, 70, predator ? 58 : 78, 0.98));
    body.addColorStop(1, hsl(hue + (predator ? -12 : 16), 65, predator ? 32 : 48, 0.96));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, size * (predator ? 1.15 : 1), size * (predator ? 0.72 : 0.86), 0, 0, Math.PI * 2);
    ctx.fill();

    // belly
    ctx.fillStyle = hsl(hue + 30, 50, 86, 0.35);
    ctx.beginPath();
    ctx.ellipse(size * 0.05, size * 0.12, size * 0.55, size * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();

    // horns or antennae from sense / diet
    ctx.strokeStyle = hsl(hue - 10, 40, 88, 0.9);
    ctx.lineWidth = Math.max(1.1, size * 0.08);
    ctx.lineCap = 'round';
    const horn = 0.35 + traits.sense / 180 + traits.diet * 0.35;
    if (predator) {
      ctx.beginPath();
      ctx.moveTo(size * 0.35, -size * 0.28);
      ctx.lineTo(size * (0.7 + horn * 0.4), -size * (0.7 + horn * 0.2));
      ctx.moveTo(size * 0.35, size * 0.28);
      ctx.lineTo(size * (0.7 + horn * 0.4), size * (0.7 + horn * 0.2));
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(size * 0.2, -size * 0.2);
      ctx.quadraticCurveTo(size * 0.55, -size * horn, size * 0.15, -size * (0.7 + horn * 0.3));
      ctx.moveTo(size * 0.2, size * 0.2);
      ctx.quadraticCurveTo(size * 0.55, size * horn, size * 0.15, size * (0.7 + horn * 0.3));
      ctx.stroke();
      ctx.fillStyle = hsl(hue + 40, 80, 70, 0.95);
      ctx.beginPath();
      ctx.arc(size * 0.15, -size * (0.7 + horn * 0.3), 1.5, 0, Math.PI * 2);
      ctx.arc(size * 0.15, size * (0.7 + horn * 0.3), 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // tail
    ctx.strokeStyle = hsl(hue, 60, 55, 0.8);
    ctx.beginPath();
    ctx.moveTo(-size * 0.9, 0);
    ctx.quadraticCurveTo(-size * 1.3, flap * size * 0.4, -size * 1.55, flap * size * 0.15);
    ctx.stroke();

    ctx.shadowBlur = 0;

    // anime eyes
    const eyeX = size * 0.38;
    const eyeY = size * 0.22;
    this.drawEye(ctx, eyeX, -eyeY, size, predator);
    this.drawEye(ctx, eyeX, eyeY, size, predator);

    // blush
    if (!predator) {
      ctx.fillStyle = 'rgba(255, 140, 150, 0.35)';
      ctx.beginPath();
      ctx.ellipse(size * 0.18, -size * 0.38, size * 0.16, size * 0.08, 0, 0, Math.PI * 2);
      ctx.ellipse(size * 0.18, size * 0.38, size * 0.16, size * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (selected) {
      ctx.strokeStyle = 'rgba(255, 236, 170, 0.95)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, size + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  drawEye(ctx, x, y, size, predator) {
    const ew = Math.max(2.1, size * 0.2);
    const eh = Math.max(2.4, size * (predator ? 0.16 : 0.24));
    ctx.fillStyle = '#f7fbff';
    ctx.beginPath();
    ctx.ellipse(x, y, ew, eh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = predator ? '#3a1020' : '#163028';
    ctx.beginPath();
    ctx.ellipse(x + ew * 0.15, y, ew * 0.55, eh * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + ew * 0.28, y - eh * 0.25, Math.max(0.7, ew * 0.22), 0, Math.PI * 2);
    ctx.fill();
  }

  drawSeasonWash(world) {
    const ctx = this.ctx;
    const info = SEASON_INFO[world.season];
    ctx.save();
    if (world.season === 'winter') {
      ctx.fillStyle = 'rgba(170, 210, 230, 0.08)';
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    } else if (world.season === 'autumn') {
      ctx.fillStyle = 'rgba(210, 140, 60, 0.06)';
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    }
    ctx.fillStyle = 'rgba(232, 200, 114, 0.9)';
    ctx.font = '12px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(`${info.name} · ${world.seasonEnabled ? '季节流转' : '季节锁定'}`, 12, 20);
    ctx.restore();
  }

  canvasPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * WORLD_WIDTH;
    const y = ((event.clientY - rect.top) / rect.height) * WORLD_HEIGHT;
    return { x, y };
  }

  exportPng() {
    return this.canvas.toDataURL('image/png');
  }
}
