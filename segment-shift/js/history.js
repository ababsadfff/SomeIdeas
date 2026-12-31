import { serializePlayState } from "./engine.js";

export class History {
  constructor(initial) {
    this.stack = [serializePlayState(initial)];
    this.index = 0;
  }

  current() {
    return serializePlayState(this.stack[this.index]);
  }

  push(state) {
    this.stack = this.stack.slice(0, this.index + 1);
    this.stack.push(serializePlayState(state));
    this.index = this.stack.length - 1;
    return this.current();
  }

  canUndo() {
    return this.index > 0;
  }

  canRedo() {
    return this.index < this.stack.length - 1;
  }

  undo() {
    if (!this.canUndo()) return this.current();
    this.index -= 1;
    return this.current();
  }

  redo() {
    if (!this.canRedo()) return this.current();
    this.index += 1;
    return this.current();
  }

  reset(initial) {
    this.stack = [serializePlayState(initial)];
    this.index = 0;
    return this.current();
  }

  get length() {
    return this.stack.length;
  }
}
