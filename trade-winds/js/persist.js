export const STORAGE_KEY = "trade-winds-progress-v1";

export function emptyProgress() {
  return {
    lessonsCompleted: {},
    bestTimes: {},
  };
}

export function createMemoryStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

export function resolveStorage(storage) {
  if (storage) return storage;
  if (typeof globalThis !== "undefined" && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return createMemoryStorage();
}

export function loadProgress(storage) {
  const store = resolveStorage(storage);
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return emptyProgress();
    const parsed = JSON.parse(raw);
    return {
      lessonsCompleted: parsed.lessonsCompleted && typeof parsed.lessonsCompleted === "object"
        ? parsed.lessonsCompleted
        : {},
      bestTimes: parsed.bestTimes && typeof parsed.bestTimes === "object" ? parsed.bestTimes : {},
    };
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(progress, storage) {
  const store = resolveStorage(storage);
  store.setItem(STORAGE_KEY, JSON.stringify(progress));
  return progress;
}

export function markLessonComplete(lessonId, storage) {
  const progress = loadProgress(storage);
  progress.lessonsCompleted[lessonId] = true;
  saveProgress(progress, storage);
  return progress;
}

export function recordBestTime(raceId, seconds, storage) {
  const progress = loadProgress(storage);
  const prev = progress.bestTimes[raceId];
  const improved = !(typeof prev === "number") || seconds < prev;
  if (improved) {
    progress.bestTimes[raceId] = seconds;
    saveProgress(progress, storage);
  }
  return { progress, improved, best: improved ? seconds : prev };
}

export function resetProgress(storage) {
  const store = resolveStorage(storage);
  store.removeItem(STORAGE_KEY);
  return emptyProgress();
}

export function isLessonComplete(lessonId, storage) {
  return Boolean(loadProgress(storage).lessonsCompleted[lessonId]);
}

export function getBestTime(raceId, storage) {
  const t = loadProgress(storage).bestTimes[raceId];
  return typeof t === "number" ? t : null;
}
