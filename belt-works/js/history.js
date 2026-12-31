import { clone } from './engine.js';

export function createHistory(initial) {
  return {
    past: [],
    present: clone(initial),
    future: [],
  };
}

export function pushHistory(history, next) {
  history.past.push(clone(history.present));
  history.present = clone(next);
  history.future = [];
  if (history.past.length > 200) history.past.shift();
  return history;
}

export function undo(history) {
  if (!history.past.length) return history;
  history.future.push(clone(history.present));
  history.present = history.past.pop();
  return history;
}

export function redo(history) {
  if (!history.future.length) return history;
  history.past.push(clone(history.present));
  history.present = history.future.pop();
  return history;
}

export function canUndo(history) {
  return history.past.length > 0;
}

export function canRedo(history) {
  return history.future.length > 0;
}

export function resetHistory(history, present) {
  history.past = [];
  history.present = clone(present);
  history.future = [];
  return history;
}
