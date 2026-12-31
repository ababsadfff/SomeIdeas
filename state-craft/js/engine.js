/** Pure FSM engine: safe guards, simulation, static analysis, JSON validation. */

export const STATE_KINDS = ["initial", "normal", "final"];
export const MACHINE_VERSION = 1;

const IDENT_RE = /^[A-Za-z_\u4e00-\u9fff][A-Za-z0-9_\u4e00-\u9fff]*$/;
const NUMBER_RE = /^-?\d+(?:\.\d+)?$/;

export function isIdentifier(name) {
  return typeof name === "string" && IDENT_RE.test(name);
}

export function cloneMachine(machine) {
  return JSON.parse(JSON.stringify(machine));
}

export function createEmptyMachine(name = "未命名状态机") {
  return {
    version: MACHINE_VERSION,
    name,
    states: [],
    transitions: [],
    context: {},
  };
}

export function createId(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asFiniteNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function validateMachine(raw) {
  const errors = [];
  if (!isPlainObject(raw)) {
    return { ok: false, errors: ["根对象必须是 JSON 对象"], machine: null };
  }
  if (raw.version !== undefined && raw.version !== MACHINE_VERSION) {
    errors.push(`不支持的版本号: ${raw.version}`);
  }
  const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "未命名状态机";
  if (!Array.isArray(raw.states)) errors.push("states 必须是数组");
  if (!Array.isArray(raw.transitions)) errors.push("transitions 必须是数组");
  if (raw.context !== undefined && !isPlainObject(raw.context)) {
    errors.push("context 必须是对象");
  }
  if (errors.length) return { ok: false, errors, machine: null };

  const states = [];
  const ids = new Set();
  let initialCount = 0;

  for (const [index, item] of raw.states.entries()) {
    if (!isPlainObject(item)) {
      errors.push(`状态 #${index + 1} 不是对象`);
      continue;
    }
    const id = typeof item.id === "string" && item.id.trim() ? item.id.trim() : "";
    const stateName = typeof item.name === "string" && item.name.trim() ? item.name.trim() : "";
    const kind = STATE_KINDS.includes(item.kind) ? item.kind : "normal";
    if (!id) errors.push(`状态 #${index + 1} 缺少 id`);
    if (!stateName) errors.push(`状态 #${index + 1} 缺少名称`);
    if (id && ids.has(id)) errors.push(`状态 id 重复: ${id}`);
    if (id) ids.add(id);
    if (kind === "initial") initialCount += 1;
    states.push({
      id,
      name: stateName || id || `状态${index + 1}`,
      kind,
      x: asFiniteNumber(item.x, 160 + index * 40),
      y: asFiniteNumber(item.y, 160 + index * 24),
    });
  }

  if (states.length && initialCount === 0) {
    errors.push("至少需要一个初始态");
  }
  if (initialCount > 1) {
    errors.push("只能有一个初始态");
  }

  const transitions = [];
  const transitionIds = new Set();
  for (const [index, item] of raw.transitions.entries()) {
    if (!isPlainObject(item)) {
      errors.push(`转移 #${index + 1} 不是对象`);
      continue;
    }
    const id = typeof item.id === "string" && item.id.trim() ? item.id.trim() : `t_${index + 1}`;
    const from = typeof item.from === "string" ? item.from : "";
    const to = typeof item.to === "string" ? item.to : "";
    const event = typeof item.event === "string" ? item.event.trim() : "";
    const guard = typeof item.guard === "string" ? item.guard.trim() : "";
    const action = typeof item.action === "string" ? item.action.trim() : "";
    if (transitionIds.has(id)) errors.push(`转移 id 重复: ${id}`);
    transitionIds.add(id);
    if (!ids.has(from)) errors.push(`转移 ${id} 的起点不存在`);
    if (!ids.has(to)) errors.push(`转移 ${id} 的终点不存在`);
    if (!event) errors.push(`转移 ${id} 缺少事件名`);
    if (guard) {
      try {
        parseGuard(guard);
      } catch (err) {
        errors.push(`转移 ${id} 的守卫无效: ${err.message}`);
      }
    }
    if (action) {
      try {
        parseActions(action);
      } catch (err) {
        errors.push(`转移 ${id} 的动作无效: ${err.message}`);
      }
    }
    transitions.push({ id, from, to, event, guard, action });
  }

  const context = {};
  if (isPlainObject(raw.context)) {
    for (const [key, value] of Object.entries(raw.context)) {
      if (!isIdentifier(key)) {
        errors.push(`上下文变量名无效: ${key}`);
        continue;
      }
      if (typeof value === "boolean") context[key] = value;
      else if (typeof value === "number" && Number.isFinite(value)) context[key] = value;
      else errors.push(`上下文 ${key} 只能是数字或布尔值`);
    }
  }

  if (errors.length) return { ok: false, errors, machine: null };
  return {
    ok: true,
    errors: [],
    machine: { version: MACHINE_VERSION, name, states, transitions, context },
  };
}

export function parseMachineJson(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: ["JSON 解析失败"], machine: null };
  }
  return validateMachine(raw);
}

