export function createHistory(limit = 80) {
  const undoStack = [];
  const redoStack = [];

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  return {
    push(state) {
      undoStack.push(clone(state));
      if (undoStack.length > limit) undoStack.shift();
      redoStack.length = 0;
    },
    undo(current) {
      if (!undoStack.length) return null;
      redoStack.push(clone(current));
      return undoStack.pop();
    },
    redo(current) {
      if (!redoStack.length) return null;
      undoStack.push(clone(current));
      return redoStack.pop();
    },
    canUndo() {
      return undoStack.length > 0;
    },
    canRedo() {
      return redoStack.length > 0;
    },
    clear() {
      undoStack.length = 0;
      redoStack.length = 0;
    },
  };
}
