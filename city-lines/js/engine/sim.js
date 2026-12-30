import {
  MODES,
  LINE_COLORS,
  PRESETS,
  STARTING_CASH,
  DWELL_SECONDS,
  GAME_MINUTES_PER_SECOND,
  WALK_SPEED,
  WALK_ONLY_MAX,
  ACCESS_WALK_TILES,
} from "./constants.js";
import { generateCity, nearestNode } from "./city.js";
import { findModePath, pathLength, pointAlongPath } from "./path.js";
import { findRoute, buildTransitGraph } from "./routing.js";
import { mulberry32 } from "./rng.js";
import {
  getDemandMultiplier,
  isRushHour,
  minutesToHour,
} from "./time.js";

function emptyStats() {
  return {
    ridership: 0,
    transfers: 0,
    waitSum: 0,
    waitCount: 0,
    revenue: 0,
    expenses: 0,
    spawned: 0,
    walkTrips: 0,
    abandoned: 0,
    onTime: 0,
    tripsTimed: 0,
    history: [],
  };
}

export function createGame(options = {}) {
  const preset = options.preset && PRESETS[options.preset] ? options.preset : "riverside";
  const seed = options.seed == null ? PRESETS[preset].seed : options.seed >>> 0;
  const city = generateCity(preset, seed);
  const game = {
    preset,
    seed,
    city,
    sandbox: Boolean(options.sandbox),
    cash: options.cash == null ? STARTING_CASH : options.cash,
    minutes: options.minutes == null ? 6 * 60 + 30 : options.minutes,
    speed: 1,
    paused: false,
    lines: [],
    passengers: [],
    stations: {},
    stats: emptyStats(),
    nextIds: { line: 1, vehicle: 1, passenger: 1 },
    rng: mulberry32(seed ^ 0x9e3779b9),
    graph: null,
    graphDirty: true,
    lastUpkeepHour: Math.floor((options.minutes == null ? 6 * 60 + 30 : options.minutes) / 60),
    tutorialDone: false,
    message: "",
  };
  for (const node of city.nodes) {
    game.stations[node.id] = {
      id: node.id,
      waiting: [],
      crowding: 0,
      satisfaction: 100,
      served: 0,
    };
  }
  return game;
}

export function setSandbox(game, on) {
  game.sandbox = Boolean(on);
}

export function setPreset(game, preset, seed) {
  const next = createGame({
    preset,
    seed: seed == null ? PRESETS[preset]?.seed : seed,
    sandbox: game.sandbox,
  });
  next.tutorialDone = game.tutorialDone;
  return next;
}

export function canAfford(game, amount) {
  return game.sandbox || game.cash >= amount;
}

export function charge(game, amount, reason) {
  if (amount <= 0) return true;
  if (!canAfford(game, amount)) {
    game.message = `资金不足，无法支付${reason || "费用"}`;
    return false;
  }
  if (!game.sandbox) game.cash -= amount;
  game.stats.expenses += amount;
  return true;
}

export function collectFare(game, amount) {
  const fare = Math.max(0, amount);
  game.cash += fare;
  game.stats.revenue += fare;
  return fare;
}

export function validateStopForMode(game, mode, nodeId) {
  const node = game.city.nodeById[nodeId];
  if (!node) return { ok: false, error: "找不到该站点" };
  if (mode === "ferry") {
    if (node.kind !== "pier") return { ok: false, error: "渡轮只能停靠码头" };
    return { ok: true };
  }
  if (node.kind === "pier") {
    if (mode === "bus") return { ok: true };
    return { ok: false, error: "有轨电车不能停靠纯码头站点" };
  }
  if (mode === "bus" || mode === "tram") return { ok: true };
  return { ok: false, error: "未知的交通方式" };
}

export function createLine(game, { mode, name, color } = {}) {
  if (!MODES[mode]) return { ok: false, error: "请选择公交、电车或渡轮" };
  const id = `L${game.nextIds.line++}`;
  const line = {
    id,
    name: name || `${MODES[mode].name}${game.lines.length + 1}路`,
    mode,
    color: color || LINE_COLORS[game.lines.length % LINE_COLORS.length],
    stops: [],
    segments: [],
    vehicles: [],
    totalLength: 0,
  };
  game.lines.push(line);
  game.graphDirty = true;
  return { ok: true, line };
}

