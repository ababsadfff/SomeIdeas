/**
 * 程序化像素村落渲染器。全部图形在 Canvas 上绘制，无外部图片。
 */

import { classifyCell } from './engine.mjs';
import {
  hash2,
  seasonPalette,
  shadeHex,
  skyColors,
  wrapHour,
} from './palette.mjs';

export const TILE = 16;
export const SKY_H = 56;

function px(ctx, x, y, color, s = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, s, s);
}

function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function drawSprite(ctx, ox, oy, rows, pal) {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch !== '.' && ch !== ' ' && pal[ch]) px(ctx, ox + x, oy + y, pal[ch]);
    }
  }
}

const VILLAGER_A = [
  '..hh..',
  '.hhhh.',
  '.hffh.',
  '..ff..',
  '.cccc.',
  'c.cc.c',
  '..c.c.',
  '.b..b.',
];

const VILLAGER_B = [
  '..hh..',
  '.hhhh.',
  '.hffh.',
  '..ff..',
  '.cccc.',
  'c.cc.c',
  '.c..c.',
  'b....b',
];

const HAIR = ['#3a2418', '#6a3a22', '#1a1a22', '#c45a3a', '#d4b06a', '#4a3060'];
const CLOTH = ['#d4546a', '#3d7ea6', '#e0a040', '#5a8f5a', '#8a5aaa', '#c45c3e'];

