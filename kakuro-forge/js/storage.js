/** 浏览器本地存档、最佳成绩与每日连胜。 */

const KEY = "kakuro-forge:v1";

function emptyStore() {
  return {
    current: null,
    bestTimes: { beginner: null, standard: null, challenge: null, daily: null },
    daily: { lastWin: null, streak: 0, bestStreak: 0 },
    stats: { solved: 0, started: 0 },
  };
}

export function loadStore() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyStore();
    const data = JSON.parse(raw);
    return { ...emptyStore(), ...data, bestTimes: { ...emptyStore().bestTimes, ...(data.bestTimes || {}) }, daily: { ...emptyStore().daily, ...(data.daily || {}) } };
  } catch {
    return emptyStore();
  }
}

export function saveStore(store) {
  localStorage.setItem(KEY, JSON.stringify(store));
}

export function recordWin(store, { difficulty, dateKey, elapsedMs }) {
  store.stats.solved += 1;
  const bucket = dateKey ? "daily" : difficulty;
  const prev = store.bestTimes[bucket];
  if (prev == null || elapsedMs < prev) store.bestTimes[bucket] = elapsedMs;
  if (dateKey) {
    if (store.daily.lastWin === dateKey) {
      // 同一天重复完成不叠加连胜
    } else {
      const yesterday = shiftDate(dateKey, -1);
      store.daily.streak = store.daily.lastWin === yesterday ? store.daily.streak + 1 : 1;
      store.daily.lastWin = dateKey;
      store.daily.bestStreak = Math.max(store.daily.bestStreak, store.daily.streak);
    }
  }
  saveStore(store);
  return store;
}

export function shiftDate(dateKey, delta) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function formatDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
