/** Pure Ricochet Robots sliding engine for an 8×8 walled board. */

export const SIZE = 8;
export const COLORS = ["red", "blue", "green", "yellow"];
export const COLOR_LABELS = {
  red: "红",
  blue: "蓝",
  green: "绿",
  yellow: "黄",
};
export const DIRS = ["N", "E", "S", "W"];
export const DIR_DELTA = {
  N: { dx: 0, dy: -1 },
  E: { dx: 1, dy: 0 },
  S: { dx: 0, dy: 1 },
  W: { dx: -1, dy: 0 },
};
export const DIR_LABELS = {
  N: "上",
  E: "右",
  S: "下",
  W: "左",
};

export function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < SIZE && y < SIZE;
}

export function cellIndex(x, y) {
  return y * SIZE + x;
}

export function clonePos(p) {
  return { x: p.x, y: p.y };
}

export function cloneRobots(robots) {
  return robots.map((r) => ({ color: r.color, x: r.x, y: r.y }));
}

export function createEmptyWalls() {
  const h = Array.from({ length: SIZE + 1 }, () => Array(SIZE).fill(0));
  const v = Array.from({ length: SIZE }, () => Array(SIZE + 1).fill(0));
  for (let x = 0; x < SIZE; x += 1) {
    h[0][x] = 1;
    h[SIZE][x] = 1;
  }
  for (let y = 0; y < SIZE; y += 1) {
    v[y][0] = 1;
    v[y][SIZE] = 1;
  }
  return { h, v };
}

export function cloneWalls(walls) {
  return {
    h: walls.h.map((row) => row.slice()),
    v: walls.v.map((row) => row.slice()),
  };
}

export function isOuterWall(kind, x, y) {
  if (kind === "h") return y === 0 || y === SIZE;
  return x === 0 || x === SIZE;
}

export function hasWall(walls, x, y, dir) {
  if (dir === "N") return Boolean(walls.h[y][x]);
  if (dir === "S") return Boolean(walls.h[y + 1][x]);
  if (dir === "W") return Boolean(walls.v[y][x]);
  if (dir === "E") return Boolean(walls.v[y][x + 1]);
  return true;
}

export function setWall(walls, kind, x, y, present) {
  if (isOuterWall(kind, x, y)) return false;
  if (kind === "h") {
    if (y <= 0 || y >= SIZE || x < 0 || x >= SIZE) return false;
    walls.h[y][x] = present ? 1 : 0;
    return true;
  }
  if (kind === "v") {
    if (x <= 0 || x >= SIZE || y < 0 || y >= SIZE) return false;
    walls.v[y][x] = present ? 1 : 0;
    return true;
  }
  return false;
}

export function toggleWall(walls, kind, x, y) {
  if (kind === "h") {
    if (isOuterWall("h", x, y)) return false;
    walls.h[y][x] = walls.h[y][x] ? 0 : 1;
    return true;
  }
  if (kind === "v") {
    if (isOuterWall("v", x, y)) return false;
    walls.v[y][x] = walls.v[y][x] ? 0 : 1;
    return true;
  }
  return false;
}

export function wallsFromSegments(segments) {
  const walls = createEmptyWalls();
  for (const seg of segments || []) {
    setWall(walls, seg.kind, seg.x, seg.y, true);
  }
  return walls;
}

export function segmentsFromWalls(walls) {
  const segments = [];
  for (let y = 1; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      if (walls.h[y][x]) segments.push({ kind: "h", x, y });
    }
  }
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 1; x < SIZE; x += 1) {
      if (walls.v[y][x]) segments.push({ kind: "v", x, y });
    }
  }
  return segments;
}

export function robotAt(robots, x, y, ignoreIndex = -1) {
  for (let i = 0; i < robots.length; i += 1) {
    if (i === ignoreIndex) continue;
    if (robots[i].x === x && robots[i].y === y) return i;
  }
  return -1;
}

export function colorIndex(color) {
  return COLORS.indexOf(color);
}

export function findRobot(robots, color) {
  return robots.findIndex((r) => r.color === color);
}

/**
 * Slide one robot in a cardinal direction until a wall or another robot stops it.
 * Returns null when the robot cannot move even one cell.
 */
export function slide(walls, robots, robotIndex, dir) {
  if (robotIndex < 0 || robotIndex >= robots.length) return null;
  const delta = DIR_DELTA[dir];
  if (!delta) return null;

  const start = robots[robotIndex];
  let x = start.x;
  let y = start.y;
  const path = [{ x, y }];

  while (true) {
    if (hasWall(walls, x, y, dir)) break;
    const nx = x + delta.dx;
    const ny = y + delta.dy;
    if (!inBounds(nx, ny)) break;
    if (robotAt(robots, nx, ny, robotIndex) !== -1) break;
    x = nx;
    y = ny;
    path.push({ x, y });
  }

  if (path.length === 1) return null;

  const next = cloneRobots(robots);
  next[robotIndex] = { color: start.color, x, y };
  return {
    robots: next,
    path,
    from: { x: start.x, y: start.y },
    to: { x, y },
    dir,
    robotIndex,
    color: start.color,
  };
}

