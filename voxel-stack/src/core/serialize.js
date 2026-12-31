import { PALETTES, isHexColor } from "./palettes.js";
import { MAX_HEIGHT, MAX_SIZE, MIN_SIZE, createVolume } from "./volume.js";

export const PROJECT_VERSION = 1;
export const STORAGE_KEY = "voxel-stack-project-v1";

export function serializeProject(project) {
  const { volume, palette, paletteId, name, layer } = project;
  return {
    version: PROJECT_VERSION,
    name: String(name || "未命名堆叠"),
    width: volume.width,
    depth: volume.depth,
    height: volume.height,
    layer: layer ?? 0,
    paletteId: paletteId || "workshop",
    palette: [...palette],
    voxels: Array.from(volume.data),
  };
}

export function validateProject(raw) {
  const errors = [];
  if (!raw || typeof raw !== "object") {
    return { ok: false, errors: ["项目必须是 JSON 对象"] };
  }
  if (raw.version !== PROJECT_VERSION) {
    errors.push(`不支持的版本: ${raw.version}`);
  }
  const width = Number(raw.width);
  const depth = Number(raw.depth);
  const height = Number(raw.height);
  if (!Number.isInteger(width) || width < MIN_SIZE || width > MAX_SIZE) {
    errors.push("宽度超出范围");
  }
  if (!Number.isInteger(depth) || depth < MIN_SIZE || depth > MAX_SIZE) {
    errors.push("深度超出范围");
  }
  if (!Number.isInteger(height) || height < 1 || height > MAX_HEIGHT) {
    errors.push("高度超出范围");
  }
  if (!Array.isArray(raw.palette) || raw.palette.length < 2) {
    errors.push("调色板无效");
  } else if (!raw.palette.every(isHexColor)) {
    errors.push("调色板颜色格式无效");
  }
  const expected = width * depth * height;
  if (!Array.isArray(raw.voxels) || raw.voxels.length !== expected) {
    errors.push("体素数据长度与尺寸不符");
  } else {
    const maxIndex = Array.isArray(raw.palette) ? raw.palette.length - 1 : 0;
    for (let i = 0; i < raw.voxels.length; i += 1) {
      const v = raw.voxels[i];
      if (!Number.isInteger(v) || v < 0 || v > maxIndex) {
        errors.push("体素索引超出调色板");
        break;
      }
    }
  }
  if (raw.layer != null) {
    const layer = Number(raw.layer);
    if (!Number.isInteger(layer) || layer < 0 || layer >= height) {
      errors.push("当前图层无效");
    }
  }
  return { ok: errors.length === 0, errors };
}

export function parseProject(input) {
  let raw = input;
  if (typeof input === "string") {
    try {
      raw = JSON.parse(input);
    } catch {
      return { ok: false, errors: ["JSON 解析失败"] };
    }
  }
  const check = validateProject(raw);
  if (!check.ok) return check;

  const volume = createVolume(raw.width, raw.depth, raw.height);
  volume.data.set(raw.voxels);
  const paletteId = typeof raw.paletteId === "string" ? raw.paletteId : PALETTES[0].id;
  return {
    ok: true,
    project: {
      name: String(raw.name || "未命名堆叠"),
      volume,
      palette: [...raw.palette],
      paletteId,
      layer: raw.layer ?? 0,
    },
  };
}

export function roundTripProject(project) {
  return parseProject(JSON.stringify(serializeProject(project)));
}
