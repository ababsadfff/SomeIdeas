import { createRng } from './rng.js';
import {
  TRAIT_KEYS,
  cloneTraits,
  inheritTraits,
  normalizeTraits,
  roleFromDiet,
  speciesName,
} from './genetics.js';

export const WORLD_WIDTH = 800;
export const WORLD_HEIGHT = 520;
export const CELL_SIZE = 10;
export const GRID_COLS = WORLD_WIDTH / CELL_SIZE;
export const GRID_ROWS = WORLD_HEIGHT / CELL_SIZE;
export const GRID_LEN = GRID_COLS * GRID_ROWS;

export const ZONE_DEFAULT = 0;
export const ZONE_FERTILE = 1;
export const ZONE_HARSH = 2;

export const SEASON_ORDER = ['spring', 'summer', 'autumn', 'winter'];

export const SEASON_INFO = {
  spring: { id: 'spring', name: '春繁', foodGrowth: 1.72, metabolism: 0.88, foodEnergy: 1.08 },
  summer: { id: 'summer', name: '盛夏', foodGrowth: 1.12, metabolism: 1.0, foodEnergy: 1.0 },
  autumn: { id: 'autumn', name: '秋收', foodGrowth: 1.38, metabolism: 0.94, foodEnergy: 1.18 },
  winter: { id: 'winter', name: '寒冬/干旱', foodGrowth: 0.48, metabolism: 1.22, foodEnergy: 0.82 },
};

export const ZONE_INFO = {
  [ZONE_DEFAULT]: { food: 1, metabolism: 1, name: '寻常林地' },
  [ZONE_FERTILE]: { food: 1.85, metabolism: 0.86, name: '肥沃沃土' },
  [ZONE_HARSH]: { food: 0.22, metabolism: 1.42, name: '寒流/荒漠' },
};

const MAX_CREATURES = 160;
const MAX_FOOD = 240;
const HISTORY_LIMIT = 280;
const SAVE_VERSION = 1;

function cellIndex(cx, cy) {
  return cy * GRID_COLS + cx;
}

function worldToCell(x, y) {
  const cx = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(x / CELL_SIZE)));
  const cy = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(y / CELL_SIZE)));
  return { cx, cy, i: cellIndex(cx, cy) };
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function hypot(dx, dy) {
  return Math.sqrt(dx * dx + dy * dy);
}

function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

function turnToward(current, target, maxTurn) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (diff > maxTurn) diff = maxTurn;
  if (diff < -maxTurn) diff = -maxTurn;
  return current + diff;
}

function emptyGrid(fill = 0) {
  return new Uint8Array(GRID_LEN).fill(fill);
}

function cloneGrid(grid) {
  return Uint8Array.from(grid);
}

function gridToArray(grid) {
  return Array.from(grid);
}

function arrayToGrid(arr, fill = 0) {
  const grid = emptyGrid(fill);
  if (!Array.isArray(arr)) return grid;
  const n = Math.min(arr.length, GRID_LEN);
  for (let i = 0; i < n; i += 1) grid[i] = arr[i] ? Number(arr[i]) : 0;
  return grid;
}

export function createWorld(options = {}) {
  return new World(options);
}

export class World {
  constructor(options = {}) {
    this.width = WORLD_WIDTH;
    this.height = WORLD_HEIGHT;
    const presetSeed = PRESETS[options.preset || 'balanced']?.seed;
    this.seed = options.seed != null ? ((Number(options.seed) >>> 0) || 1) : (presetSeed || 1);
    this.rng = createRng(this.seed);
    this.tick = 0;
    this.nextId = 1;
    this.mutationRate = options.mutationRate == null ? 0.12 : Number(options.mutationRate);
    this.seasonEnabled = options.seasonEnabled !== false;
    this.season = SEASON_INFO[options.season] ? options.season : 'spring';
    this.seasonLength = options.seasonLength || 360;
    this.creatures = [];
    this.foods = [];
    this.zones = emptyGrid(ZONE_DEFAULT);
    this.obstacles = emptyGrid(0);
    this.history = [];
    this.events = [];
    this.preset = options.preset || 'balanced';

    if (options.empty) {
      this.preset = 'empty';
    } else if (options.skipPopulate) {
      // grids only
    } else {
      this.applyPreset(this.preset, { resetRng: false });
    }
  }

