/** Pure deterministic grid conveyor simulation. Safe to import from Node or the browser. */

export const DIRS = ['N', 'E', 'S', 'W'];

export const DIR_VEC = {
  N: { x: 0, y: -1 },
  E: { x: 1, y: 0 },
  S: { x: 0, y: 1 },
  W: { x: -1, y: 0 },
};

export const TILE = {
  BELT: 'belt',
  SPLITTER: 'splitter',
  SORTER: 'sorter',
  BRIDGE: 'bridge',
  SPAWNER: 'spawner',
  CHUTE: 'chute',
  WALL: 'wall',
};

export const COLORS = ['red', 'blue', 'yellow', 'green'];

export const COLOR_LABEL = {
  red: '红',
  blue: '蓝',
  yellow: '黄',
  green: '绿',
};

export const TILE_LABEL = {
  belt: '传送带',
  splitter: '分流器',
  sorter: '颜色分拣器',
  bridge: '立交桥',
  spawner: '发件口',
  chute: '收件口',
  wall: '障碍墙',
};

export const PLAYER_TILES = ['belt', 'splitter', 'sorter', 'bridge'];
export const SANDBOX_TILES = ['belt', 'splitter', 'sorter', 'bridge', 'spawner', 'chute', 'wall'];

const OPPOSITE = { N: 'S', E: 'W', S: 'N', W: 'E' };
const LEFT = { N: 'W', E: 'N', S: 'E', W: 'S' };
const RIGHT = { N: 'E', E: 'S', S: 'W', W: 'N' };

export function opposite(dir) {
  return OPPOSITE[dir];
}

export function rotateDir(dir, steps = 1) {
  const i = DIRS.indexOf(dir);
  return DIRS[(i + steps + 4) % 4];
}

export function leftOf(dir) {
  return LEFT[dir];
}

export function rightOf(dir) {
  return RIGHT[dir];
}

export function cellKey(x, y) {
  return `${x},${y}`;
}

export function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function inBounds(level, x, y) {
  return x >= 0 && y >= 0 && x < level.width && y < level.height;
}

export function isHorizontal(dir) {
  return dir === 'E' || dir === 'W';
}

export function laneForDir(dir) {
  return isHorizontal(dir) ? 'h' : 'v';
}

export function slotKey(x, y, tile, dir) {
  if (tile && tile.type === TILE.BRIDGE) {
    return `${x},${y},${laneForDir(dir)}`;
  }
  return `${x},${y}`;
}

export function defaultAlt(dir) {
  return rightOf(dir);
}

export function normalizeTile(raw) {
  const tile = { ...raw };
  if (tile.type === TILE.BELT || tile.type === TILE.SPAWNER) {
    tile.dir = DIRS.includes(tile.dir) ? tile.dir : 'E';
  }
  if (tile.type === TILE.SPLITTER || tile.type === TILE.SORTER) {
    tile.dir = DIRS.includes(tile.dir) ? tile.dir : 'E';
    tile.alt = DIRS.includes(tile.alt) && tile.alt !== tile.dir ? tile.alt : defaultAlt(tile.dir);
  }
  if (tile.type === TILE.SORTER || tile.type === TILE.SPAWNER || tile.type === TILE.CHUTE) {
    tile.color = COLORS.includes(tile.color) ? tile.color : 'red';
  }
  if (tile.type === TILE.SPAWNER) {
    tile.interval = Math.max(1, Number(tile.interval) || 3);
    tile.limit = Math.max(1, Number(tile.limit) || 3);
    tile.phase = Number.isFinite(tile.phase) ? tile.phase : 0;
    if (Array.isArray(tile.sequence) && tile.sequence.length) {
      tile.sequence = tile.sequence.filter((c) => COLORS.includes(c));
    }
    if (!tile.sequence || !tile.sequence.length) tile.sequence = [tile.color];
  }
  if (tile.type === TILE.CHUTE) {
    tile.quota = Math.max(1, Number(tile.quota) || 1);
  }
  return tile;
}

