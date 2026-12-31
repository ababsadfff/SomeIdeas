/**
 * Circuit document model, validation, and JSON round-trip.
 */

import {
  ALL_GATES,
  MAX_QUBITS,
  MIN_QUBITS,
  MULTI_GATES,
  ROTATION_GATES,
  SINGLE_GATES,
  assertQubitCount,
  normalizeBitstring,
} from "./simulator.js";

export const CIRCUIT_VERSION = 1;
export const DEFAULT_COLUMNS = 8;
export const MAX_COLUMNS = 24;

export function emptyColumn() {
  return [];
}

export function createCircuit(nQubits = 2, initial) {
  assertQubitCount(nQubits);
  const bits = initial ? normalizeBitstring(nQubits, initial) : "0".repeat(nQubits);
  return {
    version: CIRCUIT_VERSION,
    nQubits,
    initial: bits,
    columns: Array.from({ length: DEFAULT_COLUMNS }, emptyColumn),
  };
}

export function cloneCircuit(circuit) {
  return JSON.parse(JSON.stringify(circuit));
}

export function occupiedQubits(gate) {
  if (SINGLE_GATES.includes(gate.type)) return [gate.qubit];
  if (gate.type === "CNOT" || gate.type === "CZ") return [gate.control, gate.target];
  if (gate.type === "SWAP") return [gate.a, gate.b];
  return [];
}

export function columnOccupancy(column) {
  const used = new Set();
  for (const gate of column) {
    for (const q of occupiedQubits(gate)) used.add(q);
  }
  return used;
}

export function findGateAt(circuit, columnIndex, qubit) {
  const column = circuit.columns[columnIndex] ?? [];
  return column.find((gate) => occupiedQubits(gate).includes(qubit)) ?? null;
}

export function ensureColumns(circuit, count) {
  const next = cloneCircuit(circuit);
  while (next.columns.length < count) next.columns.push(emptyColumn());
  if (next.columns.length > MAX_COLUMNS) next.columns.length = MAX_COLUMNS;
  return next;
}

export function trimTrailingEmpty(circuit) {
  const next = cloneCircuit(circuit);
  while (next.columns.length > DEFAULT_COLUMNS && next.columns.at(-1).length === 0) {
    next.columns.pop();
  }
  return next;
}

function usedInColumn(column, ignoreGate = null) {
  const used = new Set();
  for (const gate of column) {
    if (gate === ignoreGate) continue;
    for (const q of occupiedQubits(gate)) used.add(q);
  }
  return used;
}

export function canPlace(circuit, columnIndex, gate) {
  if (columnIndex < 0 || columnIndex >= MAX_COLUMNS) return false;
  const column = circuit.columns[columnIndex] ?? [];
  const used = usedInColumn(column);
  return occupiedQubits(gate).every((q) => q >= 0 && q < circuit.nQubits && !used.has(q));
}

export function placeGate(circuit, columnIndex, gate) {
  const next = ensureColumns(circuit, columnIndex + 1);
  if (!canPlace(next, columnIndex, gate)) {
    throw new Error("该列对应量子比特已被占用");
  }
  next.columns[columnIndex] = [...next.columns[columnIndex], normalizeGate(gate, next.nQubits)];
  if (columnIndex >= next.columns.length - 1 && next.columns.length < MAX_COLUMNS) {
    next.columns.push(emptyColumn());
  }
  return next;
}

export function removeGateAt(circuit, columnIndex, qubit) {
  const next = cloneCircuit(circuit);
  const column = next.columns[columnIndex];
  if (!column) return next;
  next.columns[columnIndex] = column.filter((gate) => !occupiedQubits(gate).includes(qubit));
  return next;
}

export function updateGateTheta(circuit, columnIndex, qubit, theta) {
  const next = cloneCircuit(circuit);
  const gate = findGateAt(next, columnIndex, qubit);
  if (!gate || !ROTATION_GATES.includes(gate.type)) {
    throw new Error("只能调整旋转门的角度");
  }
  gate.theta = theta;
  return next;
}

export function setQubitCount(circuit, nQubits) {
  assertQubitCount(nQubits);
  const next = cloneCircuit(circuit);
  next.nQubits = nQubits;
  next.initial = (next.initial + "0".repeat(nQubits)).slice(0, nQubits);
  next.columns = next.columns.map((column) =>
    column.filter((gate) => occupiedQubits(gate).every((q) => q < nQubits)),
  );
  return next;
}

