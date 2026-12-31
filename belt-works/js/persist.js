import {
  COLORS,
  DIRS,
  TILE,
  clone,
  inBounds,
  normalizeTile,
} from './engine.js';

export const STORAGE_KEY = 'belt-works-progress-v1';
export const FORMAT = 'belt-works-level';
export const FORMAT_VERSION = 1;

const TILE_TYPES = new Set(Object.values(TILE));

export function defaultProgress() {
  return {
    unlocked: 1,
    stars: {},
    lastLevel: '01',
    sandbox: null,
    layouts: {},
  };
}

export function loadProgress(storage = globalThis.localStorage) {
  const fallback = defaultProgress();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const data = JSON.parse(raw);
    return {
      unlocked: Math.max(1, Math.min(10, Number(data.unlocked) || 1)),
      stars: data.stars && typeof data.stars === 'object' ? data.stars : {},
      lastLevel: typeof data.lastLevel === 'string' ? data.lastLevel : '01',
      sandbox: data.sandbox || null,
      layouts: data.layouts && typeof data.layouts === 'object' ? data.layouts : {},
    };
  } catch {
    return fallback;
  }
}

export function saveProgress(progress, storage = globalThis.localStorage) {
  if (!storage) return;
  storage.setItem(STORAGE_KEY, JSON.stringify(progress));
}

function fail(message) {
  return { ok: false, error: message, level: null };
}

function validateTile(tile, level, index) {
  if (!tile || typeof tile !== 'object') return `第 ${index + 1} 个格子不是对象`;
  if (!TILE_TYPES.has(tile.type)) return `第 ${index + 1} 个格子类型无效`;
  if (!Number.isInteger(tile.x) || !Number.isInteger(tile.y)) return `第 ${index + 1} 个格子坐标必须是整数`;
  if (!inBounds(level, tile.x, tile.y)) return `第 ${index + 1} 个格子超出棋盘`;
  if ((tile.type === TILE.BELT || tile.type === TILE.SPAWNER || tile.type === TILE.SPLITTER || tile.type === TILE.SORTER) && tile.dir && !DIRS.includes(tile.dir)) {
    return `第 ${index + 1} 个格子方向无效`;
  }
  if ((tile.type === TILE.SPLITTER || tile.type === TILE.SORTER) && tile.alt && !DIRS.includes(tile.alt)) {
    return `第 ${index + 1} 个格子副方向无效`;
  }
  if ((tile.type === TILE.SPAWNER || tile.type === TILE.CHUTE || tile.type === TILE.SORTER) && tile.color && !COLORS.includes(tile.color)) {
    return `第 ${index + 1} 个格子颜色无效`;
  }
  if (tile.type === TILE.SPAWNER && tile.sequence) {
    if (!Array.isArray(tile.sequence) || tile.sequence.some((c) => !COLORS.includes(c))) {
      return `第 ${index + 1} 个发件口颜色序列无效`;
    }
  }
  return null;
}

export function validateLevel(data) {
  if (!data || typeof data !== 'object') return fail('关卡数据必须是对象');
  if (data.format && data.format !== FORMAT) return fail('无法识别的关卡格式');
  if (data.version && data.version !== FORMAT_VERSION) return fail('不支持的关卡版本');

  const width = Number(data.width);
  const height = Number(data.height);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 4 || height < 4 || width > 16 || height > 12) {
    return fail('棋盘尺寸必须在 4×4 到 16×12 之间');
  }

  const level = {
    format: FORMAT,
    version: FORMAT_VERSION,
    id: typeof data.id === 'string' ? data.id : 'custom',
    name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : '未命名关卡',
    blurb: typeof data.blurb === 'string' ? data.blurb : '',
    width,
    height,
    budget: Number.isInteger(data.budget) ? data.budget : 40,
    par: Number.isInteger(data.par) ? data.par : 24,
    allowed: Array.isArray(data.allowed) ? data.allowed.filter((t) => TILE_TYPES.has(t)) : ['belt', 'splitter', 'sorter', 'bridge'],
    tiles: [],
    failOnError: data.failOnError !== false,
  };

  const tiles = Array.isArray(data.tiles) ? data.tiles : [];
  const seen = new Set();
  for (let i = 0; i < tiles.length; i += 1) {
    const err = validateTile(tiles[i], level, i);
    if (err) return fail(err);
    const key = `${tiles[i].x},${tiles[i].y}`;
    if (seen.has(key)) return fail(`坐标 ${key} 上有重叠格子`);
    seen.add(key);
    level.tiles.push(normalizeTile({ ...tiles[i] }));
  }

  const placements = Array.isArray(data.placements) ? data.placements : [];
  level.placements = [];
  for (let i = 0; i < placements.length; i += 1) {
    const err = validateTile(placements[i], level, i);
    if (err) return fail(`布置：${err}`);
    const key = `${placements[i].x},${placements[i].y}`;
    if (seen.has(key)) return fail(`布置坐标 ${key} 与固定设施重叠`);
    seen.add(key);
    level.placements.push(normalizeTile({ ...placements[i] }));
  }

  return { ok: true, error: null, level };
}

export function serializeLevel(level, placements = []) {
  return {
    format: FORMAT,
    version: FORMAT_VERSION,
    id: level.id || 'custom',
    name: level.name || '未命名关卡',
    blurb: level.blurb || '',
    width: level.width,
    height: level.height,
    budget: level.budget,
    par: level.par,
    allowed: clone(level.allowed || []),
    tiles: clone(level.tiles || []),
    placements: clone(placements || []),
    failOnError: level.failOnError !== false,
  };
}

export function parseLevelJson(text) {
  try {
    const data = JSON.parse(text);
    return validateLevel(data);
  } catch {
    return fail('JSON 无法解析');
  }
}

export function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
