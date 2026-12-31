import { createCircuit, placeGate, makeSingle, makeMulti, setInitialBit } from "./circuit.js";

function build(nQubits, placements, initialBits = null) {
  let circuit = createCircuit(nQubits);
  if (initialBits) {
    for (let q = 0; q < nQubits; q += 1) {
      circuit = setInitialBit(circuit, q, initialBits[q] === "1");
    }
  }
  for (const item of placements) {
    circuit = placeGate(circuit, item.col, item.gate);
  }
  return circuit;
}

export const PRESETS = [
  {
    id: "superposition",
    name: "叠加态",
    subtitle: "Superposition",
    qubits: 1,
    summary: "对 |0⟩ 施加 Hadamard 门，得到等权叠加 (|0⟩+|1⟩)/√2。测量时 0 与 1 各约 50%。",
    detail:
      "H 把门把计算基矢旋转到赤道：布洛赫矢量从北极 (0,0,1) 转到 +X 轴 (1,0,0)。这是最基本的量子并行性来源。",
    circuit: build(1, [{ col: 0, gate: makeSingle("H", 0) }]),
  },
  {
    id: "bell",
    name: "贝尔纠缠态",
    subtitle: "Bell State",
    qubits: 2,
    summary: "H 作用在 q0 后接 CNOT(q0→q1)，得到 (|00⟩+|11⟩)/√2。两比特各自看起来完全混合，却完全关联。",
    detail:
      "单独看任一比特，布洛赫矢量缩到球心（纯度 0.5）；联合测量却只会得到 00 或 11。这是 EPR 关联的最小演示。",
    circuit: build(2, [
      { col: 0, gate: makeSingle("H", 0) },
      { col: 1, gate: makeMulti("CNOT", 0, 1) },
    ]),
  },
  {
    id: "ghz",
    name: "三比特 GHZ 态",
    subtitle: "GHZ State",
    qubits: 3,
    summary: "H + 两级 CNOT 生成 (|000⟩+|111⟩)/√2。三体纠缠使任意单比特约化态都落在球心。",
    detail:
      "GHZ 态是多体纠缠的标志：测量一个比特会立刻确定另外两个。直方图上 |000⟩ 与 |111⟩ 各占一半。",
    circuit: build(3, [
      { col: 0, gate: makeSingle("H", 0) },
      { col: 1, gate: makeMulti("CNOT", 0, 1) },
      { col: 2, gate: makeMulti("CNOT", 1, 2) },
    ]),
  },
  {
    id: "kickback",
    name: "相位回踢",
    subtitle: "Phase Kickback",
    qubits: 2,
    summary: "把控制比特做成 |+⟩、目标比特做成 |−⟩。CNOT 把目标的本征相位回踢到控制比特，使其从 |+⟩ 变成 |−⟩。",
    detail:
      "线路为：q1 先 X 再 H 得到 |−⟩，q0 经 H 得到 |+⟩；CNOT 之后两端都是 |−⟩。再各加一个 H，测量应得到 |11⟩。这是 Deutsch–Jozsa 等算法里相位回踢的最小例子。",
    circuit: build(2, [
      { col: 0, gate: makeSingle("X", 1) },
      { col: 1, gate: makeSingle("H", 0) },
      { col: 1, gate: makeSingle("H", 1) },
      { col: 2, gate: makeMulti("CNOT", 0, 1) },
      { col: 3, gate: makeSingle("H", 0) },
      { col: 3, gate: makeSingle("H", 1) },
    ]),
  },
  {
    id: "teleport",
    name: "量子隐形传态",
    subtitle: "Teleportation",
    qubits: 3,
    summary:
      "用 Ry(π/3) 制备未知态，再与贝尔对纠缠。相干修正（CNOT + CZ）把状态转移到 q2，无需经典信道的教学近似。",
    detail:
      "标准协议在贝尔测量后根据经典比特对 q2 施加 X/Z。这里用延迟测量：CNOT(q1→q2) 与 CZ(q0→q2) 充当相干修正。完成后 q2 的布洛赫矢量应与最初制备的 |ψ⟩ 一致。",
    circuit: build(3, [
      { col: 0, gate: makeSingle("Ry", 0, Math.PI / 3) },
      { col: 0, gate: makeSingle("H", 1) },
      { col: 1, gate: makeMulti("CNOT", 1, 2) },
      { col: 2, gate: makeMulti("CNOT", 0, 1) },
      { col: 3, gate: makeSingle("H", 0) },
      { col: 4, gate: makeMulti("CNOT", 1, 2) },
      { col: 5, gate: makeMulti("CZ", 0, 2) },
    ]),
  },
];

export function getPreset(id) {
  return PRESETS.find((preset) => preset.id === id) ?? null;
}
