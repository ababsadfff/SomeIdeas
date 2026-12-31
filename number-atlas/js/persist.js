export const STORAGE_KEY = "number-atlas:v1";
export const APP_ID = "number-atlas";
export const SCHEMA_VERSION = 1;

const TABS = new Set(["collatz", "twins", "gaps", "book"]);
const KINDS = new Set(["collatz", "construct", "twin", "prime", "gap"]);

export function defaultState() {
  return {
    app: APP_ID,
    version: SCHEMA_VERSION,
    tab: "collatz",
    collatz: {
      mode: "forward",
      start: "27",
      targetT: 12,
      logScale: true,
    },
    twins: {
      limit: 2500,
      spiral: "ulam",
      modulus: 30,
    },
    gaps: {
      limit: 5000,
    },
    bookmarks: [],
  };
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasForbiddenKey(value) {
  if (!isPlainObject(value) && !Array.isArray(value)) return false;
  if (Array.isArray(value)) return value.some(hasForbiddenKey);
  for (const key of Object.keys(value)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") return true;
    if (hasForbiddenKey(value[key])) return true;
  }
  return false;
}

function asPositiveIntString(value, label) {
  const text = String(value ?? "").trim();
  if (!/^[1-9][0-9]*$/.test(text)) throw new Error(`${label} 必须是正整数字符串`);
  if (text.length > 80) throw new Error(`${label} 过长`);
  return text;
}

function asIntInRange(value, min, max, label) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${label} 超出允许范围`);
  }
  return n;
}

function validateBookmark(raw, index) {
  if (!isPlainObject(raw)) throw new Error(`书签 #${index + 1} 格式无效`);
  const id = String(raw.id ?? "").trim();
  if (!id || id.length > 80) throw new Error(`书签 #${index + 1} 缺少有效 id`);
  const kind = String(raw.kind ?? "");
  if (!KINDS.has(kind)) throw new Error(`书签 #${index + 1} 类型未知`);
  const title = String(raw.title ?? "").trim();
  if (!title || title.length > 120) throw new Error(`书签 #${index + 1} 标题无效`);
  const createdAt = Number(raw.createdAt);
  if (!Number.isFinite(createdAt) || createdAt <= 0) {
    throw new Error(`书签 #${index + 1} 时间戳无效`);
  }
  if (!isPlainObject(raw.payload)) throw new Error(`书签 #${index + 1} 缺少 payload`);
  return {
    id,
    kind,
    title,
    createdAt,
    note: String(raw.note ?? "").slice(0, 240),
    payload: sanitizePayload(kind, raw.payload),
  };
}

function sanitizePayload(kind, payload) {
  if (kind === "collatz") {
    return {
      start: asPositiveIntString(payload.start, "考拉兹起点"),
      stoppingTime: asIntInRange(payload.stoppingTime, 0, 1_000_000, "停止时间"),
      peak: asPositiveIntString(payload.peak, "峰值"),
    };
  }
  if (kind === "construct") {
    return {
      targetT: asIntInRange(payload.targetT, 1, 40, "目标停止时间"),
      value: asPositiveIntString(payload.value, "构造整数"),
    };
  }
  if (kind === "twin") {
    const a = asIntInRange(payload.a, 2, 50_000_000, "孪生素数");
    const b = asIntInRange(payload.b, 2, 50_000_000, "孪生素数");
    if (Math.abs(a - b) !== 2) throw new Error("孪生素数对必须相差 2");
    return { a: Math.min(a, b), b: Math.max(a, b) };
  }
  if (kind === "prime") {
    return { n: asIntInRange(payload.n, 2, 50_000_000, "素数") };
  }
  return {
    after: asIntInRange(payload.after, 2, 50_000_000, "间隔起点"),
    before: asIntInRange(payload.before, 2, 50_000_000, "间隔终点"),
    gap: asIntInRange(payload.gap, 1, 50_000_000, "间隔"),
  };
}

export function validateState(raw) {
  try {
    if (!isPlainObject(raw)) throw new Error("根对象必须是 JSON 对象");
    if (hasForbiddenKey(raw)) throw new Error("JSON 含有非法键名");
    if (raw.app !== APP_ID) throw new Error("这不是数论奇观图谱的存档");
    if (raw.version !== SCHEMA_VERSION) throw new Error("存档版本不受支持");

    const state = defaultState();
    if (raw.tab != null) {
      if (!TABS.has(raw.tab)) throw new Error("未知页签");
      state.tab = raw.tab;
    }
    if (raw.collatz != null) {
      if (!isPlainObject(raw.collatz)) throw new Error("collatz 字段无效");
      const mode = raw.collatz.mode ?? state.collatz.mode;
      if (mode !== "forward" && mode !== "inverse") throw new Error("考拉兹模式无效");
      state.collatz = {
        mode,
        start: asPositiveIntString(raw.collatz.start ?? state.collatz.start, "起始整数"),
        targetT: asIntInRange(raw.collatz.targetT ?? state.collatz.targetT, 1, 40, "目标停止时间"),
        logScale: Boolean(raw.collatz.logScale ?? true),
      };
    }
    if (raw.twins != null) {
      if (!isPlainObject(raw.twins)) throw new Error("twins 字段无效");
      const spiral = raw.twins.spiral ?? state.twins.spiral;
      if (spiral !== "ulam" && spiral !== "sacks") throw new Error("螺旋类型无效");
      const modulus = Number(raw.twins.modulus ?? state.twins.modulus);
      if (modulus !== 30 && modulus !== 240) throw new Error("剩余类模数只能是 30 或 240");
      state.twins = {
        limit: asIntInRange(raw.twins.limit ?? state.twins.limit, 100, 20000, "螺旋上限"),
        spiral,
        modulus,
      };
    }
    if (raw.gaps != null) {
      if (!isPlainObject(raw.gaps)) throw new Error("gaps 字段无效");
      state.gaps = {
        limit: asIntInRange(raw.gaps.limit ?? state.gaps.limit, 100, 200000, "素数上限"),
      };
    }
    if (raw.bookmarks != null) {
      if (!Array.isArray(raw.bookmarks)) throw new Error("bookmarks 必须是数组");
      if (raw.bookmarks.length > 400) throw new Error("书签数量过多");
      state.bookmarks = raw.bookmarks.map(validateBookmark);
    }
    return { ok: true, state, error: "" };
  } catch (err) {
    return { ok: false, state: null, error: err instanceof Error ? err.message : "存档校验失败" };
  }
}

export function serializeState(state) {
  const checked = validateState(state);
  if (!checked.ok) throw new Error(checked.error);
  return `${JSON.stringify(checked.state, null, 2)}\n`;
}

export function parseState(text) {
  let raw;
  try {
    raw = JSON.parse(String(text));
  } catch {
    return { ok: false, state: null, error: "JSON 无法解析" };
  }
  return validateState(raw);
}

export function loadLocalState(storage = globalThis.localStorage) {
  try {
    const text = storage?.getItem(STORAGE_KEY);
    if (!text) return defaultState();
    const parsed = parseState(text);
    return parsed.ok ? parsed.state : defaultState();
  } catch {
    return defaultState();
  }
}

export function saveLocalState(state, storage = globalThis.localStorage) {
  const text = serializeState(state);
  storage.setItem(STORAGE_KEY, text);
  return text;
}

export function makeBookmarkId() {
  return `bm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
