const STORAGE_KEY = "ricochet-grid-progress-v1";

function emptyState() {
  return {
    best: {},
    lastSeed: "ricochet",
    lastPuzzleId: 1,
    customDraft: null,
  };
}

export function loadProgress() {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw);
    return {
      ...emptyState(),
      ...parsed,
      best: parsed.best && typeof parsed.best === "object" ? parsed.best : {},
    };
  } catch {
    return emptyState();
  }
}

export function saveProgress(progress) {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

export function recordBest(progress, puzzleKey, moves) {
  const prev = progress.best[puzzleKey];
  if (!Number.isInteger(prev) || moves < prev) {
    progress.best[puzzleKey] = moves;
    saveProgress(progress);
    return true;
  }
  return false;
}

export function getBest(progress, puzzleKey) {
  const value = progress.best[puzzleKey];
  return Number.isInteger(value) ? value : null;
}

export function puzzleKey(puzzle) {
  if (puzzle.seed) return `seed:${puzzle.seed}`;
  if (puzzle.id != null) return `level:${puzzle.id}`;
  return `custom:${puzzle.name || "board"}`;
}
