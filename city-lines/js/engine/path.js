import { isRoadPassable, isWaterPassable, neighbors4, inBounds, tileAt } from "./city.js";

function key(x, y) {
  return `${x},${y}`;
}

function reconstruct(came, endKey) {
  const path = [];
  let cur = endKey;
  while (cur) {
    const [x, y] = cur.split(",").map(Number);
    path.push({ x, y });
    cur = came.get(cur);
  }
  path.reverse();
  return path;
}

export function astar(city, start, goal, passable) {
  if (!start || !goal) return null;
  if (start.x === goal.x && start.y === goal.y) return [{ x: start.x, y: start.y }];

  const open = [{ x: start.x, y: start.y, g: 0, f: 0 }];
  const came = new Map();
  const gScore = new Map([[key(start.x, start.y), 0]]);
  const closed = new Set();

  const h = (x, y) => Math.abs(x - goal.x) + Math.abs(y - goal.y);

  while (open.length) {
    let bestI = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestI].f) bestI = i;
    }
    const current = open.splice(bestI, 1)[0];
    const ck = key(current.x, current.y);
    if (closed.has(ck)) continue;
    closed.add(ck);

    if (current.x === goal.x && current.y === goal.y) {
      return reconstruct(came, ck);
    }

    for (const [nx, ny] of neighbors4(current.x, current.y)) {
      if (!inBounds(nx, ny, city.width)) continue;
      const tile = tileAt(city, nx, ny);
      const isGoal = nx === goal.x && ny === goal.y;
      if (!isGoal && !passable(tile)) continue;
      if (isGoal && !passable(tile) && !(tile && (tile.pier || tile.road || tile.bridge || tile.water))) {
        continue;
      }
      const nk = key(nx, ny);
      const tentative = current.g + 1;
      if (tentative >= (gScore.get(nk) ?? Infinity)) continue;
      came.set(nk, ck);
      gScore.set(nk, tentative);
      open.push({ x: nx, y: ny, g: tentative, f: tentative + h(nx, ny) });
    }
  }
  return null;
}

function waterAccess(city, node) {
  const spots = [];
  for (const [nx, ny] of neighbors4(node.x, node.y)) {
    const t = tileAt(city, nx, ny);
    if (t && t.water) spots.push({ x: nx, y: ny });
  }
  if (tileAt(city, node.x, node.y)?.water) spots.push({ x: node.x, y: node.y });
  return spots;
}

export function findRoadPath(city, fromNode, toNode) {
  const path = astar(city, fromNode, toNode, (tile) => isRoadPassable(tile));
  return path;
}

export function findWaterPath(city, fromNode, toNode) {
  const starts = waterAccess(city, fromNode);
  const goals = waterAccess(city, toNode);
  if (!starts.length || !goals.length) return null;

  let best = null;
  for (const s of starts) {
    for (const g of goals) {
      const mid = astar(city, s, g, (tile) => isWaterPassable(tile) || (tile && tile.water));
      if (!mid) continue;
      const path = [{ x: fromNode.x, y: fromNode.y }, ...mid, { x: toNode.x, y: toNode.y }];
      if (!best || path.length < best.length) best = path;
    }
  }
  return best;
}

export function findModePath(city, fromNode, toNode, mode) {
  if (mode === "ferry") return findWaterPath(city, fromNode, toNode);
  return findRoadPath(city, fromNode, toNode);
}

export function pathLength(path) {
  if (!path || path.length < 2) return 0;
  let len = 0;
  for (let i = 1; i < path.length; i++) {
    len += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  }
  return len;
}

export function pointAlongPath(path, dist) {
  if (!path || path.length === 0) return { x: 0, y: 0, angle: 0 };
  if (path.length === 1) return { x: path[0].x, y: path[0].y, angle: 0 };
  let remain = Math.max(0, dist);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y) || 0.0001;
    if (remain <= seg) {
      const t = remain / seg;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        angle: Math.atan2(b.y - a.y, b.x - a.x),
      };
    }
    remain -= seg;
  }
  const last = path[path.length - 1];
  const prev = path[path.length - 2];
  return {
    x: last.x,
    y: last.y,
    angle: Math.atan2(last.y - prev.y, last.x - prev.x),
  };
}
