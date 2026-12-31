import { cloneVolume } from "./volume.js";

export function createHistory(limit = 80) {
  return {
    limit,
    past: [],
    future: [],
  };
}

function snapshot(volume, layer) {
  return {
    volume: cloneVolume(volume),
    layer,
  };
}

export function pushHistory(history, volume, layer) {
  history.past.push(snapshot(volume, layer));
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

export function undo(history, volume, layer) {
  if (!canUndo(history)) {
    return { volume, layer, changed: false };
  }
  history.future.push(snapshot(volume, layer));
  const prev = history.past.pop();
  return { volume: prev.volume, layer: prev.layer, changed: true };
}

export function redo(history, volume, layer) {
  if (!canRedo(history)) {
    return { volume, layer, changed: false };
  }
  history.past.push(snapshot(volume, layer));
  const next = history.future.pop();
  return { volume: next.volume, layer: next.layer, changed: true };
}

export function clearHistory(history) {
  history.past.length = 0;
  history.future.length = 0;
  return history;
}
