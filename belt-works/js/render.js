import { COLOR_LABEL, DIR_VEC, TILE } from './engine.js';

export const PALETTE = {
  red: '#e24b3b',
  blue: '#3d8fd4',
  yellow: '#e0b03a',
  green: '#3aa36a',
};

const FLOOR_A = '#1a2420';
const FLOOR_B = '#17201c';

export function fitBoard(canvas, level) {
  const shell = canvas.parentElement;
  const cssWidth = Math.max(280, shell.clientWidth);
  const aspect = level.height / level.width;
  const cssHeight = Math.round(cssWidth * aspect);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { cssWidth, cssHeight, cell: cssWidth / level.width };
}

export function cellFromEvent(canvas, level, event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((event.clientX - rect.left) / rect.width) * level.width);
  const y = Math.floor(((event.clientY - rect.top) / rect.height) * level.height);
  if (x < 0 || y < 0 || x >= level.width || y >= level.height) return null;
  return { x, y };
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function arrow(ctx, cx, cy, dir, size, color) {
  const v = DIR_VEC[dir] || DIR_VEC.E;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.atan2(v.y, v.x));
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.55, size * 0.55);
  ctx.lineTo(-size * 0.2, 0);
  ctx.lineTo(-size * 0.55, -size * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBelt(ctx, x, y, cell, dir, time) {
  const px = x * cell;
  const py = y * cell;
  const pad = cell * 0.12;
  roundRect(ctx, px + pad, py + pad, cell - pad * 2, cell - pad * 2, cell * 0.16);
  ctx.fillStyle = '#8a5a2b';
  ctx.fill();
  roundRect(ctx, px + pad + 3, py + pad + 3, cell - pad * 2 - 6, cell - pad * 2 - 6, cell * 0.12);
  ctx.fillStyle = '#c9843a';
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  roundRect(ctx, px + pad + 3, py + pad + 3, cell - pad * 2 - 6, cell - pad * 2 - 6, cell * 0.12);
  ctx.clip();
  const v = DIR_VEC[dir] || DIR_VEC.E;
  const shift = ((time / 280) % 1) * cell * 0.42;
  ctx.strokeStyle = 'rgba(255, 236, 200, 0.55)';
  ctx.lineWidth = Math.max(1.5, cell * 0.045);
  for (let i = -1; i < 4; i += 1) {
    const ox = px + cell / 2 + v.x * (i * cell * 0.42 - shift);
    const oy = py + cell / 2 + v.y * (i * cell * 0.42 - shift);
    ctx.beginPath();
    ctx.moveTo(ox - v.y * cell * 0.16 - v.x * cell * 0.08, oy + v.x * cell * 0.16 - v.y * cell * 0.08);
    ctx.lineTo(ox + v.x * cell * 0.1, oy + v.y * cell * 0.1);
    ctx.lineTo(ox + v.y * cell * 0.16 - v.x * cell * 0.08, oy - v.x * cell * 0.16 - v.y * cell * 0.08);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMachineBase(ctx, x, y, cell, fill) {
  const px = x * cell;
  const py = y * cell;
  const pad = cell * 0.1;
  roundRect(ctx, px + pad, py + pad, cell - pad * 2, cell - pad * 2, cell * 0.18);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.stroke();
}

function drawSplitter(ctx, tile, cell) {
  drawMachineBase(ctx, tile.x, tile.y, cell, '#3d4d6a');
  const cx = tile.x * cell + cell / 2;
  const cy = tile.y * cell + cell / 2;
  arrow(ctx, cx, cy, tile.dir, cell * 0.16, '#f0c27a');
  arrow(ctx, cx, cy, tile.alt, cell * 0.13, '#9ec4ff');
}

function drawSorter(ctx, tile, cell) {
  drawMachineBase(ctx, tile.x, tile.y, cell, '#3a4540');
  const cx = tile.x * cell + cell / 2;
  const cy = tile.y * cell + cell / 2;
  ctx.fillStyle = PALETTE[tile.color] || PALETTE.red;
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.16, 0, Math.PI * 2);
  ctx.fill();
  arrow(ctx, cx, cy, tile.dir, cell * 0.14, '#f6edd8');
  arrow(ctx, cx, cy, tile.alt, cell * 0.11, '#c9d2c8');
}

function drawBridge(ctx, x, y, cell) {
  const px = x * cell;
  const py = y * cell;
  ctx.fillStyle = '#2a3330';
  ctx.fillRect(px + cell * 0.08, py + cell * 0.38, cell * 0.84, cell * 0.24);
  ctx.fillStyle = '#6d7d74';
  ctx.fillRect(px + cell * 0.38, py + cell * 0.08, cell * 0.24, cell * 0.84);
  ctx.strokeStyle = '#d4924a';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + cell * 0.1, py + cell * 0.4, cell * 0.8, cell * 0.2);
  ctx.strokeRect(px + cell * 0.4, py + cell * 0.1, cell * 0.2, cell * 0.8);
}

function drawWall(ctx, x, y, cell) {
  const px = x * cell;
  const py = y * cell;
  ctx.fillStyle = '#4a524c';
  ctx.fillRect(px + 3, py + 3, cell - 6, cell - 6);
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 8 + i * (cell / 4));
    ctx.lineTo(px + cell - 4, py + 8 + i * (cell / 4));
    ctx.stroke();
  }
}

