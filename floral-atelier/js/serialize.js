import { closePolygon, isFinitePoint } from "./geometry.js";
import { PALETTES, defaultCustomColors, isHexColor } from "./palette.js";
import { PRESET_KINDS } from "./shapes.js";

export const DOC_VERSION = 1;
export const APP_ID = "floral-atelier";

const PALETTE_IDS = new Set([...PALETTES.map((p) => p.id), "custom"]);
const SHAPE_KINDS = new Set([...PRESET_KINDS, "freehand"]);

function fail(error) {
  return { ok: false, error, data: null };
}

function asNumber(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function validatePolygon(points, label) {
  if (!Array.isArray(points)) return `${label} 必须是点列`;
  if (points.length < 3) return `${label} 至少需要 3 个点`;
  if (points.length > 4000) return `${label} 点数过多`;
  for (const p of points) {
    if (!isFinitePoint(p)) return `${label} 含有无效坐标`;
    if (Math.abs(p.x) > 1e6 || Math.abs(p.y) > 1e6) return `${label} 坐标超出范围`;
  }
  return null;
}

export function createDefaultDocument() {
  return {
    version: DOC_VERSION,
    app: APP_ID,
    seed: 20261231,
    paletteId: "sakura",
    customColors: defaultCustomColors(),
    density: 0.78,
    minSize: 12,
    maxSize: 34,
    padding: 1.2,
    showOutline: true,
    animSpeed: 1,
    shape: {
      kind: "heart",
      outer: [],
      holes: [],
    },
  };
}

export function validateDocument(raw) {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) {
    return fail("文档必须是 JSON 对象");
  }
  if (raw.app != null && raw.app !== APP_ID) return fail("不是花间工坊的文档");
  const version = asNumber(raw.version, DOC_VERSION);
  if (version !== DOC_VERSION) return fail("不支持的文档版本");

  const seedValue = raw.seed;
  if (
    !(
      (typeof seedValue === "number" && Number.isFinite(seedValue)) ||
      (typeof seedValue === "string" && seedValue.length > 0 && seedValue.length < 80)
    )
  ) {
    return fail("种子无效");
  }

  const paletteId = raw.paletteId ?? "sakura";
  if (!PALETTE_IDS.has(paletteId)) return fail("调色板无效");

  const density = asNumber(raw.density, NaN);
  const minSize = asNumber(raw.minSize, NaN);
  const maxSize = asNumber(raw.maxSize, NaN);
  const padding = asNumber(raw.padding, 1.2);
  const animSpeed = asNumber(raw.animSpeed, 1);
  if (!(density >= 0.08 && density <= 1)) return fail("密度超出范围");
  if (!(minSize >= 2 && minSize <= 80)) return fail("最小尺寸超出范围");
  if (!(maxSize >= 2 && maxSize <= 96)) return fail("最大尺寸超出范围");
  if (!(padding >= 0 && padding <= 8)) return fail("间距超出范围");
  if (!(animSpeed >= 0.2 && animSpeed <= 3)) return fail("动画速度超出范围");

  const custom = { ...defaultCustomColors(), ...(raw.customColors ?? {}) };
  for (const key of ["petal", "center", "leaf", "bg", "outline"]) {
    if (!isHexColor(custom[key])) return fail(`自定义颜色 ${key} 无效`);
  }

  const shape = raw.shape;
  if (!shape || typeof shape !== "object") return fail("缺少形状数据");
  const kind = shape.kind ?? "freehand";
  if (!SHAPE_KINDS.has(kind)) return fail("形状类型无效");

  const outer = closePolygon(shape.outer ?? []);
  const holesIn = Array.isArray(shape.holes) ? shape.holes : [];
  const errOuter = validatePolygon(outer, "外形");
  if (errOuter) return fail(errOuter);
  const holes = [];
  if (holesIn.length > 24) return fail("孔洞数量过多");
  for (let i = 0; i < holesIn.length; i += 1) {
    const hole = closePolygon(holesIn[i]);
    const err = validatePolygon(hole, `孔洞 ${i + 1}`);
    if (err) return fail(err);
    holes.push(hole);
  }

  return {
    ok: true,
    error: null,
    data: {
      version: DOC_VERSION,
      app: APP_ID,
      seed: typeof seedValue === "number" ? seedValue : String(seedValue),
      paletteId,
      customColors: {
        petal: custom.petal,
        center: custom.center,
        leaf: custom.leaf,
        bg: custom.bg,
        outline: custom.outline,
      },
      density,
      minSize,
      maxSize,
      padding,
      showOutline: Boolean(raw.showOutline ?? true),
      animSpeed,
      shape: {
        kind,
        outer,
        holes,
      },
    },
  };
}

export function serializeDocument(doc) {
  const checked = validateDocument(doc);
  if (!checked.ok) {
    throw new Error(checked.error);
  }
  return `${JSON.stringify(checked.data, null, 2)}\n`;
}

export function parseDocument(text) {
  if (typeof text !== "string") return fail("导入内容必须是文本");
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail("JSON 解析失败");
  }
  return validateDocument(raw);
}

export function documentsEqual(a, b) {
  return serializeDocument(a) === serializeDocument(b);
}
