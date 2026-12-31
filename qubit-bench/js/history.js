export function createHistory(limit = 80) {
  return { past: [], future: [], limit };
}

export function pushHistory(history, snapshot) {
  const past = [...history.past, snapshot];
  if (past.length > history.limit) past.shift();
  return { ...history, past, future: [] };
}

export function undoHistory(history, current) {
  if (!history.past.length) return { history, current, changed: false };
  const past = history.past.slice(0, -1);
  const previous = history.past.at(-1);
  return {
    history: { ...history, past, future: [current, ...history.future] },
    current: previous,
    changed: true,
  };
}

export function redoHistory(history, current) {
  if (!history.future.length) return { history, current, changed: false };
  const [next, ...future] = history.future;
  return {
    history: { ...history, past: [...history.past, current], future },
    current: next,
    changed: true,
  };
}
