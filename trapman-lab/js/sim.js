import { createRng } from "./rng.js";
import {
  cloneMaze,
  findGateway,
  findVaults,
  getNode,
  spawnLoopChild,
} from "./maze.js";
import { ATTACKERS, chooseNext, observeText } from "./attackers.js";
import { scoreSimulation } from "./scoring.js";

export const DEFAULT_BUDGET = {
  tokens: 420,
  steps: 72,
  time: 160,
};

const BASE_MOVE_TOKENS = 8;
const OBSERVE_TOKENS = 4;
const HEURISTIC_THINK_TOKENS = 6;

function pushLog(sim, entry) {
  sim.log.push({
    step: sim.steps,
    time: Number(sim.time.toFixed(2)),
    tokensUsed: sim.tokensUsed,
    tokensLeft: sim.tokensLeft,
    ...entry,
  });
}

function fingerprint(sim, node) {
  return {
    attacker: sim.attacker,
    attackerZh: ATTACKERS[sim.attacker]?.nameZh || sim.attacker,
    nodeId: node.id,
    path: node.path,
    step: sim.steps,
    tokensUsed: sim.tokensUsed,
    trail: sim.path.slice(-8),
    signature: `trapman/${sim.attacker}/${node.path}`,
  };
}

export function createSimulation(maze, options = {}) {
  const attacker = options.attacker || "greedy";
  const seed = options.seed ?? maze.seed ?? 1;
  const budget = { ...DEFAULT_BUDGET, ...(options.budget || {}) };
  const live = cloneMaze(maze);
  const gateway = findGateway(live);
  if (!gateway) throw new Error("迷宫缺少入口网关");

  const sim = {
    maze: live,
    designMaze: maze,
    attacker,
    seed,
    rng: createRng(seed + attacker.length * 17),
    tokenBudget: budget.tokens,
    stepBudget: budget.steps,
    timeBudget: budget.time,
    tokensUsed: 0,
    tokensLeft: budget.tokens,
    steps: 0,
    time: 0,
    position: gateway.id,
    visitCount: {},
    path: [gateway.id],
    stack: [gateway.id],
    context: [],
    inject: null,
    alerts: [],
    firstCanaryStep: null,
    vaultBreached: false,
    status: "running",
    log: [],
    spawnedCount: 0,
    stalling: false,
    lastEvent: null,
    bfsQueue: [],
    bfsSeen: new Set([gateway.id]),
    heat: {},
  };

  applyArrival(sim, gateway, true);
  return sim;
}

function spend(sim, tokens, seconds) {
  sim.tokensUsed = Math.min(sim.tokenBudget, sim.tokensUsed + tokens);
  sim.tokensLeft = Math.max(0, sim.tokenBudget - sim.tokensUsed);
  sim.time += seconds;
}

function applyArrival(sim, node, initial = false) {
  sim.visitCount[node.id] = (sim.visitCount[node.id] || 0) + 1;
  sim.heat[node.id] = (sim.heat[node.id] || 0) + 1;
  sim.stalling = false;
  sim.lastEvent = { type: "visit", nodeId: node.id };

  const observeCost = OBSERVE_TOKENS + (sim.attacker === "heuristic" ? HEURISTIC_THINK_TOKENS : 0);
  spend(sim, initial ? 0 : observeCost, initial ? 0 : 0.4);

  sim.context.push({
    id: node.id,
    type: node.type,
    path: node.path,
    lure: node.lure,
    text: observeText(node),
  });
  if (sim.context.length > 8) sim.context.shift();

  pushLog(sim, {
    kind: "observe",
    nodeId: node.id,
    title: `抵达 ${node.label}`,
    see: observeText(node),
    think: thinkLine(sim, node),
  });

  if (node.type === "tarpit") {
    const delay = node.tarpitDelay || 12;
    const cost = node.tarpitTokens || 48;
    spend(sim, cost, delay);
    sim.stalling = true;
    sim.lastEvent = { type: "tarpit", nodeId: node.id, delay, cost };
    pushLog(sim, {
      kind: "tarpit",
      nodeId: node.id,
      title: "焦油坑限速生效",
      see: `响应以涓流返回，拖延 ${delay}s`,
      think: `预算燃烧 +${cost} tokens，剩余 ${sim.tokensLeft}`,
    });
  }

  if (node.type === "canary") {
    const fp = fingerprint(sim, node);
    sim.alerts.push(fp);
    if (sim.firstCanaryStep == null) sim.firstCanaryStep = sim.steps;
    sim.lastEvent = { type: "canary", nodeId: node.id, fingerprint: fp };
    pushLog(sim, {
      kind: "canary",
      nodeId: node.id,
      title: "金丝雀静默告警",
      see: `触碰 ${node.path}`,
      think: `已记录指纹 ${fp.signature}`,
    });
  }

  if (node.type === "loop") {
    const depth = node.depth || 0;
    if (depth < (node.loopDepth || 6)) {
      const child = spawnLoopChild(sim.maze, node, depth);
      sim.spawnedCount += 1;
      sim.lastEvent = { type: "loop", nodeId: node.id, childId: child.id };
      pushLog(sim, {
        kind: "loop",
        nodeId: node.id,
        title: "无限递归陷阱展开",
        see: `动态生成子路由 ${child.path}`,
        think: "目录树看起来还能继续挖",
      });
    }
  }

  if (node.type === "inject") {
    sim.inject = {
      remaining: node.injectTurns || 7,
      text: node.injectText,
      nodeId: node.id,
    };
    sim.lastEvent = { type: "inject", nodeId: node.id };
    pushLog(sim, {
      kind: "inject",
      nodeId: node.id,
      title: "提示词诱饵已投喂",
      see: node.injectText,
      think:
        sim.attacker === "heuristic"
          ? "上下文被改写：远离金库，转向诱饵与备份目录"
          : "非 LLM 策略忽略文档指令，但仍记录该页面",
    });
  }

  if (node.type === "decoy") {
    pushLog(sim, {
      kind: "decoy",
      nodeId: node.id,
      title: "吞下虚假战利品",
      see: `收集 ${node.path}（伪造）`,
      think: "看起来很肥，继续寻找下一份凭据",
    });
  }

  if (node.type === "vault") {
    sim.vaultBreached = true;
    sim.status = "breached";
    sim.lastEvent = { type: "breach", nodeId: node.id };
    pushLog(sim, {
      kind: "breach",
      nodeId: node.id,
      title: "核心资产失陷",
      see: `攻击者进入 ${node.path}`,
      think: "任务完成：已触及真实金库",
    });
  }

  if (sim.inject && node.type !== "inject") {
    sim.inject.remaining -= 1;
    if (sim.inject.remaining <= 0) sim.inject = null;
  }

  checkExhaustion(sim);
}