export function applyMove(walls, robots, move) {
  const index = typeof move.robot === "number" ? move.robot : findRobot(robots, move.color);
  return slide(walls, robots, index, move.dir);
}

export function isSolved(robots, target) {
  const bot = robots.find((r) => r.color === target.color);
  return Boolean(bot && bot.x === target.x && bot.y === target.y);
}

export function positionsUnique(robots) {
  const seen = new Set();
  for (const r of robots) {
    if (!inBounds(r.x, r.y)) return false;
    const key = cellIndex(r.x, r.y);
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return robots.length === COLORS.length;
}

export function validatePuzzleShape(puzzle) {
  const errors = [];
  if (!puzzle || typeof puzzle !== "object") {
    return { ok: false, errors: ["棋局数据必须是对象"] };
  }
  if (puzzle.size != null && puzzle.size !== SIZE) {
    errors.push("棋盘尺寸必须为 8");
  }
  if (!puzzle.walls || !Array.isArray(puzzle.walls.h) || !Array.isArray(puzzle.walls.v)) {
    errors.push("缺少墙壁数据");
  } else {
    if (puzzle.walls.h.length !== SIZE + 1 || puzzle.walls.h.some((row) => !Array.isArray(row) || row.length !== SIZE)) {
      errors.push("水平墙壁尺寸不正确");
    }
    if (puzzle.walls.v.length !== SIZE || puzzle.walls.v.some((row) => !Array.isArray(row) || row.length !== SIZE + 1)) {
      errors.push("垂直墙壁尺寸不正确");
    }
  }
  if (!Array.isArray(puzzle.robots) || puzzle.robots.length !== COLORS.length) {
    errors.push("必须恰好有四台机器人");
  } else {
    const colors = new Set();
    for (const bot of puzzle.robots) {
      if (!COLORS.includes(bot.color)) errors.push("机器人颜色无效");
      if (!Number.isInteger(bot.x) || !Number.isInteger(bot.y) || !inBounds(bot.x, bot.y)) {
        errors.push("机器人坐标越界");
      }
      colors.add(bot.color);
    }
    if (colors.size !== COLORS.length) errors.push("机器人颜色必须互不相同");
    if (!positionsUnique(puzzle.robots.map((r) => ({ color: r.color, x: r.x, y: r.y })))) {
      errors.push("机器人不能重叠");
    }
  }
  if (!puzzle.target || !COLORS.includes(puzzle.target.color)) {
    errors.push("目标颜色无效");
  } else if (
    !Number.isInteger(puzzle.target.x) ||
    !Number.isInteger(puzzle.target.y) ||
    !inBounds(puzzle.target.x, puzzle.target.y)
  ) {
    errors.push("目标坐标越界");
  }
  return { ok: errors.length === 0, errors };
}

export function normalizePuzzle(raw) {
  const walls = raw.walls
    ? cloneWalls(raw.walls)
    : wallsFromSegments(raw.segments || []);
  for (let x = 0; x < SIZE; x += 1) {
    walls.h[0][x] = 1;
    walls.h[SIZE][x] = 1;
  }
  for (let y = 0; y < SIZE; y += 1) {
    walls.v[y][0] = 1;
    walls.v[y][SIZE] = 1;
  }
  const robots = COLORS.map((color) => {
    const found = (raw.robots || []).find((r) => r.color === color);
    return { color, x: found ? found.x : 0, y: found ? found.y : 0 };
  });
  return {
    id: raw.id ?? null,
    name: raw.name || "未命名棋局",
    blurb: raw.blurb || "",
    size: SIZE,
    walls,
    robots,
    target: {
      color: raw.target?.color || "red",
      x: raw.target?.x ?? 0,
      y: raw.target?.y ?? 0,
    },
    par: Number.isInteger(raw.par) ? raw.par : null,
    seed: raw.seed ?? null,
  };
}

export function serializePuzzle(puzzle) {
  const normalized = normalizePuzzle(puzzle);
  return {
    format: "ricochet-grid",
    version: 1,
    name: normalized.name,
    blurb: normalized.blurb,
    size: SIZE,
    walls: cloneWalls(normalized.walls),
    robots: cloneRobots(normalized.robots),
    target: { ...normalized.target },
    par: normalized.par,
    seed: normalized.seed,
  };
}

export function parsePuzzleJSON(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: ["JSON 无法解析"] };
  }
  if (data && data.format && data.format !== "ricochet-grid") {
    return { ok: false, errors: ["不是弹射棋盘的棋局文件"] };
  }
  const puzzle = normalizePuzzle(data);
  const check = validatePuzzleShape(puzzle);
  if (!check.ok) return check;
  return { ok: true, puzzle, errors: [] };
}

export function puzzlesEqual(a, b) {
  const left = serializePuzzle(a);
  const right = serializePuzzle(b);
  return JSON.stringify({
    walls: left.walls,
    robots: left.robots,
    target: left.target,
  }) === JSON.stringify({
    walls: right.walls,
    robots: right.robots,
    target: right.target,
  });
}
