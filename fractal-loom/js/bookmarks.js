import { FAMILIES, cloneView, defaultView } from "./math.js";
import { PALETTE_MAP } from "./palettes.js";

export const STORAGE_KEY = "fractal-loom.bookmarks.v1";
export const APP_ID = "fractal-loom";
export const SCHEMA_VERSION = 1;

export const CURATED_BOOKMARKS = Object.freeze([
  {
    id: "seahorse",
    name: "海马谷",
    builtin: true,
    view: {
      family: FAMILIES.mandelbrot,
      centerX: -0.743643887037151,
      centerY: 0.13182590420533,
      scale: 0.0036,
      juliaRe: -0.743643887037151,
      juliaIm: 0.13182590420533,
      maxIter: 512,
      palette: "aurora",
      phase: 0.08,
    },
  },
  {
    id: "elephant",
    name: "象谷",
    builtin: true,
    view: {
      family: FAMILIES.mandelbrot,
      centerX: 0.2819,
      centerY: 0.01,
      scale: 0.014,
      juliaRe: 0.2819,
      juliaIm: 0.01,
      maxIter: 420,
      palette: "ukiyo",
      phase: 0.12,
    },
  },
  {
    id: "mini-mandelbrot",
    name: "迷你曼德勃罗",
    builtin: true,
    view: {
      family: FAMILIES.mandelbrot,
      centerX: -1.749,
      centerY: 0,
      scale: 0.01,
      juliaRe: -1.749,
      juliaIm: 0,
      maxIter: 480,
      palette: "nebula",
      phase: 0.2,
    },
  },
  {
    id: "double-spiral",
    name: "双螺旋",
    builtin: true,
    view: {
      family: FAMILIES.julia,
      centerX: 0,
      centerY: 0,
      scale: 3.0,
      juliaRe: -0.4,
      juliaIm: 0.6,
      maxIter: 320,
      palette: "lava",
      phase: 0.05,
    },
  },
  {
    id: "dendrite-julia",
    name: "树枝状朱利亚",
    builtin: true,
    view: {
      family: FAMILIES.julia,
      centerX: 0,
      centerY: 0,
      scale: 3.0,
      juliaRe: 0,
      juliaIm: 1,
      maxIter: 360,
      palette: "ink",
      phase: 0,
    },
  },
]);

const FAMILIES_SET = new Set(Object.values(FAMILIES));

function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

export function validateView(raw) {
  if (!raw || typeof raw !== "object") {
    throw new Error("视图必须是对象");
  }
  if (!FAMILIES_SET.has(raw.family)) {
    throw new Error("未知的分形家族");
  }
  const fields = ["centerX", "centerY", "scale", "juliaRe", "juliaIm", "phase"];
  for (const key of fields) {
    if (!isFiniteNumber(raw[key])) {
      throw new Error(`字段 ${key} 必须是有限数字`);
    }
  }
  if (!Number.isInteger(raw.maxIter) || raw.maxIter < 16 || raw.maxIter > 4096) {
    throw new Error("maxIter 必须是 16 到 4096 的整数");
  }
  if (raw.scale <= 0 || raw.scale > 16) {
    throw new Error("scale 超出允许范围");
  }
  if (!PALETTE_MAP[raw.palette]) {
    throw new Error("未知调色板");
  }
  return {
    family: raw.family,
    centerX: raw.centerX,
    centerY: raw.centerY,
    scale: raw.scale,
    juliaRe: raw.juliaRe,
    juliaIm: raw.juliaIm,
    maxIter: raw.maxIter,
    palette: raw.palette,
    phase: raw.phase,
  };
}

export function validateBookmark(raw, index = 0) {
  if (!raw || typeof raw !== "object") {
    throw new Error(`书签 #${index + 1} 无效`);
  }
  if (typeof raw.name !== "string" || !raw.name.trim()) {
    throw new Error(`书签 #${index + 1} 缺少名称`);
  }
  const name = raw.name.trim().slice(0, 40);
  const id =
    typeof raw.id === "string" && raw.id.trim()
      ? raw.id.trim().slice(0, 64)
      : `custom-${index + 1}`;
  return {
    id,
    name,
    builtin: false,
    view: validateView(raw.view || raw),
  };
}

export function validateDocument(raw) {
  if (!raw || typeof raw !== "object") {
    throw new Error("JSON 根节点必须是对象");
  }
  if (raw.app !== APP_ID) {
    throw new Error("不是分形织机的书签文件");
  }
  if (raw.version !== SCHEMA_VERSION) {
    throw new Error("不支持的书签版本");
  }
  if (!Array.isArray(raw.bookmarks)) {
    throw new Error("bookmarks 必须是数组");
  }
  const bookmarks = raw.bookmarks.map((item, i) => validateBookmark(item, i));
  const view = raw.view ? validateView(raw.view) : null;
  return { app: APP_ID, version: SCHEMA_VERSION, view, bookmarks };
}

export function serializeDocument(view, bookmarks) {
  return {
    app: APP_ID,
    version: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    view: cloneView(view),
    bookmarks: bookmarks.map((b) => ({
      id: b.id,
      name: b.name,
      view: cloneView(b.view),
    })),
  };
}

export function parseBookmarkJson(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("无法解析 JSON");
  }
  return validateDocument(raw);
}

export function loadCustomBookmarks(storage) {
  if (!storage) return [];
  try {
    const text = storage.getItem(STORAGE_KEY);
    if (!text) return [];
    const raw = JSON.parse(text);
    if (!Array.isArray(raw)) return [];
    return raw.map((item, i) => validateBookmark(item, i));
  } catch {
    return [];
  }
}

export function saveCustomBookmarks(storage, bookmarks) {
  if (!storage) return;
  const payload = bookmarks.map((b) => ({
    id: b.id,
    name: b.name,
    view: cloneView(b.view),
  }));
  storage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

export function createCustomBookmark(name, view) {
  const trimmed = String(name || "").trim().slice(0, 40);
  if (!trimmed) throw new Error("请输入书签名称");
  return {
    id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: trimmed,
    builtin: false,
    view: validateView({ ...defaultView(view.family), ...cloneView(view) }),
  };
}

export function roundTripBookmarks(view, bookmarks) {
  const json = JSON.stringify(serializeDocument(view, bookmarks));
  return parseBookmarkJson(json);
}