export function setInitialBit(circuit, qubit, bit) {
  const next = cloneCircuit(circuit);
  const chars = next.initial.split("");
  chars[qubit] = bit ? "1" : "0";
  next.initial = chars.join("");
  return next;
}

export function normalizeGate(gate, nQubits) {
  if (!gate || typeof gate !== "object") throw new Error("量子门格式无效");
  const type = String(gate.type ?? "");
  if (!ALL_GATES.includes(type)) throw new Error(`不支持的量子门: ${type}`);
  if (SINGLE_GATES.includes(type)) {
    const qubit = Number(gate.qubit);
    if (!Number.isInteger(qubit) || qubit < 0 || qubit >= nQubits) {
      throw new Error("单比特门的量子比特索引无效");
    }
    const out = { type, qubit };
    if (ROTATION_GATES.includes(type)) {
      const theta = Number(gate.theta ?? Math.PI / 2);
      if (!Number.isFinite(theta)) throw new Error("旋转角无效");
      out.theta = theta;
    }
    return out;
  }
  if (type === "CNOT" || type === "CZ") {
    const control = Number(gate.control);
    const target = Number(gate.target);
    if (![control, target].every((q) => Number.isInteger(q) && q >= 0 && q < nQubits)) {
      throw new Error(`${type} 的比特索引无效`);
    }
    if (control === target) throw new Error(`${type} 的两个比特不能相同`);
    return { type, control, target };
  }
  const a = Number(gate.a);
  const b = Number(gate.b);
  if (![a, b].every((q) => Number.isInteger(q) && q >= 0 && q < nQubits) || a === b) {
    throw new Error("SWAP 的比特索引无效");
  }
  return { type, a, b };
}

export function validateCircuit(raw) {
  if (!raw || typeof raw !== "object") throw new Error("电路 JSON 必须是对象");
  const nQubits = Number(raw.nQubits);
  if (!Number.isInteger(nQubits) || nQubits < MIN_QUBITS || nQubits > MAX_QUBITS) {
    throw new Error("量子比特数必须在 1–4 之间");
  }
  const initial = normalizeBitstring(nQubits, raw.initial ?? "0".repeat(nQubits));
  if (!Array.isArray(raw.columns)) throw new Error("columns 必须是数组");
  if (raw.columns.length > MAX_COLUMNS) throw new Error(`电路列数不能超过 ${MAX_COLUMNS}`);
  const columns = raw.columns.map((column, colIndex) => {
    if (!Array.isArray(column)) throw new Error(`第 ${colIndex} 列格式无效`);
    const used = new Set();
    return column.map((gate) => {
      const normalized = normalizeGate(gate, nQubits);
      for (const q of occupiedQubits(normalized)) {
        if (used.has(q)) throw new Error(`第 ${colIndex} 列量子比特 q${q} 冲突`);
        used.add(q);
      }
      return normalized;
    });
  });
  while (columns.length < DEFAULT_COLUMNS) columns.push(emptyColumn());
  return {
    version: CIRCUIT_VERSION,
    nQubits,
    initial,
    columns,
  };
}

export function serializeCircuit(circuit) {
  const valid = validateCircuit(circuit);
  return JSON.stringify(
    {
      version: valid.version,
      nQubits: valid.nQubits,
      initial: valid.initial,
      columns: valid.columns,
    },
    null,
    2,
  );
}

export function parseCircuit(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("无法解析 JSON");
  }
  return validateCircuit(raw);
}

export function compactColumns(circuit) {
  return circuit.columns.filter((column) => column.length > 0);
}

export function usedColumnCount(circuit) {
  let last = -1;
  circuit.columns.forEach((column, index) => {
    if (column.length) last = index;
  });
  return last + 1;
}

export function makeSingle(type, qubit, theta) {
  const gate = { type, qubit };
  if (ROTATION_GATES.includes(type)) gate.theta = theta ?? Math.PI / 2;
  return gate;
}

export function makeMulti(type, q0, q1) {
  if (type === "SWAP") return { type, a: Math.min(q0, q1), b: Math.max(q0, q1) };
  return { type, control: q0, target: q1 };
}

export { MULTI_GATES, SINGLE_GATES, ROTATION_GATES };
