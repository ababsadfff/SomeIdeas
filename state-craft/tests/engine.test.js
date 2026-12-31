import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  analyzeMachine,
  applyActions,
  createRuntime,
  evaluateGuard,
  parseEventScript,
  parseGuard,
  parseMachineJson,
  runEventScript,
  serializeMachine,
  stepEvent,
  validateMachine,
} from "../js/engine.js";
import { exportJavaScript, exportMermaid } from "../js/export.js";
import { PRESETS } from "../js/presets.js";

function traffic() {
  return structuredClone(PRESETS[0].machine);
}

function vending() {
  return structuredClone(PRESETS[1].machine);
}

describe("transition execution", () => {
  it("advances the traffic light on TIMER", () => {
    const machine = traffic();
    const runtime = createRuntime(machine);
    assert.equal(runtime.currentId, "red");
    const first = stepEvent(machine, runtime, "TIMER");
    assert.equal(first.ok, true);
    assert.equal(runtime.currentId, "green");
    stepEvent(machine, runtime, "TIMER");
    assert.equal(runtime.currentId, "yellow");
    stepEvent(machine, runtime, "TIMER");
    assert.equal(runtime.currentId, "red");
    assert.equal(runtime.trace.length, 3);
    assert.equal(runtime.trace[0].ok, true);
  });

  it("rejects an event that the current state cannot take", () => {
    const machine = traffic();
    const runtime = createRuntime(machine);
    const result = stepEvent(machine, runtime, "WALK");
    assert.equal(result.ok, false);
    assert.equal(runtime.currentId, "red");
  });

  it("runs an event sequence script until completion", () => {
    const machine = vending();
    const events = parseEventScript("投币\n投币\n选择商品\n取货");
    const { runtime, results } = runEventScript(machine, events);
    assert.equal(results.every((item) => item.ok), true);
    assert.equal(runtime.currentId, "done");
    assert.equal(runtime.context.coins, 0);
  });
});

describe("guard evaluation", () => {
  it("parses and evaluates comparison guards without eval", () => {
    assert.equal(evaluateGuard("coins >= 2", { coins: 2 }), true);
    assert.equal(evaluateGuard("coins >= 2", { coins: 1 }), false);
    assert.equal(evaluateGuard("paid && coins > 0", { paid: true, coins: 1 }), true);
    assert.equal(evaluateGuard("!paid", { paid: false }), true);
    assert.equal(evaluateGuard("", {}), true);
  });

  it("blocks a vending purchase until enough coins are inserted", () => {
    const machine = vending();
    const runtime = createRuntime(machine);
    stepEvent(machine, runtime, "投币");
    const blocked = stepEvent(machine, runtime, "选择商品");
    assert.equal(blocked.ok, false);
    assert.match(blocked.error, /守卫/);
    stepEvent(machine, runtime, "投币");
    const allowed = stepEvent(machine, runtime, "选择商品");
    assert.equal(allowed.ok, true);
    assert.equal(runtime.currentId, "vend");
  });

  it("applies counter actions", () => {
    const next = applyActions("coins += 1; paid = true", { coins: 1, paid: false });
    assert.equal(next.coins, 2);
    assert.equal(next.paid, true);
  });

  it("rejects unsafe guard text", () => {
    assert.throws(() => parseGuard("coins >= 2; alert(1)"));
    assert.throws(() => parseGuard("eval(1)"));
  });
});

describe("static analysis", () => {
  it("detects unreachable states", () => {
    const machine = traffic();
    machine.states.push({ id: "ghost", name: "幽灵", kind: "normal", x: 10, y: 10 });
    const analysis = analyzeMachine(machine);
    assert.equal(analysis.unreachable.some((state) => state.id === "ghost"), true);
  });

  it("detects deadlocks on non-final states without outgoing edges", () => {
    const machine = traffic();
    machine.states.push({ id: "stuck", name: "卡住", kind: "normal", x: 20, y: 20 });
    machine.transitions.push({
      id: "to-stuck",
      from: "red",
      to: "stuck",
      event: "故障",
      guard: "",
      action: "",
    });
    const analysis = analyzeMachine(machine);
    assert.equal(analysis.deadlocks.some((state) => state.id === "stuck"), true);
  });

  it("does not treat a final sink as a deadlock", () => {
    const analysis = analyzeMachine(vending());
    assert.equal(analysis.deadlocks.some((state) => state.id === "done"), false);
  });

  it("detects nondeterministic same-event conflicts", () => {
    const machine = traffic();
    machine.transitions.push({
      id: "dup",
      from: "red",
      to: "yellow",
      event: "TIMER",
      guard: "",
      action: "",
    });
    const analysis = analyzeMachine(machine);
    assert.equal(analysis.nondeterminism.length > 0, true);
  });

  it("allows complementary guards on the same event", () => {
    const machine = {
      version: 1,
      name: "守卫分流",
      context: { n: 0 },
      states: [
        { id: "a", name: "A", kind: "initial", x: 0, y: 0 },
        { id: "b", name: "B", kind: "final", x: 10, y: 0 },
        { id: "c", name: "C", kind: "final", x: 20, y: 0 },
      ],
      transitions: [
        { id: "t1", from: "a", to: "b", event: "GO", guard: "n >= 2", action: "" },
        { id: "t2", from: "a", to: "c", event: "GO", guard: "n < 2", action: "" },
      ],
    };
    const analysis = analyzeMachine(machine);
    assert.equal(analysis.nondeterminism.length, 0);
  });
});

describe("export formatting", () => {
  it("emits Mermaid stateDiagram-v2 with initial and final markers", () => {
    const text = exportMermaid(traffic());
    assert.match(text, /^stateDiagram-v2/m);
    assert.match(text, /\[\*\] --> S_red/);
    assert.match(text, /S_red --> S_green: TIMER/);
    assert.match(text, /S_red: 红灯/);
  });

  it("emits standalone JavaScript without eval", () => {
    const text = exportJavaScript(vending());
    assert.match(text, /export const machine/);
    assert.match(text, /export function step/);
    assert.match(text, /选择商品/);
    assert.equal(text.includes("eval("), false);
    assert.equal(text.includes("new Function"), false);
  });

  it("runs the exported vending-machine module", async () => {
    const dir = mkdtempSync(join(tmpdir(), "state-craft-"));
    const file = join(dir, "vending.mjs");
    writeFileSync(file, exportJavaScript(vending()));
    const mod = await import(pathToFileURL(file).href);
    const runtime = mod.createRuntime();
    for (const event of ["投币", "投币", "选择商品", "取货"]) {
      const result = mod.step(runtime, event);
      assert.equal(result.ok, true);
    }
    assert.equal(runtime.currentId, "done");
  });
});

describe("JSON round-trip", () => {
  it("serializes and restores a preset machine", () => {
    const original = vending();
    const text = serializeMachine(original);
    const parsed = parseMachineJson(text);
    assert.equal(parsed.ok, true);
    assert.deepEqual(parsed.machine.states, original.states);
    assert.deepEqual(parsed.machine.transitions, original.transitions);
    assert.deepEqual(parsed.machine.context, original.context);
  });

  it("rejects invalid JSON machines", () => {
    const bad = validateMachine({
      name: "坏图",
      states: [{ id: "a", name: "A", kind: "normal", x: 0, y: 0 }],
      transitions: [],
    });
    assert.equal(bad.ok, false);
    assert.equal(parseMachineJson("{").ok, false);
  });
});
