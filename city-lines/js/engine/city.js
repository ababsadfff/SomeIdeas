import { MAP_SIZE, ZONE_LABELS } from "./constants.js";
import { mulberry32, pick, randInt } from "./rng.js";

const ROAD_ROWS = [4, 9, 14, 19, 24, 29];
const ROAD_COLS = [4, 9, 14, 19, 24, 29];
const BRIDGE_ROWS = [9, 19, 29];

const NAME_A = ["江", "滨", "南", "北", "东", "西", "青", "柳", "石", "云", "月", "星"];
const NAME_B = ["岸", "湾", "桥", "巷", "园", "坊", "里", "门", "渡", "埠", "街", "庭"];
const HUB_NAMES = {
  commercial: ["中央商务", "金融街", "会展中心", "滨江广场"],
  cultural: ["大学城", "博物馆", "图书馆", "艺术园区"],
  residential: ["梧桐里", "春晖苑", "江湾社区", "柳岸家园"],
  waterfront: ["客运码头", "渔人码头", "南岸渡口", "北岸渡口"],
};

function riverCenter(y, preset, size) {
  const mid = size / 2;
  if (preset === "archipelago") {
    return mid + Math.sin(y * 0.27) * 4.6 + Math.sin(y * 0.71) * 1.8;
  }
  if (preset === "twoshore") {
    return mid + Math.sin(y * 0.22) * 3.2;
  }
  return mid + Math.sin(y * 0.33) * 4.8 + Math.cos(y * 0.11) * 1.2;
}

function riverWidth(y, preset) {
  if (preset === "archipelago") return 3.4 + Math.sin(y * 0.4) * 0.6;
  if (preset === "twoshore") return 2.5;
  return 2.15 + Math.sin(y * 0.5) * 0.25;
}

function inBounds(x, y, size) {
  return x >= 0 && y >= 0 && x < size && y < size;
}

function neighbors4(x, y) {
  return [
    [x + 1, y],
    [x - 1, y],
    [x, y + 1],
    [x, y - 1],
  ];
}

function tileKey(x, y) {
  return `${x},${y}`;
}

export function nodeIdFor(x, y) {
  return `n_${x}_${y}`;
}

function makeTile(x, y) {
  return {
    x,
    y,
    terrain: "grass",
    zone: null,
    road: false,
    water: false,
    bridge: false,
    pier: false,
    park: false,
    building: null,
    nodeId: null,
  };
}

function isWaterLike(tile) {
  return tile.water && !tile.bridge;
}

function markWater(tiles, preset, size) {
  for (let y = 0; y < size; y++) {
    const c = riverCenter(y, preset, size);
    const w = riverWidth(y, preset);
    for (let x = 0; x < size; x++) {
      if (Math.abs(x + 0.5 - c) <= w) {
        tiles[y][x].water = true;
        tiles[y][x].terrain = "water";
      }
    }
  }

  if (preset === "archipelago") {
    const islands = [
      { x: 15, y: 8, r: 2.3 },
      { x: 18, y: 16, r: 2.6 },
      { x: 14, y: 24, r: 2.2 },
    ];
    for (const isle of islands) {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const dx = x + 0.5 - isle.x;
          const dy = y + 0.5 - isle.y;
          if (dx * dx + dy * dy <= isle.r * isle.r && tiles[y][x].water) {
            tiles[y][x].water = false;
            tiles[y][x].terrain = "grass";
            tiles[y][x].island = true;
          }
        }
      }
    }
  }
}

