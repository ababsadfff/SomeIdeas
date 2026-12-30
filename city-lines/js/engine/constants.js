export const SAVE_VERSION = 1;

export const MAP_SIZE = 32;

export const MODES = {
  bus: {
    id: "bus",
    name: "公交",
    stopCost: 70,
    segmentCost: 28,
    vehicleCost: 160,
    vehicleUpkeep: 5,
    stopUpkeep: 1.5,
    capacity: 26,
    speed: 2.15,
    fare: 2,
    color: "#2f7de1",
  },
  tram: {
    id: "tram",
    name: "有轨电车",
    stopCost: 160,
    segmentCost: 78,
    vehicleCost: 420,
    vehicleUpkeep: 14,
    stopUpkeep: 4,
    capacity: 64,
    speed: 3.35,
    fare: 3,
    color: "#d4542c",
  },
  ferry: {
    id: "ferry",
    name: "渡轮",
    stopCost: 220,
    segmentCost: 46,
    vehicleCost: 480,
    vehicleUpkeep: 16,
    stopUpkeep: 5,
    capacity: 42,
    speed: 1.85,
    fare: 4,
    color: "#1a9a8a",
  },
};

export const LINE_COLORS = [
  "#e24b3b",
  "#2f7de1",
  "#1a9a8a",
  "#d4a017",
  "#8b5cf6",
  "#e07a2f",
  "#2f9e44",
  "#c2255c",
  "#0b7285",
  "#5c4d3c",
];

export const PRESETS = {
  riverside: {
    id: "riverside",
    name: "滨江新城",
    seed: 1107,
    blurb: "一条蜿蜒河道切开新城，两岸靠桥梁与渡轮相连。",
  },
  twoshore: {
    id: "twoshore",
    name: "双岸都会",
    seed: 2241,
    blurb: "两岸都有商务核心，高峰通勤压力更大。",
  },
  archipelago: {
    id: "archipelago",
    name: "群岛港湾",
    seed: 3399,
    blurb: "港湾中散布小岛，渡轮是跨岛出行的关键。",
  },
};

export const STARTING_CASH = 7200;
export const WALK_SPEED = 1.15;
export const TRANSFER_WALK_TILES = 2.4;
export const ACCESS_WALK_TILES = 6.8;
export const DWELL_SECONDS = 0.85;
export const GAME_MINUTES_PER_SECOND = 2;
export const WALK_ONLY_MAX = 3.2;

export const ZONE_LABELS = {
  residential: "住宅区",
  commercial: "商务区",
  cultural: "文教区",
  waterfront: "码头",
  park: "公园",
};