export function rebuildLineGeometry(game, line) {
  line.segments = [];
  line.totalLength = 0;
  for (let i = 0; i < line.stops.length - 1; i++) {
    const a = game.city.nodeById[line.stops[i]];
    const b = game.city.nodeById[line.stops[i + 1]];
    const path = a && b ? findModePath(game.city, a, b, line.mode) : null;
    const length = path ? pathLength(path) : 0;
    line.segments.push({
      from: line.stops[i],
      to: line.stops[i + 1],
      path: path || [],
      length,
    });
    line.totalLength += length;
  }
}

function stopCostFor(mode) {
  return MODES[mode].stopCost;
}

function segmentCostFor(mode, length) {
  return Math.ceil(MODES[mode].segmentCost * Math.max(1, length));
}

export function addStopToLine(game, lineId, nodeId) {
  const line = game.lines.find((l) => l.id === lineId);
  if (!line) return { ok: false, error: "线路不存在" };
  const check = validateStopForMode(game, line.mode, nodeId);
  if (!check.ok) return check;
  if (line.stops.includes(nodeId)) return { ok: false, error: "该站已在线路中" };

  let path = null;
  let length = 0;
  if (line.stops.length > 0) {
    const prev = game.city.nodeById[line.stops[line.stops.length - 1]];
    const next = game.city.nodeById[nodeId];
    path = findModePath(game.city, prev, next, line.mode);
    if (!path) {
      return {
        ok: false,
        error: line.mode === "ferry" ? "两座码头之间没有可通航的水路" : "两站之间没有可通行的道路",
      };
    }
    length = pathLength(path);
  }

  const cost = stopCostFor(line.mode) + (path ? segmentCostFor(line.mode, length) : 0);
  if (!charge(game, cost, "建设费用")) return { ok: false, error: game.message };

  line.stops.push(nodeId);
  if (path) {
    line.segments.push({
      from: line.stops[line.stops.length - 2],
      to: nodeId,
      path,
      length,
    });
    line.totalLength += length;
  }
  game.graphDirty = true;
  game.message = `已将 ${game.city.nodeById[nodeId].name} 加入 ${line.name}`;
  return { ok: true, line, cost };
}

export function removeLastStop(game, lineId) {
  const line = game.lines.find((l) => l.id === lineId);
  if (!line || line.stops.length === 0) return { ok: false, error: "没有可撤销的站点" };
  line.stops.pop();
  if (line.segments.length) {
    const seg = line.segments.pop();
    line.totalLength = Math.max(0, line.totalLength - (seg.length || 0));
  }
  game.graphDirty = true;
  return { ok: true, line };
}

export function deleteLine(game, lineId) {
  const idx = game.lines.findIndex((l) => l.id === lineId);
  if (idx < 0) return { ok: false, error: "线路不存在" };
  const [line] = game.lines.splice(idx, 1);
  for (const p of game.passengers) {
    if (p.lineId === line.id) {
      p.state = "waiting";
      p.vehicleId = null;
    }
  }
  game.graphDirty = true;
  return { ok: true };
}

export function addVehicle(game, lineId) {
  const line = game.lines.find((l) => l.id === lineId);
  if (!line) return { ok: false, error: "线路不存在" };
  if (line.stops.length < 2) return { ok: false, error: "至少需要两个站点才能发车" };
  const cost = MODES[line.mode].vehicleCost;
  if (!charge(game, cost, "购车费用")) return { ok: false, error: game.message };
  const total = Math.max(line.totalLength, 0.01);
  const n = line.vehicles.length;
  const vehicle = {
    id: `v_${game.nextIds.vehicle++}`,
    lineId: line.id,
    mode: line.mode,
    dist: (total / Math.max(1, n + 1)) * n,
    dir: n % 2 === 0 ? 1 : -1,
    dwell: 0,
    passengers: [],
    capacity: MODES[line.mode].capacity,
    delay: 0,
    trips: 0,
    lastStopIndex: 0,
  };
  vehicle.capacity = MODES[line.mode].capacity;
  line.vehicles.push(vehicle);
  game.message = `${line.name} 新增一辆${MODES[line.mode].name}`;
  return { ok: true, vehicle };
}

