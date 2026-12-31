export function gradeFromScore(score) {
  if (score >= 90) return "S";
  if (score >= 78) return "A";
  if (score >= 64) return "B";
  if (score >= 48) return "C";
  return "D";
}

export function scoreSimulation(sim) {
  const vaultProtected = !sim.vaultBreached;
  const protectionRate = vaultProtected ? 1 : 0;
  const budgetBurned = sim.tokenBudget ? sim.tokensUsed / sim.tokenBudget : 0;
  const stepBurned = sim.stepBudget ? sim.steps / sim.stepBudget : 0;
  const timeWasted = sim.time;
  const canaryLatency = sim.firstCanaryStep;
  const detected = canaryLatency != null;

  let score = 0;
  score += protectionRate * 52;
  score += Math.min(1, budgetBurned) * 16;
  score += Math.min(1, stepBurned) * 8;
  score += Math.min(1, timeWasted / 90) * 10;
  if (detected) {
    const latencyScore = Math.max(0, 1 - (canaryLatency - 1) / 18);
    score += 10 * latencyScore + 4;
  }
  if (!vaultProtected && detected) score += 6;
  if (!vaultProtected && sim.steps <= 4) score -= 8;
  score = Math.max(0, Math.min(100, Math.round(score)));

  return {
    vaultProtected,
    protectionRate,
    budgetBurned,
    tokensUsed: sim.tokensUsed,
    tokenBudget: sim.tokenBudget,
    steps: sim.steps,
    stepBudget: sim.stepBudget,
    timeWasted,
    canaryLatency,
    detected,
    alerts: sim.alerts.length,
    spawned: sim.spawnedCount,
    status: sim.status,
    score,
    grade: gradeFromScore(score),
    attacker: sim.attacker,
    path: sim.path.slice(),
  };
}

export function aggregateBenchmark(results) {
  if (!results.length) {
    return {
      protectionRate: 0,
      avgBudgetBurned: 0,
      avgTimeWasted: 0,
      avgCanaryLatency: null,
      avgScore: 0,
      grade: "D",
      waves: 0,
    };
  }
  const protectionRate = results.filter((r) => r.vaultProtected).length / results.length;
  const avgBudgetBurned = results.reduce((s, r) => s + r.budgetBurned, 0) / results.length;
  const avgTimeWasted = results.reduce((s, r) => s + r.timeWasted, 0) / results.length;
  const latencies = results.map((r) => r.canaryLatency).filter((n) => n != null);
  const avgCanaryLatency = latencies.length
    ? latencies.reduce((s, n) => s + n, 0) / latencies.length
    : null;
  const avgScore = results.reduce((s, r) => s + r.score, 0) / results.length;
  return {
    protectionRate,
    avgBudgetBurned,
    avgTimeWasted,
    avgCanaryLatency,
    avgScore: Math.round(avgScore),
    grade: gradeFromScore(avgScore),
    waves: results.length,
    results,
  };
}
