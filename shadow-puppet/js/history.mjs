export function createHistory(limit = 80) {
  return { past: [], future: [], limit };
}

export function cloneValue(value) {
  return JSON.parse(JSON.stringify(value));
}

export function pushHistory(history, snapshot) {
  history.past.push(cloneValue(snapshot));
  if (history.past.length > history.limit) history.past.shift();
  history.future.length = 0;
  return history;
}

export function canUndo(history) {
  return history.past.length > 0;
}

export function canRedo(history) {
  return history.future.length > 0;
}

export function undo(history, current) {
  if (!canUndo(history)) return cloneValue(current);
  history.future.push(cloneValue(current));
  return history.past.pop();
}

export function redo(history, current) {
  if (!canRedo(history)) return cloneValue(current);
  history.past.push(cloneValue(current));
  return history.future.pop();
}

export function clearHistory(history) {
  history.past.length = 0;
  history.future.length = 0;
  return history;
}
