/** Digital logic simulation engine. Pure functions, no DOM. */

export const COMPONENT_TYPES = [
  "INPUT",
  "CLOCK",
  "OUTPUT",
  "SEG7",
  "AND",
  "OR",
  "NOT",
  "NAND",
  "NOR",
  "XOR",
  "XNOR",
];

export const GATE_TYPES = ["AND", "OR", "NOT", "NAND", "NOR", "XOR", "XNOR"];

export const GRID = 20;
export const MAX_TRUTH_INPUTS = 6;
export const MAX_SETTLE_ITERS = 64;

const PIN_LAYOUT = {
  INPUT: { inputs: [], outputs: ["Y"] },
  CLOCK: { inputs: [], outputs: ["Y"] },
  OUTPUT: { inputs: ["A"], outputs: [] },
  SEG7: { inputs: ["D0", "D1", "D2", "D3"], outputs: [] },
  AND: { inputs: ["A", "B"], outputs: ["Y"] },
  OR: { inputs: ["A", "B"], outputs: ["Y"] },
  NOT: { inputs: ["A"], outputs: ["Y"] },
  NAND: { inputs: ["A", "B"], outputs: ["Y"] },
  NOR: { inputs: ["A", "B"], outputs: ["Y"] },
  XOR: { inputs: ["A", "B"], outputs: ["Y"] },
  XNOR: { inputs: ["A", "B"], outputs: ["Y"] },
};

const DEFAULT_LABEL = {
  INPUT: "IN",
  CLOCK: "CLK",
  OUTPUT: "OUT",
  SEG7: "HEX",
  AND: "AND",
  OR: "OR",
  NOT: "NOT",
  NAND: "NAND",
  NOR: "NOR",
  XOR: "XOR",
  XNOR: "XNOR",
};

export function pinLayout(type) {
  const layout = PIN_LAYOUT[type];
  if (!layout) throw new Error(`未知元件类型: ${type}`);
  return layout;
}

export function isGate(type) {
  return GATE_TYPES.includes(type);
}

export function defaultLabel(type) {
  return DEFAULT_LABEL[type] || type;
}

export function createCircuit(name = "未命名电路") {
  return {
    version: 1,
    name,
    nextId: 1,
    tick: 0,
    components: [],
    wires: [],
  };
}

export function cloneCircuit(circuit) {
  return JSON.parse(JSON.stringify(circuit));
}

function allocId(circuit, prefix) {
  const id = `${prefix}${circuit.nextId}`;
  circuit.nextId += 1;
  return id;
}

export function findComponent(circuit, id) {
  return circuit.components.find((c) => c.id === id) || null;
}

export function findWire(circuit, id) {
  return circuit.wires.find((w) => w.id === id) || null;
}

export function addComponent(circuit, type, x, y, extra = {}) {
  if (!COMPONENT_TYPES.includes(type)) {
    throw new Error(`未知元件类型: ${type}`);
  }
  const layout = pinLayout(type);
  const component = {
    id: extra.id || allocId(circuit, "c"),
    type,
    x: Number(x) || 0,
    y: Number(y) || 0,
    label: extra.label ?? defaultLabel(type),
    state: extra.state ? 1 : 0,
    hz: clampHz(extra.hz ?? 1),
    clockValue: extra.clockValue ? 1 : 0,
    inputs: layout.inputs.map((_, i) => (extra.inputs?.[i] ? 1 : 0)),
    outputs: layout.outputs.map((_, i) => (extra.outputs?.[i] ? 1 : 0)),
  };
  if (extra.id) {
    const numeric = Number(String(extra.id).replace(/^[^\d]+/, ""));
    if (Number.isFinite(numeric) && numeric >= circuit.nextId) {
      circuit.nextId = numeric + 1;
    }
  }
  circuit.components.push(component);
  return component;
}

export function clampHz(hz) {
  const n = Number(hz);
  if (!Number.isFinite(n)) return 1;
  return Math.min(20, Math.max(0.1, n));
}

export function removeComponent(circuit, id) {
  circuit.components = circuit.components.filter((c) => c.id !== id);
  circuit.wires = circuit.wires.filter((w) => w.from !== id && w.to !== id);
}

