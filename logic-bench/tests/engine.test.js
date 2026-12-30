import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addComponent,
  addWire,
  createCircuit,
  deserializeCircuit,
  evaluateGate,
  generateTruthTable,
  readOutputValue,
  resetSimulation,
  serializeCircuit,
  setInputState,
  settleWithPowerOn,
  stepTick,
  toggleInput,
} from "../js/engine.js";
import {
  loadPreset,
  presetFullAdder,
  presetHalfAdder,
  presetSrLatch,
} from "../js/presets.js";

function outputByLabel(circuit, label) {
  const found = circuit.components.find(
    (c) => (c.type === "OUTPUT" || c.type === "SEG7") && c.label === label
  );
  assert.ok(found, `missing output ${label}`);
  return readOutputValue(found);
}

function inputByLabel(circuit, label) {
  const found = circuit.components.find((c) => c.type === "INPUT" && c.label === label);
  assert.ok(found, `missing input ${label}`);
  return found;
}

describe("gate evaluation", () => {
  const cases = [
    ["AND", [0, 0], 0],
    ["AND", [0, 1], 0],
    ["AND", [1, 0], 0],
    ["AND", [1, 1], 1],
    ["OR", [0, 0], 0],
    ["OR", [0, 1], 1],
    ["OR", [1, 0], 1],
    ["OR", [1, 1], 1],
    ["NOT", [0], 1],
    ["NOT", [1], 0],
    ["NAND", [0, 0], 1],
    ["NAND", [0, 1], 1],
    ["NAND", [1, 0], 1],
    ["NAND", [1, 1], 0],
    ["NOR", [0, 0], 1],
    ["NOR", [0, 1], 0],
    ["NOR", [1, 0], 0],
    ["NOR", [1, 1], 0],
    ["XOR", [0, 0], 0],
    ["XOR", [0, 1], 1],
    ["XOR", [1, 0], 1],
    ["XOR", [1, 1], 0],
    ["XNOR", [0, 0], 1],
    ["XNOR", [0, 1], 0],
    ["XNOR", [1, 0], 0],
    ["XNOR", [1, 1], 1],
  ];

  for (const [type, inputs, expected] of cases) {
    it(`${type}(${inputs.join(",")}) = ${expected}`, () => {
      assert.equal(evaluateGate(type, inputs), expected);
    });
  }
});

describe("multi-gate propagation", () => {
  it("propagates AND then NOT as a NAND equivalent", () => {
    const circuit = createCircuit("nand-eq");
    const a = addComponent(circuit, "INPUT", 0, 0, { label: "A", state: 1 });
    const b = addComponent(circuit, "INPUT", 0, 40, { label: "B", state: 1 });
    const and = addComponent(circuit, "AND", 80, 20);
    const not = addComponent(circuit, "NOT", 160, 20);
    const out = addComponent(circuit, "OUTPUT", 240, 20, { label: "Y" });
    addWire(circuit, a.id, 0, and.id, 0);
    addWire(circuit, b.id, 0, and.id, 1);
    addWire(circuit, and.id, 0, not.id, 0);
    addWire(circuit, not.id, 0, out.id, 0);

    settleWithPowerOn(circuit);
    assert.equal(readOutputValue(out), 0);

    setInputState(circuit, a.id, 1);
    setInputState(circuit, b.id, 0);
    assert.equal(readOutputValue(out), 1);
  });

  it("drives a 7-seg display from four input bits", () => {
    const circuit = createCircuit("seg");
    const bits = [0, 1, 2, 3].map((i) =>
      addComponent(circuit, "INPUT", 0, i * 40, { label: `D${i}`, state: i === 0 || i === 2 ? 1 : 0 })
    );
    const seg = addComponent(circuit, "SEG7", 120, 40, { label: "HEX" });
    bits.forEach((bit, i) => addWire(circuit, bit.id, 0, seg.id, i));
    settleWithPowerOn(circuit);
    assert.equal(readOutputValue(seg), 0b0101);
  });
});

describe("half adder truth table", () => {
  it("matches SUM = A XOR B and CARRY = A AND B", () => {
    const circuit = presetHalfAdder();
    const table = generateTruthTable(circuit);
    assert.equal(table.ok, true);
    assert.equal(table.rows.length, 4);

    const expected = [
      { A: 0, B: 0, S: 0, C: 0 },
      { A: 0, B: 1, S: 1, C: 0 },
      { A: 1, B: 0, S: 1, C: 0 },
      { A: 1, B: 1, S: 0, C: 1 },
    ];

    for (const row of expected) {
      setInputState(circuit, inputByLabel(circuit, "A").id, row.A);
      setInputState(circuit, inputByLabel(circuit, "B").id, row.B);
      assert.equal(outputByLabel(circuit, "S"), row.S, `S for ${row.A}${row.B}`);
      assert.equal(outputByLabel(circuit, "C"), row.C, `C for ${row.A}${row.B}`);
    }

    const labels = table.inputs.map((c) => c.label);
    assert.deepEqual(labels, ["A", "B"]);
    for (const row of table.rows) {
      const a = row.bits[0];
      const b = row.bits[1];
      const sumId = table.outputs.find((o) => o.label === "S").id;
      const carryId = table.outputs.find((o) => o.label === "C").id;
      assert.equal(row.values[sumId], a ^ b);
      assert.equal(row.values[carryId], a & b);
    }
  });
});