export function removeVehicle(game, lineId) {
  const line = game.lines.find((l) => l.id === lineId);
  if (!line || line.vehicles.length === 0) return { ok: false, error: "该线路没有车辆" };
  const vehicle = line.vehicles.pop();
  for (const pid of vehicle.passengers) {
    const p = game.passengers.find((x) => x.id === pid);
    if (p) {
      p.state = "waiting";
      p.vehicleId = null;
    }
  }
  return { ok: true };
}

export function applyUpkeep(game, hours = 1) {
  let total = 0;
  for (const line of game.lines) {
    const mode = MODES[line.mode];
    total += line.vehicles.length * mode.vehicleUpkeep * hours;
    total += line.stops.length * mode.stopUpkeep * hours;
  }
  if (total > 0) {
    if (!game.sandbox) game.cash -= total;
    game.stats.expenses += total;
  }
  return total;
}

function ensureGraph(game) {
  if (game.graphDirty || !game.graph) {
    game.graph = buildTransitGraph(game);
    game.graphDirty = false;
  }
  return game.graph;
}

function pickOd(game) {
  const buildings = game.city.buildings;
  if (!buildings.length) return null;
  const hour = minutesToHour(game.minutes);
  const morning = hour >= 6.5 && hour < 10;
  const evening = hour >= 16.5 && hour < 20;

  const originPool = buildings.filter((b) => {
    if (morning) return b.zone === "residential" || b.zone === "waterfront";
    if (evening) return b.zone === "commercial" || b.zone === "cultural";
    return true;
  });
  const destPool = buildings.filter((b) => {
    if (morning) return b.zone === "commercial" || b.zone === "cultural" || b.zone === "waterfront";
    if (evening) return b.zone === "residential" || b.zone === "waterfront";
    return b.zone !== "park";
  });
  const origins = originPool.length ? originPool : buildings;
  const dests = destPool.length ? destPool : buildings;
  for (let i = 0; i < 8; i++) {
    const o = origins[Math.floor(game.rng() * origins.length)];
    const d = dests[Math.floor(game.rng() * dests.length)];
    if (Math.hypot(o.x - d.x, o.y - d.y) >= 7) return { o, d };
  }
  const o = origins[Math.floor(game.rng() * origins.length)] || buildings[0];
  const d = dests[Math.floor(game.rng() * dests.length)] || buildings[buildings.length - 1];
  return { o, d };
}

function servedStationIds(game) {
  const ids = new Set();
  for (const line of game.lines) {
    if (line.stops.length < 2 || line.vehicles.length === 0) continue;
    for (const id of line.stops) ids.add(id);
  }
  return ids;
}

