/**
 * Pure-JS 1–4 qubit statevector simulator.
 * Convention: q0 is the top wire and the leftmost bit of |q0 q1 …⟩.
 */

import {
  c,
  cAdd,
  cMul,
  cScale,
  cConj,
  cAbs2,
  cAbs,
  cArg,
  cExpI,
  ZERO,
  ONE,
  I,
  NEG_I,
  NEG_ONE,
  SQRT1_2,
} from "./complex.js";

export const MIN_QUBITS = 1;
export const MAX_QUBITS = 4;
export const SINGLE_GATES = ["H", "X", "Y", "Z", "S", "T", "Rx", "Ry", "Rz"];
export const MULTI_GATES = ["CNOT", "CZ", "SWAP"];
export const ROTATION_GATES = ["Rx", "Ry", "Rz"];
export const ALL_GATES = [...SINGLE_GATES, ...MULTI_GATES];

const EPS = 1e-12;

export function cloneAmp(a) {
  return { re: a.re, im: a.im };
}

export function cloneState(state) {
  return {
    nQubits: state.nQubits,
    amplitudes: state.amplitudes.map(cloneAmp),
  };
}

export function dimOf(nQubits) {
  return 1 << nQubits;
}

export function bitMask(nQubits, qubit) {
  return 1 << (nQubits - 1 - qubit);
}

export function basisIndex(bitstring) {
  return Number.parseInt(bitstring, 2);
}

export function indexToKet(index, nQubits) {
  return `|${index.toString(2).padStart(nQubits, "0")}⟩`;
}

export function normalizeBitstring(nQubits, initial) {
  const raw = String(initial ?? "").replace(/[|⟩\s]/g, "");
  if (!/^[01]+$/.test(raw) || raw.length !== nQubits) {
    throw new Error(`初始基态必须是长度为 ${nQubits} 的 0/1 字符串`);
  }
  return raw;
}

export function createState(nQubits, initial = "0".repeat(nQubits)) {
  assertQubitCount(nQubits);
  const bits = normalizeBitstring(nQubits, initial);
  const dim = dimOf(nQubits);
  const amplitudes = Array.from({ length: dim }, () => c(0, 0));
  amplitudes[basisIndex(bits)] = c(1, 0);
  return { nQubits, amplitudes };
}

export function assertQubitCount(nQubits) {
  if (!Number.isInteger(nQubits) || nQubits < MIN_QUBITS || nQubits > MAX_QUBITS) {
    throw new Error(`量子比特数必须在 ${MIN_QUBITS}–${MAX_QUBITS} 之间`);
  }
}

export function assertQubitIndex(nQubits, qubit, label = "量子比特") {
  if (!Number.isInteger(qubit) || qubit < 0 || qubit >= nQubits) {
    throw new Error(`${label}索引越界: ${qubit}`);
  }
}

export function normSquared(state) {
  let sum = 0;
  for (const amp of state.amplitudes) sum += cAbs2(amp);
  return sum;
}

export function probabilities(state) {
  return state.amplitudes.map((amp, index) => ({
    index,
    ket: indexToKet(index, state.nQubits),
    bits: index.toString(2).padStart(state.nQubits, "0"),
    probability: cAbs2(amp),
    amplitude: cloneAmp(amp),
    magnitude: cAbs(amp),
    phase: cArg(amp),
  }));
}

function mat(a, b, c00, d) {
  return [
    [a, b],
    [c00, d],
  ];
}

export function gateMatrix(type, theta = 0) {
  switch (type) {
    case "H":
      return mat(c(SQRT1_2), c(SQRT1_2), c(SQRT1_2), c(-SQRT1_2));
    case "X":
      return mat(ZERO, ONE, ONE, ZERO);
    case "Y":
      return mat(ZERO, NEG_I, I, ZERO);
    case "Z":
      return mat(ONE, ZERO, ZERO, NEG_ONE);
    case "S":
      return mat(ONE, ZERO, ZERO, I);
    case "T":
      return mat(ONE, ZERO, ZERO, cExpI(Math.PI / 4));
    case "Rx": {
      const half = theta / 2;
      const cs = Math.cos(half);
      const sn = Math.sin(half);
      return mat(c(cs), c(0, -sn), c(0, -sn), c(cs));
    }
    case "Ry": {
      const half = theta / 2;
      const cs = Math.cos(half);
      const sn = Math.sin(half);
      return mat(c(cs), c(-sn), c(sn), c(cs));
    }
    case "Rz": {
      const half = theta / 2;
      return mat(cExpI(-half), ZERO, ZERO, cExpI(half));
    }
    default:
      throw new Error(`未知单比特门: ${type}`);
  }
}