describe("full adder truth table", () => {
  it("matches the 8-row full adder table", () => {
    const circuit = presetFullAdder();
    const table = generateTruthTable(circuit);
    assert.equal(table.ok, true);
    assert.equal(table.rows.length, 8);

    for (let a = 0; a <= 1; a += 1) {
      for (let b = 0; b <= 1; b += 1) {
        for (let cin = 0; cin <= 1; cin += 1) {
          setInputState(circuit, inputByLabel(circuit, "A").id, a);
          setInputState(circuit, inputByLabel(circuit, "B").id, b);
          setInputState(circuit, inputByLabel(circuit, "Cin").id, cin);
          const total = a + b + cin;
          assert.equal(outputByLabel(circuit, "S"), total & 1, `S ${a}${b}${cin}`);
          assert.equal(outputByLabel(circuit, "Cout"), total >> 1, `Cout ${a}${b}${cin}`);
        }
      }
    }
  });
});

describe("SR latch feedback", () => {
  it("sets, holds, and resets without hanging", () => {
    const circuit = presetSrLatch();
    const s = inputByLabel(circuit, "S");
    const r = inputByLabel(circuit, "R");

    setInputState(circuit, s.id, 0);
    setInputState(circuit, r.id, 1);
    assert.equal(outputByLabel(circuit, "Q"), 0);
    assert.equal(outputByLabel(circuit, "Qn"), 1);

    setInputState(circuit, r.id, 0);
    assert.equal(outputByLabel(circuit, "Q"), 0);
    assert.equal(outputByLabel(circuit, "Qn"), 1);

    setInputState(circuit, s.id, 1);
    assert.equal(outputByLabel(circuit, "Q"), 1);
    assert.equal(outputByLabel(circuit, "Qn"), 0);

    setInputState(circuit, s.id, 0);
    assert.equal(outputByLabel(circuit, "Q"), 1);
    assert.equal(outputByLabel(circuit, "Qn"), 0);

    const started = Date.now();
    for (let i = 0; i < 20; i += 1) stepTick(circuit, 10);
    assert.ok(Date.now() - started < 1000);
    assert.equal(outputByLabel(circuit, "Q"), 1);
  });
});

describe("serialization", () => {
  it("round-trips JSON without losing topology or values", () => {
    const circuit = presetHalfAdder();
    toggleInput(circuit, inputByLabel(circuit, "A").id);
    const json = serializeCircuit(circuit);
    const restored = deserializeCircuit(JSON.stringify(json));

    assert.equal(restored.components.length, circuit.components.length);
    assert.equal(restored.wires.length, circuit.wires.length);
    assert.equal(inputByLabel(restored, "A").state, 1);
    assert.equal(outputByLabel(restored, "S"), 1);
    assert.equal(outputByLabel(restored, "C"), 0);

    const again = deserializeCircuit(serializeCircuit(restored));
    assert.deepEqual(
      serializeCircuit(again).wires.map((w) => [w.from, w.to, w.fromPin, w.toPin]),
      serializeCircuit(restored).wires.map((w) => [w.from, w.to, w.fromPin, w.toPin])
    );
  });

  it("rejects malformed payloads", () => {
    assert.throws(() => deserializeCircuit({}), /缺少/);
    assert.throws(() => deserializeCircuit({ components: [{ type: "FOO" }], wires: [] }), /未知/);
  });
});

describe("clock and presets", () => {
  it("toggles a 1 Hz clock across ticks", () => {
    const circuit = createCircuit("clk");
    const clk = addComponent(circuit, "CLOCK", 0, 0, { label: "CLK", hz: 1 });
    const out = addComponent(circuit, "OUTPUT", 80, 0, { label: "Q" });
    addWire(circuit, clk.id, 0, out.id, 0);
    resetSimulation(circuit, 10);
    const values = [];
    for (let i = 0; i < 20; i += 1) {
      stepTick(circuit, 10);
      values.push(readOutputValue(out));
    }
    assert.ok(values.includes(0));
    assert.ok(values.includes(1));
  });

  it("loads every built-in preset", () => {
    for (const id of ["half-adder", "full-adder", "mux21", "sr-latch", "adder2"]) {
      const circuit = loadPreset(id);
      assert.ok(circuit.components.length > 0);
      const result = settleWithPowerOn(circuit);
      assert.equal(result.stable, true, `${id} should settle`);
    }
  });
});