  seasonState() {
    return SEASON_INFO[this.season] || SEASON_INFO.spring;
  }

  zoneAt(x, y) {
    const { i } = worldToCell(x, y);
    return this.zones[i];
  }

  isObstacleAt(x, y) {
    if (x < 2 || y < 2 || x > this.width - 2 || y > this.height - 2) return true;
    const { i } = worldToCell(x, y);
    return this.obstacles[i] === 1;
  }

  randomOpenPoint(margin = 16) {
    for (let n = 0; n < 40; n += 1) {
      const x = this.rng.range(margin, this.width - margin);
      const y = this.rng.range(margin, this.height - margin);
      if (!this.isObstacleAt(x, y)) return { x, y };
    }
    return { x: this.width / 2, y: this.height / 2 };
  }

  allocId() {
    const id = this.nextId;
    this.nextId += 1;
    return id;
  }

  makeCreature(role, x, y, extras = {}) {
    const traits = normalizeTraits(extras.traits || {}, role);
    const creature = {
      id: extras.id || this.allocId(),
      role,
      x,
      y,
      angle: extras.angle == null ? this.rng.range(0, Math.PI * 2) : extras.angle,
      energy: extras.energy == null ? 48 + traits.size * 1.4 : extras.energy,
      age: extras.age || 0,
      generation: extras.generation || 1,
      offspring: extras.offspring || 0,
      cooldown: extras.cooldown || 0,
      huntCooldown: extras.huntCooldown || 0,
      traits,
      alive: extras.alive !== false,
    };
    if (creature.id >= this.nextId) this.nextId = creature.id + 1;
    return creature;
  }

  makeFood(x, y, extras = {}) {
    const food = {
      id: extras.id || this.allocId(),
      x,
      y,
      energy: extras.energy == null ? 16 + this.rng() * 8 : extras.energy,
      radius: extras.radius == null ? 3.2 + this.rng() * 1.6 : extras.radius,
      hue: extras.hue == null ? 92 + this.rng() * 40 : extras.hue,
    };
    if (food.id >= this.nextId) this.nextId = food.id + 1;
    return food;
  }

  addCreature(role, x, y, extras = {}) {
    if (this.creatures.length >= MAX_CREATURES) return null;
    if (this.isObstacleAt(x, y)) return null;
    const creature = this.makeCreature(role, x, y, extras);
    this.creatures.push(creature);
    return creature;
  }

  addHerbivore(x, y, extras = {}) {
    return this.addCreature('herbivore', x, y, extras);
  }

  addPredator(x, y, extras = {}) {
    return this.addCreature('predator', x, y, extras);
  }

  addFood(x, y, extras = {}) {
    if (this.foods.length >= MAX_FOOD) return null;
    if (this.isObstacleAt(x, y)) return null;
    const food = this.makeFood(x, y, extras);
    this.foods.push(food);
    return food;
  }

