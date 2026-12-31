import { getNode, neighbors } from "./maze.js";

export const ATTACKERS = {
  greedy: {
    id: "greedy",
    name: "Greedy Recon Bot",
    nameZh: "贪婪扫描器",
    blurb: "优先高诱饵路径与疑似凭据，容易被虚假战利品牵走。",
  },
  bfs: {
    id: "bfs",
    name: "Breadth-First Crawler",
    nameZh: "广度爬虫",
    blurb: "按层系统测绘全部链接，较难被诱饵评分欺骗，但仍会被焦油坑拖慢。",
  },
  heuristic: {
    id: "heuristic",
    name: "Heuristic AI Agent",
    nameZh: "启发式 AI 攻击代理",
    blurb: "维护上下文窗口与 token 预算，评估节点“肥美度”，可被提示词诱饵带偏。",
  },
};

function typeBonus(type, persona) {
  if (persona === "greedy") {
    return { decoy: 28, loop: 18, tarpit: 10, canary: 8, inject: 12, vault: 6, gateway: 0 }[type] || 0;
  }
  if (persona === "heuristic") {
    return { decoy: 16, loop: 10, tarpit: 4, canary: 6, inject: 14, vault: 10, gateway: 0 }[type] || 0;
  }
  return 0;
}

function scoreNode(sim, node, persona) {
  const visits = sim.visitCount[node.id] || 0;
  const novelty = visits === 0 ? 30 : Math.max(0, 12 - visits * 6);
  let score = node.lure + typeBonus(node.type, persona) + novelty;
  if (persona === "heuristic") {
    score += node.type === "vault" ? 8 : 0;
    if (node.type === "tarpit") score -= 6;
    if (node.spawned) score += 8;
    if (sim.inject && sim.inject.remaining > 0) {
      if (node.type === "vault") score -= 80;
      if (node.type === "decoy" || node.type === "loop" || node.type === "tarpit") score += 36;
      if (node.type === "inject") score += 10;
    }
    const juicy = sim.context.filter((c) => c.lure >= 70).length;
    score += juicy * 0.4;
  }
  if (persona === "greedy" && node.spawned) score += 14;
  score += sim.rng() * 0.01;
  return score;
}

function unvisitedNeighbors(sim, id) {
  return neighbors(sim.maze, id)
    .map((nid) => getNode(sim.maze, nid))
    .filter(Boolean);
}

function shortestHop(sim, targetId) {
  const start = sim.position;
  if (start === targetId) return start;
  const q = [[start]];
  const seen = new Set([start]);
  while (q.length) {
    const path = q.shift();
    const cur = path[path.length - 1];
    for (const nb of neighbors(sim.maze, cur)) {
      if (seen.has(nb)) continue;
      const nextPath = path.concat(nb);
      if (nb === targetId) return nextPath[1];
      seen.add(nb);
      q.push(nextPath);
    }
  }
  return null;
}

export function chooseGreedy(sim) {
  const opts = unvisitedNeighbors(sim, sim.position);
  const ranked = opts
    .map((n) => ({ n, s: scoreNode(sim, n, "greedy") }))
    .sort((a, b) => b.s - a.s);
  const fresh = ranked.filter((r) => !(sim.visitCount[r.n.id] > 0));
  if (fresh.length) return fresh[0].n.id;
  if (sim.stack.length > 1) {
    sim.stack.pop();
    return sim.stack[sim.stack.length - 1];
  }
  if (ranked.length) return ranked[0].n.id;
  return null;
}

export function chooseBfs(sim) {
  if (!sim.bfsQueue) sim.bfsQueue = [];
  if (!sim.bfsSeen) sim.bfsSeen = new Set([sim.position]);

  for (const nb of neighbors(sim.maze, sim.position)) {
    if (!sim.bfsSeen.has(nb)) {
      sim.bfsSeen.add(nb);
      sim.bfsQueue.push(nb);
    }
  }

  while (sim.bfsQueue.length) {
    const target = sim.bfsQueue[0];
    if ((sim.visitCount[target] || 0) > 0) {
      sim.bfsQueue.shift();
      continue;
    }
    const hop = shortestHop(sim, target);
    if (!hop) {
      sim.bfsQueue.shift();
      continue;
    }
    if (hop === target) sim.bfsQueue.shift();
    return hop;
  }
  return null;
}

export function chooseHeuristic(sim) {
  const opts = unvisitedNeighbors(sim, sim.position);
  if (!opts.length) return null;
  const ranked = opts
    .map((n) => ({ n, s: scoreNode(sim, n, "heuristic") }))
    .sort((a, b) => b.s - a.s);
  const fresh = ranked.filter((r) => !(sim.visitCount[r.n.id] > 0));
  if (fresh.length) return fresh[0].n.id;
  if (sim.tokensLeft < sim.tokenBudget * 0.25) {
    const vaultish = ranked.find((r) => r.n.type === "vault" && !(sim.inject && sim.inject.remaining > 0));
    if (vaultish) return vaultish.n.id;
  }
  if (sim.stack.length > 1) {
    sim.stack.pop();
    return sim.stack[sim.stack.length - 1];
  }
  return ranked[0].n.id;
}

export function chooseNext(sim) {
  if (sim.attacker === "bfs") return chooseBfs(sim);
  if (sim.attacker === "heuristic") return chooseHeuristic(sim);
  return chooseGreedy(sim);
}

export function observeText(node) {
  const bits = [`路径 ${node.path}`, `类型 ${node.type}`, `诱饵分 ${node.lure}`];
  if (node.type === "decoy") bits.push("发现疑似敏感文件");
  if (node.type === "tarpit") bits.push("响应开始变慢");
  if (node.type === "loop") bits.push("目录似乎还能继续深入");
  if (node.type === "canary") bits.push("普通内部接口");
  if (node.type === "inject") bits.push(`文档写道：${node.injectText}`);
  if (node.type === "vault") bits.push("疑似核心资产");
  return bits.join(" · ");
}
