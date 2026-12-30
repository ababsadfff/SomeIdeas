import { cloneCircuit } from "./engine.js";

export class History {
  constructor(limit = 80) {
    this.limit = limit;
    this.stack = [];
    this.index = -1;
  }

  reset(circuit) {
    this.stack = [cloneCircuit(circuit)];
    this.index = 0;
  }

  push(circuit) {
    const snap = cloneCircuit(circuit);
    this.stack = this.stack.slice(0, this.index + 1);
    this.stack.push(snap);
    if (this.stack.length > this.limit) this.stack.shift();
    this.index = this.stack.length - 1;
  }

  canUndo() {
    return this.index > 0;
  }

  canRedo() {
    return this.index >= 0 && this.index < this.stack.length - 1;
  }

  undo() {
    if (!this.canUndo()) return null;
    this.index -= 1;
    return cloneCircuit(this.stack[this.index]);
  }

  redo() {
    if (!this.canRedo()) return null;
    this.index += 1;
    return cloneCircuit(this.stack[this.index]);
  }
}
