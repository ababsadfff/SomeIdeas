import { cloneView, viewsEqual } from "./math.js";

export function createHistory(limit = 80) {
  const past = [];
  const future = [];
  let current = null;

  function snapshot(view) {
    return cloneView(view);
  }

  return {
    reset(view) {
      past.length = 0;
      future.length = 0;
      current = snapshot(view);
    },
    push(view) {
      const next = snapshot(view);
      if (current && viewsEqual(current, next)) return;
      if (current) {
        past.push(current);
        if (past.length > limit) past.shift();
      }
      current = next;
      future.length = 0;
    },
    undo() {
      if (!past.length || !current) return null;
      future.push(current);
      current = past.pop();
      return snapshot(current);
    },
    redo() {
      if (!future.length || !current) return null;
      past.push(current);
      current = future.pop();
      return snapshot(current);
    },
    canUndo() {
      return past.length > 0;
    },
    canRedo() {
      return future.length > 0;
    },
    current() {
      return current ? snapshot(current) : null;
    },
  };
}
