import {
  addComponent,
  addWire,
  createCircuit,
  resetSimulation,
} from "./engine.js";

function place(circuit, type, x, y, extra = {}) {
  return addComponent(circuit, type, x, y, extra);
}

function wire(circuit, from, fromPin, to, toPin) {
  addWire(circuit, from.id, fromPin, to.id, toPin);
}

export function presetHalfAdder() {
  const circuit = createCircuit("半加器");
  const a = place(circuit, "INPUT", 40, 80, { label: "A" });
  const b = place(circuit, "INPUT", 40, 200, { label: "B" });
  const xor = place(circuit, "XOR", 220, 80, { label: "SUM" });
  const and = place(circuit, "AND", 220, 200, { label: "CARRY" });
  const sum = place(circuit, "OUTPUT", 420, 90, { label: "S" });
  const carry = place(circuit, "OUTPUT", 420, 210, { label: "C" });
  wire(circuit, a, 0, xor, 0);
  wire(circuit, b, 0, xor, 1);
  wire(circuit, a, 0, and, 0);
  wire(circuit, b, 0, and, 1);
  wire(circuit, xor, 0, sum, 0);
  wire(circuit, and, 0, carry, 0);
  resetSimulation(circuit);
  return circuit;
}

export function presetFullAdder() {
  const circuit = createCircuit("全加器");
  const a = place(circuit, "INPUT", 40, 40, { label: "A" });
  const b = place(circuit, "INPUT", 40, 140, { label: "B" });
  const cin = place(circuit, "INPUT", 40, 250, { label: "Cin" });
  const xor1 = place(circuit, "XOR", 200, 50, { label: "XOR1" });
  const xor2 = place(circuit, "XOR", 360, 90, { label: "SUM" });
  const and1 = place(circuit, "AND", 200, 170, { label: "AND1" });
  const and2 = place(circuit, "AND", 360, 210, { label: "AND2" });
  const or1 = place(circuit, "OR", 520, 190, { label: "CARRY" });
  const sum = place(circuit, "OUTPUT", 540, 90, { label: "S" });
  const cout = place(circuit, "OUTPUT", 700, 200, { label: "Cout" });
  wire(circuit, a, 0, xor1, 0);
  wire(circuit, b, 0, xor1, 1);
  wire(circuit, xor1, 0, xor2, 0);
  wire(circuit, cin, 0, xor2, 1);
  wire(circuit, a, 0, and1, 0);
  wire(circuit, b, 0, and1, 1);
  wire(circuit, xor1, 0, and2, 0);
  wire(circuit, cin, 0, and2, 1);
  wire(circuit, and1, 0, or1, 0);
  wire(circuit, and2, 0, or1, 1);
  wire(circuit, xor2, 0, sum, 0);
  wire(circuit, or1, 0, cout, 0);
  resetSimulation(circuit);
  return circuit;
}

export function presetMux21() {
  const circuit = createCircuit("二选一多路选择器");
  const d0 = place(circuit, "INPUT", 40, 40, { label: "D0" });
  const d1 = place(circuit, "INPUT", 40, 140, { label: "D1" });
  const sel = place(circuit, "INPUT", 40, 250, { label: "S" });
  const notS = place(circuit, "NOT", 200, 250, { label: "¬S" });
  const and0 = place(circuit, "AND", 340, 50, { label: "A0" });
  const and1 = place(circuit, "AND", 340, 150, { label: "A1" });
  const orY = place(circuit, "OR", 500, 100, { label: "Y" });
  const y = place(circuit, "OUTPUT", 680, 110, { label: "Y" });
  wire(circuit, sel, 0, notS, 0);
  wire(circuit, d0, 0, and0, 0);
  wire(circuit, notS, 0, and0, 1);
  wire(circuit, d1, 0, and1, 0);
  wire(circuit, sel, 0, and1, 1);
  wire(circuit, and0, 0, orY, 0);
  wire(circuit, and1, 0, orY, 1);
  wire(circuit, orY, 0, y, 0);
  resetSimulation(circuit);
  return circuit;
}