export function rotateTile(tile) {
  const next = { ...tile };
  if (next.type === TILE.BELT || next.type === TILE.SPAWNER) {
    next.dir = rotateDir(next.dir || 'E');
  } else if (next.type === TILE.SPLITTER || next.type === TILE.SORTER) {
    next.dir = rotateDir(next.dir || 'E');
    next.alt = rotateDir(next.alt || defaultAlt(tile.dir || 'E'));
  }
  return next;
}

export function tilesFromList(level, list) {
  const grid = Array.from({ length: level.height }, () => Array(level.width).fill(null));
  for (const raw of list || []) {
    if (!inBounds(level, raw.x, raw.y)) continue;
    grid[raw.y][raw.x] = normalizeTile(raw);
  }
  return grid;
}

export function listFromGrid(grid) {
  const list = [];
  for (let y = 0; y < grid.length; y += 1) {
    for (let x = 0; x < grid[y].length; x += 1) {
      if (grid[y][x]) list.push({ ...grid[y][x], x, y });
    }
  }
  return list;
}

export function mergeBoard(level, placements) {
  const grid = tilesFromList(level, level.tiles || []);
  for (const raw of placements || []) {
    if (!inBounds(level, raw.x, raw.y)) continue;
    if (grid[raw.y][raw.x]) continue;
    grid[raw.y][raw.x] = normalizeTile(raw);
  }
  return grid;
}

export function tileAt(world, x, y) {
  if (!inBounds(world, x, y)) return null;
  return world.grid[y][x];
}

export function countTiles(placements) {
  return (placements || []).length;
}

export function starRating(level, tilesUsed, won) {
  if (!won) return 0;
  if (tilesUsed <= (level.par ?? level.budget ?? tilesUsed)) return 3;
  if (tilesUsed <= (level.budget ?? tilesUsed)) return 2;
  return 1;
}

function crateSlot(world, crate) {
  const tile = tileAt(world, crate.x, crate.y);
  if (tile && tile.type === TILE.BRIDGE) {
    return `${crate.x},${crate.y},${crate.lane || laneForDir(crate.dir)}`;
  }
  return `${crate.x},${crate.y}`;
}

function occupyMap(world) {
  const map = new Map();
  for (const crate of world.crates) {
    map.set(crateSlot(world, crate), crate);
  }
  return map;
}

function spawnersOf(world) {
  const list = [];
  for (let y = 0; y < world.height; y += 1) {
    for (let x = 0; x < world.width; x += 1) {
      const tile = world.grid[y][x];
      if (tile && tile.type === TILE.SPAWNER) list.push({ x, y, tile });
    }
  }
  return list;
}

function chutesOf(world) {
  const list = [];
  for (let y = 0; y < world.height; y += 1) {
    for (let x = 0; x < world.width; x += 1) {
      const tile = world.grid[y][x];
      if (tile && tile.type === TILE.CHUTE) list.push({ x, y, tile });
    }
  }
  return list;
}

export function quotasMet(world) {
  const chutes = chutesOf(world);
  if (!chutes.length) return false;
  return chutes.every(({ x, y, tile }) => (world.chuteCounts[cellKey(x, y)] || 0) >= tile.quota);
}

export function createWorld(level, placements = []) {
  const boardLevel = {
    width: level.width,
    height: level.height,
  };
  const world = {
    id: level.id || 'custom',
    width: level.width,
    height: level.height,
    grid: mergeBoard(level, placements),
    crates: [],
    tick: 0,
    nextId: 1,
    spawned: {},
    splitterFlip: {},
    chuteCounts: {},
    delivered: { red: 0, blue: 0, yellow: 0, green: 0 },
    status: 'idle',
    error: null,
    events: [],
    failOnError: level.failOnError !== false,
  };
  for (const chute of chutesOf(world)) {
    world.chuteCounts[cellKey(chute.x, chute.y)] = 0;
  }
  for (const spawner of spawnersOf(world)) {
    world.spawned[cellKey(spawner.x, spawner.y)] = 0;
  }
  world.levelRef = boardLevel;
  return world;
}

