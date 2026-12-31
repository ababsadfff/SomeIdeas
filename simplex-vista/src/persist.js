import { cloneProblem, isFiniteNumber } from "./engine.js";

export const STORAGE_KEY = "simplex-vista.problem.v1";

export function validateProblem(data) {
  const errors = [];
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, errors: ["JSON 根节点必须是对象"], problem: null };
  }

  const sense = data.sense === "min" ? "min" : data.sense === "max" ? "max" : null;
  if (!sense) errors.push("sense 必须是 max 或 min");

  const objective = data.objective;
  if (!objective || typeof objective !== "object") {
    errors.push("缺少 objective 对象");
  } else {
    if (!isFiniteNumber(Number(objective.x))) errors.push("objective.x 必须是有限数字");
    if (!isFiniteNumber(Number(objective.y))) errors.push("objective.y 必须是有限数字");
  }

  if (!Array.isArray(data.constraints)) {
    errors.push("constraints 必须是数组");
  } else if (data.constraints.length > 40) {
    errors.push("约束数量不能超过 40");
  } else {
    data.constraints.forEach((c, i) => {
      if (!c || typeof c !== "object") {
        errors.push(`约束 ${i + 1} 必须是对象`);
        return;
      }
      if (!isFiniteNumber(Number(c.a))) errors.push(`约束 ${i + 1} 的 a 无效`);
      if (!isFiniteNumber(Number(c.b))) errors.push(`约束 ${i + 1} 的 b 无效`);
      if (!isFiniteNumber(Number(c.c))) errors.push(`约束 ${i + 1} 的 c 无效`);
    });
  }

  if (errors.length) return { ok: false, errors, problem: null };

  const problem = cloneProblem({
    name: typeof data.name === "string" && data.name.trim() ? data.name.trim() : "导入问题",
    sense,
    objective: { x: Number(objective.x), y: Number(objective.y) },
    constraints: data.constraints.map((c, i) => ({
      id: typeof c.id === "string" && c.id ? c.id : `imp-${i + 1}`,
      a: Number(c.a),
      b: Number(c.b),
      c: Number(c.c),
      enabled: c.enabled !== false,
      label: typeof c.label === "string" && c.label.trim() ? c.label.trim() : `约束 ${i + 1}`,
    })),
  });

  return { ok: true, errors: [], problem };
}

export function serializeProblem(problem) {
  const clean = cloneProblem(problem);
  return `${JSON.stringify(clean, null, 2)}\n`;
}

export function parseProblemJSON(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: ["JSON 解析失败"], problem: null };
  }
  return validateProblem(data);
}

export function saveLocal(problem, storage = globalThis.localStorage) {
  if (!storage) return false;
  storage.setItem(STORAGE_KEY, serializeProblem(problem));
  return true;
}

export function loadLocal(storage = globalThis.localStorage) {
  if (!storage) return null;
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return null;
  const parsed = parseProblemJSON(raw);
  return parsed.ok ? parsed.problem : null;
}

