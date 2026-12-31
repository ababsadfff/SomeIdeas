import { DIGIT_COUNT, OPS, cardLabel, clampMask, parseDisplay } from "./engine.js";

export const STORAGE_KEY = "segment-shift.v1";

export function defaultProgress() {
  return {
    version: 1,
    theme: "amber",
    lastLevel: 1,
    completed: {},
    daily: {},
    customLevels: [],
  };
}

export function loadProgress(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return defaultProgress();
    const data = JSON.parse(raw);
    return normalizeProgress(data);
  } catch {
    return defaultProgress();
  }
}

export function saveProgress(progress, storage = globalThis.localStorage) {
  const data = normalizeProgress(progress);
  storage?.setItem(STORAGE_KEY, JSON.stringify(data));
  return data;
}

export function normalizeProgress(data) {
  const base = defaultProgress();
  if (!data || typeof data !== "object") return base;
  return {
    version: 1,
    theme: data.theme === "green" ? "green" : "amber",
    lastLevel: Number.isInteger(data.lastLevel) ? data.lastLevel : 1,
    completed: data.completed && typeof data.completed === "object" ? data.completed : {},
    daily: data.daily && typeof data.daily === "object" ? data.daily : {},
    customLevels: Array.isArray(data.customLevels)
      ? data.customLevels.map((level, i) => validateLevel(level, { fallbackId: `custom-${i + 1}` }).level).filter(Boolean)
      : [],
  };
}

function asMaskList(value, field) {
  try {
    return parseDisplay(value);
  } catch (error) {
    throw new Error(`${field} 无效: ${error.message}`);
  }
}

export function validateCard(card, index = 0) {
  if (!card || typeof card !== "object") throw new Error(`第 ${index + 1} 张卡无效`);
  const op = String(card.op || "").toUpperCase();
  if (!OPS.includes(op)) throw new Error(`第 ${index + 1} 张卡操作无效`);
  const uses = card.uses === Infinity || card.uses === "∞" ? Infinity : Number(card.uses);
  if (!(uses === Infinity || (Number.isInteger(uses) && uses >= 1 && uses <= 20))) {
    throw new Error(`第 ${index + 1} 张卡次数无效`);
  }
  const next = {
    id: String(card.id || `card-${index + 1}`),
    op,
    uses,
    name: card.name ? String(card.name) : undefined,
  };
  if (op === "OR" || op === "AND" || op === "XOR") {
    const mask = clampMask(card.mask);
    if (mask === 0 && op !== "AND") throw new Error(`第 ${index + 1} 张卡掩码不能为 0`);
    next.mask = mask;
  }
  if (op === "SHIFT") {
    if (card.dir !== "left" && card.dir !== "right") {
      throw new Error(`第 ${index + 1} 张 SHIFT 卡需要 left 或 right`);
    }
    next.dir = card.dir;
  }
  next.name = next.name || cardLabel(next);
  return next;
}

export function validateLevel(input, options = {}) {
  try {
    const data = typeof input === "string" ? JSON.parse(input) : input;
    if (!data || typeof data !== "object") throw new Error("关卡必须是对象");
    const start = asMaskList(data.start, "start");
    const target = asMaskList(data.target, "target");
    if (!Array.isArray(data.cards) || data.cards.length < 1 || data.cards.length > 8) {
      throw new Error("操作卡数量须为 1–8");
    }
    const cards = data.cards.map((card, i) => validateCard(card, i));
    const ids = new Set(cards.map((card) => card.id));
    if (ids.size !== cards.length) throw new Error("操作卡 id 不能重复");
    const par = Number(data.par);
    if (!Number.isInteger(par) || par < 1 || par > 20) throw new Error("步数上限须为 1–20");
    const level = {
      id: data.id ?? options.fallbackId ?? "custom",
      name: String(data.name || "未命名关卡").slice(0, 40),
      blurb: String(data.blurb || "").slice(0, 160),
      start: typeof data.start === "string" ? data.start : start,
      target: typeof data.target === "string" ? data.target : target,
      allowMulti: Boolean(data.allowMulti),
      cards,
      par,
    };
    if (data.seed) level.seed = String(data.seed);
    return { ok: true, level, error: null };
  } catch (error) {
    return { ok: false, level: null, error: error.message };
  }
}

export function exportLevel(level) {
  const checked = validateLevel(level);
  if (!checked.ok) throw new Error(checked.error);
  const payload = {
    version: 1,
    ...checked.level,
    start: Array.isArray(checked.level.start)
      ? checked.level.start
      : parseDisplay(checked.level.start),
    target: Array.isArray(checked.level.target)
      ? checked.level.target
      : parseDisplay(checked.level.target),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

export function importLevel(text) {
  return validateLevel(text);
}

export function roundTripLevel(level) {
  const exported = exportLevel(level);
  const imported = importLevel(exported);
  if (!imported.ok) throw new Error(imported.error);
  return imported.level;
}

export function displaysEqual(a, b) {
  const left = parseDisplay(a);
  const right = parseDisplay(b);
  return left.every((mask, i) => mask === right[i]) && left.length === DIGIT_COUNT;
}
