import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { demoEnvelope, envelopeSeries } from "../js/envelope.js";

describe("静音演示包络", () => {
  it("同一时刻与 BPM 得到完全相同的结果", () => {
    const a = demoEnvelope(1.2345, 112);
    const b = demoEnvelope(1.2345, 112);
    assert.deepEqual(a, b);
  });

  it("输出频段落在 0–1，且不依赖随机数", () => {
    for (const t of [0, 0.25, 0.5, 1, 2.75, 8]) {
      const env = demoEnvelope(t, 128);
      for (const key of ["bass", "mid", "high", "peak", "energy"]) {
        assert.ok(env[key] >= 0 && env[key] <= 1, `${key} @ ${t}`);
      }
    }
  });

  it("序列可复现，且不同 BPM 会改变相位推进", () => {
    const a = envelopeSeries(32, 120, 1 / 60);
    const b = envelopeSeries(32, 120, 1 / 60);
    const c = envelopeSeries(32, 90, 1 / 60);
    assert.deepEqual(a, b);
    assert.notDeepEqual(
      a.map((f) => f.bass),
      c.map((f) => f.bass)
    );
  });

  it("鼓点相位会周期性抬高低音", () => {
    const bpm = 120;
    const onBeat = demoEnvelope(0, bpm);
    const offBeat = demoEnvelope(0.25, bpm);
    assert.ok(onBeat.bass > offBeat.bass);
    assert.equal(onBeat.beat, true);
  });
});
