/**
 * 撤销 / 重做：对图状态做快照。覆盖节点创建、删除、参数编辑与连线。
 */

export class History {
  constructor(limit = 80) {
    this.limit = limit;
    this.past = [];
    this.future = [];
  }

  clear() {
    this.past = [];
    this.future = [];
  }

  get canUndo() {
    return this.past.length > 0;
  }

  get canRedo() {
    return this.future.length > 0;
  }

  push(snapshot) {
    this.past.push(cloneSnap(snapshot));
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }

  undo(current) {
    if (!this.past.length) return null;
    this.future.push(cloneSnap(current));
    return cloneSnap(this.past.pop());
  }

  redo(current) {
    if (!this.future.length) return null;
    this.past.push(cloneSnap(current));
    return cloneSnap(this.future.pop());
  }
}

function cloneSnap(s) {
  return JSON.parse(JSON.stringify(s));
}
