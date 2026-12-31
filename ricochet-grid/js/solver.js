import {
  COLORS,
  DIRS,
  SIZE,
  cloneRobots,
  isSolved,
  slide,
} from "./engine.js";

const DEFAULT_MAX_DEPTH = 24;
const DEFAULT_MAX_NODES = 400000;

export function packRobots(robots) {
  let key = 0;
  for (let i = 0; i < robots.length; i += 1) {
    const cell = robots[i].y * SIZE + robots[i].x;
    key |= cell << (i * 6);
  }
  return key;
}

export function unpackRobots(key) {
  return COLORS.map((color, i) => {
    const cell = (key >> (i * 6)) & 63;
    return { color, x: cell % SIZE, y: Math.floor(cell / SIZE) };
  });
}

function reconstruct(parents, moves, endKey) {
  const path = [];
  let key = endKey;
  while (parents.has(key)) {
    const prev = parents.get(key);
    path.push(moves.get(key));
    key = prev;
  }
  path.reverse();
  return path;
}

/**
 * Breadth-first search for a shortest move sequence.
 * Each move is { robot, color, dir }.
 */
export function solve(walls, robots, target, options = {}) {
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH;
  const maxNodes = options.maxNodes ?? DEFAULT_MAX_NODES;
  const startRobots = cloneRobots(robots);
  if (isSolved(startRobots, target)) {
    return { found: true, par: 0, moves: [], nodes: 1 };
  }

  const startKey = packRobots(startRobots);
  const queue = [startKey];
  const depth = new Map([[startKey, 0]]);
  const parents = new Map();
  const moveOf = new Map();
  let head = 0;
  let nodes = 1;

  while (head < queue.length) {
    const key = queue[head];
    head += 1;
    const currentDepth = depth.get(key);
    if (currentDepth >= maxDepth) continue;

    const current = unpackRobots(key);
    for (let robot = 0; robot < current.length; robot += 1) {
      for (const dir of DIRS) {
        const result = slide(walls, current, robot, dir);
        if (!result) continue;
        const nextKey = packRobots(result.robots);
        if (depth.has(nextKey)) continue;
        depth.set(nextKey, currentDepth + 1);
        parents.set(nextKey, key);
        moveOf.set(nextKey, {
          robot,
          color: current[robot].color,
          dir,
        });
        nodes += 1;
        if (isSolved(result.robots, target)) {
          const moves = reconstruct(parents, moveOf, nextKey);
          return { found: true, par: moves.length, moves, nodes };
        }
        if (nodes >= maxNodes) {
          return { found: false, par: null, moves: [], nodes, exhausted: true };
        }
        queue.push(nextKey);
      }
    }
  }

  return { found: false, par: null, moves: [], nodes, exhausted: false };
}

export function nextHint(walls, robots, target, options = {}) {
  const result = solve(walls, robots, target, options);
  if (!result.found || result.moves.length === 0) return null;
  return result.moves[0];
}

export function verifySolution(walls, robots, target, moves) {
  let current = cloneRobots(robots);
  for (const move of moves) {
    const result = slide(walls, current, move.robot, move.dir);
    if (!result) return { ok: false, robots: current };
    current = result.robots;
  }
  return { ok: isSolved(current, target), robots: current };
}
