import { SAVE_VERSION } from "./constants.js";
import { createGame, rebuildLineGeometry } from "./sim.js";

export function serializeGame(game) {
  return {
    version: SAVE_VERSION,
    preset: game.preset,
    seed: game.seed,
    sandbox: Boolean(game.sandbox),
    cash: game.cash,
    minutes: game.minutes,
    speed: game.speed,
    paused: Boolean(game.paused),
    nextIds: { ...game.nextIds },
    lines: game.lines.map((line) => ({
      id: line.id,
      name: line.name,
      mode: line.mode,
      color: line.color,
      stops: [...line.stops],
      vehicleCount: line.vehicles.length,
    })),
    stats: JSON.parse(JSON.stringify(game.stats)),
    tutorialDone: Boolean(game.tutorialDone),
  };
}

export function serializeGameJson(game) {
  return JSON.stringify(serializeGame(game), null, 2);
}

export function deserializeGame(data) {
  const raw = typeof data === "string" ? JSON.parse(data) : data;
  if (!raw || typeof raw !== "object") {
    throw new Error("无效的存档数据");
  }
  const game = createGame({
    preset: raw.preset || "riverside",
    seed: raw.seed,
    sandbox: Boolean(raw.sandbox),
    cash: raw.cash,
    skipStarter: true,
  });
  game.minutes = raw.minutes ?? game.minutes;
  game.speed = raw.speed ?? 1;
  game.paused = Boolean(raw.paused);
  game.tutorialDone = Boolean(raw.tutorialDone);
  if (raw.nextIds) game.nextIds = { ...game.nextIds, ...raw.nextIds };
  if (raw.stats) game.stats = { ...game.stats, ...raw.stats, history: raw.stats.history || [] };

  game.lines = [];
  for (const saved of raw.lines || []) {
    const line = {
      id: saved.id,
      name: saved.name,
      mode: saved.mode,
      color: saved.color,
      stops: [...(saved.stops || [])],
      segments: [],
      vehicles: [],
    };
    rebuildLineGeometry(game, line);
    game.lines.push(line);
    const count = saved.vehicleCount || 0;
    for (let i = 0; i < count; i++) {
      spawnLoadedVehicle(game, line, i);
    }
  }
  game.graphDirty = true;
  return game;
}

function spawnLoadedVehicle(game, line, index) {
  const id = `v_${game.nextIds.vehicle++}`;
  const total = line.totalLength || 1;
  const offset = line.vehicles.length === 0 ? 0 : (total / Math.max(1, (line.vehicles.length + 1))) * index;
  line.vehicles.push({
    id,
    lineId: line.id,
    mode: line.mode,
    dist: offset % Math.max(total, 0.01),
    dir: index % 2 === 0 ? 1 : -1,
    dwell: 0,
    passengers: [],
    capacity: 0,
    delay: 0,
    trips: 0,
  });
}