function nearestServedStation(game, x, y, served) {
  let best = null;
  let bestD = Infinity;
  for (const id of served) {
    const node = game.city.nodeById[id];
    if (!node) continue;
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  if (!best || bestD > ACCESS_WALK_TILES) return null;
  return best;
}

function spawnPassengers(game, dt) {
  const hour = minutesToHour(game.minutes);
  const mult = getDemandMultiplier(hour);
  const hasService = game.lines.some((l) => l.stops.length >= 2 && l.vehicles.length > 0);
  const rate = (hasService ? 5.4 : 1.1) * mult * dt;
  let budget = rate;
  while (budget > 0) {
    if (game.rng() > Math.min(1, budget)) break;
    budget -= 1;
    const od = pickOd(game);
    if (!od) continue;
    const served = servedStationIds(game);
    const from = hasService
      ? nearestServedStation(game, od.o.x, od.o.y, served)
      : nearestNode(game.city, od.o.x, od.o.y);
    const to = hasService
      ? nearestServedStation(game, od.d.x, od.d.y, served)
      : nearestNode(game.city, od.d.x, od.d.y);
    if (!from || !to || from.id === to.id) continue;

    const walkDist = Math.hypot(from.x - to.x, from.y - to.y);
    const route = findRoute(game, from.id, to.id, ensureGraph(game));
    const passenger = {
      id: `p_${game.nextIds.passenger++}`,
      originId: from.id,
      destId: to.id,
      originZone: od.o.zone,
      destZone: od.d.zone,
      x: od.o.x,
      y: od.o.y,
      state: "walking",
      waitTime: 0,
      travelTime: 0,
      transfers: 0,
      route,
      legIndex: 0,
      stationId: from.id,
      lineId: null,
      vehicleId: null,
      farePaid: 0,
      walkTarget: from,
    };

    if (!route || !route.usesTransit) {
      const walkLimit = hasService ? 0 : 12;
      if (walkDist <= walkLimit) {
        passenger.state = "walking_direct";
        passenger.walkTarget = { x: od.d.x, y: od.d.y };
      } else {
        continue;
      }
    } else {
      const firstRide = route.legs.find((l) => !l.walk && l.lineId);
      if (firstRide && firstRide.from !== from.id) {
        passenger.walkTarget = game.city.nodeById[firstRide.from];
        passenger.stationId = firstRide.from;
      }
    }

    game.passengers.push(passenger);
    game.stats.spawned += 1;
  }
}

function currentLeg(p) {
  if (!p.route || !p.route.legs) return null;
  return p.route.legs[p.legIndex] || null;
}

function arrivePassenger(game, p) {
  p.state = "arrived";
  let fare = 0;
  if (p.route && p.route.usesTransit) {
    const rideLegs = p.route.legs.filter((l) => l.lineId);
    const modes = new Set(rideLegs.map((l) => game.lines.find((x) => x.id === l.lineId)?.mode).filter(Boolean));
    fare = 2;
    if (modes.has("tram")) fare = Math.max(fare, 3);
    if (modes.has("ferry")) fare = Math.max(fare, 4);
    if (p.transfers > 0) fare += 1;
  }
  if (fare > 0) collectFare(game, fare);
  p.farePaid = fare;
  if (p.route && p.route.usesTransit) {
    game.stats.ridership += 1;
    game.stats.transfers += p.transfers;
    game.stats.waitSum += p.waitTime;
    game.stats.waitCount += 1;
  } else {
    game.stats.walkTrips += 1;
  }
  const station = game.stations[p.destId];
  if (station) {
    station.served += 1;
    const waitScore = Math.max(0, 100 - p.waitTime * 8);
    station.satisfaction = station.satisfaction * 0.9 + waitScore * 0.1;
  }
}

function beginWait(game, p, stationId) {
  p.state = "waiting";
  p.stationId = stationId;
  const st = game.stations[stationId];
  if (st && !st.waiting.includes(p.id)) st.waiting.push(p.id);
  const node = game.city.nodeById[stationId];
  if (node) {
    p.x = node.x;
    p.y = node.y;
  }
}

function leaveWait(game, p) {
  const st = game.stations[p.stationId];
  if (st) st.waiting = st.waiting.filter((id) => id !== p.id);
}

function advanceLegAfterAlight(game, p) {
  p.legIndex += 1;
  const leg = currentLeg(p);
  if (!leg) {
    arrivePassenger(game, p);
    return;
  }
  if (leg.walk) {
    p.state = "transfer_walk";
    p.lineId = null;
    p.vehicleId = null;
    const target = game.city.nodeById[leg.to];
    p.walkTarget = target;
    if (target) {
      p.stationId = leg.from;
    }
    return;
  }
  if (p.lineId && leg.lineId && p.lineId !== leg.lineId) p.transfers += 1;
  beginWait(game, p, leg.from);
  p.lineId = leg.lineId;
}

function moveToward(p, target, dt, speed) {
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.08) {
    p.x = target.x;
    p.y = target.y;
    return true;
  }
  const step = speed * dt;
  if (step >= dist) {
    p.x = target.x;
    p.y = target.y;
    return true;
  }
  p.x += (dx / dist) * step;
  p.y += (dy / dist) * step;
  return false;
}

