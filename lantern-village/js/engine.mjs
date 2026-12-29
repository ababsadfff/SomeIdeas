/**
 * 灯笼村细胞自动机引擎
 * 纯 ES 模块，可在 Node.js 中直接测试，不依赖 DOM。
 */

export const TRAIL_MAX = 10;

export const RULES = {
  conway: {
    id: 'conway',
    name: '康威生命游戏',
    notation: 'B3/S23',
    birth: [3],
    survive: [2, 3],
  },
  highlife: {
    id: 'highlife',
    name: '高生活',
    notation: 'B36/S23',
    birth: [3, 6],
    survive: [2, 3],
  },
  daynight: {
    id: 'daynight',
    name: '昼夜',
    notation: 'B3678/S34678',
    birth: [3, 6, 7, 8],
    survive: [3, 4, 6, 7, 8],
  },
  cozy: {
    id: 'cozy',
    name: '温馨生长',
    notation: 'B3/S234',
    birth: [3],
    survive: [2, 3, 4],
  },
};

export const RULE_IDS = Object.keys(RULES);

export function parseNotation(notation) {
  const text = String(notation || '').toUpperCase().replace(/\s+/g, '');
  const match = /^B([0-8]*)\/S([0-8]*)$/.exec(text);
  if (!match) {
    throw new Error(`无法解析规则: ${notation}`);
  }
  const uniq = (digits) =>
    [...new Set(digits.split('').map(Number))].sort((a, b) => a - b);
  return { birth: uniq(match[1]), survive: uniq(match[2]), notation: text };
}

export function resolveRule(rule) {
  if (!rule) return RULES.conway;
  if (typeof rule === 'string') {
    if (RULES[rule]) return RULES[rule];
    const parsed = parseNotation(rule);
    return {
      id: parsed.notation,
      name: parsed.notation,
      notation: parsed.notation,
      birth: parsed.birth,
      survive: parsed.survive,
    };
  }
  if (Array.isArray(rule.birth) && Array.isArray(rule.survive)) {
    return {
      id: rule.id || 'custom',
      name: rule.name || '自定义',
      notation: rule.notation || formatNotation(rule.birth, rule.survive),
      birth: [...rule.birth],
      survive: [...rule.survive],
    };
  }
  throw new Error('无效的规则定义');
}

export function formatNotation(birth, survive) {
  return `B${[...birth].sort((a, b) => a - b).join('')}/S${[...survive]
    .sort((a, b) => a - b)
    .join('')}`;
}

function cloneTyped(src, Type) {
  const out = new Type(src.length);
  out.set(src);
  return out;
}

