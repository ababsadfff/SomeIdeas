/** 七段数码管位掩码与操作卡引擎。可在浏览器与 Node.js 中共用。 */

export const SEGMENT_NAMES = ["a", "b", "c", "d", "e", "f", "g"];

export const SEG = {
  A: 1 << 0,
  B: 1 << 1,
  C: 1 << 2,
  D: 1 << 3,
  E: 1 << 4,
  F: 1 << 5,
  G: 1 << 6,
};

export const MASK_ALL = 0x7f;
export const DIGIT_COUNT = 4;

/** 标准字形：bit0=a … bit6=g */
export const GLYPHS = {
  " ": 0x00,
  "-": SEG.G,
  _: SEG.D,
  0: 0x3f,
  1: 0x06,
  2: 0x5b,
  3: 0x4f,
  4: 0x66,
  5: 0x6d,
  6: 0x7d,
  7: 0x07,
  8: 0x7f,
  9: 0x6f,
  A: 0x77,
  B: 0x7c,
  C: 0x39,
  D: 0x5e,
  E: 0x79,
  F: 0x71,
  H: 0x76,
  L: 0x38,
  P: 0x73,
  U: 0x3e,
};

const MASK_TO_GLYPH = new Map(
  Object.entries(GLYPHS).map(([ch, mask]) => [mask, ch]),
);

export const OPS = ["OR", "AND", "XOR", "NOT", "SHIFT"];

export function clampMask(value) {
  return (Number(value) || 0) & MASK_ALL;
}

export function encodeChar(ch) {
  const key = String(ch ?? " ").toUpperCase();
  if (Object.prototype.hasOwnProperty.call(GLYPHS, key)) return GLYPHS[key];
  if (Object.prototype.hasOwnProperty.call(GLYPHS, String(ch))) return GLYPHS[String(ch)];
  throw new Error(`无法编码字符: ${ch}`);
}

export function decodeMask(mask) {
  const m = clampMask(mask);
  return MASK_TO_GLYPH.has(m) ? MASK_TO_GLYPH.get(m) : null;
}

export function parseDisplay(input) {
  if (Array.isArray(input)) {
    if (input.length !== DIGIT_COUNT) {
      throw new Error("显示必须是 4 位");
    }
    return input.map((item) => {
      if (typeof item === "number") return clampMask(item);
      if (typeof item === "string" && item.length === 1) return encodeChar(item);
      throw new Error("无效的数位");
    });
  }
  const text = String(input ?? "");
  if (text.length !== DIGIT_COUNT) {
    throw new Error("显示字符串必须是 4 个字符");
  }
  return [...text].map((ch) => encodeChar(ch));
}

export function formatDisplay(masks) {
  return masks
    .map((mask) => {
      const glyph = decodeMask(mask);
      return glyph === null ? "?" : glyph;
    })
    .join("");
}

export function masksEqual(a, b) {
  return a.length === b.length && a.every((value, i) => clampMask(value) === clampMask(b[i]));
}

export function applyOp(mask, card) {
  const m = clampMask(mask);
  const op = card?.op;
  if (op === "OR") return (m | clampMask(card.mask)) & MASK_ALL;
  if (op === "AND") return m & clampMask(card.mask);
  if (op === "XOR") return (m ^ clampMask(card.mask)) & MASK_ALL;
  if (op === "NOT") return (~m) & MASK_ALL;
  if (op === "SHIFT") {
    if (card.dir === "left") return (m << 1) & MASK_ALL;
    if (card.dir === "right") return m >> 1;
    throw new Error("SHIFT 需要 dir 为 left 或 right");
  }
  throw new Error(`未知操作: ${op}`);
}

export function normalizeTargets(targets, allowMulti) {
  const unique = [...new Set((targets || []).map((n) => Number(n)))]
    .filter((n) => Number.isInteger(n) && n >= 0 && n < DIGIT_COUNT)
    .sort((a, b) => a - b);
  if (unique.length === 0) return [];
  if (!allowMulti && unique.length > 1) return [unique[0]];
  return unique;
}

export function applyMove(digits, card, targets, allowMulti = true) {
  const chosen = normalizeTargets(targets, allowMulti);
  if (chosen.length === 0) {
    throw new Error("至少选择一位数码管");
  }
  const next = digits.map(clampMask);
  for (const index of chosen) {
    next[index] = applyOp(next[index], card);
  }
  return next;
}

export function cardLabel(card) {
  if (card.name) return card.name;
  if (card.op === "NOT") return "NOT 取反";
  if (card.op === "SHIFT") return card.dir === "left" ? "SHIFT 左移" : "SHIFT 右移";
  const bits = SEGMENT_NAMES.filter((_, i) => clampMask(card.mask) & (1 << i)).join("");
  const verb = { OR: "点亮", AND: "掩码", XOR: "翻转" }[card.op] || card.op;
  return `${card.op} ${verb} ${bits || "∅"}`;
}

export function cloneCards(cards) {
  return cards.map((card) => ({
    ...card,
    remaining: card.remaining ?? card.uses ?? Infinity,
  }));
}

export function createPlayState(level) {
  return {
    digits: parseDisplay(level.start),
    target: parseDisplay(level.target),
    cards: cloneCards(level.cards),
    moves: 0,
    selected: [],
    solved: false,
    failed: false,
  };
}

export function isSolved(digits, target) {
  return masksEqual(digits, target);
}

export function remainingBudget(level, moves) {
  return Math.max(0, (level.par ?? 0) - moves);
}

export function playCard(state, level, cardId, targets = state.selected) {
  if (state.solved || state.failed) {
    return { ok: false, reason: "本局已结束", state };
  }
  const cardIndex = state.cards.findIndex((card) => card.id === cardId);
  if (cardIndex < 0) return { ok: false, reason: "找不到操作卡", state };
  const card = state.cards[cardIndex];
  if (card.remaining <= 0) return { ok: false, reason: "这张卡已经用完", state };

  const chosen = normalizeTargets(targets, Boolean(level.allowMulti));
  if (chosen.length === 0) return { ok: false, reason: "请先选择数码管", state };

  const nextDigits = applyMove(state.digits, card, chosen, Boolean(level.allowMulti));
  const cards = state.cards.map((item, i) =>
    i === cardIndex
      ? { ...item, remaining: item.remaining === Infinity ? Infinity : item.remaining - 1 }
      : { ...item },
  );
  const moves = state.moves + 1;
  const solved = isSolved(nextDigits, state.target);
  const failed = !solved && moves >= level.par;
  return {
    ok: true,
    state: {
      ...state,
      digits: nextDigits,
      cards,
      moves,
      selected: chosen,
      solved,
      failed,
    },
  };
}

export function previewDigits(state, level, cardId, targets = state.selected) {
  const card = state.cards.find((item) => item.id === cardId);
  if (!card || card.remaining <= 0) return null;
  const chosen = normalizeTargets(targets, Boolean(level.allowMulti));
  if (chosen.length === 0) return null;
  return applyMove(state.digits, card, chosen, Boolean(level.allowMulti));
}

export function serializePlayState(state) {
  return {
    digits: [...state.digits],
    target: [...state.target],
    cards: state.cards.map((card) => ({ ...card })),
    moves: state.moves,
    selected: [...state.selected],
    solved: state.solved,
    failed: state.failed,
  };
}