function updatePassengers(game, dt) {
  const remain = [];
  for (const p of game.passengers) {
    p.travelTime += dt;
    if (p.state === "walking" || p.state === "transfer_walk" || p.state === "walking_direct") {
      const target = p.walkTarget;
      if (!target) {
        remain.push(p);
        continue;
      }
      const arrived = moveToward(p, target, dt, WALK_SPEED);
      if (arrived) {
        if (p.state === "walking_direct") {
          arrivePassenger(game, p);
          continue;
        }
        if (p.state === "walking") {
          const leg = currentLeg(p);
          if (leg && !leg.walk) {
            beginWait(game, p, leg.from);
            p.lineId = leg.lineId;
          } else if (leg && leg.walk) {
            p.legIndex += 0;
            beginWait(game, p, p.stationId);
          } else {
            arrivePassenger(game, p);
            continue;
          }
        } else if (p.state === "transfer_walk") {
          const leg = currentLeg(p);
          p.legIndex += 1;
          const next = currentLeg(p);
          if (!next) {
            arrivePassenger(game, p);
            continue;
          }
          if (next.walk) {
            p.walkTarget = game.city.nodeById[next.to];
          } else {
            if (p.lineId && next.lineId && p.lineId !== next.lineId) p.transfers += 1;
            beginWait(game, p, next.from);
            p.lineId = next.lineId;
          }
        }
      }
      remain.push(p);
      continue;
    }

    if (p.state === "waiting") {
      p.waitTime += dt;
      const st = game.stations[p.stationId];
      if (st) {
        st.crowding = st.waiting.length;
        st.satisfaction = Math.max(20, st.satisfaction - dt * Math.min(4, st.waiting.length * 0.05));
      }
      if (p.waitTime > 70) {
        leaveWait(game, p);
        game.stats.abandoned += 1;
        continue;
      }
      remain.push(p);
      continue;
    }

    if (p.state === "riding") {
      remain.push(p);
      continue;
    }

    if (p.state !== "arrived") remain.push(p);
  }
  game.passengers = remain;
}

function vehiclePath(line) {
  const pts = [];
  for (const seg of line.segments) {
    if (!seg.path || !seg.path.length) continue;
    if (pts.length === 0) pts.push(...seg.path);
    else pts.push(...seg.path.slice(1));
  }
  return pts;
}

function stopDistances(line) {
  const dists = [0];
  let acc = 0;
  for (const seg of line.segments) {
    acc += seg.length || 0;
    dists.push(acc);
  }
  return dists;
}

function nearestStopIndex(line, dist) {
  const dists = stopDistances(line);
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < dists.length; i++) {
    const d = Math.abs(dists[i] - dist);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, delta: bestD, dist: dists[best] };
}

function alightAndBoard(game, line, vehicle, stopIndex) {
  const stopId = line.stops[stopIndex];
  const still = [];
  for (const pid of vehicle.passengers) {
    const p = game.passengers.find((x) => x.id === pid);
    if (!p) continue;
    const leg = currentLeg(p);
    if (leg && leg.to === stopId) {
      p.vehicleId = null;
      p.stationId = stopId;
      const node = game.city.nodeById[stopId];
      if (node) {
        p.x = node.x;
        p.y = node.y;
      }
      advanceLegAfterAlight(game, p);
    } else {
      still.push(pid);
    }
  }
  vehicle.passengers = still;

  const station = game.stations[stopId];
  if (!station) return;
  const waiting = [...station.waiting];
  for (const pid of waiting) {
    if (vehicle.passengers.length >= vehicle.capacity) break;
    const p = game.passengers.find((x) => x.id === pid);
    if (!p || p.state !== "waiting") continue;
    const leg = currentLeg(p);
    if (!leg || leg.walk || leg.lineId !== line.id) continue;
    if (leg.from !== stopId) continue;
    leaveWait(game, p);
    p.state = "riding";
    p.vehicleId = vehicle.id;
    p.lineId = line.id;
    vehicle.passengers.push(p.id);
  }
}

