import { getState } from "./engine.js";

function mermaidId(state) {
  const safe = String(state.id).replace(/[^A-Za-z0-9_]/g, "_");
  return `S_${safe}`;
}

function mermaidLabel(text) {
  return String(text).replace(/"/g, "'");
}

export function exportMermaid(machine) {
  const lines = ["stateDiagram-v2"];
  const initial = machine.states.find((state) => state.kind === "initial");
  if (initial) lines.push(`  [*] --> ${mermaidId(initial)}`);
  for (const state of machine.states) {
    lines.push(`  ${mermaidId(state)}: ${mermaidLabel(state.name)}`);
  }
  for (const transition of machine.transitions) {
    const from = machine.states.find((state) => state.id === transition.from);
    const to = machine.states.find((state) => state.id === transition.to);
    if (!from || !to) continue;
    const label = transition.guard
      ? `${transition.event} [${transition.guard}]`
      : transition.event;
    lines.push(`  ${mermaidId(from)} --> ${mermaidId(to)}: ${mermaidLabel(label)}`);
  }
  for (const state of machine.states) {
    if (state.kind === "final") lines.push(`  ${mermaidId(state)} --> [*]`);
  }
  return `${lines.join("\n")}\n`;
}

function jsString(value) {
  return JSON.stringify(String(value));
}

export function exportJavaScript(machine) {
  const states = machine.states
    .map((state) => `    { id: ${jsString(state.id)}, name: ${jsString(state.name)}, kind: ${jsString(state.kind)} }`)
    .join(",\n");
  const transitions = machine.transitions
    .map((item) => {
      const guard = item.guard ? jsString(item.guard) : "\"\"";
      const action = item.action ? jsString(item.action) : "\"\"";
      return `    { from: ${jsString(item.from)}, to: ${jsString(item.to)}, event: ${jsString(item.event)}, guard: ${guard}, action: ${action} }`;
    })
    .join(",\n");
  const context = JSON.stringify(machine.context, null, 2).replace(/\n/g, "\n  ");

  return `// ${machine.name} — 由 StateCraft 导出的独立有限状态机
// 守卫与动作使用受限语法，不依赖 eval。

export const machine = {
  name: ${jsString(machine.name)},
  context: ${context},
  states: [
${states}
  ],
  transitions: [
${transitions}
  ],
};

function readValue(context, name) {
  return Object.prototype.hasOwnProperty.call(context, name) ? context[name] : 0;
}

export function evaluateGuard(source, context) {
  const text = String(source || "").trim();
  if (!text) return true;
  const compare = text.match(/^([A-Za-z_\\u4e00-\\u9fff][\\w\\u4e00-\\u9fff]*)\\s*(==|!=|>=|<=|>|<)\\s*(-?\\d+(?:\\.\\d+)?|true|false)$/);
  if (compare) {
    const left = readValue(context, compare[1]);
    const raw = compare[3];
    const right = raw === "true" ? true : raw === "false" ? false : Number(raw);
    switch (compare[2]) {
      case "==": return left === right;
      case "!=": return left !== right;
      case ">": return Number(left) > Number(right);
      case "<": return Number(left) < Number(right);
      case ">=": return Number(left) >= Number(right);
      case "<=": return Number(left) <= Number(right);
      default: return false;
    }
  }
  if (text.startsWith("!")) return !Boolean(readValue(context, text.slice(1).trim()));
  if (text === "true") return true;
  if (text === "false") return false;
  return Boolean(readValue(context, text));
}

export function applyActions(source, context) {
  const next = { ...context };
  const parts = String(source || "").split(";").map((part) => part.trim()).filter(Boolean);
  for (const part of parts) {
    const match = part.match(/^([A-Za-z_\\u4e00-\\u9fff][\\w\\u4e00-\\u9fff]*)\\s*(=|\\+=|-=)\\s*(-?\\d+(?:\\.\\d+)?|true|false)$/);
    if (!match) continue;
    const value = match[3] === "true" ? true : match[3] === "false" ? false : Number(match[3]);
    if (match[2] === "=") next[match[1]] = value;
    else {
      const current = Number(readValue(next, match[1])) || 0;
      next[match[1]] = match[2] === "+=" ? current + value : current - value;
    }
  }
  return next;
}

export function createRuntime() {
  const initial = machine.states.find((state) => state.kind === "initial");
  return { currentId: initial ? initial.id : null, context: { ...machine.context } };
}

export function step(runtime, event) {
  const enabled = machine.transitions.filter((item) => (
    item.from === runtime.currentId && item.event === event && evaluateGuard(item.guard, runtime.context)
  ));
  if (enabled.length !== 1) {
    return { ok: false, runtime, error: enabled.length ? "非确定性冲突" : "无法触发该事件" };
  }
  const transition = enabled[0];
  runtime.context = applyActions(transition.action, runtime.context);
  runtime.currentId = transition.to;
  return { ok: true, runtime, transition };
}
`;
}

const STATE_W = 132;
const STATE_H = 56;

function escapeXml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function edgePath(from, to, index, total) {
  if (from.id === to.id) {
    const x = from.x;
    const y = from.y - STATE_H / 2;
    return `M ${x - 18} ${y} C ${x - 46} ${y - 62}, ${x + 46} ${y - 62}, ${x + 18} ${y}`;
  }
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const spread = (index - (total - 1) / 2) * 28;
  const mx = (from.x + to.x) / 2 + nx * spread;
  const my = (from.y + to.y) / 2 + ny * spread;
  return `M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`;
}

export function exportSvg(machine) {
  const pad = 80;
  const xs = machine.states.map((state) => state.x);
  const ys = machine.states.map((state) => state.y);
  const minX = (xs.length ? Math.min(...xs) : 0) - pad;
  const minY = (ys.length ? Math.min(...ys) : 0) - pad;
  const maxX = (xs.length ? Math.max(...xs) : 400) + pad;
  const maxY = (ys.length ? Math.max(...ys) : 300) + pad;
  const width = Math.max(320, maxX - minX);
  const height = Math.max(240, maxY - minY);

  const pairCount = new Map();
  for (const transition of machine.transitions) {
    const key = [transition.from, transition.to].sort().join("::");
    pairCount.set(key, (pairCount.get(key) || 0) + 1);
  }
  const pairIndex = new Map();

  const edges = machine.transitions.map((transition) => {
    const from = getState(machine, transition.from);
    const to = getState(machine, transition.to);
    if (!from || !to) return "";
    const key = [transition.from, transition.to].sort().join("::");
    const index = pairIndex.get(key) || 0;
    pairIndex.set(key, index + 1);
    const d = edgePath(from, to, index, pairCount.get(key) || 1);
    const label = transition.guard ? `${transition.event} [${transition.guard}]` : transition.event;
    const lx = (from.x + to.x) / 2;
    const ly = (from.y + to.y) / 2 - 10;
    return `<path d="${d}" fill="none" stroke="#6f93b3" stroke-width="2" marker-end="url(#arrow)"/>
      <text x="${lx}" y="${ly}" fill="#d7e4f0" font-size="12" text-anchor="middle">${escapeXml(label)}</text>`;
  }).join("\n");

  const nodes = machine.states.map((state) => {
    const fill = state.kind === "initial" ? "#1f4d3d" : state.kind === "final" ? "#4d2a28" : "#243444";
    const stroke = state.kind === "initial" ? "#3d8b6e" : state.kind === "final" ? "#c45c4a" : "#7aa2c4";
    const extra = state.kind === "final"
      ? `<rect x="${state.x - STATE_W / 2 + 5}" y="${state.y - STATE_H / 2 + 5}" width="${STATE_W - 10}" height="${STATE_H - 10}" rx="12" fill="none" stroke="${stroke}" stroke-width="1.4"/>`
      : "";
    return `<g>
      <rect x="${state.x - STATE_W / 2}" y="${state.y - STATE_H / 2}" width="${STATE_W}" height="${STATE_H}" rx="16" fill="${fill}" stroke="${stroke}" stroke-width="2"/>
      ${extra}
      <text x="${state.x}" y="${state.y + 5}" fill="#f3f7fb" font-size="14" text-anchor="middle">${escapeXml(state.name)}</text>
    </g>`;
  }).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${minX} ${minY} ${width} ${height}">
  <rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="#121a24"/>
  <defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#6f93b3"/>
    </marker>
  </defs>
  ${edges}
  ${nodes}
</svg>
`;
}