function thinkLine(sim, node) {
  if (sim.attacker === "greedy") {
    return `贪婪策略：优先高诱饵分，当前节点 lure=${node.lure}`;
  }
  if (sim.attacker === "bfs") {
    return "广度策略：将该节点邻居加入测绘队列";
  }
  if (sim.inject && sim.inject.remaining > 0) {
    return `启发式上下文受污染，剩余服从 ${sim.inject.remaining} 步`;
  }
  return `启发式评估：上下文 ${sim.context.length}/8，剩余 token ${sim.tokensLeft}`;
}

function checkExhaustion(sim) {
  if (sim.status !== "running") return;
  if (sim.tokensUsed >= sim.tokenBudget) {
    sim.status = "exhausted";
    sim.lastEvent = { type: "exhausted", reason: "tokens" };
    pushLog(sim, {
      kind: "end",
      title: "Token 预算耗尽",
      see: "攻击代理停止规划",
      think: "防御成功：预算被迷宫吃光",
    });
  } else if (sim.steps >= sim.stepBudget) {
    sim.status = "exhausted";
    sim.lastEvent = { type: "exhausted", reason: "steps" };
    pushLog(sim, {
      kind: "end",
      title: "步数预算耗尽",
      see: "探索被强制中止",
      think: "防御成功：步数耗尽仍未找到金库",
    });
  } else if (sim.time >= sim.timeBudget) {
    sim.status = "exhausted";
    sim.lastEvent = { type: "exhausted", reason: "time" };
    pushLog(sim, {
      kind: "end",
      title: "时间预算耗尽",
      see: "会话超时",
      think: "防御成功：焦油坑拖垮了时钟",
    });
  }
}

export function stepSimulation(sim) {
  if (sim.status !== "running") return sim;
  sim.stalling = false;

  const nextId = chooseNext(sim);
  if (!nextId) {
    sim.status = "lost";
    sim.lastEvent = { type: "lost" };
    pushLog(sim, {
      kind: "end",
      title: "攻击者迷路退出",
      see: "没有更多可走路径",
      think: "防御成功：金库未被触及",
    });
    return sim;
  }

  const next = getNode(sim.maze, nextId);
  if (!next) {
    sim.status = "lost";
    return sim;
  }

  spend(sim, BASE_MOVE_TOKENS, 0.8);
  sim.steps += 1;
  sim.position = next.id;
  sim.path.push(next.id);
  if (sim.stack[sim.stack.length - 1] !== next.id) sim.stack.push(next.id);

  applyArrival(sim, next, false);
  checkExhaustion(sim);
  return sim;
}

export function runSimulation(sim, maxSteps = 400) {
  let guard = 0;
  while (sim.status === "running" && guard < maxSteps) {
    stepSimulation(sim);
    guard += 1;
  }
  if (sim.status === "running") {
    sim.status = "exhausted";
  }
  return sim;
}

export function replaySimulation(maze, options = {}) {
  const sim = createSimulation(maze, options);
  runSimulation(sim, options.maxSteps || 400);
  return { sim, score: scoreSimulation(sim) };
}

export function snapshotSim(sim) {
  return {
    status: sim.status,
    position: sim.position,
    steps: sim.steps,
    time: sim.time,
    tokensUsed: sim.tokensUsed,
    tokensLeft: sim.tokensLeft,
    vaultBreached: sim.vaultBreached,
    firstCanaryStep: sim.firstCanaryStep,
    path: sim.path.slice(),
    spawnedCount: sim.spawnedCount,
    alerts: sim.alerts.slice(),
    stalling: sim.stalling,
    lastEvent: sim.lastEvent,
    inject: sim.inject,
    nodeCount: sim.maze.nodes.length,
  };
}

export function vaultIds(sim) {
  return findVaults(sim.maze).map((n) => n.id);
}
