import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyGate,
  applySequence,
  blochCoordinates,
  createState,
  entanglementInfo,
  isNormalized,
  normSquared,
  sampleShots,
  simulateCircuit,
  statesEqual,
  xraySlices,
} from "../js/simulator.js";
import { createCircuit, parseCircuit, placeGate, serializeCircuit, makeSingle, makeMulti } from "../js/circuit.js";
import { PRESETS } from "../js/presets.js";

function almost(a, b, eps = 1e-9) {
  assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
}

describe("unitary norm preservation", () => {
  it("keeps sum |a|^2 === 1 after mixed gates", () => {
    let state = createState(3, "010");
    const gates = [
      { type: "H", qubit: 0 },
      { type: "Rx", qubit: 1, theta: 0.7 },
      { type: "CNOT", control: 0, target: 2 },
      { type: "T", qubit: 2 },
      { type: "SWAP", a: 1, b: 2 },
      { type: "CZ", control: 0, target: 1 },
      { type: "Ry", qubit: 2, theta: -1.1 },
      { type: "Rz", qubit: 0, theta: 2.2 },
      { type: "Y", qubit: 1 },
      { type: "S", qubit: 0 },
    ];
    for (const gate of gates) {
      state = applyGate(state, gate);
      assert.equal(isNormalized(state), true);
      almost(normSquared(state), 1, 1e-12);
    }
  });
});

describe("involutions", () => {
  it("H*H = I", () => {
    const start = createState(2, "10");
    let state = applyGate(start, { type: "H", qubit: 0 });
    state = applyGate(state, { type: "H", qubit: 1 });
    state = applyGate(state, { type: "H", qubit: 0 });
    state = applyGate(state, { type: "H", qubit: 1 });
    assert.equal(statesEqual(start, state), true);
  });

  it("X*X = I", () => {
    const start = createState(1, "0");
    let state = applyGate(start, { type: "X", qubit: 0 });
    almost(state.amplitudes[1].re, 1);
    state = applyGate(state, { type: "X", qubit: 0 });
    assert.equal(statesEqual(start, state), true);
  });
});

describe("entangling presets", () => {
  it("Bell state has 50% |00> and 50% |11>", () => {
    const bell = PRESETS.find((p) => p.id === "bell").circuit;
    const { state } = simulateCircuit(bell);
    almost(state.amplitudes[0].re, Math.SQRT1_2);
    almost(state.amplitudes[3].re, Math.SQRT1_2);
    almost(state.amplitudes[1].re, 0);
    almost(state.amplitudes[2].re, 0);
    const info = entanglementInfo(state);
    assert.equal(info.entangled, true);
    almost(info.minPurity, 0.5, 1e-9);
  });

  it("GHZ state is (|000> + |111>)/sqrt(2)", () => {
    const ghz = PRESETS.find((p) => p.id === "ghz").circuit;
    const { state } = simulateCircuit(ghz);
    almost(state.amplitudes[0].re, Math.SQRT1_2);
    almost(state.amplitudes[7].re, Math.SQRT1_2);
    for (let i = 1; i < 7; i += 1) almost(state.amplitudes[i].re, 0);
    assert.equal(entanglementInfo(state).entangled, true);
  });
});

describe("Bloch sphere coordinates", () => {
  it("maps |0>, |1>, |+> and |+i>", () => {
    const zero = blochCoordinates(createState(1, "0"), 0);
    almost(zero.x, 0);
    almost(zero.y, 0);
    almost(zero.z, 1);

    const one = blochCoordinates(applySequence(1, [{ type: "X", qubit: 0 }]), 0);
    almost(one.x, 0);
    almost(one.y, 0);
    almost(one.z, -1);

    const plus = blochCoordinates(applySequence(1, [{ type: "H", qubit: 0 }]), 0);
    almost(plus.x, 1);
    almost(plus.y, 0);
    almost(plus.z, 0);

    const plusI = blochCoordinates(
      applySequence(1, [
        { type: "H", qubit: 0 },
        { type: "S", qubit: 0 },
      ]),
      0,
    );
    almost(plusI.x, 0);
    almost(plusI.y, 1);
    almost(plusI.z, 0);
  });
});

describe("X-Ray intermediate slices", () => {
  it("records the state after each Bell column", () => {
    const bell = PRESETS.find((p) => p.id === "bell").circuit;
    const slices = xraySlices(bell);
    assert.ok(slices.length >= 3);
    almost(slices[0].amplitudes[0].probability, 1);
    almost(slices[1].amplitudes[0].probability, 0.5);
    almost(slices[1].amplitudes[2].probability, 0.5);
    almost(slices[2].amplitudes[0].probability, 0.5);
    almost(slices[2].amplitudes[3].probability, 0.5);
    almost(slices[2].bloch[0].r, 0, 1e-9);
  });
});

describe("JSON round-trip", () => {
  it("serializes and parses a validated circuit", () => {
    let circuit = createCircuit(2, "01");
    circuit = placeGate(circuit, 0, makeSingle("Ry", 0, Math.PI / 3));
    circuit = placeGate(circuit, 1, makeMulti("CNOT", 0, 1));
    const text = serializeCircuit(circuit);
    const restored = parseCircuit(text);
    assert.equal(restored.nQubits, 2);
    assert.equal(restored.initial, "01");
    assert.equal(restored.columns[0][0].type, "Ry");
    almost(restored.columns[0][0].theta, Math.PI / 3);
    assert.deepEqual(restored.columns[1][0], { type: "CNOT", control: 0, target: 1 });
  });

  it("rejects invalid JSON payloads", () => {
    assert.throws(() => parseCircuit("{"), /JSON/);
    assert.throws(() => parseCircuit(JSON.stringify({ nQubits: 9, columns: [] })), /量子比特/);
    assert.throws(
      () =>
        parseCircuit(
          JSON.stringify({
            nQubits: 2,
            initial: "00",
            columns: [[{ type: "H", qubit: 0 }, { type: "X", qubit: 0 }]],
          }),
        ),
      /冲突/,
    );
  });
});

describe("seeded Monte Carlo", () => {
  it("is deterministic for the same seed", () => {
    const state = applySequence(1, [{ type: "H", qubit: 0 }]);
    const a = sampleShots(state, 1024, 7);
    const b = sampleShots(state, 1024, 7);
    assert.deepEqual(a.counts.map((c) => c.count), b.counts.map((c) => c.count));
    const zeros = a.counts[0].count;
    assert.ok(zeros > 400 && zeros < 624);
  });
});

describe("phase kickback and teleportation presets", () => {
  it("phase kickback ends in |11>", () => {
    const circuit = PRESETS.find((p) => p.id === "kickback").circuit;
    const { state } = simulateCircuit(circuit);
    almost(state.amplitudes[3].re, 1, 1e-9);
  });

  it("teleportation transfers Ry(pi/3) onto q2", () => {
    const prepared = applySequence(1, [{ type: "Ry", qubit: 0, theta: Math.PI / 3 }]);
    const expected = blochCoordinates(prepared, 0);
    const circuit = PRESETS.find((p) => p.id === "teleport").circuit;
    const { state } = simulateCircuit(circuit);
    const got = blochCoordinates(state, 2);
    almost(got.x, expected.x, 1e-8);
    almost(got.y, expected.y, 1e-8);
    almost(got.z, expected.z, 1e-8);
  });
});
