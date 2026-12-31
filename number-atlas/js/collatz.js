import { bitLength, toBigIntStrict } from "./format.js";

export const COLLATZ_LIMITS = {
  maxStartDigits: 80,
  maxSteps: 200_000,
  maxBits: 20_000,
  minT: 1,
  maxT: 40,
  defaultMaxNodes: 40_000,
};

export function collatzNext(value) {
  const n = toBigIntStrict(value);
  return (n & 1n) === 0n ? n / 2n : 3n * n + 1n;
}

export function trajectory(start, options = {}) {
  const maxSteps = options.maxSteps ?? COLLATZ_LIMITS.maxSteps;
  const maxBits = options.maxBits ?? COLLATZ_LIMITS.maxBits;
  let n = toBigIntStrict(start);
  if (n.toString().length > COLLATZ_LIMITS.maxStartDigits) {
    throw new Error(`起始整数最多 ${COLLATZ_LIMITS.maxStartDigits} 位`);
  }

  const sequence = [n];
  let peak = n;
  let peakIndex = 0;
  let oddSteps = 0;
  let evenSteps = 0;
  let steps = 0;
  let halted = false;
  let haltReason = "";

  while (n !== 1n && steps < maxSteps) {
    if ((n & 1n) === 0n) evenSteps += 1;
    else oddSteps += 1;
    n = (n & 1n) === 0n ? n / 2n : 3n * n + 1n;
    sequence.push(n);
    steps += 1;
    if (n > peak) {
      peak = n;
      peakIndex = steps;
    }
    if (bitLength(n) > maxBits) {
      halted = true;
      haltReason = "中间值位数过大，已停止展开";
      break;
    }
  }

  if (n !== 1n && !halted) {
    halted = true;
    haltReason = "步数达到上限，尚未回到 1";
  }

  return {
    start: sequence[0],
    sequence,
    stoppingTime: steps,
    peak,
    peakIndex,
    oddSteps,
    evenSteps,
    reachedOne: n === 1n,
    halted,
    haltReason,
  };
}

export function inversePredecessors(value) {
  const n = toBigIntStrict(value);
  const children = [{ value: n * 2n, kind: "double" }];
  if (n > 1n && (n - 1n) % 3n === 0n) {
    const odd = (n - 1n) / 3n;
    if (odd > 1n && (odd & 1n) === 1n) {
      children.push({ value: odd, kind: "odd" });
    }
  }
  return children;
}

function makeNode(value, depth, parent, kind) {
  return {
    value,
    depth,
    parent,
    kind,
    children: [],
    leaves: 1,
    x: 0,
    y: 0,
    angle: 0,
  };
}

export function buildInverseTree(maxDepth, options = {}) {
  const depthLimit = Math.max(0, Math.floor(maxDepth));
  const maxNodes = options.maxNodes ?? COLLATZ_LIMITS.defaultMaxNodes;
  const root = makeNode(1n, 0, null, "root");
  const nodes = [root];
  const byDepth = Array.from({ length: depthLimit + 1 }, () => []);
  byDepth[0].push(root);
  const seen = new Set(["1"]);
  let truncated = false;
  const queue = [root];

  while (queue.length) {
    const node = queue.shift();
    if (node.depth >= depthLimit) continue;
    const preds = inversePredecessors(node.value);
    for (const pred of preds) {
      const key = pred.value.toString();
      if (seen.has(key)) continue;
      if (nodes.length >= maxNodes) {
        truncated = true;
        break;
      }
      seen.add(key);
      const child = makeNode(pred.value, node.depth + 1, node, pred.kind);
      node.children.push(child);
      nodes.push(child);
      byDepth[child.depth].push(child);
      queue.push(child);
    }
    if (truncated) break;
  }

  measureLeaves(root);
  return { root, nodes, byDepth, truncated, maxDepth: depthLimit, count: nodes.length };
}

function measureLeaves(node) {
  if (!node.children.length) {
    node.leaves = 1;
    return 1;
  }
  let sum = 0;
  for (const child of node.children) sum += measureLeaves(child);
  node.leaves = sum;
  return sum;
}

export function layoutCoral(tree, options = {}) {
  const radiusStep = options.radiusStep ?? 46;
  const startAngle = options.startAngle ?? -Math.PI / 2;
  const sweep = options.sweep ?? Math.PI * 2;

  const place = (node, a0, a1) => {
    const mid = (a0 + a1) / 2;
    const radius = node.depth * radiusStep;
    node.angle = mid;
    node.x = Math.cos(mid) * radius;
    node.y = Math.sin(mid) * radius;
    if (!node.children.length) return;
    let cursor = a0;
    const span = a1 - a0;
    for (const child of node.children) {
      const childSpan = span * (child.leaves / node.leaves);
      const pad = Math.min(childSpan * 0.08, 0.04);
      place(child, cursor + pad, cursor + childSpan - pad);
      cursor += childSpan;
    }
  };

  tree.root.x = 0;
  tree.root.y = 0;
  tree.root.angle = startAngle;
  if (tree.root.children.length) {
    place(tree.root, startAngle, startAngle + sweep);
    tree.root.x = 0;
    tree.root.y = 0;
  }
  return tree;
}

export function constructByStoppingTime(T, options = {}) {
  const t = Number(T);
  if (!Number.isInteger(t) || t < COLLATZ_LIMITS.minT || t > COLLATZ_LIMITS.maxT) {
    throw new Error(`目标停止时间须为 ${COLLATZ_LIMITS.minT}–${COLLATZ_LIMITS.maxT} 的整数`);
  }
  const tree = layoutCoral(buildInverseTree(t, options));
  const layer = tree.byDepth[t] || [];
  const numbers = layer.map((node) => node.value);
  return {
    T: t,
    numbers,
    tree,
    truncated: tree.truncated,
    count: numbers.length,
  };
}

export function verifyStoppingTime(value, T) {
  const result = trajectory(value);
  return {
    ...result,
    expected: T,
    matches: result.reachedOne && result.stoppingTime === T,
  };
}

export function verifyConstructed(construction) {
  const failures = [];
  for (const n of construction.numbers) {
    const check = verifyStoppingTime(n, construction.T);
    if (!check.matches) failures.push({ n, stoppingTime: check.stoppingTime, reachedOne: check.reachedOne });
  }
  return {
    ok: failures.length === 0 && construction.numbers.length > 0,
    checked: construction.numbers.length,
    failures,
  };
}

export function nearestCoralNode(tree, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const node of tree.nodes) {
    const dx = node.x - x;
    const dy = node.y - y;
    const d = Math.hypot(dx, dy);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}