export function canConnect(circuit, fromId, fromPin, toId, toPin) {
  if (fromId === toId) return { ok: false, reason: "不能将元件连接到自身" };
  const from = findComponent(circuit, fromId);
  const to = findComponent(circuit, toId);
  if (!from || !to) return { ok: false, reason: "元件不存在" };
  if (fromPin < 0 || fromPin >= from.outputs.length) {
    return { ok: false, reason: "起点必须是输出引脚" };
  }
  if (toPin < 0 || toPin >= to.inputs.length) {
    return { ok: false, reason: "终点必须是输入引脚" };
  }
  return { ok: true };
}

export function addWire(circuit, fromId, fromPin, toId, toPin, extra = {}) {
  const check = canConnect(circuit, fromId, fromPin, toId, toPin);
  if (!check.ok) throw new Error(check.reason);

  circuit.wires = circuit.wires.filter(
    (w) => !(w.to === toId && w.toPin === toPin)
  );

  const duplicate = circuit.wires.find(
    (w) =>
      w.from === fromId &&
      w.fromPin === fromPin &&
      w.to === toId &&
      w.toPin === toPin
  );
  if (duplicate) return duplicate;

  const wire = {
    id: extra.id || allocId(circuit, "w"),
    from: fromId,
    fromPin: Number(fromPin) || 0,
    to: toId,
    toPin: Number(toPin) || 0,
  };
  if (extra.id) {
    const numeric = Number(String(extra.id).replace(/^[^\d]+/, ""));
    if (Number.isFinite(numeric) && numeric >= circuit.nextId) {
      circuit.nextId = numeric + 1;
    }
  }
  circuit.wires.push(wire);
  return wire;
}

export function removeWire(circuit, id) {
  circuit.wires = circuit.wires.filter((w) => w.id !== id);
}

export function evaluateGate(type, inputs) {
  const a = inputs[0] ? 1 : 0;
  const b = inputs[1] ? 1 : 0;
  switch (type) {
    case "AND":
      return a & b;
    case "OR":
      return a | b;
    case "NOT":
      return a ? 0 : 1;
    case "NAND":
      return a & b ? 0 : 1;
    case "NOR":
      return a | b ? 0 : 1;
    case "XOR":
      return a ^ b;
    case "XNOR":
      return a ^ b ? 0 : 1;
    default:
      throw new Error(`不是逻辑门: ${type}`);
  }
}

function indexComponents(circuit) {
  const map = new Map();
  for (const c of circuit.components) map.set(c.id, c);
  return map;
}

export function applySources(circuit) {
  for (const c of circuit.components) {
    if (c.type === "INPUT") {
      c.outputs[0] = c.state ? 1 : 0;
    } else if (c.type === "CLOCK") {
      c.outputs[0] = c.clockValue ? 1 : 0;
    }
  }
}

export function propagateWires(circuit) {
  const byId = indexComponents(circuit);
  for (const c of circuit.components) {
    for (let i = 0; i < c.inputs.length; i += 1) c.inputs[i] = 0;
  }
  for (const w of circuit.wires) {
    const src = byId.get(w.from);
    const dst = byId.get(w.to);
    if (!src || !dst) continue;
    if (w.fromPin < 0 || w.fromPin >= src.outputs.length) continue;
    if (w.toPin < 0 || w.toPin >= dst.inputs.length) continue;
    dst.inputs[w.toPin] = src.outputs[w.fromPin] ? 1 : 0;
  }
}

function gateSnapshot(circuit) {
  return circuit.components
    .filter((c) => isGate(c.type))
    .map((c) => `${c.id}:${c.outputs[0] ? 1 : 0}`)
    .join("|");
}

function powerOnOutputs(circuit) {
  for (const c of circuit.components) {
    if (!isGate(c.type)) continue;
    if (c.type === "NOT" || c.type === "NAND" || c.type === "NOR" || c.type === "XNOR") {
      c.outputs[0] = 1;
    } else {
      c.outputs[0] = 0;
    }
  }
}

/**
 * Combinational settle with simultaneous gate updates.
 * Feedback loops iterate until stable or a cycle is detected.
 */
