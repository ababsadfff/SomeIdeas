/**
 * Snapshot undo/redo stack. Snapshots are opaque values cloned by the caller.
 */
export class HistoryStack {
  constructor(limit = 80) {
    this.limit = Math.max(1, limit);
    this.undoStack = [];
    this.redoStack = [];
  }

  get canUndo() {
    return this.undoStack.length > 0;
  }

  get canRedo() {
    return this.redoStack.length > 0;
  }

  clear() {
    this.undoStack = [];
    this.redoStack = [];
  }

  push(snapshot) {
    this.undoStack.push(snapshot);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
  }

  undo(current) {
    if (!this.canUndo) return current;
    this.redoStack.push(current);
    return this.undoStack.pop();
  }

  redo(current) {
    if (!this.canRedo) return current;
    this.undoStack.push(current);
    return this.redoStack.pop();
  }
}
