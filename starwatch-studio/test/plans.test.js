import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createEmptyPlan,
  serializePlan,
  parsePlan,
  serializePlanBundle,
  parsePlanBundle,
  createMemoryStorage,
  savePlans,
  loadPlans,
  upsertPlan,
  deletePlan,
} from "../js/plans.mjs";

describe("观测计划 JSON 往返", () => {
  it("单条计划序列化后可完整还原关键字段", () => {
    const plan = createEmptyPlan({
      id: "plan-test-1",
      name: "丽江银河",
      location: { name: "丽江", lat: 26.8721, lon: 100.2299, utcOffset: 8 },
      datetime: { date: "2026-07-15", time: "23:10" },
      photo: { focalMm: 14, sensor: "ff", crop: 1, aperture: 2.8, iso: 3200 },
      notes: "银心窗口",
    });
    const json = serializePlan(plan);
    const restored = parsePlan(json);
    assert.equal(restored.id, "plan-test-1");
    assert.equal(restored.name, "丽江银河");
    assert.equal(restored.location.name, "丽江");
    assert.equal(restored.location.lat, 26.8721);
    assert.equal(restored.datetime.time, "23:10");
    assert.equal(restored.photo.focalMm, 14);
    assert.equal(restored.notes, "银心窗口");
  });

  it("内存存储中的保存与读取保持往返一致", () => {
    const storage = createMemoryStorage();
    const a = createEmptyPlan({ id: "a", name: "北京冬夜" });
    const b = createEmptyPlan({
      id: "b",
      name: "漠河极夜边缘",
      location: { name: "漠河", lat: 52.9721, lon: 122.5386, utcOffset: 8 },
    });
    savePlans(storage, [a, b]);
    const loaded = loadPlans(storage);
    assert.equal(loaded.length, 2);
    assert.equal(loaded[0].name, "北京冬夜");
    assert.equal(loaded[1].location.name, "漠河");

    const bundle = serializePlanBundle(loaded);
    const roundTrip = parsePlanBundle(bundle);
    assert.equal(roundTrip.length, 2);
    assert.equal(roundTrip[1].location.lat, 52.9721);

    upsertPlan(storage, createEmptyPlan({ id: "a", name: "北京冬夜修订" }));
    assert.equal(loadPlans(storage).find((p) => p.id === "a").name, "北京冬夜修订");
    deletePlan(storage, "b");
    assert.equal(loadPlans(storage).length, 1);
  });

  it("拒绝缺少坐标的无效计划", () => {
    assert.throws(() => parsePlan({ name: "坏计划" }), /地点|日期/);
  });
});
