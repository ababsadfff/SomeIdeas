const QUERY_KEY = "tree-grep.saved-queries";
const STATE_KEY = "tree-grep.last-state";

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function loadSavedQueries() {
  const list = readJson(QUERY_KEY, []);
  return Array.isArray(list) ? list.filter((item) => item && typeof item.query === "string") : [];
}

export function saveQuery(query, title) {
  const trimmed = query.trim();
  if (!trimmed) return loadSavedQueries();
  const next = [
    { id: `q${Date.now()}`, title: title || trimmed, query: trimmed, savedAt: Date.now() },
    ...loadSavedQueries().filter((item) => item.query !== trimmed),
  ].slice(0, 24);
  localStorage.setItem(QUERY_KEY, JSON.stringify(next));
  return next;
}

export function removeSavedQuery(id) {
  const next = loadSavedQueries().filter((item) => item.id !== id);
  localStorage.setItem(QUERY_KEY, JSON.stringify(next));
  return next;
}

export function loadLastState() {
  return readJson(STATE_KEY, null);
}

export function saveLastState(state) {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
}
