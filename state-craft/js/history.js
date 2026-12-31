export function createHistory(limit = 80) {
  return { past: [], future: [], limit };
}

export function pushHistory(history, snapshot) {
  history.past.push(snapshot);
  if (history.past.length > history.limit) history.past.shift();
  history.future = [];
}

export function undoHistory(history, current) {
  if (!history.past.length) return null;
  history.future.push(current);
  return history.past.pop();
}

export function redoHistory(history, current) {
  if (!history.future.length) return null;
  history.past.push(current);
  return history.future.pop();
}
