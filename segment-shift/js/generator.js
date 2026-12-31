import { applyMove, parseDisplay } from "./engine.js";
import { createRng } from "./rng.js";
import { solveLevel } from "./solver.js";

const CARD_POOL = [
  { op: "OR", mask: 0x40, name: "OR 点亮 g" },
  { op: "OR", mask: 0x01, name: "OR 点亮 a" },
  { op: "OR", mask: 0x08, name: "OR 点亮 d" },
  { op: "OR", mask: 0x36, name: "OR 点亮 bcef" },
  { op: "AND", mask: 0x3f, name: "AND 保留 0" },
  { op: "AND", mask: 0x7e, name: "AND 去掉 a" },
  { op: "AND", mask: 0x6d, name: "AND 保留 5" },
  { op: "XOR", mask: 0x40, name: "XOR 翻转 g" },
  { op: "XOR", mask: 0x09, name: "XOR 翻转 ad" },
  { op: "XOR", mask: 0x36, name: "XOR 翻转 bcef" },
  { op: "XOR", mask: 0x7f, name: "XOR 全翻转" },
  { op: "NOT", name: "NOT 取反" },
  { op: "SHIFT", dir: "left", name: "SHIFT 左移" },
  { op: "SHIFT", dir: "right", name: "SHIFT 右移" },
];

const START_POOL = ["2026", "1999", "8080", "1234", "0000", "8888", "3141", "0707", "5555", "1024"];

function randomTargets(rng, allowMulti) {
  if (!allowMulti || rng.next() < 0.7) return [rng.int(4)];
  const count = 2 + rng.int(2);
  const ids = rng.shuffle([0, 1, 2, 3]).slice(0, count).sort((a, b) => a - b);
  return ids;
}

function buildCards(rng, count) {
  return rng.shuffle(CARD_POOL).slice(0, count).map((card, i) => ({
    id: `d${i + 1}`,
    uses: 2 + rng.int(3),
    ...card,
  }));
}

/**
 * 用正向随机走子生成可达目标，再用 BFS 计算最优步数。
 */
export function generatePuzzle(seed, options = {}) {
  const rng = createRng(seed);
  const attempts = options.attempts ?? 48;
  const minOptimal = options.minOptimal ?? 3;
  const maxOptimal = options.maxOptimal ?? 8;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const allowMulti = rng.next() < 0.35;
    const startText = rng.pick(START_POOL);
    let digits = parseDisplay(startText);
    const cards = buildCards(rng, 4 + rng.int(2));
    const remaining = cards.map((card) => card.uses);
    const walk = 4 + rng.int(4);

    for (let step = 0; step < walk; step += 1) {
      const usable = cards
        .map((card, i) => ({ card, i }))
        .filter(({ i }) => remaining[i] > 0);
      if (usable.length === 0) break;
      const { card, i } = rng.pick(usable);
      const targets = randomTargets(rng, allowMulti);
      digits = applyMove(digits, card, targets, allowMulti);
      remaining[i] -= 1;
    }

    if (digits.every((mask, i) => mask === parseDisplay(startText)[i])) continue;

    const level = {
      id: `seed:${seed}`,
      name: `种子 ${seed}`,
      blurb: "由种子生成的随机七段管谜题，目标保证可达。无法解码的光纹会直接以段位点亮。",
      start: startText,
      target: digits,
      allowMulti,
      cards,
      par: maxOptimal + 2,
      seed: String(seed),
    };

    const solved = solveLevel(level, { maxDepth: maxOptimal, maxVisited: 120_000 });
    if (!solved.solvable) continue;
    if (solved.optimal < minOptimal || solved.optimal > maxOptimal) continue;

    level.par = solved.optimal + 2;
    level.optimal = solved.optimal;
    return level;
  }

  // 保底关：固定可解，避免极端种子失败。
  const fallback = {
    id: `seed:${seed}`,
    name: `种子 ${seed}`,
    blurb: "保底种子谜题：把 2026 的末位从 6 变成 8。",
    start: "2026",
    target: "2028",
    allowMulti: false,
    cards: [{ id: "d1", op: "OR", mask: 0x02, uses: 2, name: "OR 点亮 b" }],
    par: 3,
    seed: String(seed),
    optimal: 1,
  };
  return fallback;
}

export function generateDaily(dateSeed) {
  return generatePuzzle(`daily:${dateSeed}`);
}
