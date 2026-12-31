import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MarbleEngine,
  parseDocument,
  replayOperations,
  serializeDocument,
} from "../js/engine.js";
import { EXAMPLES } from "../js/examples.js";

function sampleOps() {
  return [
    { type: "drop", x: 600, y: 600, r: 80, color: "#1b3a4b" },
    { type: "drop", x: 600, y: 600, r: 48, color: "#d9e6ef" },
    {
      type: "stylus",
      lambda: 16,
      points: [
        [600, 720],
        [600, 600],
        [600, 470],
      ],
    },
    { type: "comb", ox: 200, oy: 600, dx: 1, dy: 0, spacing: 36, alpha: 40, lambda: 14 },
    { type: "vortex", x: 600, y: 600, alpha: 70, lambda: 42 },
  ];
}

describe("deterministic replay", () => {
  it("replays the same operations to identical geometry", () => {
    const a = replayOperations(sampleOps(), "#f4efe4");
    const b = replayOperations(sampleOps(), "#f4efe4");
    assert.equal(a.blobs.length, 2);
    assert.equal(JSON.stringify(a), JSON.stringify(b));
  });

  it("replays built-in examples stably", () => {
    for (const ex of EXAMPLES) {
      const first = replayOperations(ex.operations, ex.bath);
      const second = replayOperations(ex.operations, ex.bath);
      assert.equal(first.blobs.length, ex.operations.filter((o) => o.type === "drop").length);
      assert.equal(JSON.stringify(first.blobs[0].points[0]), JSON.stringify(second.blobs[0].points[0]));
    }
  });
});

describe("undo / redo stack", () => {
  it("undoes and redoes committed operations", () => {
    const engine = new MarbleEngine();
    engine.commit({ type: "drop", x: 400, y: 400, r: 40, color: "#1b3a4b" });
    engine.commit({ type: "drop", x: 500, y: 420, r: 30, color: "#c45c78" });
    assert.equal(engine.operations.length, 2);
    assert.equal(engine.blobs.length, 2);
    assert.equal(engine.undo(), true);
    assert.equal(engine.operations.length, 1);
    assert.equal(engine.blobs.length, 1);
    assert.equal(engine.redo(), true);
    assert.equal(engine.operations.length, 2);
    assert.equal(engine.blobs.length, 2);
    engine.undo();
    engine.commit({ type: "vortex", x: 400, y: 400, alpha: 30, lambda: 24 });
    assert.equal(engine.canRedo(), false);
  });
});

describe("validated JSON serialization", () => {
  it("round-trips a document through serialize and parse", () => {
    const engine = new MarbleEngine();
    for (const op of sampleOps()) engine.commit(op);
    const json = JSON.stringify(engine.toJSON());
    const parsed = parseDocument(json);
    const again = serializeDocument({
      bath: parsed.bath,
      paletteId: parsed.paletteId,
      operations: parsed.operations,
    });
    assert.deepEqual(again.operations, engine.toJSON().operations);
    const replayA = replayOperations(engine.operations, engine.bath);
    const replayB = replayOperations(parsed.operations, parsed.bath);
    assert.equal(JSON.stringify(replayA), JSON.stringify(replayB));
  });

  it("rejects malformed or hostile documents", () => {
    assert.throws(() => parseDocument("{"), /JSON/);
    assert.throws(() => parseDocument({ app: "other", version: 1, operations: [] }), /浮墨画坊/);
    assert.throws(
      () =>
        parseDocument({
          app: "marble-ink",
          version: 1,
          operations: [{ type: "drop", x: 1, y: 1, r: 10, color: "red" }],
        }),
      /颜色/,
    );
    assert.throws(
      () =>
        parseDocument({
          app: "marble-ink",
          version: 1,
          operations: [{ type: "explode", x: 1 }],
        }),
      /类型/,
    );
  });
});