export function applyMatrix2(state, qubit, matrix) {
  assertQubitIndex(state.nQubits, qubit);
  const n = state.nQubits;
  const mask = bitMask(n, qubit);
  const next = state.amplitudes.map(cloneAmp);
  const dim = dimOf(n);
  for (let i = 0; i < dim; i += 1) {
    if (i & mask) continue;
    const i0 = i;
    const i1 = i | mask;
    const a0 = state.amplitudes[i0];
    const a1 = state.amplitudes[i1];
    next[i0] = cAdd(cMul(matrix[0][0], a0), cMul(matrix[0][1], a1));
    next[i1] = cAdd(cMul(matrix[1][0], a0), cMul(matrix[1][1], a1));
  }
  return { nQubits: n, amplitudes: next };
}

export function applySingleGate(state, type, qubit, theta = 0) {
  return applyMatrix2(state, qubit, gateMatrix(type, theta));
}

export function applyCNOT(state, control, target) {
  assertQubitIndex(state.nQubits, control, "控制比特");
  assertQubitIndex(state.nQubits, target, "目标比特");
  if (control === target) throw new Error("CNOT 的控制与目标不能相同");
  const n = state.nQubits;
  const cMask = bitMask(n, control);
  const tMask = bitMask(n, target);
  const next = state.amplitudes.map(cloneAmp);
  const dim = dimOf(n);
  for (let i = 0; i < dim; i += 1) {
    if ((i & cMask) === 0) continue;
    if (i & tMask) continue;
    const j = i | tMask;
    next[i] = cloneAmp(state.amplitudes[j]);
    next[j] = cloneAmp(state.amplitudes[i]);
  }
  return { nQubits: n, amplitudes: next };
}

export function applyCZ(state, control, target) {
  assertQubitIndex(state.nQubits, control, "控制比特");
  assertQubitIndex(state.nQubits, target, "目标比特");
  if (control === target) throw new Error("CZ 的两个比特不能相同");
  const n = state.nQubits;
  const cMask = bitMask(n, control);
  const tMask = bitMask(n, target);
  const next = state.amplitudes.map(cloneAmp);
  for (let i = 0; i < next.length; i += 1) {
    if ((i & cMask) && (i & tMask)) {
      next[i] = cScale(next[i], -1);
    }
  }
  return { nQubits: n, amplitudes: next };
}

export function applySWAP(state, a, b) {
  assertQubitIndex(state.nQubits, a);
  assertQubitIndex(state.nQubits, b);
  if (a === b) throw new Error("SWAP 的两个比特不能相同");
  const n = state.nQubits;
  const maskA = bitMask(n, a);
  const maskB = bitMask(n, b);
  const next = state.amplitudes.map(cloneAmp);
  const dim = dimOf(n);
  for (let i = 0; i < dim; i += 1) {
    const bitA = (i & maskA) !== 0;
    const bitB = (i & maskB) !== 0;
    if (bitA === bitB) continue;
    if (bitA && !bitB) {
      const j = (i ^ maskA) | maskB;
      next[i] = cloneAmp(state.amplitudes[j]);
      next[j] = cloneAmp(state.amplitudes[i]);
    }
  }
  return { nQubits: n, amplitudes: next };
}

export function applyGate(state, gate) {
  const type = gate.type;
  if (SINGLE_GATES.includes(type)) {
    const theta = Number(gate.theta ?? 0);
    if (ROTATION_GATES.includes(type) && !Number.isFinite(theta)) {
      throw new Error(`${type} 需要有限的旋转角`);
    }
    return applySingleGate(state, type, gate.qubit, theta);
  }
  if (type === "CNOT") return applyCNOT(state, gate.control, gate.target);
  if (type === "CZ") return applyCZ(state, gate.control, gate.target);
  if (type === "SWAP") return applySWAP(state, gate.a, gate.b);
  throw new Error(`未知量子门: ${type}`);
}

export function applyColumn(state, column) {
  let next = state;
  for (const gate of column) next = applyGate(next, gate);
  return next;
}

export function simulateCircuit(circuit, upToColumn = circuit.columns.length) {
  const nQubits = circuit.nQubits;
  let state = createState(nQubits, circuit.initial);
  const limit = Math.max(0, Math.min(upToColumn, circuit.columns.length));
  const slices = [inspectState(state, 0)];
  for (let col = 0; col < limit; col += 1) {
    state = applyColumn(state, circuit.columns[col] ?? []);
    slices.push(inspectState(state, col + 1));
  }
  return { state, slices };
}