function markRoads(tiles, size) {
  for (const y of ROAD_ROWS) {
    if (y >= size) continue;
    for (let x = 1; x < size - 1; x++) {
      const t = tiles[y][x];
      if (t.water) {
        if (BRIDGE_ROWS.includes(y)) {
          t.bridge = true;
          t.road = true;
          t.water = false;
          t.terrain = "bridge";
        }
      } else {
        t.road = true;
        t.terrain = "road";
      }
    }
  }

  for (const x of ROAD_COLS) {
    if (x >= size) continue;
    for (let y = 1; y < size - 1; y++) {
      const t = tiles[y][x];
      if (!t.water && !t.bridge) {
        t.road = true;
        t.terrain = t.terrain === "bridge" ? "bridge" : "road";
      }
    }
  }

  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const t = tiles[y][x];
      if (t.water || t.road || t.bridge) continue;
      const nearWater = neighbors4(x, y).some(([nx, ny]) => {
        if (!inBounds(nx, ny, size)) return false;
        return tiles[ny][nx].water;
      });
      if (nearWater) {
        t.road = true;
        t.terrain = "road";
        t.waterfrontRoad = true;
      }
    }
  }

  for (const y of BRIDGE_ROWS) {
    for (let x = 1; x < size - 1; x++) {
      if (!tiles[y][x].bridge) continue;
      for (const [nx, ny] of neighbors4(x, y)) {
        if (!inBounds(nx, ny, size)) continue;
        const n = tiles[ny][nx];
        if (!n.water && !n.bridge) {
          n.road = true;
          if (n.terrain !== "bridge") n.terrain = "road";
        }
      }
    }
  }
}

function markPiers(tiles, size, rng) {
  const candidates = [];
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const t = tiles[y][x];
      if (t.water || t.bridge) continue;
      const waterN = neighbors4(x, y).filter(([nx, ny]) => inBounds(nx, ny, size) && tiles[ny][nx].water);
      if (waterN.length === 0) continue;
      candidates.push(t);
    }
  }

  const piers = [];
  let last = -99;
  candidates.sort((a, b) => a.y - b.y || a.x - b.x);
  for (const t of candidates) {
    if (t.y - last < 2 && rng() < 0.55) continue;
    if (rng() < 0.28 && piers.length > 6) continue;
    t.pier = true;
    t.terrain = "pier";
    t.zone = "waterfront";
    t.road = true;
    piers.push(t);
    last = t.y;
  }

  if (piers.length < 6) {
    for (const t of candidates) {
      if (t.pier) continue;
      t.pier = true;
      t.terrain = "pier";
      t.zone = "waterfront";
      t.road = true;
      piers.push(t);
      if (piers.length >= 8) break;
    }
  }
  return piers;
}

function zoneFor(x, y, size, preset, tiles) {
  const t = tiles[y][x];
  if (t.pier) return "waterfront";
  if (t.park) return "park";

  const cx = size / 2;
  const cy = size / 2;
  const leftCbd = preset === "twoshore" ? { x: 8, y: 15 } : { x: 22, y: 15 };
  const rightCbd = { x: 23, y: 16 };
  const campus = preset === "archipelago" ? { x: 8, y: 22 } : { x: 8, y: 8 };

  const dLeft = Math.hypot(x - leftCbd.x, y - leftCbd.y);
  const dRight = Math.hypot(x - rightCbd.x, y - rightCbd.y);
  const dCampus = Math.hypot(x - campus.x, y - campus.y);
  const dCenter = Math.hypot(x - cx, y - cy);

  if (preset === "twoshore") {
    if (dLeft < 5.2 || dRight < 5.2) return "commercial";
  } else if (dRight < 5.4) {
    return "commercial";
  }

  if (dCampus < 4.6) return "cultural";
  if (t.waterfrontRoad || t.island) return "waterfront";
  if (dCenter > 11) return "residential";
  if (x < 12) return "residential";
  return y > 22 ? "residential" : "cultural";
}

function paintZonesAndBuildings(tiles, size, preset, rng) {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const t = tiles[y][x];
      if (t.water || t.bridge) continue;
      if (!t.zone) t.zone = zoneFor(x, y, size, preset, tiles);

      if (!t.road && !t.pier && rng() < 0.14) {
        t.park = true;
        t.zone = "park";
        t.terrain = "park";
        continue;
      }

      if (t.road || t.pier || t.park) continue;
      if (rng() < 0.22) continue;

      const zone = t.zone;
      let height = 1;
      let color = "#c9b59a";
      if (zone === "commercial") {
        height = randInt(rng, 3, 7);
        color = pick(rng, ["#8ea0b5", "#6f849c", "#9aafc4", "#5d738c"]);
      } else if (zone === "cultural") {
        height = randInt(rng, 2, 4);
        color = pick(rng, ["#c4a882", "#b08968", "#d2b48c", "#a67c52"]);
      } else if (zone === "waterfront") {
        height = randInt(rng, 1, 3);
        color = pick(rng, ["#d8c3a5", "#cbb392", "#e0d0b6"]);
      } else {
        height = randInt(rng, 1, 3);
        color = pick(rng, ["#d7c4a8", "#c9b08c", "#e2d2b8", "#bfa888"]);
      }

      t.building = {
        height,
        color,
        windows: height >= 2,
        roof: zone === "commercial" ? "#4d5d70" : "#8a5a3c",
      };
      t.terrain = "building";
    }
  }
}

