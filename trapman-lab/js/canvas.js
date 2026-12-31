import { NODE_TYPES, WORLD, getNode } from "./maze.js";

const NODE_R = 22;

export function createCanvasView(canvas) {
  const ctx = canvas.getContext("2d");
  const view = {
    canvas,
    ctx,
    scale: 1,
    ox: 0,
    oy: 0,
    dpr: 1,
    width: 0,
    height: 0,
    hoverId: null,
    pulse: 0,
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    view.dpr = Math.max(1, window.devicePixelRatio || 1);
    view.width = Math.max(1, rect.width);
    view.height = Math.max(1, rect.height);
    canvas.width = Math.floor(view.width * view.dpr);
    canvas.height = Math.floor(view.height * view.dpr);
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  }

  function worldToScreen(x, y) {
    return { x: x * view.scale + view.ox, y: y * view.scale + view.oy };
  }

  function screenToWorld(x, y) {
    return { x: (x - view.ox) / view.scale, y: (y - view.oy) / view.scale };
  }

  function fit() {
    const pad = 48;
    const sx = (view.width - pad * 2) / WORLD.width;
    const sy = (view.height - pad * 2) / WORLD.height;
    view.scale = Math.max(0.35, Math.min(sx, sy));
    view.ox = (view.width - WORLD.width * view.scale) / 2;
    view.oy = (view.height - WORLD.height * view.scale) / 2;
  }

  function hitNode(maze, sx, sy) {
    const p = screenToWorld(sx, sy);
    let best = null;
    let bestD = NODE_R + 6;
    for (const n of maze.nodes) {
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d <= bestD) {
        best = n;
        bestD = d;
      }
    }
    return best;
  }

  function themeColors() {
    const light = document.documentElement.dataset.theme === "light";
    return {
      edge: light ? "rgba(40, 70, 110, 0.35)" : "rgba(140, 180, 220, 0.28)",
      edgeHot: light ? "rgba(15, 143, 125, 0.8)" : "rgba(62, 224, 197, 0.85)",
      text: light ? "#152033" : "#e7eef8",
      muted: light ? "#5b6b80" : "#8ea0b8",
      agent: light ? "#0f8f7d" : "#3ee0c5",
      trail: light ? "rgba(15, 143, 125, 0.45)" : "rgba(62, 224, 197, 0.5)",
      select: light ? "#2f5bd7" : "#ffffff",
    };
  }

  function draw(state) {
    const { maze, sim, selectedId, connectFrom, agentDraw } = state;
    const colors = themeColors();
    ctx.clearRect(0, 0, view.width, view.height);
    view.pulse += 0.045;

    ctx.save();
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.scale, view.scale);

    const heat = sim?.heat || {};
    const pathSet = new Set();
    if (sim?.path) {
      for (let i = 0; i < sim.path.length - 1; i += 1) {
        pathSet.add(`${sim.path[i]}>${sim.path[i + 1]}`);
        pathSet.add(`${sim.path[i + 1]}>${sim.path[i]}`);
      }
    }

    for (const e of maze.edges) {
      const a = getNode(maze, e.from);
      const b = getNode(maze, e.to);
      if (!a || !b) continue;
      const hot = pathSet.has(`${e.from}>${e.to}`);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 - 18;
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.strokeStyle = hot ? colors.edgeHot : colors.edge;
      ctx.lineWidth = hot ? 2.4 : 1.3;
      ctx.stroke();
    }

    if (sim?.path?.length > 1) {
      ctx.beginPath();
      sim.path.forEach((id, i) => {
        const n = getNode(maze, id);
        if (!n) return;
        if (i === 0) ctx.moveTo(n.x, n.y);
        else ctx.lineTo(n.x, n.y);
      });
      ctx.strokeStyle = colors.trail;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    for (const n of maze.nodes) {
      const meta = NODE_TYPES[n.type] || NODE_TYPES.decoy;
      const h = heat[n.id] || 0;
      if (h > 0) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, NODE_R + 8 + Math.min(h, 6) * 2, 0, Math.PI * 2);
        ctx.fillStyle = hexAlpha(meta.color, 0.08 + Math.min(h, 5) * 0.04);
        ctx.fill();
      }

      if (n.type === "canary" && sim?.alerts?.some((a) => a.nodeId === n.id)) {
        const r = NODE_R + 10 + (Math.sin(view.pulse * 3) + 1) * 8;
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.strokeStyle = hexAlpha("#facc15", 0.7);
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      if (sim?.stalling && sim.position === n.id && n.type === "tarpit") {
        ctx.beginPath();
        ctx.arc(n.x, n.y, NODE_R + 14, view.pulse, view.pulse + Math.PI * 1.4);
        ctx.strokeStyle = "#fb923c";
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(n.x, n.y, NODE_R, 0, Math.PI * 2);
      ctx.fillStyle = hexAlpha(meta.color, n.spawned ? 0.28 : 0.2);
      ctx.fill();
      ctx.lineWidth = selectedId === n.id || connectFrom === n.id ? 3 : 1.6;
      ctx.strokeStyle = selectedId === n.id || connectFrom === n.id ? colors.select : meta.color;
      ctx.stroke();

      ctx.fillStyle = meta.color;
      ctx.font = "700 11px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(meta.short.slice(0, 2), n.x, n.y);

      const labelY = n.y + NODE_R + 14;
      const pathY = n.y + NODE_R + 27;
      ctx.font = "12px sans-serif";
      const labelW = Math.max(ctx.measureText(n.label).width, ctx.measureText(n.path).width) + 10;
      ctx.fillStyle = document.documentElement.dataset.theme === "light"
        ? "rgba(244, 248, 251, 0.88)"
        : "rgba(8, 16, 24, 0.82)";
      ctx.fillRect(n.x - labelW / 2, labelY - 10, labelW, 28);
      ctx.fillStyle = colors.text;
      ctx.font = "12px sans-serif";
      ctx.fillText(n.label, n.x, labelY);
      ctx.fillStyle = colors.muted;
      ctx.font = "10px sans-serif";
      ctx.fillText(n.path, n.x, pathY);
    }

    if (agentDraw) {
      ctx.beginPath();
      ctx.arc(agentDraw.x, agentDraw.y, 8, 0, Math.PI * 2);
      ctx.fillStyle = colors.agent;
      ctx.shadowColor = colors.agent;
      ctx.shadowBlur = 16;
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    ctx.restore();
  }

  resize();
  fit();
  window.addEventListener("resize", () => {
    resize();
  });

  return {
    view,
    resize,
    fit,
    draw,
    hitNode,
    screenToWorld,
    worldToScreen,
    zoomAt(sx, sy, factor) {
      const before = screenToWorld(sx, sy);
      view.scale = Math.max(0.3, Math.min(2.4, view.scale * factor));
      const after = worldToScreen(before.x, before.y);
      view.ox += sx - after.x;
      view.oy += sy - after.y;
    },
    pan(dx, dy) {
      view.ox += dx;
      view.oy += dy;
    },
  };
}

function hexAlpha(hex, a) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export { NODE_R };