export function settle(circuit, maxIter = MAX_SETTLE_ITERS) {
  applySources(circuit);
  const seen = new Map();

  for (let iter = 0; iter < maxIter; iter += 1) {
    propagateWires(circuit);
    const key = gateSnapshot(circuit);
    if (seen.has(key)) {
      propagateWires(circuit);
      return {
        stable: false,
        oscillating: true,
        iterations: iter + 1,
      };
    }
    seen.set(key, iter);

    const next = new Map();
    for (const c of circuit.components) {
      if (isGate(c.type)) next.set(c.id, evaluateGate(c.type, c.inputs));
    }

    let changed = false;
    for (const c of circuit.components) {
      if (!next.has(c.id)) continue;
      const value = next.get(c.id);
      if ((c.outputs[0] ? 1 : 0) !== value) {
        c.outputs[0] = value;
        changed = true;
      }
    }

    if (!changed) {
      propagateWires(circuit);
      return { stable: true, oscillating: false, iterations: iter + 1 };
    }
  }

  propagateWires(circuit);
  return { stable: false, oscillating: false, iterations: maxIter };
}

function tryBreakOscillation(circuit) {
  const gates = circuit.components.filter((c) => isGate(c.type));
  const original = gates.map((g) => g.outputs[0]);
  for (let i = 0; i < gates.length; i += 1) {
    for (let j = 0; j < gates.length; j += 1) {
      gates[j].outputs[0] = original[j];
    }
    gates[i].outputs[0] = original[i] ? 0 : 1;
    const result = settle(circuit);
    if (result.stable) return result;
  }
  for (let j = 0; j < gates.length; j += 1) {
    gates[j].outputs[0] = original[j];
  }
  return settle(circuit);
}

export function settleWithPowerOn(circuit) {
  const first = settle(circuit);
  if (first.stable) return first;
  if (first.oscillating) return tryBreakOscillation(circuit);
  return first;
}

export function updateClocks(circuit, ticksPerSecond) {
  const tps = Math.max(1, Number(ticksPerSecond) || 10);
  const t = circuit.tick / tps;
  for (const c of circuit.components) {
    if (c.type !== "CLOCK") continue;
    const hz = clampHz(c.hz);
    const period = 1 / hz;
    c.clockValue = t % period < period / 2 ? 1 : 0;
    c.outputs[0] = c.clockValue;
  }
}

export function stepTick(circuit, ticksPerSecond = 10) {
  circuit.tick += 1;
  updateClocks(circuit, ticksPerSecond);
  return settleWithPowerOn(circuit);
}

export function resetSimulation(circuit, ticksPerSecond = 10) {
  circuit.tick = 0;
  for (const c of circuit.components) {
    if (c.type === "CLOCK") {
      c.clockValue = 0;
      c.outputs[0] = 0;
    }
  }
  updateClocks(circuit, ticksPerSecond);
  const kept = settle(circuit);
  if (kept.stable) return kept;
  powerOnOutputs(circuit);
  return settleWithPowerOn(circuit);
}

export function setInputState(circuit, id, state) {
  const c = findComponent(circuit, id);
  if (!c || c.type !== "INPUT") throw new Error("只能切换 INPUT 元件");
  c.state = state ? 1 : 0;
  return settleWithPowerOn(circuit);
}

export function toggleInput(circuit, id) {
  const c = findComponent(circuit, id);
  if (!c || c.type !== "INPUT") throw new Error("只能切换 INPUT 元件");
  c.state = c.state ? 0 : 1;
  return settleWithPowerOn(circuit);
}

export function listInputs(circuit) {
  return circuit.components
    .filter((c) => c.type === "INPUT")
    .slice()
    .sort((a, b) => {
      const byLabel = String(a.label).localeCompare(String(b.label), "zh");
      if (byLabel !== 0) return byLabel;
      return a.id.localeCompare(b.id);
    });
}

export function listObserved(circuit) {
  const inputs = listInputs(circuit);
  const clocks = circuit.components.filter((c) => c.type === "CLOCK");
  const outputs = circuit.components.filter((c) => c.type === "OUTPUT" || c.type === "SEG7");
  return { inputs, clocks, outputs };
}

export function readOutputValue(component) {
  if (component.type === "OUTPUT") return component.inputs[0] ? 1 : 0;
  if (component.type === "SEG7") {
    return (
      (component.inputs[0] ? 1 : 0) |
      ((component.inputs[1] ? 1 : 0) << 1) |
      ((component.inputs[2] ? 1 : 0) << 2) |
      ((component.inputs[3] ? 1 : 0) << 3)
    );
  }
  if (component.outputs.length) return component.outputs[0] ? 1 : 0;
  return 0;
}