export function presetSrLatch() {
  const circuit = createCircuit("SR 锁存器");
  const s = place(circuit, "INPUT", 40, 70, { label: "S" });
  const r = place(circuit, "INPUT", 40, 230, { label: "R" });
  const norQ = place(circuit, "NOR", 260, 70, { label: "NOR-Q", outputs: [0] });
  const norQn = place(circuit, "NOR", 260, 230, { label: "NOR-Qn", outputs: [1] });
  const q = place(circuit, "OUTPUT", 480, 80, { label: "Q" });
  const qn = place(circuit, "OUTPUT", 480, 240, { label: "Qn" });
  // NOR SR latch: Q = NOR(R, Qn), Qn = NOR(S, Q)
  wire(circuit, r, 0, norQ, 0);
  wire(circuit, norQn, 0, norQ, 1);
  wire(circuit, s, 0, norQn, 0);
  wire(circuit, norQ, 0, norQn, 1);
  wire(circuit, norQ, 0, q, 0);
  wire(circuit, norQn, 0, qn, 0);
  resetSimulation(circuit);
  return circuit;
}

export function presetTwoBitAdder() {
  const circuit = createCircuit("2位二进制加法器");
  const a0 = place(circuit, "INPUT", 40, 40, { label: "A0" });
  const b0 = place(circuit, "INPUT", 40, 120, { label: "B0" });
  const a1 = place(circuit, "INPUT", 40, 240, { label: "A1" });
  const b1 = place(circuit, "INPUT", 40, 320, { label: "B1" });
  const cin = place(circuit, "INPUT", 40, 420, { label: "Cin" });

  const xorA = place(circuit, "XOR", 200, 50, { label: "FA0-X1" });
  const xorS0 = place(circuit, "XOR", 360, 70, { label: "S0" });
  const andA = place(circuit, "AND", 200, 140, { label: "FA0-A1" });
  const andB = place(circuit, "AND", 360, 150, { label: "FA0-A2" });
  const orC0 = place(circuit, "OR", 520, 140, { label: "C1" });

  const xorC = place(circuit, "XOR", 200, 250, { label: "FA1-X1" });
  const xorS1 = place(circuit, "XOR", 360, 270, { label: "S1" });
  const andC = place(circuit, "AND", 200, 340, { label: "FA1-A1" });
  const andD = place(circuit, "AND", 360, 350, { label: "FA1-A2" });
  const orC1 = place(circuit, "OR", 520, 340, { label: "Cout" });

  const s0 = place(circuit, "OUTPUT", 540, 70, { label: "S0" });
  const s1 = place(circuit, "OUTPUT", 540, 270, { label: "S1" });
  const cout = place(circuit, "OUTPUT", 700, 350, { label: "Cout" });
  const hex = place(circuit, "SEG7", 700, 80, { label: "SUM" });

  wire(circuit, a0, 0, xorA, 0);
  wire(circuit, b0, 0, xorA, 1);
  wire(circuit, xorA, 0, xorS0, 0);
  wire(circuit, cin, 0, xorS0, 1);
  wire(circuit, a0, 0, andA, 0);
  wire(circuit, b0, 0, andA, 1);
  wire(circuit, xorA, 0, andB, 0);
  wire(circuit, cin, 0, andB, 1);
  wire(circuit, andA, 0, orC0, 0);
  wire(circuit, andB, 0, orC0, 1);
  wire(circuit, xorS0, 0, s0, 0);

  wire(circuit, a1, 0, xorC, 0);
  wire(circuit, b1, 0, xorC, 1);
  wire(circuit, xorC, 0, xorS1, 0);
  wire(circuit, orC0, 0, xorS1, 1);
  wire(circuit, a1, 0, andC, 0);
  wire(circuit, b1, 0, andC, 1);
  wire(circuit, xorC, 0, andD, 0);
  wire(circuit, orC0, 0, andD, 1);
  wire(circuit, andC, 0, orC1, 0);
  wire(circuit, andD, 0, orC1, 1);
  wire(circuit, xorS1, 0, s1, 0);
  wire(circuit, orC1, 0, cout, 0);

  wire(circuit, xorS0, 0, hex, 0);
  wire(circuit, xorS1, 0, hex, 1);
  wire(circuit, orC1, 0, hex, 2);

  resetSimulation(circuit);
  return circuit;
}

export const PRESETS = [
  { id: "half-adder", name: "半加器", build: presetHalfAdder },
  { id: "full-adder", name: "全加器", build: presetFullAdder },
  { id: "mux21", name: "二选一多路选择器", build: presetMux21 },
  { id: "sr-latch", name: "SR 锁存器", build: presetSrLatch },
  { id: "adder2", name: "2位二进制加法器", build: presetTwoBitAdder },
];

export function loadPreset(id) {
  const preset = PRESETS.find((p) => p.id === id);
  if (!preset) throw new Error(`未知预设: ${id}`);
  return preset.build();
}