function fail(world, error) {
  world.events.push(error);
  if (!world.error) world.error = error;
  if (world.failOnError) world.status = 'failed';
}

function exitDirFor(world, crate) {
  const tile = tileAt(world, crate.x, crate.y);
  if (!tile) return crate.dir;
  if (tile.type === TILE.BELT) return tile.dir;
  if (tile.type === TILE.SPAWNER) return tile.dir;
  if (tile.type === TILE.BRIDGE) return crate.dir;
  if (tile.type === TILE.SPLITTER) {
    const flip = world.splitterFlip[cellKey(crate.x, crate.y)] || 0;
    return flip % 2 === 0 ? tile.dir : tile.alt;
  }
  if (tile.type === TILE.SORTER) {
    return crate.color === tile.color ? tile.dir : tile.alt;
  }
  return crate.dir;
}

function destInfo(world, crate, dir) {
  const vec = DIR_VEC[dir];
  const x = crate.x + vec.x;
  const y = crate.y + vec.y;
  if (!inBounds(world, x, y)) {
    return { x, y, dir, kind: 'fall', reason: 'offgrid' };
  }
  const tile = world.grid[y][x];
  if (!tile || tile.type === TILE.WALL || tile.type === TILE.SPAWNER) {
    return { x, y, dir, kind: 'fall', reason: tile ? tile.type : 'empty' };
  }
  if (tile.type === TILE.CHUTE) {
    return { x, y, dir, kind: crate.color === tile.color ? 'chute' : 'mismatch', tile };
  }
  return { x, y, dir, kind: 'move', tile, slot: slotKey(x, y, tile, dir) };
}

function resolveMoves(world, plans) {
  const occupants = occupyMap(world);
  const claims = new Map();
  for (const plan of plans) {
    if (plan.dest.kind === 'fall') continue;
    const slot = plan.dest.slot || `${plan.dest.x},${plan.dest.y}`;
    if (!claims.has(slot)) claims.set(slot, []);
    claims.get(slot).push(plan);
  }

  const moving = new Set(plans.filter((p) => p.dest.kind !== 'fall').map((p) => p.crate.id));

  let changed = true;
  while (changed) {
    changed = false;
    for (const plan of plans) {
      if (!moving.has(plan.crate.id)) continue;
      const slot = plan.dest.slot || `${plan.dest.x},${plan.dest.y}`;
      const rivals = claims.get(slot) || [];
      const activeRivals = rivals.filter((r) => moving.has(r.crate.id));
      if (activeRivals.length > 1) {
        moving.delete(plan.crate.id);
        changed = true;
        continue;
      }
      const holder = occupants.get(slot);
      if (holder && holder.id !== plan.crate.id && !moving.has(holder.id)) {
        moving.delete(plan.crate.id);
        changed = true;
      }
    }
  }

  return moving;
}

function trySpawn(world) {
  const occupants = occupyMap(world);
  for (const { x, y, tile } of spawnersOf(world)) {
    const key = cellKey(x, y);
    const already = world.spawned[key] || 0;
    if (already >= tile.limit) continue;
    const phase = tile.phase || 0;
    if ((world.tick - 1 - phase) % tile.interval !== 0) continue;
    if (world.tick - 1 < phase) continue;
    if (occupants.has(`${x},${y}`)) {
      fail(world, {
        type: 'jam',
        x,
        y,
        message: '发件口被堵住，货箱无法发出',
      });
      continue;
    }
    const color = tile.sequence[already % tile.sequence.length];
    const crate = {
      id: world.nextId,
      color,
      x,
      y,
      dir: tile.dir,
      lane: null,
    };
    world.nextId += 1;
    world.crates.push(crate);
    world.spawned[key] = already + 1;
    occupants.set(`${x},${y}`, crate);
    world.events.push({ type: 'spawn', id: crate.id, color, x, y });
  }
}