export class VillageWorld {
  constructor(options = {}) {
    const width = options.width ?? 48;
    const height = options.height ?? 32;
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
      throw new Error('地图尺寸必须为正整数');
    }
    this.width = width;
    this.height = height;
    this.wrap = options.wrap !== false;
    this.rule = resolveRule(options.rule ?? 'conway');
    this.generation = options.generation ?? 0;
    const size = width * height;
    this.alive = options.alive ? cloneTyped(options.alive, Uint8Array) : new Uint8Array(size);
    this.age = options.age ? cloneTyped(options.age, Uint16Array) : new Uint16Array(size);
    this.trail = options.trail ? cloneTyped(options.trail, Uint8Array) : new Uint8Array(size);
    if (this.alive.length !== size || this.age.length !== size || this.trail.length !== size) {
      throw new Error('格子数组长度与地图尺寸不符');
    }
  }

  get size() {
    return this.width * this.height;
  }

  index(x, y) {
    return y * this.width + x;
  }

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  normalize(x, y) {
    if (this.wrap) {
      const nx = ((x % this.width) + this.width) % this.width;
      const ny = ((y % this.height) + this.height) % this.height;
      return [nx, ny];
    }
    if (!this.inBounds(x, y)) return null;
    return [x, y];
  }

  isAlive(x, y) {
    const pos = this.normalize(x, y);
    if (!pos) return false;
    return this.alive[this.index(pos[0], pos[1])] === 1;
  }

  getAge(x, y) {
    const pos = this.normalize(x, y);
    if (!pos) return 0;
    return this.age[this.index(pos[0], pos[1])];
  }

  getTrail(x, y) {
    const pos = this.normalize(x, y);
    if (!pos) return 0;
    return this.trail[this.index(pos[0], pos[1])];
  }

  setRule(rule) {
    this.rule = resolveRule(rule);
    return this.rule;
  }

  setWrap(wrap) {
    this.wrap = Boolean(wrap);
  }

  setCell(x, y, alive, age) {
    if (!this.inBounds(x, y)) return;
    const i = this.index(x, y);
    if (alive) {
      const wasAlive = this.alive[i] === 1;
      this.alive[i] = 1;
      this.trail[i] = 0;
      if (age != null) {
        this.age[i] = Math.max(1, age | 0);
      } else if (!wasAlive) {
        this.age[i] = 1;
      }
    } else if (this.alive[i] === 1) {
      this.alive[i] = 0;
      this.age[i] = 0;
      this.trail[i] = TRAIL_MAX;
    } else {
      this.alive[i] = 0;
      this.age[i] = 0;
    }
  }

  paint(x, y, alive, brush = 1) {
    const radius = Math.max(0, (brush | 0) - 1);
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > radius * radius + radius) continue;
        const tx = x + dx;
        const ty = y + dy;
        if (this.wrap) {
          const pos = this.normalize(tx, ty);
          this.setCell(pos[0], pos[1], alive);
        } else if (this.inBounds(tx, ty)) {
          this.setCell(tx, ty, alive);
        }
      }
    }
  }

  stamp(originX, originY, pattern) {
    for (const [dx, dy] of pattern) {
      const x = originX + dx;
      const y = originY + dy;
      if (this.wrap) {
        const pos = this.normalize(x, y);
        this.setCell(pos[0], pos[1], true);
      } else if (this.inBounds(x, y)) {
        this.setCell(x, y, true);
      }
    }
  }

  countNeighbors(x, y) {
    let count = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        if (this.isAlive(x + dx, y + dy)) count++;
      }
    }
    return count;
  }

  population() {
    let n = 0;
    for (let i = 0; i < this.alive.length; i++) n += this.alive[i];
    return n;
  }

  clear() {
    this.alive.fill(0);
    this.age.fill(0);
    this.trail.fill(0);
    this.generation = 0;
  }

  randomize(density = 0.28, rng = Math.random) {
    this.clear();
    const p = Math.min(1, Math.max(0, density));
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (rng() < p) this.setCell(x, y, true, 1 + Math.floor(rng() * 6));
      }
    }
  }

  loadCells(cells, ages) {
    this.clear();
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const i = this.index(x, y);
        if (cells[i]) {
          this.alive[i] = 1;
          this.age[i] = ages ? Math.max(1, ages[i] | 0) : 1;
          this.trail[i] = 0;
        }
      }
    }
  }

  step() {
    const nextAlive = new Uint8Array(this.size);
    const nextAge = new Uint16Array(this.size);
    const nextTrail = new Uint8Array(this.size);
    const birth = new Set(this.rule.birth);
    const survive = new Set(this.rule.survive);

    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const i = this.index(x, y);
        const neighbors = this.countNeighbors(x, y);
        const living = this.alive[i] === 1;
        let willLive = false;
        if (living) willLive = survive.has(neighbors);
        else willLive = birth.has(neighbors);

        if (willLive) {
          nextAlive[i] = 1;
          nextAge[i] = living ? Math.min(65535, this.age[i] + 1) : 1;
          nextTrail[i] = 0;
        } else {
          nextAlive[i] = 0;
          nextAge[i] = 0;
          if (living) nextTrail[i] = TRAIL_MAX;
          else nextTrail[i] = this.trail[i] > 0 ? this.trail[i] - 1 : 0;
        }
      }
    }

    this.alive = nextAlive;
    this.age = nextAge;
    this.trail = nextTrail;
    this.generation += 1;
    return this;
  }

  snapshot() {
    return {
      width: this.width,
      height: this.height,
      wrap: this.wrap,
      rule: this.rule.id,
      notation: this.rule.notation,
      generation: this.generation,
      alive: Array.from(this.alive),
      age: Array.from(this.age),
      trail: Array.from(this.trail),
    };
  }

  clone() {
    return VillageWorld.fromSnapshot(this.snapshot());
  }

  static fromSnapshot(data) {
    if (!data || typeof data !== 'object') {
      throw new Error('无效的村落快照');
    }
    const world = new VillageWorld({
      width: data.width,
      height: data.height,
      wrap: data.wrap !== false,
      rule: data.rule || data.notation || 'conway',
      generation: data.generation ?? 0,
    });
    const size = world.size;
    const alive = data.alive || data.cells;
    if (!Array.isArray(alive) || alive.length !== size) {
      throw new Error('快照中的存活格子数据无效');
    }
    for (let i = 0; i < size; i++) {
      world.alive[i] = alive[i] ? 1 : 0;
    }
    if (Array.isArray(data.age) && data.age.length === size) {
      for (let i = 0; i < size; i++) world.age[i] = data.age[i] | 0;
    } else {
      for (let i = 0; i < size; i++) world.age[i] = world.alive[i] ? 1 : 0;
    }
    if (Array.isArray(data.trail) && data.trail.length === size) {
      for (let i = 0; i < size; i++) world.trail[i] = data.trail[i] | 0;
    }
    return world;
  }
}

export function createWorld(options) {
  return new VillageWorld(options);
}

/** 根据年龄与邻居给出村落角色，供渲染与测试共用。 */
export function classifyCell(world, x, y) {
  if (!world.isAlive(x, y)) {
    return world.getTrail(x, y) > 0 ? 'path' : 'empty';
  }
  const age = world.getAge(x, y);
  const neighbors = world.countNeighbors(x, y);
  if (age <= 1) return neighbors >= 2 ? 'tent' : 'sapling';
  if (age <= 3) return neighbors >= 3 ? 'cottage' : 'young-tree';
  if (age <= 8) {
    if (neighbors >= 4) return 'garden';
    if (neighbors >= 2) return 'cottage';
    return 'tree';
  }
  if (neighbors <= 1) return 'lantern';
  if (neighbors >= 5) return 'manor';
  if (neighbors >= 3) return 'garden';
  return 'cottage';
}

export function maturationStage(age) {
  if (age <= 0) return 'none';
  if (age === 1) return 'sprout';
  if (age <= 3) return 'young';
  if (age <= 8) return 'mature';
  return 'elder';
}
