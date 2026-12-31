import {
  COLOR_LABELS,
  SIZE,
  hasWall,
} from "./engine.js";

export const PALETTE = {
  red: "#ff5d6c",
  blue: "#4aa3ff",
  green: "#3ad6a0",
  yellow: "#f0c14a",
};

const TILE_A = "#1a2438";
const TILE_B = "#162033";
const WALL = "#f3d48a";
const WALL_EDGE = "#8a6230";

export function createRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  const state = {
    canvas,
    ctx,
    size: 640,
    pad: 28,
    cell: 73,
    dpr: 1,
  };

  function resize() {
    const css = Math.min(canvas.clientWidth || 640, 720);
    const dpr = Math.max(1, Math.min(2, globalThis.devicePixelRatio || 1));
    state.size = css;
    state.dpr = dpr;
    state.pad = Math.round(css * 0.055);
    state.cell = (css - state.pad * 2) / SIZE;
    canvas.width = Math.round(css * dpr);
    canvas.height = Math.round(css * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function cellOrigin(x, y) {
    return {
      x: state.pad + x * state.cell,
      y: state.pad + y * state.cell,
    };
  }

  function cellCenter(x, y) {
    const o = cellOrigin(x, y);
    return { x: o.x + state.cell / 2, y: o.y + state.cell / 2 };
  }

  function hitTest(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * state.size;
    const y = ((clientY - rect.top) / rect.height) * state.size;
    const gx = (x - state.pad) / state.cell;
    const gy = (y - state.pad) / state.cell;
    return { x, y, gx, gy };
  }

  function nearestEdge(gx, gy) {
    if (gx < -0.15 || gy < -0.15 || gx > SIZE + 0.15 || gy > SIZE + 0.15) return null;
    const cx = Math.min(SIZE - 1, Math.max(0, Math.floor(gx)));
    const cy = Math.min(SIZE - 1, Math.max(0, Math.floor(gy)));
    const fx = gx - cx;
    const fy = gy - cy;
    const dist = [
      { kind: "h", x: cx, y: cy, d: fy },
      { kind: "h", x: cx, y: cy + 1, d: 1 - fy },
      { kind: "v", x: cx, y: cy, d: fx },
      { kind: "v", x: cx + 1, y: cy, d: 1 - fx },
    ];
    dist.sort((a, b) => a.d - b.d);
    if (dist[0].d > 0.28) return { type: "cell", x: cx, y: cy };
    return { type: "wall", ...dist[0] };
  }

  function drawBackground() {
    const { size } = state;
    ctx.clearRect(0, 0, size, size);
    const grd = ctx.createLinearGradient(0, 0, size, size);
    grd.addColorStop(0, "#10182a");
    grd.addColorStop(1, "#0b1220");
    ctx.fillStyle = grd;
    roundRect(ctx, 0, 0, size, size, 22);
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = "rgba(243, 212, 138, 0.08)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 18; i += 1) {
      ctx.beginPath();
      ctx.moveTo(0, 20 + i * 36);
      ctx.lineTo(size, 8 + i * 36);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTiles() {
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const o = cellOrigin(x, y);
        ctx.fillStyle = (x + y) % 2 === 0 ? TILE_A : TILE_B;
        roundRect(ctx, o.x + 2, o.y + 2, state.cell - 4, state.cell - 4, 8);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.03)";
        ctx.stroke();
      }
    }
  }

  function drawGoal(target, pulse) {
    const c = cellCenter(target.x, target.y);
    const r = state.cell * 0.32;
    const glow = 0.45 + Math.sin(pulse) * 0.2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c.x, c.y, r + 8, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(126, 240, 212, ${0.12 + glow * 0.12})`;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.strokeStyle = PALETTE[target.color];
    ctx.lineWidth = 3;
    ctx.shadowColor = "#7ef0d4";
    ctx.shadowBlur = 16;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c.x, c.y, r * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(126, 240, 212, 0.85)";
    ctx.fill();
    ctx.restore();
  }

  function drawWalls(walls) {
    ctx.save();
    ctx.lineCap = "round";
    for (let y = 0; y <= SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        if (!walls.h[y][x]) continue;
        const o = cellOrigin(x, y);
        const yy = y === 0 ? state.pad : y === SIZE ? state.pad + SIZE * state.cell : o.y;
        drawWallBar(o.x + 4, yy, o.x + state.cell - 4, yy, y === 0 || y === SIZE);
      }
    }
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x <= SIZE; x += 1) {
        if (!walls.v[y][x]) continue;
        const o = cellOrigin(x, y);
        const xx = x === 0 ? state.pad : x === SIZE ? state.pad + SIZE * state.cell : o.x;
        drawWallBar(xx, o.y + 4, xx, o.y + state.cell - 4, x === 0 || x === SIZE);
      }
    }
    ctx.restore();
  }

  function drawWallBar(x1, y1, x2, y2, outer) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = outer ? "#c9a15a" : WALL;
    ctx.lineWidth = outer ? 7 : 6;
    ctx.shadowColor = "rgba(243, 212, 138, 0.45)";
    ctx.shadowBlur = outer ? 0 : 8;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = WALL_EDGE;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function drawTrail(trail) {
    if (!trail || trail.path.length < 2) return;
    ctx.save();
    ctx.beginPath();
    trail.path.forEach((cell, i) => {
      const c = cellCenter(cell.x, cell.y);
      if (i === 0) ctx.moveTo(c.x, c.y);
      else ctx.lineTo(c.x, c.y);
    });
    ctx.strokeStyle = PALETTE[trail.color];
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 4;
    ctx.setLineDash([7, 7]);
    ctx.stroke();
    ctx.restore();
  }

  function drawRobot(robot, px, py, selected, hint) {
    const r = state.cell * 0.32;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(px, py + r * 0.72, r * 0.78, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fill();

    const body = ctx.createRadialGradient(px - r * 0.3, py - r * 0.35, r * 0.2, px, py, r);
    body.addColorStop(0, "#ffffff");
    body.addColorStop(0.18, PALETTE[robot.color]);
    body.addColorStop(1, shade(PALETTE[robot.color], -40));
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = body;
    ctx.fill();
    ctx.lineWidth = selected ? 3.5 : 2;
    ctx.strokeStyle = selected ? "#fff6d8" : "rgba(8,12,20,0.7)";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(px, py - r * 0.08, r * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(10,16,28,0.55)";
    ctx.fill();
    ctx.fillStyle = "#f4fbff";
    ctx.font = `700 ${Math.round(state.cell * 0.22)}px "Noto Sans SC", "PingFang SC", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(COLOR_LABELS[robot.color], px, py - r * 0.06);

    if (hint) {
      ctx.beginPath();
      ctx.arc(px, py, r + 7, 0, Math.PI * 2);
      ctx.strokeStyle = "#7ef0d4";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHintArrow(hint, robots) {
    if (!hint) return;
    const bot = robots[hint.robot];
    const c = cellCenter(bot.x, bot.y);
    const map = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
    const [dx, dy] = map[hint.dir];
    ctx.save();
    ctx.translate(c.x + dx * state.cell * 0.42, c.y + dy * state.cell * 0.42);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = "#7ef0d4";
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, 7);
    ctx.lineTo(-6, -7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function draw(view) {
    drawBackground();
    drawTiles();
    if (view.target) drawGoal(view.target, view.pulse || 0);
    if (view.walls) drawWalls(view.walls);
    if (view.trail) drawTrail(view.trail);
    const robots = view.robots || [];
    robots.forEach((robot, i) => {
      let px;
      let py;
      if (view.anim && view.anim.robotIndex === i) {
        px = view.anim.x;
        py = view.anim.y;
      } else {
        const c = cellCenter(robot.x, robot.y);
        px = c.x;
        py = c.y;
      }
      drawRobot(robot, px, py, view.selected === i, view.hint && view.hint.robot === i);
    });
    drawHintArrow(view.hint, robots);
    if (view.editorHover) drawEditorHover(view.editorHover);
  }

  function drawEditorHover(hover) {
    ctx.save();
    ctx.strokeStyle = "rgba(126, 240, 212, 0.9)";
    ctx.lineWidth = 3;
    if (hover.type === "cell") {
      const o = cellOrigin(hover.x, hover.y);
      roundRect(ctx, o.x + 3, o.y + 3, state.cell - 6, state.cell - 6, 8);
      ctx.stroke();
    } else if (hover.type === "wall") {
      if (hover.kind === "h") {
        const o = cellOrigin(hover.x, hover.y);
        const yy = hover.y === 0 ? state.pad : hover.y === SIZE ? state.pad + SIZE * state.cell : o.y;
        ctx.beginPath();
        ctx.moveTo(o.x + 6, yy);
        ctx.lineTo(o.x + state.cell - 6, yy);
        ctx.stroke();
      } else {
        const o = cellOrigin(hover.x, hover.y);
        const xx = hover.x === 0 ? state.pad : hover.x === SIZE ? state.pad + SIZE * state.cell : o.x;
        ctx.beginPath();
        ctx.moveTo(xx, o.y + 6);
        ctx.lineTo(xx, o.y + state.cell - 6);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  resize();
  return { state, resize, draw, hitTest, nearestEdge, cellCenter, cellOrigin };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shade(hex, amt) {
  const n = hex.replace("#", "");
  const num = parseInt(n, 16);
  const r = Math.max(0, Math.min(255, (num >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (num & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

export function previewSlidePath(walls, robots, robotIndex, dir) {
  const path = [{ x: robots[robotIndex].x, y: robots[robotIndex].y }];
  let x = robots[robotIndex].x;
  let y = robots[robotIndex].y;
  const delta = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }[dir];
  while (true) {
    if (hasWall(walls, x, y, dir)) break;
    const nx = x + delta[0];
    const ny = y + delta[1];
    if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) break;
    if (robots.some((r, i) => i !== robotIndex && r.x === nx && r.y === ny)) break;
    x = nx;
    y = ny;
    path.push({ x, y });
  }
  return path;
}
