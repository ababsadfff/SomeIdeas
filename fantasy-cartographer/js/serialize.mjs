import { ARCHETYPES, DEFAULT_HEIGHT, DEFAULT_WIDTH, SEA_LEVEL } from './generate.mjs';
import { LANDMARK_TYPES } from './names.mjs';
import { MAP_STYLES } from './styles.mjs';

export const STORAGE_KEY = 'fantasy-cartographer-v1';

function asNumberArray(value, length, name) {
  if (!Array.isArray(value) || value.length !== length) {
    throw new Error(`${name} 长度无效`);
  }
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const n = Number(value[i]);
    if (!Number.isFinite(n)) throw new Error(`${name} 含有非数字`);
    out[i] = n;
  }
  return out;
}

function asByteArray(value, length, name) {
  if (!Array.isArray(value) || value.length !== length) {
    throw new Error(`${name} 长度无效`);
  }
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    out[i] = value[i] ? 1 : 0;
  }
  return out;
}

export function serializeMap(map) {
  return {
    version: 1,
    seed: String(map.seed),
    archetype: map.archetype,
    style: map.style,
    width: map.width,
    height: map.height,
    seaLevel: map.seaLevel,
    elevation: Array.from(map.elevation, (v) => Number(v.toFixed(5))),
    moisture: map.moisture ? Array.from(map.moisture, (v) => Number(v.toFixed(5))) : [],
    forest: map.forest ? Array.from(map.forest) : [],
    mountain: map.mountain ? Array.from(map.mountain) : [],
    rivers: (map.rivers || []).map((river) => ({
      points: river.points.map((p) => ({ x: Number(p.x.toFixed(3)), y: Number(p.y.toFixed(3)) })),
    })),
    landmarks: (map.landmarks || []).map((lm) => ({
      id: String(lm.id),
      type: lm.type,
      x: Number(lm.x),
      y: Number(lm.y),
      label: String(lm.label ?? ''),
    })),
    title: {
      text: String(map.title?.text ?? ''),
      x: Number(map.title?.x ?? 0.5),
      y: Number(map.title?.y ?? 0.08),
    },
  };
}

export function deserializeMap(input) {
  const data = typeof input === 'string' ? JSON.parse(input) : input;
  if (!data || typeof data !== 'object') throw new Error('存档不是对象');
  if (data.version !== 1) throw new Error('不支持的存档版本');

  const width = Number(data.width);
  const height = Number(data.height);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 8 || height < 8 || width > 256 || height > 256) {
    throw new Error('地图尺寸无效');
  }
  if (!ARCHETYPES[data.archetype]) throw new Error('未知地图原型');
  if (data.style && !MAP_STYLES[data.style]) throw new Error('未知画风');

  const length = width * height;
  const elevation = asNumberArray(data.elevation, length, '高程');
  for (let i = 0; i < elevation.length; i++) {
    if (elevation[i] < 0 || elevation[i] > 1) throw new Error('高程超出范围');
  }

  const seaLevel = Number(data.seaLevel ?? SEA_LEVEL);
  if (!Number.isFinite(seaLevel) || seaLevel <= 0 || seaLevel >= 1) {
    throw new Error('海平面无效');
  }

  const moisture = Array.isArray(data.moisture) && data.moisture.length === length
    ? asNumberArray(data.moisture, length, '湿度')
    : new Float32Array(length);
  const forest = Array.isArray(data.forest) && data.forest.length === length
    ? asByteArray(data.forest, length, '树林')
    : new Uint8Array(length);
  const mountain = Array.isArray(data.mountain) && data.mountain.length === length
    ? asByteArray(data.mountain, length, '山脉')
    : new Uint8Array(length);

  const rivers = Array.isArray(data.rivers) ? data.rivers.map((river, ri) => {
    if (!river || !Array.isArray(river.points)) throw new Error(`河流 ${ri} 无效`);
    return {
      points: river.points.map((p) => {
        const x = Number(p.x);
        const y = Number(p.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('河流坐标无效');
        return { x, y };
      }),
    };
  }) : [];

  const landmarks = Array.isArray(data.landmarks) ? data.landmarks.map((lm, i) => {
    if (!lm || !LANDMARK_TYPES[lm.type]) throw new Error(`地标 ${i} 类型无效`);
    const x = Number(lm.x);
    const y = Number(lm.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`地标 ${i} 坐标无效`);
    return {
      id: String(lm.id ?? `lm-${i + 1}`),
      type: lm.type,
      x,
      y,
      label: String(lm.label ?? ''),
    };
  }) : [];

  const title = data.title && typeof data.title === 'object' ? data.title : {};

  return {
    version: 1,
    seed: String(data.seed ?? '未名'),
    archetype: data.archetype,
    style: data.style || 'parchment',
    width: width || DEFAULT_WIDTH,
    height: height || DEFAULT_HEIGHT,
    seaLevel,
    elevation,
    moisture,
    forest,
    mountain,
    rivers,
    landmarks,
    title: {
      text: String(title.text ?? '未名舆图'),
      x: Number.isFinite(Number(title.x)) ? Number(title.x) : 0.5,
      y: Number.isFinite(Number(title.y)) ? Number(title.y) : 0.08,
    },
  };
}

export function mapsEqual(a, b) {
  const sa = JSON.stringify(serializeMap(a));
  const sb = JSON.stringify(serializeMap(b));
  return sa === sb;
}

export function saveToStorage(map, storage = globalThis.localStorage) {
  if (!storage) throw new Error('当前环境没有 localStorage');
  storage.setItem(STORAGE_KEY, JSON.stringify(serializeMap(map)));
}

export function loadFromStorage(storage = globalThis.localStorage) {
  if (!storage) throw new Error('当前环境没有 localStorage');
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return null;
  return deserializeMap(raw);
}