export class VillageRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.villagers = [];
    this.fireflies = [];
    this.particles = [];
    this.time = 0;
  }

  resize(world) {
    const w = world.width * TILE;
    const h = SKY_H + world.height * TILE;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.ctx.imageSmoothingEnabled = false;
    }
  }

  syncLife(world, dt) {
    this.time += dt;
    this.syncVillagers(world);
    this.syncFireflies(world);
    this.stepVillagers(world, dt);
    this.stepFireflies(dt);
    this.stepParticles(dt);
  }

  syncVillagers(world) {
    const pop = world.population();
    const target = Math.max(0, Math.min(28, Math.round(pop / 4)));
    while (this.villagers.length < target) {
      const spawn = this.randomLiveTile(world) || { x: 1, y: 1 };
      this.villagers.push({
        x: spawn.x + 0.5,
        y: spawn.y + 0.5,
        tx: spawn.x + 0.5,
        ty: spawn.y + 0.5,
        speed: 0.55 + Math.random() * 0.45,
        hair: HAIR[this.villagers.length % HAIR.length],
        cloth: CLOTH[this.villagers.length % CLOTH.length],
        phase: Math.random() * Math.PI * 2,
      });
    }
    if (this.villagers.length > target) this.villagers.length = target;
  }

  syncFireflies(world) {
    const target = 18;
    while (this.fireflies.length < target) {
      this.fireflies.push({
        x: Math.random() * world.width,
        y: Math.random() * world.height,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.3,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  randomLiveTile(world) {
    const lives = [];
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        if (world.isAlive(x, y) || world.getTrail(x, y) > 0) lives.push({ x, y });
      }
    }
    if (!lives.length) return null;
    return lives[(Math.random() * lives.length) | 0];
  }

  pickTarget(world, v) {
    const options = [];
    const cx = Math.floor(v.x);
    const cy = Math.floor(v.y);
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const pos = world.normalize(cx + dx, cy + dy);
        if (!pos) continue;
        const [x, y] = pos;
        if (world.isAlive(x, y) || world.getTrail(x, y) > 2) {
          options.push({ x: x + 0.3 + Math.random() * 0.4, y: y + 0.4 + Math.random() * 0.4 });
        }
      }
    }
    if (!options.length) {
      const fallback = this.randomLiveTile(world);
      if (fallback) return { x: fallback.x + 0.5, y: fallback.y + 0.5 };
      return { x: v.x, y: v.y };
    }
    return options[(Math.random() * options.length) | 0];
  }

  stepVillagers(world, dt) {
    for (const v of this.villagers) {
      const dx = v.tx - v.x;
      const dy = v.ty - v.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.08) {
        const next = this.pickTarget(world, v);
        v.tx = next.x;
        v.ty = next.y;
      } else {
        const step = v.speed * dt;
        v.x += (dx / dist) * Math.min(step, dist);
        v.y += (dy / dist) * Math.min(step, dist);
      }
      if (world.wrap) {
        v.x = ((v.x % world.width) + world.width) % world.width;
        v.y = ((v.y % world.height) + world.height) % world.height;
      } else {
        v.x = Math.max(0.1, Math.min(world.width - 0.1, v.x));
        v.y = Math.max(0.1, Math.min(world.height - 0.1, v.y));
      }
      v.phase += dt * 8;
    }
  }

  stepFireflies(dt) {
    for (const f of this.fireflies) {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.phase += dt * 3;
      if (Math.random() < 0.02) {
        f.vx = (Math.random() - 0.5) * 0.5;
        f.vy = (Math.random() - 0.5) * 0.4;
      }
    }
  }

  burst(x, y, color) {
    for (let i = 0; i < 6; i++) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 18,
        vy: -Math.random() * 16,
        life: 0.5 + Math.random() * 0.3,
        color,
      });
    }
  }

  stepParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 28 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  draw(world, view) {
    this.resize(world);
    const ctx = this.ctx;
    const pal = seasonPalette(view.season);
    const sky = skyColors(view.timeOfDay, view.season);
    this.drawSky(ctx, world, view, sky);
    this.drawGround(ctx, world, pal, sky, view.season);
    this.drawTiles(ctx, world, pal, sky, view);
    this.drawLanternGlow(ctx, world, pal, sky);
    this.drawVillagers(ctx, sky);
    this.drawFireflies(ctx, world, sky);
    this.drawParticles(ctx);
    this.drawNightWash(ctx, world, sky);
    if (view.hover) this.drawHover(ctx, view.hover, view.brush, view.erase);
  }

  drawSky(ctx, world, view, sky) {
    const w = world.width * TILE;
    const g = ctx.createLinearGradient(0, 0, 0, SKY_H);
    g.addColorStop(0, sky.top);
    g.addColorStop(1, sky.bot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, SKY_H);

    if (sky.nightness > 0.2) {
      ctx.globalAlpha = sky.nightness;
      for (let i = 0; i < 40; i++) {
        const sx = (hash2(i, 3) * w) | 0;
        const sy = (hash2(i, 9) * (SKY_H - 10)) | 0;
        px(ctx, sx, sy, i % 5 === 0 ? '#fff6c8' : '#ffffff');
      }
      ctx.globalAlpha = 1;
    }

    const hour = wrapHour(view.timeOfDay);
    if (sky.sunVisible) {
      const t = (hour - 5.5) / 13.7;
      const sx = 20 + t * (w - 50);
      const sy = 38 - Math.sin(Math.max(0, Math.min(1, t)) * Math.PI) * 26;
      rect(ctx, sx, sy, 10, 10, '#ffe08a');
      rect(ctx, sx + 2, sy + 2, 6, 6, '#fff4c0');
      ctx.globalAlpha = 0.25;
      rect(ctx, sx - 3, sy - 3, 16, 16, '#ffe08a');
      ctx.globalAlpha = 1;
    }
    if (sky.moonVisible) {
      const t = hour >= 18.5 ? (hour - 18.5) / 11.7 : (hour + 5.5) / 11.7;
      const mx = 24 + Math.max(0, Math.min(1, t)) * (w - 56);
      const my = 16;
      rect(ctx, mx, my, 9, 9, '#e8eef8');
      rect(ctx, mx + 3, my + 1, 6, 6, sky.top);
    }

    if (view.season === 'spring' || view.season === 'summer') {
      this.drawCloud(ctx, ((this.time * 6) % (w + 40)) - 20, 12, '#ffffffaa');
      this.drawCloud(ctx, ((this.time * 4 + 80) % (w + 50)) - 24, 22, '#ffffff88');
    } else if (view.season === 'winter') {
      ctx.globalAlpha = 0.7;
      for (let i = 0; i < 24; i++) {
        const sx = ((hash2(i, 1) * w + this.time * 12) % w) | 0;
        const sy = ((hash2(i, 2) * SKY_H + this.time * 18) % SKY_H) | 0;
        px(ctx, sx, sy, '#ffffff');
      }
      ctx.globalAlpha = 1;
    }
  }

  drawCloud(ctx, x, y, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y + 3, 22, 6);
    ctx.fillRect(x + 4, y, 12, 5);
    ctx.fillRect(x + 8, y + 6, 10, 4);
  }

  drawGround(ctx, world, pal, sky, season) {
    const ctx2 = this.ctx;
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        const ox = x * TILE;
        const oy = SKY_H + y * TILE;
        const n = hash2(x, y);
        const grass = shadeHex(pal.grass[(n * pal.grass.length) | 0], sky.ambient);
        rect(ctx2, ox, oy, TILE, TILE, grass);
        if (n > 0.82) {
          px(ctx2, ox + ((n * 13) | 0), oy + ((n * 11) | 0), shadeHex(pal.grassDark, sky.ambient));
        }
        if (season !== 'winter' && n > 0.93) {
          px(ctx2, ox + 4, oy + 10, shadeHex(pal.flower[(n * 10) % pal.flower.length | 0], sky.ambient));
        }
        if (season === 'winter' && n > 0.7) {
          px(ctx2, ox + 3, oy + 5, shadeHex(pal.snow, sky.ambient));
          px(ctx2, ox + 11, oy + 12, shadeHex(pal.snow, sky.ambient));
        }
      }
    }
  }

  drawTiles(ctx, world, pal, sky, view) {
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        const kind = classifyCell(world, x, y);
        const ox = x * TILE;
        const oy = SKY_H + y * TILE;
        if (kind === 'path') this.drawPath(ctx, ox, oy, pal, sky, world.getTrail(x, y));
        else if (kind !== 'empty') this.drawKind(ctx, world, x, y, ox, oy, kind, pal, sky, view);
      }
    }
  }

  drawPath(ctx, ox, oy, pal, sky, trail) {
    const a = 0.35 + (trail / 10) * 0.5;
    ctx.globalAlpha = a;
    rect(ctx, ox + 2, oy + 6, 12, 6, shadeHex(pal.path, sky.ambient));
    rect(ctx, ox + 4, oy + 5, 8, 8, shadeHex(pal.dirt, sky.ambient));
    ctx.globalAlpha = 1;
  }

  neighborHouse(world, x, y) {
    if (!world.isAlive(x, y)) return false;
    const kind = classifyCell(world, x, y);
    return kind === 'cottage' || kind === 'manor' || kind === 'tent' || kind === 'garden';
  }

  drawKind(ctx, world, x, y, ox, oy, kind, pal, sky, view) {
    const n = hash2(x + 3, y + 7);
    const age = world.getAge(x, y);
    if (kind === 'sapling' || kind === 'young-tree' || kind === 'tree') {
      this.drawTree(ctx, ox, oy, pal, sky, view.season, kind, n);
    } else if (kind === 'tent') {
      this.drawTent(ctx, ox, oy, pal, sky, n);
    } else if (kind === 'garden') {
      this.drawGarden(ctx, ox, oy, pal, sky, view.season, n);
    } else if (kind === 'lantern') {
      this.drawLanternPost(ctx, ox, oy, pal, sky, true);
    } else {
      this.drawCottage(ctx, world, x, y, ox, oy, pal, sky, kind === 'manor', n, age);
    }
  }

  drawTree(ctx, ox, oy, pal, sky, season, kind, n) {
    const trunk = shadeHex(pal.trunk, sky.ambient);
    const leaf = shadeHex(pal.leaf[(n * pal.leaf.length) | 0], sky.ambient);
    const leaf2 = shadeHex(pal.leaf[((n * 7) | 0) % pal.leaf.length], sky.ambient);
    rect(ctx, ox + 7, oy + 10, 2, 5, trunk);
    if (kind === 'sapling') {
      rect(ctx, ox + 6, oy + 8, 4, 3, leaf);
      px(ctx, ox + 7, oy + 7, leaf2);
      return;
    }
    const h = kind === 'tree' ? 8 : 6;
    rect(ctx, ox + 4, oy + 12 - h, 8, h - 1, leaf);
    rect(ctx, ox + 3, oy + 13 - h, 10, 3, leaf2);
    rect(ctx, ox + 5, oy + 10 - h, 6, 3, leaf);
    if (season === 'spring') {
      px(ctx, ox + 5, oy + 6, '#ffd0e4');
      px(ctx, ox + 10, oy + 8, '#ffe0ee');
    }
    if (season === 'winter') {
      rect(ctx, ox + 4, oy + 5, 8, 2, shadeHex('#f4fbff', sky.ambient));
    }
  }

  drawTent(ctx, ox, oy, pal, sky, n) {
    const cloth = shadeHex(n > 0.5 ? '#e8c070' : '#d47858', sky.ambient);
    const dark = shadeHex('#8a5030', sky.ambient);
    rect(ctx, ox + 3, oy + 8, 10, 6, cloth);
    rect(ctx, ox + 4, oy + 6, 8, 3, cloth);
    rect(ctx, ox + 6, oy + 4, 4, 3, cloth);
    rect(ctx, ox + 7, oy + 10, 2, 4, dark);
    px(ctx, ox + 8, oy + 3, shadeHex('#f0d080', sky.ambient));
  }

  drawGarden(ctx, ox, oy, pal, sky, season, n) {
    rect(ctx, ox + 1, oy + 8, 14, 7, shadeHex(pal.dirt, sky.ambient));
    rect(ctx, ox + 2, oy + 9, 12, 5, shadeHex(pal.grassDark, sky.ambient));
    for (let i = 0; i < 5; i++) {
      const fx = ox + 3 + ((n * 10 + i * 3) % 10);
      const fy = oy + 9 + (i % 3);
      px(ctx, fx, fy, shadeHex(pal.flower[i % pal.flower.length], sky.ambient));
    }
    if (season === 'winter') {
      rect(ctx, ox + 2, oy + 8, 12, 1, shadeHex(pal.snow, sky.ambient));
    }
    rect(ctx, ox + 7, oy + 4, 2, 5, shadeHex(pal.trunk, sky.ambient));
    rect(ctx, ox + 5, oy + 3, 6, 3, shadeHex(pal.leaf[0], sky.ambient));
  }

  drawCottage(ctx, world, x, y, ox, oy, pal, sky, manor, n, age) {
    const left = this.neighborHouse(world, x - 1, y);
    const right = this.neighborHouse(world, x + 1, y);
    const roof = shadeHex(pal.roof[(n * pal.roof.length) | 0], sky.ambient);
    const roofDark = shadeHex(pal.roof[0], sky.ambient * 0.72);
    const wall = shadeHex(pal.wall[(n * 5) % pal.wall.length | 0], sky.ambient);
    const trim = shadeHex('#6a4030', sky.ambient);
    const window = sky.lantern > 0.35 ? '#ffd27a' : '#6eb4d8';
    const door = shadeHex('#7a4a32', sky.ambient);

    const x0 = left ? ox : ox + 2;
    const x1 = right ? ox + TILE : ox + 14;
    const w = x1 - x0;
    const wallTop = manor ? oy + 7 : oy + 8;

    rect(ctx, x0, wallTop, w, oy + 15 - wallTop, wall);
    rect(ctx, x0, oy + 14, w, 1, trim);
    rect(ctx, ox + 7, oy + 11, 2, 4, door);

    const roofY = manor ? oy + 1 : oy + 2;
    if (!left && !right) {
      rect(ctx, ox + 5, roofY, 6, 1, roof);
      rect(ctx, ox + 3, roofY + 1, 10, 2, roof);
      rect(ctx, ox + 1, roofY + 3, 14, 3, roof);
      rect(ctx, ox + 1, roofY + 5, 14, 1, roofDark);
    } else {
      rect(ctx, left ? ox : ox + 1, roofY + 2, (right ? ox + TILE : ox + 15) - (left ? ox : ox + 1), 4, roof);
      rect(ctx, left ? ox : ox + 2, roofY, (right ? ox + TILE : ox + 14) - (left ? ox : ox + 2), 2, roof);
      rect(ctx, left ? ox : ox + 1, roofY + 5, (right ? ox + TILE : ox + 15) - (left ? ox : ox + 1), 1, roofDark);
    }

    px(ctx, ox + 4, wallTop + 1, window);
    px(ctx, ox + 5, wallTop + 1, window);
    px(ctx, ox + 4, wallTop + 2, window);
    px(ctx, ox + 5, wallTop + 2, window);
    px(ctx, ox + 10, wallTop + 1, window);
    px(ctx, ox + 11, wallTop + 1, window);
    px(ctx, ox + 10, wallTop + 2, window);
    px(ctx, ox + 11, wallTop + 2, window);

    if (age >= 9) {
      rect(ctx, ox + 12, roofY - 1, 2, 3, shadeHex('#8a8070', sky.ambient));
      px(ctx, ox + 12, roofY - 2, shadeHex('#d0c8b8', sky.ambient));
    }
    if (sky.lantern > 0.2) {
      px(ctx, ox + 3, oy + 9, '#ffcc66');
      px(ctx, ox + 12, oy + 9, '#ffcc66');
    }
  }

  drawLanternPost(ctx, ox, oy, pal, sky) {
    rect(ctx, ox + 7, oy + 6, 2, 9, shadeHex('#5a3a28', sky.ambient));
    rect(ctx, ox + 5, oy + 3, 6, 5, sky.lantern > 0.2 ? '#ffb040' : '#e07040');
    rect(ctx, ox + 6, oy + 4, 4, 3, sky.lantern > 0.2 ? '#ffe08a' : '#f0a060');
    rect(ctx, ox + 5, oy + 2, 6, 1, shadeHex('#8a4030', sky.ambient));
    px(ctx, ox + 7, oy + 1, shadeHex('#8a4030', sky.ambient));
  }

  drawLanternGlow(ctx, world, pal, sky) {
    if (sky.lantern <= 0.05) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        if (!world.isAlive(x, y)) continue;
        const kind = classifyCell(world, x, y);
        const age = world.getAge(x, y);
        const glow = kind === 'lantern' || kind === 'cottage' || kind === 'manor' || age >= 6;
        if (!glow) continue;
        const cx = x * TILE + 8;
        const cy = SKY_H + y * TILE + 8;
        const r = kind === 'lantern' ? 16 : 11;
        const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
        g.addColorStop(0, `rgba(255, 190, 80, ${0.45 * sky.lantern})`);
        g.addColorStop(1, 'rgba(255, 140, 40, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawVillagers(ctx, sky) {
    for (const v of this.villagers) {
      const ox = Math.round(v.x * TILE - 3);
      const oy = Math.round(SKY_H + v.y * TILE - 8);
      const frame = Math.sin(v.phase) > 0 ? VILLAGER_A : VILLAGER_B;
      const pal = {
        h: shadeHex(v.hair, sky.ambient),
        f: shadeHex('#f0c8a0', sky.ambient),
        c: shadeHex(v.cloth, sky.ambient),
        b: shadeHex('#3a2a22', sky.ambient),
      };
      drawSprite(ctx, ox, oy, frame, pal);
    }
  }

  drawFireflies(ctx, world, sky) {
    if (sky.nightness < 0.25) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of this.fireflies) {
      const x = ((f.x % world.width) + world.width) % world.width;
      const y = ((f.y % world.height) + world.height) % world.height;
      const a = (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(f.phase))) * sky.nightness;
      ctx.fillStyle = `rgba(220, 255, 140, ${a})`;
      ctx.fillRect(Math.round(x * TILE), Math.round(SKY_H + y * TILE), 2, 2);
    }
    ctx.restore();
  }

  drawParticles(ctx) {
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life * 2);
      px(ctx, Math.round(p.x), Math.round(p.y), p.color);
    }
    ctx.globalAlpha = 1;
  }

  drawNightWash(ctx, world, sky) {
    if (sky.ambient >= 0.98) return;
    const darkness = Math.max(0, 1 - sky.ambient);
    ctx.fillStyle = `rgba(12, 16, 40, ${darkness * 0.28})`;
    ctx.fillRect(0, SKY_H, world.width * TILE, world.height * TILE);
  }

  drawHover(ctx, hover, brush, erase) {
    const r = Math.max(0, (brush || 1) - 1);
    ctx.strokeStyle = erase ? '#ff6b6b' : '#ffe08a';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      (hover.x - r) * TILE + 0.5,
      SKY_H + (hover.y - r) * TILE + 0.5,
      (r * 2 + 1) * TILE - 1,
      (r * 2 + 1) * TILE - 1,
    );
  }

  tileFromEvent(world, event) {
    const rectBox = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rectBox.width;
    const scaleY = this.canvas.height / rectBox.height;
    const pxX = (event.clientX - rectBox.left) * scaleX;
    const pxY = (event.clientY - rectBox.top) * scaleY;
    const x = Math.floor(pxX / TILE);
    const y = Math.floor((pxY - SKY_H) / TILE);
    if (x < 0 || y < 0 || x >= world.width || y >= world.height) return null;
    return { x, y };
  }
}