export function reducedDensity(state, qubit) {
  assertQubitIndex(state.nQubits, qubit);
  const n = state.nQubits;
  const mask = bitMask(n, qubit);
  let rho00 = 0;
  let rho11 = 0;
  let rho01 = c(0, 0);
  const dim = dimOf(n);
  for (let i = 0; i < dim; i += 1) {
    if (i & mask) continue;
    const a0 = state.amplitudes[i];
    const a1 = state.amplitudes[i | mask];
    rho00 += cAbs2(a0);
    rho11 += cAbs2(a1);
    rho01 = cAdd(rho01, cMul(a0, cConj(a1)));
  }
  return {
    rho00,
    rho11,
    rho01,
    rho10: cConj(rho01),
  };
}

export function blochCoordinates(state, qubit) {
  const rho = reducedDensity(state, qubit);
  const x = 2 * rho.rho01.re;
  const y = -2 * rho.rho01.im;
  const z = rho.rho00 - rho.rho11;
  const r = Math.hypot(x, y, z);
  const purity = rho.rho00 * rho.rho00 + rho.rho11 * rho.rho11 + 2 * cAbs2(rho.rho01);
  return {
    qubit,
    x,
    y,
    z,
    r,
    purity,
    mixed: r < 1 - 1e-8,
  };
}

export function allBloch(state) {
  return Array.from({ length: state.nQubits }, (_, q) => blochCoordinates(state, q));
}

export function entanglementInfo(state) {
  const bloch = allBloch(state);
  if (state.nQubits === 1) {
    return {
      entangled: false,
      label: "单比特纯态",
      score: 0,
      minPurity: 1,
      meanPurity: 1,
      bloch,
    };
  }
  const purities = bloch.map((b) => b.purity);
  const minPurity = Math.min(...purities);
  const meanPurity = purities.reduce((s, v) => s + v, 0) / purities.length;
  const score = Math.max(0, Math.min(1, 1 - minPurity) * 2);
  const entangled = minPurity < 1 - 1e-8;
  let label = "可分离";
  if (entangled && minPurity < 0.51) label = "最大纠缠（约）";
  else if (entangled) label = "存在纠缠";
  return { entangled, label, score, minPurity, meanPurity, bloch };
}

export function inspectState(state, sliceIndex = 0) {
  const probs = probabilities(state);
  const entanglement = entanglementInfo(state);
  return {
    sliceIndex,
    nQubits: state.nQubits,
    normSquared: normSquared(state),
    amplitudes: probs,
    bloch: entanglement.bloch,
    entanglement,
  };
}

export function xraySlices(circuit) {
  return simulateCircuit(circuit).slices;
}

/** Mulberry32 seeded PRNG. */
export function createRng(seed = 1) {
  let t = seed >>> 0;
  if (t === 0) t = 0x9e3779b9;
  return function rng() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleShots(state, shots = 1024, seed = 1) {
  const nShots = Math.max(1, Math.floor(shots));
  const probs = state.amplitudes.map(cAbs2);
  const cdf = [];
  let acc = 0;
  for (const p of probs) {
    acc += p;
    cdf.push(acc);
  }
  const total = acc || 1;
  const rng = createRng(seed);
  const counts = Array.from({ length: probs.length }, () => 0);
  for (let s = 0; s < nShots; s += 1) {
    const u = rng() * total;
    let idx = cdf.findIndex((v) => u <= v + EPS);
    if (idx < 0) idx = probs.length - 1;
    counts[idx] += 1;
  }
  return {
    shots: nShots,
    seed,
    counts: counts.map((count, index) => ({
      index,
      ket: indexToKet(index, state.nQubits),
      bits: index.toString(2).padStart(state.nQubits, "0"),
      count,
      frequency: count / nShots,
      probability: probs[index],
    })),
  };
}

export function statesEqual(a, b, eps = 1e-9) {
  if (a.nQubits !== b.nQubits) return false;
  if (a.amplitudes.length !== b.amplitudes.length) return false;
  for (let i = 0; i < a.amplitudes.length; i += 1) {
    if (Math.abs(a.amplitudes[i].re - b.amplitudes[i].re) > eps) return false;
    if (Math.abs(a.amplitudes[i].im - b.amplitudes[i].im) > eps) return false;
  }
  return true;
}

export function isNormalized(state, eps = 1e-9) {
  return Math.abs(normSquared(state) - 1) <= eps;
}

export function applySequence(nQubits, gates, initial) {
  let state = createState(nQubits, initial);
  for (const gate of gates) state = applyGate(state, gate);
  return state;
}