export function stepWorld(world) {
  if (world.status === 'won' || world.status === 'failed') return world;
  world.status = 'running';
  world.events = [];
  world.tick += 1;

  trySpawn(world);
  if (world.status === 'failed') return world;

  const plans = world.crates
    .slice()
    .sort((a, b) => a.id - b.id)
    .map((crate) => {
      const dir = exitDirFor(world, crate);
      return { crate, dir, dest: destInfo(world, crate, dir) };
    });

  const moving = resolveMoves(world, plans);
  const survivors = [];

  for (const plan of plans) {
    const { crate, dir, dest } = plan;
    if (!moving.has(crate.id)) {
      if (dest.kind === 'fall') {
        fail(world, {
          type: 'fall',
          id: crate.id,
          color: crate.color,
          x: crate.x,
          y: crate.y,
          toX: dest.x,
          toY: dest.y,
          message: '货箱掉出传送带',
        });
      } else {
        fail(world, {
          type: 'jam',
          id: crate.id,
          color: crate.color,
          x: crate.x,
          y: crate.y,
          toX: dest.x,
          toY: dest.y,
          message: '传送带堵塞',
        });
      }
      survivors.push(crate);
      continue;
    }

    const from = { x: crate.x, y: crate.y };
    crate.x = dest.x;
    crate.y = dest.y;
    crate.dir = dir;
    const landed = tileAt(world, crate.x, crate.y);
    crate.lane = landed && landed.type === TILE.BRIDGE ? laneForDir(dir) : null;

    const origin = tileAt(world, from.x, from.y);
    if (origin && origin.type === TILE.SPLITTER) {
      const key = cellKey(from.x, from.y);
      world.splitterFlip[key] = (world.splitterFlip[key] || 0) + 1;
    }

    world.events.push({
      type: 'move',
      id: crate.id,
      color: crate.color,
      fromX: from.x,
      fromY: from.y,
      x: crate.x,
      y: crate.y,
      dir,
    });

    if (dest.kind === 'mismatch') {
      fail(world, {
        type: 'mismatch',
        id: crate.id,
        color: crate.color,
        expect: dest.tile.color,
        x: crate.x,
        y: crate.y,
        message: '货箱颜色与收件口不符',
      });
      survivors.push(crate);
      continue;
    }

    if (dest.kind === 'chute') {
      const key = cellKey(crate.x, crate.y);
      world.chuteCounts[key] = (world.chuteCounts[key] || 0) + 1;
      world.delivered[crate.color] = (world.delivered[crate.color] || 0) + 1;
      world.events.push({
        type: 'deliver',
        id: crate.id,
        color: crate.color,
        x: crate.x,
        y: crate.y,
      });
      continue;
    }

    survivors.push(crate);
  }

  world.crates = survivors;

  if (world.status !== 'failed' && quotasMet(world)) {
    world.status = 'won';
    world.events.push({ type: 'win', tick: world.tick });
  }

  return world;
}

export function simulate(level, placements = [], maxTicks = 480) {
  const world = createWorld(level, placements);
  while (world.status !== 'won' && world.status !== 'failed' && world.tick < maxTicks) {
    stepWorld(world);
  }
  if (world.status !== 'won' && world.status !== 'failed') {
    world.status = 'failed';
    world.error = { type: 'timeout', message: '超时仍未完成投递' };
  }
  return world;
}

export function snapshotWorld(world) {
  return {
    tick: world.tick,
    status: world.status,
    crates: clone(world.crates),
    delivered: clone(world.delivered),
    chuteCounts: clone(world.chuteCounts),
    error: world.error ? clone(world.error) : null,
  };
}

export function beltPath(points) {
  const tiles = [];
  for (let i = 0; i < points.length; i += 1) {
    const [x, y] = points[i];
    let dir = 'E';
    if (i < points.length - 1) {
      const [nx, ny] = points[i + 1];
      if (nx > x) dir = 'E';
      else if (nx < x) dir = 'W';
      else if (ny > y) dir = 'S';
      else dir = 'N';
    } else if (i > 0) {
      const [px, py] = points[i - 1];
      if (x > px) dir = 'E';
      else if (x < px) dir = 'W';
      else if (y > py) dir = 'S';
      else dir = 'N';
    }
    tiles.push({ type: TILE.BELT, x, y, dir });
  }
  return tiles;
}