export function serializeMachine(machine) {
  const checked = validateMachine(machine);
  if (!checked.ok) throw new Error(checked.errors.join("；"));
  return JSON.stringify(checked.machine, null, 2);
}

function tokenize(source) {
  const tokens = [];
  const input = String(source ?? "");
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    const two = input.slice(i, i + 2);
    if (["&&", "||", "==", "!=", ">=", "<=", "+=", "-="].includes(two)) {
      tokens.push({ type: "op", value: two });
      i += 2;
      continue;
    }
    if ("()!;=<>+-".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch) || (ch === "-" && /[0-9]/.test(input[i + 1] || ""))) {
      let j = i + (ch === "-" ? 1 : 0);
      while (j < input.length && /[0-9.]/.test(input[j])) j += 1;
      const raw = input.slice(i, j);
      if (!NUMBER_RE.test(raw)) throw new Error(`非法数字: ${raw}`);
      tokens.push({ type: "number", value: Number(raw) });
      i = j;
      continue;
    }
    if (/[A-Za-z_\u4e00-\u9fff]/.test(ch)) {
      let j = i + 1;
      while (j < input.length && /[A-Za-z0-9_\u4e00-\u9fff]/.test(input[j])) j += 1;
      const ident = input.slice(i, j);
      if (ident === "true" || ident === "false") tokens.push({ type: "bool", value: ident === "true" });
      else tokens.push({ type: "ident", value: ident });
      i = j;
      continue;
    }
    throw new Error(`无法识别的字符: ${ch}`);
  }
  return tokens;
}

function parseGuardTokens(tokens) {
  let pos = 0;
  const peek = () => tokens[pos];
  const eat = (value) => {
    const tok = tokens[pos];
    if (!tok || (value && tok.value !== value)) {
      throw new Error(value ? `期望 ${value}` : "表达式不完整");
    }
    pos += 1;
    return tok;
  };

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error("表达式不完整");
    if (tok.type === "op" && tok.value === "(") {
      eat("(");
      const inner = parseOr();
      eat(")");
      return inner;
    }
    if (tok.type === "op" && tok.value === "!") {
      eat("!");
      return { type: "not", expr: parsePrimary() };
    }
    if (tok.type === "bool") {
      eat();
      return { type: "literal", value: tok.value };
    }
    if (tok.type === "ident") {
      eat();
      const next = peek();
      if (next && next.type === "op" && ["==", "!=", ">=", "<=", ">", "<"].includes(next.value)) {
        const op = eat().value;
        const rhs = peek();
        if (!rhs || (rhs.type !== "number" && rhs.type !== "bool" && rhs.type !== "ident")) {
          throw new Error("比较右侧必须是数字、布尔值或变量");
        }
        eat();
        return { type: "compare", left: tok.value, op, right: rhs };
      }
      return { type: "truthy", name: tok.value };
    }
    throw new Error("守卫表达式语法错误");
  }

  function parseAnd() {
    let node = parsePrimary();
    while (peek() && peek().value === "&&") {
      eat("&&");
      node = { type: "and", left: node, right: parsePrimary() };
    }
    return node;
  }

  function parseOr() {
    let node = parseAnd();
    while (peek() && peek().value === "||") {
      eat("||");
      node = { type: "or", left: node, right: parseAnd() };
    }
    return node;
  }

  if (!tokens.length) return { type: "literal", value: true };
  const ast = parseOr();
  if (pos !== tokens.length) throw new Error("守卫表达式存在多余内容");
  return ast;
}

