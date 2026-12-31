import { cloneMap } from './generate.mjs';
import { deserializeMap, serializeMap } from './serialize.mjs';

export class HistoryStack {
  constructor(limit = 60) {
    this.limit = limit;
    this.past = [];
    this.future = [];
  }

  snapshot(map) {
    return serializeMap(map);
  }

  push(map) {
    this.past.push(this.snapshot(map));
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }

  canUndo() {
    return this.past.length > 0;
  }

  canRedo() {
    return this.future.length > 0;
  }

  undo(current) {
    if (!this.canUndo()) return cloneMap(current);
    this.future.push(this.snapshot(current));
    const prev = this.past.pop();
    return deserializeMap(prev);
  }

  redo(current) {
    if (!this.canRedo()) return cloneMap(current);
    this.past.push(this.snapshot(current));
    const next = this.future.pop();
    return deserializeMap(next);
  }

  clear() {
    this.past = [];
    this.future = [];
  }
}
