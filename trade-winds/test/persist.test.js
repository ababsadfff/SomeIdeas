import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createMemoryStorage,
  loadProgress,
  markLessonComplete,
  recordBestTime,
  resetProgress,
  getBestTime,
  isLessonComplete,
} from "../js/persist.js";

describe("progress persistence", () => {
  it("saves completed lessons and best race times", () => {
    const storage = createMemoryStorage();
    markLessonComplete("lesson-1", storage);
    assert.equal(isLessonComplete("lesson-1", storage), true);
    assert.equal(isLessonComplete("lesson-2", storage), false);

    const first = recordBestTime("harbor", 88.2, storage);
    assert.equal(first.improved, true);
    assert.equal(getBestTime("harbor", storage), 88.2);

    const slower = recordBestTime("harbor", 91.0, storage);
    assert.equal(slower.improved, false);
    assert.equal(getBestTime("harbor", storage), 88.2);

    const faster = recordBestTime("harbor", 80.5, storage);
    assert.equal(faster.improved, true);
    assert.equal(getBestTime("harbor", storage), 80.5);

    const loaded = loadProgress(storage);
    assert.equal(loaded.lessonsCompleted["lesson-1"], true);
    assert.equal(loaded.bestTimes.harbor, 80.5);
  });

  it("resets stored progress", () => {
    const storage = createMemoryStorage();
    markLessonComplete("lesson-4", storage);
    recordBestTime("triangle", 120, storage);
    resetProgress(storage);
    const loaded = loadProgress(storage);
    assert.deepEqual(loaded.lessonsCompleted, {});
    assert.deepEqual(loaded.bestTimes, {});
  });
});