export function parseGuard(source) {
  const text = String(source ?? "").trim();
  if (!text) return { type: "literal", value: true };
  return parseGuardTokens(tokenize(text));
}

function readValue(context, name) {
  if (!Object.prototype.hasOwnProperty.call(context, name)) return 0;
  return context[name];
}

function resolveOperand(context, operand) {
  if (operand.type === "number" || operand.type === "bool") return operand.value;
  return readValue(context, operand.value);
}

function compareValues(left, op, right) {
  switch (op) {
    case "==":
      return left === right;
    case "!=":
      return left !== right;
    case ">":
      return Number(left) > Number(right);
    case "<":
      return Number(left) < Number(right);
    case ">=":
      return Number(left) >= Number(right);
    case "<=":
      return Number(left) <= Number(right);
    default:
      return false;
  }
}

function evalAst(ast, context) {
  switch (ast.type) {
    case "literal":
      return Boolean(ast.value);
    case "truthy":
      return Boolean(readValue(context, ast.name));
    case "not":
      return !evalAst(ast.expr, context);
    case "and":
      return evalAst(ast.left, context) && evalAst(ast.right, context);
    case "or":
      return evalAst(ast.left, context) || evalAst(ast.right, context);
    case "compare":
      return compareValues(readValue(context, ast.left), ast.op, resolveOperand(context, ast.right));
    default:
      return false;
  }
}

export function evaluateGuard(source, context = {}) {
  return evalAst(parseGuard(source), context);
}

export function parseActions(source) {
  const text = String(source ?? "").trim();
  if (!text) return [];
  const parts = text.split(";").map((part) => part.trim()).filter(Boolean);
  return parts.map((part) => {
    const tokens = tokenize(part);
    if (tokens.length < 3 || tokens[0].type !== "ident" || tokens[1].type !== "op") {
      throw new Error(`动作语法错误: ${part}`);
    }
    const name = tokens[0].value;
    const op = tokens[1].value;
    if (!["=", "+=", "-="].includes(op)) throw new Error(`不支持的动作运算符: ${op}`);
    const rhs = tokens[2];
    if (tokens.length !== 3 || (rhs.type !== "number" && rhs.type !== "bool")) {
      throw new Error(`动作右侧必须是数字或布尔值: ${part}`);
    }
    if ((op === "+=" || op === "-=") && rhs.type !== "number") {
      throw new Error("加减动作只能使用数字");
    }
    return { name, op, value: rhs.value };
  });
}

export function applyActions(source, context) {
  const next = { ...context };
  for (const action of parseActions(source)) {
    if (action.op === "=") next[action.name] = action.value;
    else {
      const current = Number(readValue(next, action.name)) || 0;
      next[action.name] = action.op === "+=" ? current + action.value : current - action.value;
    }
  }
  return next;
}

export function findInitialState(machine) {
  return machine.states.find((state) => state.kind === "initial") || null;
}

export function getState(machine, id) {
  return machine.states.find((state) => state.id === id) || null;
}

export function outgoing(machine, stateId) {
  return machine.transitions.filter((item) => item.from === stateId);
}