function drawSpawner(ctx, tile, cell) {
  drawMachineBase(ctx, tile.x, tile.y, cell, '#2d3833');
  const px = tile.x * cell;
  const py = tile.y * cell;
  ctx.fillStyle = PALETTE[tile.color] || PALETTE.red;
  roundRect(ctx, px + cell * 0.28, py + cell * 0.22, cell * 0.44, cell * 0.34, 4);
  ctx.fill();
  arrow(ctx, px + cell / 2, py + cell * 0.7, tile.dir, cell * 0.12, '#f6edd8');
}

function drawChute(ctx, tile, cell, count) {
  drawMachineBase(ctx, tile.x, tile.y, cell, '#24302c');
  const px = tile.x * cell;
  const py = tile.y * cell;
  ctx.fillStyle = PALETTE[tile.color] || PALETTE.red;
  ctx.beginPath();
  ctx.moveTo(px + cell * 0.22, py + cell * 0.28);
  ctx.lineTo(px + cell * 0.78, py + cell * 0.28);
  ctx.lineTo(px + cell * 0.66, py + cell * 0.74);
  ctx.lineTo(px + cell * 0.34, py + cell * 0.74);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1a140e';
  ctx.font = `700 ${Math.max(10, cell * 0.18)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(`${count || 0}/${tile.quota}`, px + cell / 2, py + cell * 0.58);
}

function drawCrate(ctx, crate, cell, ox, oy, flash) {
  const size = cell * 0.46;
  const x = ox - size / 2;
  const y = oy - size / 2;
  roundRect(ctx, x, y, size, size, size * 0.16);
  ctx.fillStyle = PALETTE[crate.color] || '#ccc';
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(x + size * 0.12, y + size * 0.14, size * 0.76, size * 0.16);
  ctx.strokeStyle = flash ? '#fff4c8' : 'rgba(20,12,8,0.45)';
  ctx.lineWidth = flash ? 3 : 1.5;
  ctx.stroke();
}

export function drawScene(ctx, view) {
  const { level, grid, world, cell, time, hover, preview, errorFlash, anim } = view;
  const w = level.width * cell;
  const h = level.height * cell;
  ctx.clearRect(0, 0, w, h);

  for (let y = 0; y < level.height; y += 1) {
    for (let x = 0; x < level.width; x += 1) {
      ctx.fillStyle = (x + y) % 2 === 0 ? FLOOR_A : FLOOR_B;
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }

  for (let y = 0; y < level.height; y += 1) {
    for (let x = 0; x < level.width; x += 1) {
      const tile = grid[y][x];
      if (!tile) continue;
      const placed = { ...tile, x, y };
      if (tile.type === TILE.BELT) drawBelt(ctx, x, y, cell, tile.dir, time);
      else if (tile.type === TILE.SPLITTER) drawSplitter(ctx, placed, cell);
      else if (tile.type === TILE.SORTER) drawSorter(ctx, placed, cell);
      else if (tile.type === TILE.BRIDGE) drawBridge(ctx, x, y, cell);
      else if (tile.type === TILE.WALL) drawWall(ctx, x, y, cell);
      else if (tile.type === TILE.SPAWNER) drawSpawner(ctx, placed, cell);
      else if (tile.type === TILE.CHUTE) {
        const count = world ? world.chuteCounts[`${x},${y}`] : 0;
        drawChute(ctx, placed, cell, count);
      }
    }
  }

  if (preview) {
    ctx.globalAlpha = 0.45;
    if (preview.type === TILE.BELT) drawBelt(ctx, preview.x, preview.y, cell, preview.dir, time);
    ctx.globalAlpha = 1;
  }

  if (hover) {
    ctx.strokeStyle = 'rgba(240, 194, 122, 0.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(hover.x * cell + 2, hover.y * cell + 2, cell - 4, cell - 4);
  }

  const crates = world ? world.crates : [];
  for (const crate of crates) {
    let gx = crate.x;
    let gy = crate.y;
    if (anim && anim.progress < 1) {
      const move = anim.moves.get(crate.id);
      if (move) {
        gx = move.fromX + (move.x - move.fromX) * anim.progress;
        gy = move.fromY + (move.y - move.fromY) * anim.progress;
      }
    }
    const flash = errorFlash && world.error && world.error.id === crate.id;
    drawCrate(ctx, crate, cell, gx * cell + cell / 2, gy * cell + cell / 2, flash);
  }

  if (errorFlash && world && world.error && Number.isInteger(world.error.x)) {
    ctx.fillStyle = 'rgba(226, 75, 59, 0.28)';
    ctx.fillRect(world.error.x * cell, world.error.y * cell, cell, cell);
    ctx.strokeStyle = '#ffd2cc';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(world.error.x * cell + cell * 0.3, world.error.y * cell + cell * 0.3);
    ctx.lineTo(world.error.x * cell + cell * 0.7, world.error.y * cell + cell * 0.7);
    ctx.moveTo(world.error.x * cell + cell * 0.7, world.error.y * cell + cell * 0.3);
    ctx.lineTo(world.error.x * cell + cell * 0.3, world.error.y * cell + cell * 0.7);
    ctx.stroke();
  }
}

export function quotaText(tile, count) {
  return `${COLOR_LABEL[tile.color]}仓 ${count || 0}/${tile.quota}`;
}
