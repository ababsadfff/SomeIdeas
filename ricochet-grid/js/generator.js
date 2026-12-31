import {
  COLORS,
  SIZE,
  cloneRobots,
  createEmptyWalls,
  isSolved,
  setWall,
} from "./engine.js";
import { hashSeed, mulberry32, randInt, shuffle } from "./rng.js";
import { solve } from "./solver.js";

const MIN_PAR = 4;
const MAX_PAR = 9;
const MAX_ATTEMPTS = 240;

function randomWalls(rng) {
  const walls = createEmptyWalls();
  const candidates = [];
  for (let y = 1; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) candidates.push({ kind: "h", x, y });
  }
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 1; x < SIZE; x += 1) candidates.push({ kind: "v", x, y });
  }
  const count = randInt(rng, 12, 22);
  const chosen = shuffle(rng, candidates).slice(0, count);
  for (const seg of chosen) setWall(walls, seg.kind, seg.x, seg.y, true);
  return walls;
}

function randomRobots(rng) {
  const cells = [];
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) cells.push({ x, y });
  }
  const picked = shuffle(rng, cells).slice(0, 4);
  return COLORS.map((color, i) => ({ color, x: picked[i].x, y: picked[i].y }));
}

function randomTarget(rng, robots) {
  const color = COLORS[randInt(rng, 0, COLORS.length - 1)];
  const occupied = new Set(robots.map((r) => `${r.x},${r.y}`));
  const open = [];
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      if (!occupied.has(`${x},${y}`)) open.push({ x, y });
    }
  }
  const cell = open[randInt(rng, 0, open.length - 1)];
  return { color, x: cell.x, y: cell.y };
}

function tryBuild(rng) {
  const walls = randomWalls(rng);
  const robots = randomRobots(rng);
  const target = randomTarget(rng, robots);
  if (isSolved(robots, target)) return null;
  const result = solve(walls, robots, target, { maxDepth: 12, maxNodes: 180000 });
  if (!result.found) return null;
  if (result.par < MIN_PAR || result.par > MAX_PAR) return null;
  return {
    walls,
    robots: cloneRobots(robots),
    target,
    par: result.par,
    solution: result.moves,
  };
}

/**
 * Deterministic seeded generator. Same seed always yields the same solvable
 * puzzle whose BFS optimum is between 4 and 9 moves.
 */
export function generatePuzzle(seedInput, options = {}) {
  const minPar = options.minPar ?? MIN_PAR;
  const maxPar = options.maxPar ?? MAX_PAR;
  const seed = hashSeed(seedInput);
  const rng = mulberry32(seed);

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const built = tryBuild(rng);
    if (!built) continue;
    if (built.par < minPar || built.par > maxPar) continue;
    return {
      id: `seed-${seed}`,
      name: `种子棋局 ${seedInput}`,
      blurb: `由种子 ${seedInput} 生成，最优步数为 ${built.par}。`,
      size: SIZE,
      walls: built.walls,
      robots: built.robots,
      target: built.target,
      par: built.par,
      seed: String(seedInput),
      solution: built.solution,
    };
  }

  throw new Error(`无法为种子 ${seedInput} 生成可解棋局`);
}

export function generatePuzzleWithPar(seedInput, wantedPar) {
  return generatePuzzle(seedInput, { minPar: wantedPar, maxPar: wantedPar });
}

export { MIN_PAR, MAX_PAR };