export function createRuntime(machine) {
  const initial = findInitialState(machine);
  return {
    currentId: initial ? initial.id : null,
    context: { ...machine.context },
    trace: [],
    halted: !initial,
  };
}

export function resetRuntime(machine, runtime) {
  const next = createRuntime(machine);
  runtime.currentId = next.currentId;
  runtime.context = next.context;
  runtime.trace = [];
  runtime.halted = next.halted;
  return runtime;
}

export function listEnabledTransitions(machine, runtime, eventName = null) {
  if (!runtime.currentId) return [];
  return outgoing(machine, runtime.currentId).filter((transition) => {
    if (eventName && transition.event !== eventName) return false;
    try {
      return evaluateGuard(transition.guard, runtime.context);
    } catch {
      return false;
    }
  });
}

export function listAvailableEvents(machine, runtime) {
  const names = [];
  const seen = new Set();
  for (const transition of listEnabledTransitions(machine, runtime)) {
    if (!seen.has(transition.event)) {
      seen.add(transition.event);
      names.push(transition.event);
    }
  }
  return names;
}

function stamp() {
  return new Date().toISOString();
}

export function stepEvent(machine, runtime, eventName) {
  const event = String(eventName ?? "").trim();
  if (!event) {
    return { ok: false, error: "事件名为空", runtime };
  }
  if (!runtime.currentId) {
    return { ok: false, error: "没有可运行的初始态", runtime };
  }
  const enabled = listEnabledTransitions(machine, runtime, event);
  if (!enabled.length) {
    const blocked = outgoing(machine, runtime.currentId).filter((item) => item.event === event);
    const reason = blocked.length ? "守卫条件未满足" : "当前状态没有该事件的转移";
    const entry = {
      time: stamp(),
      event,
      from: runtime.currentId,
      to: runtime.currentId,
      ok: false,
      message: reason,
      context: { ...runtime.context },
    };
    runtime.trace.push(entry);
    return { ok: false, error: reason, runtime, entry };
  }
  if (enabled.length > 1) {
    const entry = {
      time: stamp(),
      event,
      from: runtime.currentId,
      to: runtime.currentId,
      ok: false,
      message: "同名事件存在多条可触发转移，状态机不确定",
      context: { ...runtime.context },
    };
    runtime.trace.push(entry);
    return { ok: false, error: entry.message, runtime, entry, nondeterministic: true };
  }

  const transition = enabled[0];
  const from = runtime.currentId;
  runtime.context = applyActions(transition.action, runtime.context);
  runtime.currentId = transition.to;
  const target = getState(machine, transition.to);
  runtime.halted = Boolean(target && target.kind === "final" && outgoing(machine, target.id).length === 0);
  const entry = {
    time: stamp(),
    event,
    from,
    to: transition.to,
    transitionId: transition.id,
    ok: true,
    message: "转移成功",
    context: { ...runtime.context },
  };
  runtime.trace.push(entry);
  return { ok: true, runtime, entry, transition };
}

export function parseEventScript(text) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.replace(/#.*$/, "").trim())
    .filter(Boolean);
}

export function runEventScript(machine, events, runtime = createRuntime(machine)) {
  const results = [];
  for (const event of events) {
    const result = stepEvent(machine, runtime, event);
    results.push(result);
    if (!result.ok) break;
  }
  return { runtime, results };
}

function reachableIds(machine) {
  const initial = findInitialState(machine);
  const seen = new Set();
  if (!initial) return seen;
  const queue = [initial.id];
  seen.add(initial.id);
  while (queue.length) {
    const current = queue.shift();
    for (const transition of outgoing(machine, current)) {
      if (!seen.has(transition.to)) {
        seen.add(transition.to);
        queue.push(transition.to);
      }
    }
  }
  return seen;
}