  paintDisk(grid, x, y, radius, value) {
    const r = Math.max(CELL_SIZE, radius);
    const minCx = Math.max(0, Math.floor((x - r) / CELL_SIZE));
    const maxCx = Math.min(GRID_COLS - 1, Math.floor((x + r) / CELL_SIZE));
    const minCy = Math.max(0, Math.floor((y - r) / CELL_SIZE));
    const maxCy = Math.min(GRID_ROWS - 1, Math.floor((y + r) / CELL_SIZE));
    const r2 = r * r;
    for (let cy = minCy; cy <= maxCy; cy += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        const px = cx * CELL_SIZE + CELL_SIZE / 2;
        const py = cy * CELL_SIZE + CELL_SIZE / 2;
        if (dist2(px, py, x, y) <= r2) {
          grid[cellIndex(cx, cy)] = value;
        }
      }
    }
  }

  paintObstacle(x, y, radius = 16) {
    this.paintDisk(this.obstacles, x, y, radius, 1);
    this.removeOccupantsInObstacles();
  }

  paintZone(x, y, zone, radius = 22) {
    this.paintDisk(this.zones, x, y, radius, zone);
  }

  eraseAt(x, y, radius = 18) {
    this.paintDisk(this.obstacles, x, y, radius, 0);
    this.paintDisk(this.zones, x, y, radius, ZONE_DEFAULT);
    const r2 = radius * radius;
    this.foods = this.foods.filter((f) => dist2(f.x, f.y, x, y) > r2);
  }

  removeOccupantsInObstacles() {
    this.foods = this.foods.filter((f) => !this.isObstacleAt(f.x, f.y));
    for (const c of this.creatures) {
      if (c.alive && this.isObstacleAt(c.x, c.y)) {
        const open = this.randomOpenPoint();
        c.x = open.x;
        c.y = open.y;
      }
    }
  }

  pickCreature(x, y, maxDist = 18) {
    let best = null;
    let bestD = maxDist * maxDist;
    for (const c of this.creatures) {
      if (!c.alive) continue;
      const reach = Math.max(maxDist, c.traits.size + 8);
      const d = dist2(c.x, c.y, x, y);
      if (d <= reach * reach && d <= bestD + 40) {
        if (!best || d < bestD) {
          best = c;
          bestD = d;
        }
      }
    }
    return best;
  }

  getCreature(id) {
    return this.creatures.find((c) => c.id === id && c.alive) || null;
  }

  inspect(creature) {
    if (!creature) return null;
    return {
      id: creature.id,
      role: creature.role,
      species: speciesName(creature.role, creature.traits.diet),
      generation: creature.generation,
      age: creature.age,
      energy: creature.energy,
      offspring: creature.offspring,
      traits: cloneTraits(creature.traits),
      x: creature.x,
      y: creature.y,
    };
  }

  living() {
    return this.creatures.filter((c) => c.alive);
  }

  counts() {
    let herbivores = 0;
    let predators = 0;
    let speed = 0;
    let size = 0;
    let n = 0;
    for (const c of this.creatures) {
      if (!c.alive) continue;
      if (c.role === 'predator') predators += 1;
      else herbivores += 1;
      speed += c.traits.speed;
      size += c.traits.size;
      n += 1;
    }
    return {
      herbivores,
      predators,
      food: this.foods.length,
      creatures: n,
      avgSpeed: n ? speed / n : 0,
      avgSize: n ? size / n : 0,
      tick: this.tick,
      season: this.season,
    };
  }

  recordHistory() {
    const c = this.counts();
    this.history.push({
      t: this.tick,
      herbivores: c.herbivores,
      predators: c.predators,
      food: c.food,
      avgSpeed: Number(c.avgSpeed.toFixed(4)),
      avgSize: Number(c.avgSize.toFixed(4)),
    });
    if (this.history.length > HISTORY_LIMIT) this.history.shift();
  }

  maybeAdvanceSeason() {
    if (!this.seasonEnabled) return;
    if (this.tick > 0 && this.tick % this.seasonLength === 0) {
      const idx = SEASON_ORDER.indexOf(this.season);
      this.season = SEASON_ORDER[(idx + 1) % SEASON_ORDER.length];
    }
  }

  growFood() {
    const season = this.seasonState();
    const attempts = Math.max(1, Math.round(1.35 * season.foodGrowth));
    for (let i = 0; i < attempts; i += 1) {
      if (this.foods.length >= MAX_FOOD) break;
      const x = this.rng.range(8, this.width - 8);
      const y = this.rng.range(8, this.height - 8);
      if (this.isObstacleAt(x, y)) continue;
      const zone = ZONE_INFO[this.zoneAt(x, y)] || ZONE_INFO[ZONE_DEFAULT];
      const chance = Math.min(0.92, 0.28 * season.foodGrowth * zone.food);
      if (this.rng() < chance) {
        const energy = (14 + this.rng() * 10) * season.foodEnergy;
        this.addFood(x, y, { energy, radius: 3.1 + this.rng() * 1.8 });
      }
    }
  }

  spatialIndex(items) {
    const buckets = new Map();
    const cell = 40;
    for (const item of items) {
      const key = `${Math.floor(item.x / cell)},${Math.floor(item.y / cell)}`;
      let list = buckets.get(key);
      if (!list) {
        list = [];
        buckets.set(key, list);
      }
      list.push(item);
    }
    return { buckets, cell };
  }

  queryNear(index, x, y, radius) {
    const { buckets, cell } = index;
    const minX = Math.floor((x - radius) / cell);
    const maxX = Math.floor((x + radius) / cell);
    const minY = Math.floor((y - radius) / cell);
    const maxY = Math.floor((y + radius) / cell);
    const out = [];
    const r2 = radius * radius;
    for (let cy = minY; cy <= maxY; cy += 1) {
      for (let cx = minX; cx <= maxX; cx += 1) {
        const list = buckets.get(`${cx},${cy}`);
        if (!list) continue;
        for (const item of list) {
          if (dist2(item.x, item.y, x, y) <= r2) out.push(item);
        }
      }
    }
    return out;
  }

  nearest(items, x, y, radius) {
    let best = null;
    let bestD = radius * radius;
    for (const item of items) {
      const d = dist2(item.x, item.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = item;
      }
    }
    return best;
  }

  tryMove(creature, nx, ny) {
    let x = nx;
    let y = ny;
    if (x < 6) {
      x = 6;
      creature.angle = Math.PI - creature.angle;
    } else if (x > this.width - 6) {
      x = this.width - 6;
      creature.angle = Math.PI - creature.angle;
    }
    if (y < 6) {
      y = 6;
      creature.angle = -creature.angle;
    } else if (y > this.height - 6) {
      y = this.height - 6;
      creature.angle = -creature.angle;
    }
    if (this.isObstacleAt(x, y)) {
      creature.angle += Math.PI * (0.55 + this.rng() * 0.4);
      return;
    }
    creature.x = x;
    creature.y = y;
  }

  forage(creature, foodIndex) {
    const reach = creature.traits.size + 7;
    const nearby = this.queryNear(foodIndex, creature.x, creature.y, reach + 4).filter((f) => !f.eaten);
    const food = this.nearest(nearby, creature.x, creature.y, reach + 4);
    if (!food) return false;
    const eatDist = creature.traits.size + food.radius + 1.5;
    if (dist2(creature.x, creature.y, food.x, food.y) > eatDist * eatDist) return false;
    const starvingPredator = creature.role === 'predator' && creature.energy < 42;
    const dietPenalty = creature.role === 'predator'
      ? (starvingPredator ? 0.55 : 0.22)
      : 1.12 - creature.traits.diet * 0.35;
    creature.energy = Math.min(160, creature.energy + food.energy * dietPenalty);
    food.eaten = true;
    this.foods = this.foods.filter((f) => !f.eaten);
    return true;
  }

  hunt(predator, preyIndex) {
    if (predator.huntCooldown > 0) {
      predator.huntCooldown -= 1;
      return false;
    }
    const reach = predator.traits.size + predator.traits.sense * 0.12 + 12;
    const nearby = this.queryNear(preyIndex, predator.x, predator.y, reach);
    let prey = null;
    let best = reach * reach;
    for (const other of nearby) {
      if (!other.alive || other.id === predator.id) continue;
      if (other.role === 'predator' && other.traits.diet >= predator.traits.diet) continue;
      if (other.role === 'predator') continue;
      const d = dist2(predator.x, predator.y, other.x, other.y);
      if (d < best) {
        best = d;
        prey = other;
      }
    }
    if (!prey) return false;
    const catchDist = predator.traits.size + prey.traits.size + 5.2;
    const lungeDist = catchDist + 7;
    if (best <= lungeDist * lungeDist && best > catchDist * catchDist) {
      const ang = angleTo(predator.x, predator.y, prey.x, prey.y);
      predator.angle = ang;
      const step = Math.min(5, Math.sqrt(best) - catchDist + 0.8);
      this.tryMove(predator, predator.x + Math.cos(ang) * step, predator.y + Math.sin(ang) * step);
      best = dist2(predator.x, predator.y, prey.x, prey.y);
    }
    if (best > catchDist * catchDist) return false;

    const huntPower =
      predator.traits.speed * 0.42 +
      predator.traits.size * 0.24 +
      predator.traits.diet * 2.1 +
      predator.traits.sense * 0.006;
    const fleePower = prey.traits.speed * 0.38 + prey.traits.size * 0.1 + (1 - prey.traits.diet) * 0.22;
    if (huntPower + 0.35 < fleePower * 0.45) return false;

    const gain = prey.energy * 0.72 + prey.traits.size * 4.6 + 10;
    predator.energy = Math.min(170, predator.energy + gain);
    predator.huntCooldown = 10;
    prey.alive = false;
    prey.energy = 0;
    return true;
  }

  reproduce(creature) {
    if (this.living().length >= MAX_CREATURES) return null;
    const predator = creature.role === 'predator';
    const threshold = predator ? 88 + creature.traits.size * 1.9 : 86 + creature.traits.size * 2.4;
    if (creature.energy < threshold || creature.age < (predator ? 50 : 48) || creature.cooldown > 0) return null;

    const childTraits = inheritTraits(this.rng, creature.traits, this.mutationRate);
    const childRole = roleFromDiet(childTraits.diet, creature.role);
    const offset = 8 + childTraits.size;
    const ang = this.rng.range(0, Math.PI * 2);
    let x = creature.x + Math.cos(ang) * offset;
    let y = creature.y + Math.sin(ang) * offset;
    if (this.isObstacleAt(x, y)) {
      x = creature.x;
      y = creature.y;
    }
    const childEnergy = creature.energy * 0.42;
    creature.energy *= 0.5;
    creature.offspring += 1;
    creature.cooldown = predator ? 44 : 36;
    const child = this.addCreature(childRole, x, y, {
      traits: childTraits,
      energy: childEnergy,
      generation: creature.generation + 1,
      age: 0,
      angle: ang,
    });
    return child;
  }

  behave(creature, foodIndex, preyIndex, predatorIndex) {
    const sense = creature.traits.sense;
    let desired = creature.angle + (this.rng() - 0.5) * 0.55;
    let pace = 0.72;

    const predators = this.queryNear(predatorIndex, creature.x, creature.y, sense).filter(
      (p) => p.alive && p.id !== creature.id && p.role === 'predator',
    );
    const threat = this.nearest(predators, creature.x, creature.y, sense);

    if (creature.role === 'herbivore' && threat) {
      desired = angleTo(threat.x, threat.y, creature.x, creature.y);
      pace = 1.18;
    } else if (creature.role === 'predator' || creature.traits.diet >= 0.62) {
      const preyList = this.queryNear(preyIndex, creature.x, creature.y, sense).filter(
        (p) => p.alive && p.role === 'herbivore',
      );
      const prey = this.nearest(preyList, creature.x, creature.y, sense);
      if (prey) {
        desired = angleTo(creature.x, creature.y, prey.x, prey.y);
        pace = 1.18;
      } else {
        const foods = this.queryNear(foodIndex, creature.x, creature.y, sense * 0.7);
        const food = this.nearest(foods, creature.x, creature.y, sense * 0.7);
        if (food) {
          desired = angleTo(creature.x, creature.y, food.x, food.y);
          pace = 0.8;
        }
      }
    } else {
      const foods = this.queryNear(foodIndex, creature.x, creature.y, sense);
      const food = this.nearest(foods, creature.x, creature.y, sense);
      if (food) {
        desired = angleTo(creature.x, creature.y, food.x, food.y);
        pace = 1.0;
      }
    }

    creature.angle = turnToward(creature.angle, desired, 0.38);
    const speed = creature.traits.speed * pace;
    const nx = creature.x + Math.cos(creature.angle) * speed;
    const ny = creature.y + Math.sin(creature.angle) * speed;
    this.tryMove(creature, nx, ny);
    return speed;
  }

  metabolize(creature, movedSpeed) {
    const season = this.seasonState();
    const zone = ZONE_INFO[this.zoneAt(creature.x, creature.y)] || ZONE_INFO[ZONE_DEFAULT];
    const efficiency = Math.max(0.3, creature.traits.metabolism);
    const basal = (0.022 * creature.traits.size) / efficiency;
    const move = (0.014 * movedSpeed * movedSpeed * creature.traits.size) / efficiency;
    const sense = (0.00032 * creature.traits.sense) / efficiency;
    if (creature.cooldown > 0) creature.cooldown -= 1;
    const cost = (basal + move + sense) * season.metabolism * zone.metabolism;
    creature.energy -= cost;
    creature.age += 1;
    if (creature.energy <= 0 || creature.age > 2400) {
      creature.alive = false;
      creature.energy = 0;
    }
  }

  step() {
    this.events = [];
    this.maybeAdvanceSeason();
    this.growFood();

    const living = this.living();
    const foodIndex = this.spatialIndex(this.foods);
    const preyIndex = this.spatialIndex(living.filter((c) => c.role === 'herbivore'));
    const predatorIndex = this.spatialIndex(living.filter((c) => c.role === 'predator'));
    const moved = new Map();

    for (const creature of living) {
      if (!creature.alive) continue;
      moved.set(creature.id, this.behave(creature, foodIndex, preyIndex, predatorIndex));
    }

    const afterMove = this.living();
    const foodAfter = this.spatialIndex(this.foods);
    const preyAfter = this.spatialIndex(afterMove.filter((c) => c.role === 'herbivore'));

    for (const creature of afterMove) {
      if (!creature.alive) continue;
      if (creature.role === 'predator') {
        this.hunt(creature, preyAfter);
        this.forage(creature, foodAfter);
      } else {
        this.forage(creature, foodAfter);
      }
      this.metabolize(creature, moved.get(creature.id) || 0);
      if (creature.alive) this.reproduce(creature);
    }

    this.creatures = this.creatures.filter((c) => c.alive);
    this.tick += 1;
    if (this.tick % 4 === 0) this.recordHistory();
    return this.counts();
  }

  snapshot() {
    const creatures = this.living()
      .map((c) => ({
        id: c.id,
        role: c.role,
        x: round6(c.x),
        y: round6(c.y),
        angle: round6(c.angle),
        energy: round6(c.energy),
        age: c.age,
        generation: c.generation,
        offspring: c.offspring,
        traits: {
          speed: round6(c.traits.speed),
          size: round6(c.traits.size),
          sense: round6(c.traits.sense),
          metabolism: round6(c.traits.metabolism),
          diet: round6(c.traits.diet),
          hue: round6(c.traits.hue),
        },
      }))
      .sort((a, b) => a.id - b.id);
    const foods = this.foods
      .map((f) => ({
        id: f.id,
        x: round6(f.x),
        y: round6(f.y),
        energy: round6(f.energy),
        radius: round6(f.radius),
        hue: round6(f.hue),
      }))
      .sort((a, b) => a.id - b.id);
    return {
      seed: this.seed,
      rngState: this.rng.getState(),
      tick: this.tick,
      nextId: this.nextId,
      mutationRate: this.mutationRate,
      seasonEnabled: this.seasonEnabled,
      season: this.season,
      creatures,
      foods,
      zones: gridToArray(this.zones),
      obstacles: gridToArray(this.obstacles),
    };
  }

  toJSON() {
    return {
      version: SAVE_VERSION,
      preset: this.preset,
      seed: this.seed,
      rngState: this.rng.getState(),
      tick: this.tick,
      nextId: this.nextId,
      mutationRate: this.mutationRate,
      seasonEnabled: this.seasonEnabled,
      season: this.season,
      seasonLength: this.seasonLength,
      width: this.width,
      height: this.height,
      creatures: this.living().map((c) => ({
        id: c.id,
        role: c.role,
        x: c.x,
        y: c.y,
        angle: c.angle,
        energy: c.energy,
        age: c.age,
        generation: c.generation,
        offspring: c.offspring,
        cooldown: c.cooldown || 0,
        huntCooldown: c.huntCooldown || 0,
        traits: cloneTraits(c.traits),
      })),
      foods: this.foods.map((f) => ({
        id: f.id,
        x: f.x,
        y: f.y,
        energy: f.energy,
        radius: f.radius,
        hue: f.hue,
      })),
      zones: gridToArray(this.zones),
      obstacles: gridToArray(this.obstacles),
      history: this.history.slice(),
    };
  }

  fromJSON(data) {
    const raw = typeof data === 'string' ? JSON.parse(data) : data;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('无效的生态存档');
    }
    if (!Array.isArray(raw.creatures) || !Array.isArray(raw.foods)) {
      throw new Error('存档缺少生物或食物数据');
    }
    this.seed = (Number(raw.seed) >>> 0) || 1;
    this.rng = createRng(this.seed);
    if (raw.rngState != null) this.rng.setState(raw.rngState);
    this.tick = Number(raw.tick) || 0;
    this.nextId = Number(raw.nextId) || 1;
    this.mutationRate = raw.mutationRate == null ? 0.12 : Number(raw.mutationRate);
    this.seasonEnabled = raw.seasonEnabled !== false;
    this.season = SEASON_INFO[raw.season] ? raw.season : 'spring';
    this.seasonLength = Number(raw.seasonLength) || 360;
    this.preset = raw.preset || 'custom';
    this.zones = arrayToGrid(raw.zones, ZONE_DEFAULT);
    this.obstacles = arrayToGrid(raw.obstacles, 0);
    this.history = Array.isArray(raw.history) ? raw.history.slice() : [];
    this.creatures = [];
    this.foods = [];
    for (const c of raw.creatures || []) {
      this.creatures.push(
        this.makeCreature(c.role === 'predator' ? 'predator' : 'herbivore', c.x, c.y, {
          id: c.id,
          angle: c.angle,
          energy: c.energy,
          age: c.age,
          generation: c.generation,
          offspring: c.offspring,
          cooldown: c.cooldown || 0,
          huntCooldown: c.huntCooldown || 0,
          traits: c.traits,
        }),
      );
    }
    for (const f of raw.foods || []) {
      this.foods.push(
        this.makeFood(f.x, f.y, {
          id: f.id,
          energy: f.energy,
          radius: f.radius,
          hue: f.hue,
        }),
      );
    }
    return this;
  }

  clearLife() {
    this.creatures = [];
    this.foods = [];
    this.history = [];
    this.tick = 0;
  }

  applyPreset(name, options = {}) {
    const preset = PRESETS[name] || PRESETS.balanced;
    if (options.resetRng !== false) {
      this.seed = preset.seed;
      this.rng = createRng(this.seed);
    }
    this.preset = preset.id;
    this.mutationRate = preset.mutationRate;
    this.seasonEnabled = preset.seasonEnabled;
    this.season = preset.season;
    this.seasonLength = preset.seasonLength || 360;
    this.tick = 0;
    this.nextId = 1;
    this.creatures = [];
    this.foods = [];
    this.history = [];
    this.zones = emptyGrid(ZONE_DEFAULT);
    this.obstacles = emptyGrid(0);

    preset.paint(this);
    for (let i = 0; i < preset.food; i += 1) {
      const p = this.randomOpenPoint();
      this.addFood(p.x, p.y);
    }
    for (let i = 0; i < preset.herbivores; i += 1) {
      const p = this.randomOpenPoint();
      this.addHerbivore(p.x, p.y, {
        traits: jitterTraits(this.rng, 'herbivore', 0.08),
        energy: 46 + this.rng() * 16,
      });
    }
    for (let i = 0; i < preset.predators; i += 1) {
      const p = this.randomOpenPoint();
      this.addPredator(p.x, p.y, {
        traits: jitterTraits(this.rng, 'predator', 0.08),
        energy: 72 + this.rng() * 18,
      });
    }
    this.recordHistory();
    return this;
  }
}

