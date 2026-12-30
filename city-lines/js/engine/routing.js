import { MODES, TRANSFER_WALK_TILES, WALK_SPEED } from "./constants.js";

class MinHeap {
  constructor() {
    this.a = [];
  }
  get size() {
    return this.a.length;
  }
  push(item) {
    this.a.push(item);
    this._up(this.a.length - 1);
  }
  pop() {
    const top = this.a[0];
    const last = this.a.pop();
    if (this.a.length) {
      this.a[0] = last;
      this._down(0);
    }
    return top;
  }
  _up(i) {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.a[p].f <= this.a[i].f) break;
      [this.a[p], this.a[i]] = [this.a[i], this.a[p]];
      i = p;
    }
  }
  _down(i) {
    const n = this.a.length;
    while (true) {
      let s = i;
      const l = i * 2 + 1;
      const r = l + 1;
      if (l < n && this.a[l].f < this.a[s].f) s = l;
      if (r < n && this.a[r].f < this.a[s].f) s = r;
      if (s === i) break;
      [this.a[s], this.a[i]] = [this.a[i], this.a[s]];
      i = s;
    }
  }
}

function stateKey(stationId, lineId) {
  return `${stationId}|${lineId || ""}`;
}

export function lineServes(line, nodeId) {
  return line.stops.includes(nodeId);
}

export function buildTransitGraph(game) {
  const stations = new Map();
  for (const node of game.city.nodes) {
    stations.set(node.id, { id: node.id, x: node.x, y: node.y, lines: [] });
  }

  const ride = new Map();
  for (const line of game.lines) {
    if (line.stops.length < 2) continue;
    const speed = MODES[line.mode].speed;
    for (let i = 0; i < line.stops.length; i++) {
      const sid = line.stops[i];
      const st = stations.get(sid);
      if (st && !st.lines.includes(line.id)) st.lines.push(line.id);

      const nextIdx = i + 1;
      if (nextIdx >= line.stops.length) continue;
      const a = line.stops[i];
      const b = line.stops[nextIdx];
      const seg = line.segments[i];
      const dist = seg ? seg.length : 1;
      const time = dist / speed + 0.35;
      addRide(ride, a, { to: b, lineId: line.id, time, dist });
      addRide(ride, b, { to: a, lineId: line.id, time, dist });
    }
  }

  const walk = new Map();
  const nodes = game.city.nodes;
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d <= TRANSFER_WALK_TILES && d > 0) {
        const time = d / WALK_SPEED + 0.4;
        addRide(walk, a.id, { to: b.id, lineId: null, time, dist: d, walk: true });
        addRide(walk, b.id, { to: a.id, lineId: null, time, dist: d, walk: true });
      }
    }
  }

  return { stations, ride, walk };
}

function addRide(map, from, edge) {
  if (!map.has(from)) map.set(from, []);
  map.get(from).push(edge);
}

export function findRoute(game, fromId, toId, graph) {
  if (!fromId || !toId) return null;
  if (fromId === toId) {
    return {
      fromId,
      toId,
      stations: [fromId],
      legs: [],
      transfers: 0,
      time: 0,
      usesTransit: false,
    };
  }

  const g = graph || buildTransitGraph(game);
  const heap = new MinHeap();
  const best = new Map();
  const prev = new Map();

  const startKey = stateKey(fromId, "");
  heap.push({ f: 0, time: 0, stationId: fromId, lineId: "" });
  best.set(startKey, 0);

  let found = null;

  while (heap.size) {
    const cur = heap.pop();
    const ck = stateKey(cur.stationId, cur.lineId);
    if (cur.time > (best.get(ck) ?? Infinity)) continue;

    if (cur.stationId === toId) {
      found = cur;
      break;
    }

    const rideEdges = g.ride.get(cur.stationId) || [];
    for (const e of rideEdges) {
      const nextLine = e.lineId;
      const transferPenalty = cur.lineId && cur.lineId !== nextLine ? 0.8 : 0;
      const boardPenalty = !cur.lineId ? 0.25 : 0;
      const nt = cur.time + e.time + transferPenalty + boardPenalty;
      const nk = stateKey(e.to, nextLine);
      if (nt < (best.get(nk) ?? Infinity)) {
        best.set(nk, nt);
        prev.set(nk, { from: ck, edge: e, stationId: cur.stationId, lineId: cur.lineId });
        heap.push({ f: nt, time: nt, stationId: e.to, lineId: nextLine });
      }
    }

    const walkEdges = g.walk.get(cur.stationId) || [];
    for (const e of walkEdges) {
      const nt = cur.time + e.time;
      const nk = stateKey(e.to, "");
      if (nt < (best.get(nk) ?? Infinity)) {
        best.set(nk, nt);
        prev.set(nk, { from: ck, edge: e, stationId: cur.stationId, lineId: cur.lineId });
        heap.push({ f: nt, time: nt, stationId: e.to, lineId: "" });
      }
    }
  }

  if (!found) return null;

  const hops = [];
  let cursor = stateKey(found.stationId, found.lineId);
  while (prev.has(cursor)) {
    const p = prev.get(cursor);
    hops.push({
      from: p.stationId,
      to: p.edge.to,
      lineId: p.edge.lineId,
      walk: Boolean(p.edge.walk),
      time: p.edge.time,
    });
    cursor = p.from;
  }
  hops.reverse();

  const stations = [fromId];
  for (const h of hops) stations.push(h.to);

  const legs = [];
  for (const h of hops) {
    const last = legs[legs.length - 1];
    if (last && last.lineId === h.lineId && last.walk === h.walk) {
      last.to = h.to;
      last.stops.push(h.to);
      last.time += h.time;
    } else {
      legs.push({
        from: h.from,
        to: h.to,
        lineId: h.lineId,
        walk: h.walk,
        stops: [h.from, h.to],
        time: h.time,
      });
    }
  }

  const rideLegs = legs.filter((l) => !l.walk && l.lineId);
  let transfers = 0;
  for (let i = 1; i < rideLegs.length; i++) {
    if (rideLegs[i].lineId !== rideLegs[i - 1].lineId) transfers += 1;
  }

  return {
    fromId,
    toId,
    stations,
    legs,
    hops,
    transfers,
    time: found.time,
    usesTransit: rideLegs.length > 0,
  };
}

export function linesAtStation(game, nodeId) {
  return game.lines.filter((line) => line.stops.includes(nodeId));
}