function guardsExclusive(a, b) {
  const left = String(a || "").trim();
  const right = String(b || "").trim();
  if (!left || !right) return false;
  const pair = [
    [/^([A-Za-z_\u4e00-\u9fff][\w\u4e00-\u9fff]*)\s*>=\s*(-?\d+(?:\.\d+)?)$/, /^([A-Za-z_\u4e00-\u9fff][\w\u4e00-\u9fff]*)\s*<\s*(-?\d+(?:\.\d+)?)$/],
    [/^([A-Za-z_\u4e00-\u9fff][\w\u4e00-\u9fff]*)\s*>\s*(-?\d+(?:\.\d+)?)$/, /^([A-Za-z_\u4e00-\u9fff][\w\u4e00-\u9fff]*)\s*<=\s*(-?\d+(?:\.\d+)?)$/],
    [/^([A-Za-z_\u4e00-\u9fff][\w\u4e00-\u9fff]*)$/, /^!\s*([A-Za-z_\u4e00-\u9fff][\w\u4e00-\u9fff]*)$/],
    [/^([A-Za-z_\u4e00-\u9fff][\w\u4e00-\u9fff]*)\s*==\s*(-?\d+(?:\.\d+)?|true|false)$/, /^([A-Za-z_\u4e00-\u9fff][\w\u4e00-\u9fff]*)\s*!=\s*(-?\d+(?:\.\d+)?|true|false)$/],
  ];
  for (const [p1, p2] of pair) {
    const m1 = left.match(p1);
    const m2 = right.match(p2);
    const n1 = left.match(p2);
    const n2 = right.match(p1);
    if (m1 && m2 && m1[1] === m2[1] && (m1[2] === undefined || m1[2] === m2[2])) return true;
    if (n1 && n2 && n1[1] === n2[1] && (n1[2] === undefined || n1[2] === n2[2])) return true;
  }
  return false;
}

export function analyzeMachine(machine) {
  const issues = [];
  const initial = findInitialState(machine);
  if (!machine.states.length) {
    issues.push({ type: "empty", severity: "warn", message: "画布上还没有状态" });
    return { issues, unreachable: [], deadlocks: [], nondeterminism: [] };
  }
  if (!initial) {
    issues.push({ type: "no-initial", severity: "error", message: "缺少初始态" });
  }

  const reachable = reachableIds(machine);
  const unreachable = machine.states.filter((state) => !reachable.has(state.id));
  for (const state of unreachable) {
    issues.push({
      type: "unreachable",
      severity: "warn",
      stateId: state.id,
      message: `不可达状态：${state.name}`,
    });
  }

  const deadlocks = machine.states.filter(
    (state) => state.kind !== "final" && outgoing(machine, state.id).length === 0,
  );
  for (const state of deadlocks) {
    issues.push({
      type: "deadlock",
      severity: "error",
      stateId: state.id,
      message: `死锁：${state.name} 不是终止态且没有出边`,
    });
  }

  const nondeterminism = [];
  const groups = new Map();
  for (const transition of machine.transitions) {
    const key = `${transition.from}::${transition.event}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(transition);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    let conflict = false;
    for (let i = 0; i < group.length; i += 1) {
      for (let j = i + 1; j < group.length; j += 1) {
        if (!guardsExclusive(group[i].guard, group[j].guard)) conflict = true;
      }
    }
    if (conflict) {
      const from = getState(machine, group[0].from);
      nondeterminism.push({
        from: group[0].from,
        event: group[0].event,
        transitionIds: group.map((item) => item.id),
      });
      issues.push({
        type: "nondeterminism",
        severity: "error",
        stateId: group[0].from,
        message: `非确定性：状态 ${from ? from.name : group[0].from} 上事件 ${group[0].event} 可同时匹配多条转移`,
      });
    }
  }

  return { issues, unreachable, deadlocks, nondeterminism };
}

export function uniqueStateName(machine, base = "状态") {
  const used = new Set(machine.states.map((state) => state.name));
  if (!used.has(base)) return base;
  let i = 2;
  while (used.has(`${base}${i}`)) i += 1;
  return `${base}${i}`;
}