function stationName(tile, rng, counters) {
  const zone = tile.zone || "residential";
  if (tile.pier) {
    const list = HUB_NAMES.waterfront;
    const name = list[counters.pier % list.length];
    counters.pier += 1;
    return `${name}${counters.pier}`;
  }
  if (tile.road && ROAD_ROWS.includes(tile.y) && ROAD_COLS.includes(tile.x)) {
    const list = HUB_NAMES[zone] || HUB_NAMES.residential;
    const name = list[counters.hub % list.length];
    counters.hub += 1;
    return name;
  }
  return `${pick(rng, NAME_A)}${pick(rng, NAME_B)}站`;
}

function placeNodes(tiles, size, rng) {
  const nodes = [];
  const counters = { pier: 0, hub: 0 };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const t = tiles[y][x];
      const intersection = t.road && ROAD_ROWS.includes(y) && ROAD_COLS.includes(x) && !t.water;
      const pier = t.pier;
      const riverside = t.waterfrontRoad && y % 3 === 0;
      if (!intersection && !pier && !riverside) continue;
      if (t.water && !t.bridge) continue;

      const id = nodeIdFor(x, y);
      const kind = pier ? "pier" : intersection ? "hub" : "road";
      const node = {
        id,
        x,
        y,
        kind,
        zone: t.zone,
        name: stationName(t, rng, counters),
        modes: pier ? ["ferry", "bus"] : ["bus", "tram"],
      };
      if (pier) node.modes = ["ferry", "bus"];
      t.nodeId = id;
      nodes.push(node);
    }
  }
  return nodes;
}

function collectBuildings(tiles, size) {
  const buildings = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const t = tiles[y][x];
      if (!t.building) continue;
      buildings.push({
        x,
        y,
        zone: t.zone,
        height: t.building.height,
      });
    }
  }
  return buildings;
}

export function generateCity(presetId = "riverside", seed) {
  const preset = presetId || "riverside";
  const size = MAP_SIZE;
  const actualSeed = seed == null ? 1107 : seed >>> 0;
  const rng = mulberry32(actualSeed);
  const tiles = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) row.push(makeTile(x, y));
    tiles.push(row);
  }

  markWater(tiles, preset, size);
  markRoads(tiles, size);
  const pierTiles = markPiers(tiles, size, rng);
  paintZonesAndBuildings(tiles, size, preset, rng);
  const nodes = placeNodes(tiles, size, rng);
  const buildings = collectBuildings(tiles, size);

  const nodeById = {};
  for (const n of nodes) nodeById[n.id] = n;

  return {
    preset,
    seed: actualSeed,
    width: size,
    height: size,
    tiles,
    nodes,
    nodeById,
    buildings,
    pierCount: pierTiles.length,
    zoneLabels: ZONE_LABELS,
  };
}

export function tileAt(city, x, y) {
  if (!inBounds(x, y, city.width)) return null;
  return city.tiles[y][x];
}

export function isRoadPassable(tile) {
  if (!tile) return false;
  return Boolean(tile.road || tile.bridge || tile.pier);
}

export function isWaterPassable(tile) {
  if (!tile) return false;
  return Boolean(tile.water);
}

export function nearestNode(city, x, y, filter) {
  let best = null;
  let bestD = Infinity;
  for (const n of city.nodes) {
    if (filter && !filter(n)) continue;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

export function nodesWithin(city, x, y, radius) {
  return city.nodes.filter((n) => Math.hypot(n.x - x, n.y - y) <= radius);
}

export { tileKey, neighbors4, inBounds, isWaterLike };