export function generateTruthTable(circuit) {
  const inputs = listInputs(circuit);
  if (inputs.length === 0) {
    return { ok: false, reason: "电路中没有 INPUT 元件", inputs: [], rows: [], outputs: [] };
  }
  if (inputs.length > MAX_TRUTH_INPUTS) {
    return {
      ok: false,
      reason: `输入数量为 ${inputs.length}，真值表最多支持 ${MAX_TRUTH_INPUTS} 个输入`,
      inputs,
      rows: [],
      outputs: [],
    };
  }

  const observed = listObserved(circuit).outputs;
  const rows = [];
  const total = 1 << inputs.length;

  for (let mask = 0; mask < total; mask += 1) {
    const probe = cloneCircuit(circuit);
    probe.tick = 0;
    for (const c of probe.components) {
      if (c.type === "CLOCK") {
        c.clockValue = 0;
        c.outputs[0] = 0;
      }
    }
    const bits = [];
    inputs.forEach((src, index) => {
      const bit = (mask >> (inputs.length - 1 - index)) & 1;
      bits.push(bit);
      const target = findComponent(probe, src.id);
      if (target) target.state = bit;
    });
    const result = settleWithPowerOn(probe);
    const values = {};
    for (const out of observed) {
      const live = findComponent(probe, out.id);
      values[out.id] = live ? readOutputValue(live) : 0;
    }
    rows.push({
      mask,
      bits,
      values,
      stable: result.stable,
      oscillating: result.oscillating,
    });
  }

  return { ok: true, inputs, outputs: observed, rows };
}

export function currentInputBits(circuit) {
  return listInputs(circuit).map((c) => (c.state ? 1 : 0));
}

export function bitsEqual(a, b) {
  if (a.length !== b.length) return false;
  return a.every((v, i) => v === b[i]);
}

export function serializeCircuit(circuit) {
  return {
    version: 1,
    name: circuit.name || "未命名电路",
    nextId: circuit.nextId,
    tick: circuit.tick || 0,
    components: circuit.components.map((c) => ({
      id: c.id,
      type: c.type,
      x: c.x,
      y: c.y,
      label: c.label,
      state: c.state ? 1 : 0,
      hz: clampHz(c.hz),
      clockValue: c.clockValue ? 1 : 0,
      inputs: c.inputs.map((v) => (v ? 1 : 0)),
      outputs: c.outputs.map((v) => (v ? 1 : 0)),
    })),
    wires: circuit.wires.map((w) => ({
      id: w.id,
      from: w.from,
      fromPin: w.fromPin,
      to: w.to,
      toPin: w.toPin,
    })),
  };
}

export function deserializeCircuit(data) {
  const raw = typeof data === "string" ? JSON.parse(data) : data;
  if (!raw || typeof raw !== "object") {
    throw new Error("无效的电路 JSON");
  }
  if (!Array.isArray(raw.components) || !Array.isArray(raw.wires)) {
    throw new Error("电路 JSON 缺少 components 或 wires");
  }

  const circuit = createCircuit(raw.name || "未命名电路");
  circuit.nextId = 1;
  circuit.tick = Number(raw.tick) || 0;

  for (const item of raw.components) {
    if (!COMPONENT_TYPES.includes(item.type)) {
      throw new Error(`未知元件类型: ${item.type}`);
    }
    addComponent(circuit, item.type, item.x, item.y, {
      id: item.id,
      label: item.label,
      state: item.state,
      hz: item.hz,
      clockValue: item.clockValue,
      inputs: item.inputs,
      outputs: item.outputs,
    });
  }

  for (const item of raw.wires) {
    addWire(circuit, item.from, item.fromPin ?? 0, item.to, item.toPin ?? 0, {
      id: item.id,
    });
  }

  if (Number.isFinite(raw.nextId) && raw.nextId > circuit.nextId) {
    circuit.nextId = raw.nextId;
  }

  settleWithPowerOn(circuit);
  return circuit;
}

export function snap(value, grid = GRID) {
  return Math.round(value / grid) * grid;
}

export function sevenSegmentBits(value) {
  const table = [
    0b1111110, // 0
    0b0110000, // 1
    0b1101101, // 2
    0b1111001, // 3
    0b0110011, // 4
    0b1011011, // 5
    0b1011111, // 6
    0b1110000, // 7
    0b1111111, // 8
    0b1111011, // 9
    0b1110111, // A
    0b0011111, // b
    0b1001110, // C
    0b0111101, // d
    0b1001111, // E
    0b1000111, // F
  ];
  return table[value & 0xf];
}