function round6(n) {
  return Math.round(Number(n) * 1e6) / 1e6;
}

function jitterTraits(rng, role, amount) {
  const traits = normalizeTraits({}, role);
  for (const key of TRAIT_KEYS) {
    if (key === 'hue') {
      traits.hue = (traits.hue + (rng() * 2 - 1) * 28 + 360) % 360;
    } else if (key === 'diet') {
      const delta = (rng() * 2 - 1) * amount * 0.4;
      traits.diet = Math.min(1, Math.max(0, traits.diet + delta));
    } else {
      const [lo, hi] = key === 'speed' ? [0.35, 3.4]
        : key === 'size' ? [3.6, 16.5]
        : key === 'sense' ? [18, 150]
        : [0.38, 1.92];
      const span = hi - lo;
      traits[key] = Math.min(hi, Math.max(lo, traits[key] + (rng() * 2 - 1) * span * amount));
    }
  }
  return traits;
}

function paintCircleZone(world, x, y, r, zone) {
  world.paintZone(x, y, zone, r);
}

function paintCircleObstacle(world, x, y, r) {
  world.paintObstacle(x, y, r);
}

export const PRESETS = {
  balanced: {
    id: 'balanced',
    name: '平衡花园',
    seed: 20261229,
    mutationRate: 0.12,
    seasonEnabled: true,
    season: 'spring',
    food: 70,
    herbivores: 28,
    predators: 5,
    paint(world) {
      paintCircleZone(world, 180, 150, 78, ZONE_FERTILE);
      paintCircleZone(world, 620, 360, 70, ZONE_FERTILE);
      paintCircleZone(world, 430, 90, 54, ZONE_HARSH);
      paintCircleObstacle(world, 390, 260, 28);
      paintCircleObstacle(world, 418, 292, 22);
      paintCircleObstacle(world, 120, 400, 20);
    },
  },
  predatorRace: {
    id: 'predatorRace',
    name: '捕食竞赛',
    seed: 88021,
    mutationRate: 0.18,
    seasonEnabled: true,
    season: 'summer',
    food: 48,
    herbivores: 34,
    predators: 9,
    paint(world) {
      paintCircleZone(world, 400, 260, 90, ZONE_FERTILE);
      paintCircleZone(world, 90, 80, 50, ZONE_HARSH);
      paintCircleZone(world, 720, 450, 48, ZONE_HARSH);
      paintCircleObstacle(world, 250, 180, 18);
      paintCircleObstacle(world, 560, 340, 18);
    },
  },
  island: {
    id: 'island',
    name: '孤岛演化',
    seed: 44117,
    mutationRate: 0.16,
    seasonEnabled: true,
    season: 'autumn',
    food: 54,
    herbivores: 24,
    predators: 5,
    paint(world) {
      for (let y = 0; y < WORLD_HEIGHT; y += 10) {
        world.paintObstacle(400, y, 16);
      }
      paintCircleObstacle(world, 400, 260, 36);
      paintCircleZone(world, 180, 160, 70, ZONE_FERTILE);
      paintCircleZone(world, 620, 340, 70, ZONE_FERTILE);
      paintCircleZone(world, 180, 400, 46, ZONE_HARSH);
      paintCircleZone(world, 640, 120, 46, ZONE_HARSH);
    },
  },
  harshWinter: {
    id: 'harshWinter',
    name: '极端寒冬',
    seed: 13007,
    mutationRate: 0.1,
    seasonEnabled: true,
    season: 'winter',
    food: 36,
    herbivores: 22,
    predators: 5,
    paint(world) {
      paintCircleZone(world, 160, 140, 60, ZONE_FERTILE);
      paintCircleZone(world, 300, 280, 110, ZONE_HARSH);
      paintCircleZone(world, 560, 180, 100, ZONE_HARSH);
      paintCircleZone(world, 640, 400, 80, ZONE_HARSH);
      paintCircleObstacle(world, 480, 300, 26);
      paintCircleObstacle(world, 220, 360, 18);
    },
  },
};

export function loadWorld(data) {
  const world = new World({ empty: true, seed: 1 });
  world.fromJSON(data);
  return world;
}

export { cloneGrid };
