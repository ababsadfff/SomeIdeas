/** 数和组合表：长度 2–9、数字 1–9 且互不重复。 */

const COMBOS = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => []));
const MASKS = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => []));

function addCombo(digits) {
  const len = digits.length;
  const sum = digits.reduce((a, b) => a + b, 0);
  const mask = digits.reduce((m, d) => m | (1 << d), 0);
  COMBOS[len][sum].push(digits.slice());
  MASKS[len][sum].push(mask);
}

function build(start, left, acc) {
  if (left === 0) {
    addCombo(acc);
    return;
  }
  for (let d = start; d <= 9; d += 1) {
    acc.push(d);
    build(d + 1, left - 1, acc);
    acc.pop();
  }
}

for (let len = 2; len <= 9; len += 1) build(1, len, []);

export function popcount(mask) {
  let n = 0;
  let x = mask >>> 0;
  while (x) {
    x &= x - 1;
    n += 1;
  }
  return n;
}

export function maskToDigits(mask) {
  const digits = [];
  for (let d = 1; d <= 9; d += 1) {
    if (mask & (1 << d)) digits.push(d);
  }
  return digits;
}

export function digitsToMask(digits) {
  return digits.reduce((m, d) => m | (1 << d), 0);
}

export function minSum(len) {
  return (len * (len + 1)) / 2;
}

export function maxSum(len) {
  return (len * (19 - len)) / 2;
}

export function isPossibleSum(len, sum) {
  return len >= 2 && len <= 9 && sum >= minSum(len) && sum <= maxSum(len) && COMBOS[len][sum].length > 0;
}

export function getCombinations(length, sum) {
  if (!COMBOS[length] || !COMBOS[length][sum]) return [];
  return COMBOS[length][sum].map((c) => c.slice());
}

export function getCombinationMasks(length, sum) {
  if (!MASKS[length] || !MASKS[length][sum]) return [];
  return MASKS[length][sum].slice();
}

export function formatCombo(digits) {
  return digits.join("");
}

/**
 * 根据已填数字筛选仍可能的组合。
 * filledMask: 该行/列已出现的数字位掩码
 * emptyCount: 仍空着的格子数
 */
export function remainingMasks(length, sum, filledMask, emptyCount) {
  const all = getCombinationMasks(length, sum);
  return all.filter((mask) => (mask & filledMask) === filledMask && popcount(mask & ~filledMask) === emptyCount);
}

export function remainingCombinations(length, sum, filledDigits) {
  const filled = [...new Set(filledDigits.filter((d) => d >= 1 && d <= 9))].sort((a, b) => a - b);
  const filledMask = digitsToMask(filled);
  const emptyCount = length - filled.length;
  if (emptyCount < 0) return [];
  return remainingMasks(length, sum, filledMask, emptyCount).map(maskToDigits);
}

export function comboUsesFilled(combo, filledDigits) {
  const set = new Set(combo);
  return filledDigits.every((d) => set.has(d));
}

/**
 * 和值拆解助手：列出横向/纵向全部合法组合，并标记已被盘面排除的项。
 */
export function analyzeRun(run, values) {
  const filledDigits = [];
  const seen = new Set();
  let duplicate = false;
  for (const { r, c } of run.cells) {
    const v = values[r][c];
    if (v >= 1 && v <= 9) {
      if (seen.has(v)) duplicate = true;
      seen.add(v);
      filledDigits.push(v);
    }
  }
  const uniqueFilled = [...seen].sort((a, b) => a - b);
  const all = getCombinations(run.length, run.sum);
  const remaining = remainingCombinations(run.length, run.sum, uniqueFilled);
  const remainingKeys = new Set(remaining.map(formatCombo));
  const currentSum = filledDigits.reduce((a, b) => a + b, 0);
  const emptyCount = run.length - filledDigits.length;
  const overflow = currentSum > run.sum || (emptyCount === 0 && currentSum !== run.sum);
  const items = all.map((digits) => {
    const key = formatCombo(digits);
    const alive = remainingKeys.has(key) && !duplicate;
    return {
      digits,
      key,
      label: digits.join(" + "),
      ruledOut: !alive,
    };
  });
  return {
    dir: run.dir,
    length: run.length,
    sum: run.sum,
    filledDigits: uniqueFilled,
    currentSum,
    emptyCount,
    duplicate,
    overflow,
    combinations: items,
    remainingCount: items.filter((x) => !x.ruledOut).length,
  };
}

export function possibleDigitsFromRuns(hAnalysis, vAnalysis) {
  const from = (analysis) => {
    const set = new Set();
    for (const item of analysis.combinations) {
      if (item.ruledOut) continue;
      for (const d of item.digits) {
        if (!analysis.filledDigits.includes(d)) set.add(d);
      }
    }
    return set;
  };
  const h = from(hAnalysis);
  const v = from(vAnalysis);
  return [...h].filter((d) => v.has(d)).sort((a, b) => a - b);
}
