/**
 * DAG 节点图引擎：拓扑执行、循环依赖检测、连线合法性。
 */

export class GraphError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = "GraphError";
  }
}

let edgeSeq = 1;

export function resetEdgeSeq(n = 1) {
  edgeSeq = n;
}

export class Graph {
  constructor(state = null) {
    this.nodes = [];
    this.edges = [];
    this.nextNodeId = 1;
    if (state) this.loadState(state);
  }

  clone() {
    return new Graph(this.toState());
  }

  toState() {
    return {
      nextNodeId: this.nextNodeId,
      nodes: this.nodes.map((n) => ({
        id: n.id,
        type: n.type,
        x: n.x,
        y: n.y,
        title: n.title,
        params: { ...n.params },
      })),
      edges: this.edges.map((e) => ({ ...e })),
    };
  }

  loadState(state) {
    this.nextNodeId = state.nextNodeId || 1;
    this.nodes = (state.nodes || []).map((n) => ({
      id: n.id,
      type: n.type,
      x: n.x ?? 0,
      y: n.y ?? 0,
      title: n.title,
      params: { ...(n.params || {}) },
    }));
    this.edges = (state.edges || []).map((e) => ({ ...e }));
    const maxId = this.nodes.reduce((m, n) => Math.max(m, Number(String(n.id).replace(/\D/g, "")) || 0), 0);
    if (this.nextNodeId <= maxId) this.nextNodeId = maxId + 1;
  }

  getNode(id) {
    return this.nodes.find((n) => n.id === id) || null;
  }

  addNode(type, x = 40, y = 40, params = {}, title = "") {
    const id = `n${this.nextNodeId++}`;
    const node = { id, type, x, y, title, params: { ...params } };
    this.nodes.push(node);
    return node;
  }

  removeNode(id) {
    const idx = this.nodes.findIndex((n) => n.id === id);
    if (idx < 0) return false;
    this.nodes.splice(idx, 1);
    this.edges = this.edges.filter((e) => e.from !== id && e.to !== id);
    return true;
  }

  moveNode(id, x, y) {
    const node = this.getNode(id);
    if (!node) return false;
    node.x = x;
    node.y = y;
    return true;
  }

  setParams(id, patch) {
    const node = this.getNode(id);
    if (!node) return false;
    node.params = { ...node.params, ...patch };
    return true;
  }

  outgoing(id) {
    return this.edges.filter((e) => e.from === id);
  }

  incoming(id) {
    return this.edges.filter((e) => e.to === id);
  }

  canReach(startId, goalId) {
    if (startId === goalId) return true;
    const seen = new Set();
    const stack = [startId];
    while (stack.length) {
      const cur = stack.pop();
      if (seen.has(cur)) continue;
      seen.add(cur);
      for (const e of this.outgoing(cur)) {
        if (e.to === goalId) return true;
        stack.push(e.to);
      }
    }
    return false;
  }

  wouldCreateCycle(fromId, toId) {
    if (fromId === toId) return true;
    return this.canReach(toId, fromId);
  }

  detectCycle() {
    const sort = this.topologicalSort();
    return !sort.ok;
  }

  findCycleNodes() {
    const sort = this.topologicalSort();
    if (sort.ok) return [];
    return sort.cycleNodes;
  }

  /**
   * 尝试连线。同一输入端口只保留一条线（后连替换先连）。
   * 若会形成循环则拒绝。
   */
  connect(fromId, fromPort, toId, toPort, options = {}) {
    const from = this.getNode(fromId);
    const to = this.getNode(toId);
    if (!from || !to) {
      return { ok: false, code: "missing_node", message: "节点不存在" };
    }
    if (fromId === toId) {
      return { ok: false, code: "self_loop", message: "不能连接到自身，会形成循环依赖" };
    }
    if (this.wouldCreateCycle(fromId, toId)) {
      return { ok: false, code: "cycle", message: "无法连接：会形成循环依赖" };
    }
    const replace = options.replace !== false;
    if (replace) {
      this.edges = this.edges.filter((e) => !(e.to === toId && e.toPort === toPort));
    } else if (this.edges.some((e) => e.to === toId && e.toPort === toPort)) {
      return { ok: false, code: "occupied", message: "该输入端口已有连线" };
    }
    const dup = this.edges.find(
      (e) => e.from === fromId && e.fromPort === fromPort && e.to === toId && e.toPort === toPort,
    );
    if (dup) return { ok: true, edge: dup, replaced: false };
    const edge = {
      id: `e${edgeSeq++}`,
      from: fromId,
      fromPort,
      to: toId,
      toPort,
    };
    this.edges.push(edge);
    return { ok: true, edge, replaced: true };
  }

  disconnect(edgeId) {
    const before = this.edges.length;
    this.edges = this.edges.filter((e) => e.id !== edgeId);
    return this.edges.length !== before;
  }

  disconnectPort(nodeId, port, dir = "in") {
    const before = this.edges.length;
    if (dir === "in") this.edges = this.edges.filter((e) => !(e.to === nodeId && e.toPort === port));
    else this.edges = this.edges.filter((e) => !(e.from === nodeId && e.fromPort === port));
    return this.edges.length !== before;
  }

  topologicalSort() {
    const indeg = new Map();
    const adj = new Map();
    for (const n of this.nodes) {
      indeg.set(n.id, 0);
      adj.set(n.id, []);
    }
    for (const e of this.edges) {
      if (!indeg.has(e.from) || !indeg.has(e.to)) continue;
      adj.get(e.from).push(e.to);
      indeg.set(e.to, indeg.get(e.to) + 1);
    }
    const queue = [];
    for (const [id, d] of indeg) if (d === 0) queue.push(id);
    const order = [];
    while (queue.length) {
      const id = queue.shift();
      order.push(id);
      for (const nxt of adj.get(id)) {
        const d = indeg.get(nxt) - 1;
        indeg.set(nxt, d);
        if (d === 0) queue.push(nxt);
      }
    }
    if (order.length !== this.nodes.length) {
      const cycleNodes = this.nodes.map((n) => n.id).filter((id) => !order.includes(id));
      return {
        ok: false,
        order,
        cycleNodes,
        message: "检测到循环依赖，无法按拓扑顺序执行",
      };
    }
    return { ok: true, order, cycleNodes: [] };
  }
}

export function graphsEqual(a, b) {
  return JSON.stringify(a.toState()) === JSON.stringify(b.toState());
}
