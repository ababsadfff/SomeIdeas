import {
  DIGIT_COUNT,
  applyMove,
  cloneCards,
  isSolved,
  parseDisplay,
} from "./engine.js";

function remainingKey(cards) {
  return cards.map((card) => (card.remaining === Infinity ? "∞" : card.remaining)).join(",");
}

export function stateKey(digits, cards) {
  return `${digits.join(".")}|${remainingKey(cards)}`;
}

function subsets(allowMulti) {
  if (!allowMulti) {
    return Array.from({ length: DIGIT_COUNT }, (_, i) => [i]);
  }
  const result = [];
  for (let mask = 1; mask < 1 << DIGIT_COUNT; mask += 1) {
    const targets = [];
    for (let i = 0; i < DIGIT_COUNT; i += 1) {
      if (mask & (1 << i)) targets.push(i);
    }
    result.push(targets);
  }
  return result;
}

function usefulMove(digits, next) {
  return digits.some((value, i) => value !== next[i]);
}

/**
 * BFS 最优求解。返回最短步数路径；若在 maxDepth / maxVisited 内找不到则视为不可解。
 */
export function solveLevel(level, options = {}) {
  const maxDepth = options.maxDepth ?? level.par ?? 16;
  const maxVisited = options.maxVisited ?? 250_000;
  const allowMulti = Boolean(level.allowMulti);
  const startDigits = parseDisplay(level.start);
  const target = parseDisplay(level.target);
  const startCards = cloneCards(level.cards);
  const targetChoices = subsets(allowMulti);

  if (isSolved(startDigits, target)) {
    return { solvable: true, optimal: 0, path: [], visited: 1 };
  }

  const queue = [
    {
      digits: startDigits,
      cards: startCards,
      path: [],
    },
  ];
  const visited = new Set([stateKey(startDigits, startCards)]);
  let head = 0;

  while (head < queue.length) {
    const node = queue[head];
    head += 1;
    if (node.path.length >= maxDepth) continue;

    for (let c = 0; c < node.cards.length; c += 1) {
      const card = node.cards[c];
      if (card.remaining <= 0) continue;
      for (const targets of targetChoices) {
        const nextDigits = applyMove(node.digits, card, targets, allowMulti);
        if (!usefulMove(node.digits, nextDigits)) continue;
        const nextCards = node.cards.map((item, i) =>
          i === c
            ? {
                ...item,
                remaining: item.remaining === Infinity ? Infinity : item.remaining - 1,
              }
            : item,
        );
        const key = stateKey(nextDigits, nextCards);
        if (visited.has(key)) continue;
        visited.add(key);
        if (visited.size > maxVisited) {
          return {
            solvable: false,
            optimal: null,
            path: [],
            visited: visited.size,
            truncated: true,
          };
        }
        const move = {
          cardId: card.id,
          op: card.op,
          targets: [...targets],
          digits: nextDigits,
        };
        const path = node.path.concat(move);
        if (isSolved(nextDigits, target)) {
          return { solvable: true, optimal: path.length, path, visited: visited.size };
        }
        queue.push({ digits: nextDigits, cards: nextCards, path });
      }
    }
  }

  return { solvable: false, optimal: null, path: [], visited: visited.size };
}

export function nextHint(level, playState, options = {}) {
  const snapshot = {
    ...level,
    start: playState.digits,
    cards: playState.cards.map((card) => ({
      ...card,
      uses: card.remaining,
    })),
    par: Math.max(0, (level.par ?? 16) - playState.moves),
  };
  const result = solveLevel(snapshot, {
    maxDepth: options.maxDepth ?? snapshot.par,
    maxVisited: options.maxVisited,
  });
  if (!result.solvable || result.path.length === 0) return { ...result, hint: null };
  return { ...result, hint: result.path[0] };
}

export function verifyLevel(level) {
  const result = solveLevel(level, { maxDepth: level.par });
  return {
    id: level.id,
    name: level.name,
    par: level.par,
    ...result,
    withinPar: Boolean(result.solvable && result.optimal <= level.par),
  };
}