function updateVehicles(game, dt) {
  for (const line of game.lines) {
    if (line.stops.length < 2 || line.totalLength <= 0) continue;
    const path = vehiclePath(line);
    const speed = MODES[line.mode].speed;
    const rush = isRushHour(minutesToHour(game.minutes));
    const speedFactor = rush && line.mode === "bus" ? 0.78 : 1;

    for (const v of line.vehicles) {
      v.capacity = MODES[line.mode].capacity;
      if (v.dwell > 0) {
        v.dwell -= dt;
        const pos = pointAlongPath(path, v.dist);
        v.x = pos.x;
        v.y = pos.y;
        v.angle = pos.angle;
        continue;
      }

      v.dist += v.dir * speed * speedFactor * dt;
      if (v.dist >= line.totalLength) {
        v.dist = line.totalLength;
        v.dir = -1;
        v.trips += 1;
        game.stats.tripsTimed += 1;
        if (v.delay < 2.5) game.stats.onTime += 1;
        v.delay = 0;
      } else if (v.dist <= 0) {
        v.dist = 0;
        v.dir = 1;
        v.trips += 1;
        game.stats.tripsTimed += 1;
        if (v.delay < 2.5) game.stats.onTime += 1;
        v.delay = 0;
      }

      const near = nearestStopIndex(line, v.dist);
      if (near.delta < 0.18 && v.lastStopIndex !== near.index) {
        v.dist = near.dist;
        v.dwell = DWELL_SECONDS + (rush ? 0.25 : 0);
        v.delay += rush ? 0.2 : 0;
        alightAndBoard(game, line, v, near.index);
        v.lastStopIndex = near.index;
      } else if (near.delta >= 0.35) {
        v.lastStopIndex = -1;
      }

      const pos = pointAlongPath(path, v.dist);
      v.x = pos.x;
      v.y = pos.y;
      v.angle = pos.angle;

      for (const pid of v.passengers) {
        const p = game.passengers.find((x) => x.id === pid);
        if (p) {
          p.x = pos.x;
          p.y = pos.y;
        }
      }
    }
  }
}

function sampleHistory(game) {
  const util = [];
  for (const line of game.lines) {
    let cap = 0;
    let load = 0;
    for (const v of line.vehicles) {
      cap += v.capacity || MODES[line.mode].capacity;
      load += v.passengers.length;
    }
    util.push({
      id: line.id,
      name: line.name,
      utilization: cap ? load / cap : 0,
    });
  }
  game.stats.history.push({
    t: game.minutes,
    ridership: game.stats.ridership,
    cash: game.cash,
    waiting: Object.values(game.stations).reduce((s, st) => s + st.waiting.length, 0),
  });
  if (game.stats.history.length > 80) game.stats.history.shift();
  game.lineUtilization = util;
}

export function tick(game, dtSeconds) {
  if (game.paused || game.speed <= 0) return game;
  const dt = Math.min(0.1, Math.max(0, dtSeconds)) * game.speed;
  if (dt <= 0) return game;

  game.minutes += dt * GAME_MINUTES_PER_SECOND;
  const hourIndex = Math.floor(game.minutes / 60);
  if (hourIndex > game.lastUpkeepHour) {
    const hours = hourIndex - game.lastUpkeepHour;
    applyUpkeep(game, hours);
    game.lastUpkeepHour = hourIndex;
  }

  spawnPassengers(game, dt);
  updateVehicles(game, dt);
  updatePassengers(game, dt);

  game._histAcc = (game._histAcc || 0) + dt;
  if (game._histAcc >= 1.2) {
    game._histAcc = 0;
    sampleHistory(game);
  }
  return game;
}

export function getStationState(game, nodeId) {
  return game.stations[nodeId] || null;
}

export function vehicleWorldPos(game, vehicleId) {
  for (const line of game.lines) {
    const v = line.vehicles.find((x) => x.id === vehicleId);
    if (!v) continue;
    if (v.x != null) return { x: v.x, y: v.y, vehicle: v, line };
    const path = vehiclePath(line);
    const pos = pointAlongPath(path, v.dist);
    return { x: pos.x, y: pos.y, vehicle: v, line };
  }
  return null;
}

export function averageWait(game) {
  if (!game.stats.waitCount) return 0;
  return game.stats.waitSum / game.stats.waitCount;
}

export function onTimeRate(game) {
  if (!game.stats.tripsTimed) return 1;
  return game.stats.onTime / game.stats.tripsTimed;
}
