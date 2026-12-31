import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  collatzNext,
  constructByStoppingTime,
  inversePredecessors,
  trajectory,
  verifyConstructed,
  verifyStoppingTime,
} from "../js/collatz.js";

describe("collatz forward", () => {
  it("matches the classic 27 trajectory", () => {
    const result = trajectory(27);
    assert.equal(result.reachedOne, true);
    assert.equal(result.stoppingTime, 111);
    assert.equal(result.peak, 9232n);
    assert.equal(result.sequence[0], 27n);
    assert.equal(result.sequence.at(-1), 1n);
  });

  it("uses BigInt for large starting integers", () => {
    const start = 2n ** 60n + 27n;
    const result = trajectory(start);
    assert.equal(result.reachedOne, true);
    assert.ok(result.peak >= start);
    assert.equal(typeof result.sequence[1], "bigint");
  });

  it("applies the 3n+1 rule", () => {
    assert.equal(collatzNext(7), 22n);
    assert.equal(collatzNext(22), 11n);
  });
});

describe("collatz inverse constructor", () => {
  it("lists valid predecessors", () => {
    const from16 = inversePredecessors(16).map((item) => item.value);
    assert.deepEqual(from16, [32n, 5n]);
    const from4 = inversePredecessors(4).map((item) => item.value);
    assert.deepEqual(from4, [8n]);
  });

  it("constructs integers whose forward stopping time equals T", () => {
    for (const T of [1, 5, 8, 12, 16]) {
      const built = constructByStoppingTime(T, { maxNodes: 20_000 });
      assert.equal(built.truncated, false);
      assert.ok(built.numbers.length > 0, `T=${T} should produce numbers`);
      const checked = verifyConstructed(built);
      assert.equal(checked.ok, true, `T=${T} failures: ${JSON.stringify(checked.failures)}`);
      for (const n of built.numbers) {
        const forward = verifyStoppingTime(n, T);
        assert.equal(forward.matches, true);
        assert.equal(forward.stoppingTime, T);
      }
    }
  });

  it("places 6 on the inverse tree at total stopping time 8", () => {
    const built = constructByStoppingTime(8, { maxNodes: 20_000 });
    assert.ok(built.numbers.includes(6n));
    assert.equal(trajectory(6).stoppingTime, 8);
  });
});
