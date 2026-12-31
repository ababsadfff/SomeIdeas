import { cloneRobots } from "./engine.js";

export function snapshotRobots(robots) {
  return cloneRobots(robots);
}

export function createHistory(robots) {
  return {
    past: [],
    present: snapshotRobots(robots),
    future: [],
  };
}

export function pushHistory(history, robots) {
  history.past.push(snapshotRobots(history.present));
  history.present = snapshotRobots(robots);
  history.future = [];
  return history;
}

export function undoHistory(history) {
  if (history.past.length === 0) return null;
  history.future.push(snapshotRobots(history.present));
  history.present = history.past.pop();
  return snapshotRobots(history.present);
}

export function redoHistory(history) {
  if (history.future.length === 0) return null;
  history.past.push(snapshotRobots(history.present));
  history.present = history.future.pop();
  return snapshotRobots(history.present);
}

export function resetHistory(history, robots) {
  history.past = [];
  history.present = snapshotRobots(robots);
  history.future = [];
  return snapshotRobots(history.present);
}

export function canUndo(history) {
  return history.past.length > 0;
}

export function canRedo(history) {
  return history.future.length > 0;
}
