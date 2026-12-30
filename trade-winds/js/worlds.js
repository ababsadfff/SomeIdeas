import { DEG, KN_TO_MS } from "./math.js";

export const WORLD = { width: 1400, height: 1000, originX: 700, originY: 500 };

export function worldIslands(kind) {
  if (kind === "harbor") {
    return [
      { x: 36, y: 18, r: 62, name: "港心岛" },
      { x: -340, y: 250, r: 48, name: "西礁" },
      { x: 360, y: 210, r: 44, name: "东礁" },
    ];
  }
  if (kind === "isles") {
    return [
      { x: -230, y: -10, r: 52, name: "青屿" },
      { x: 268, y: 128, r: 54, name: "螺岛" },
      { x: 96, y: 286, r: 42, name: "沙洲" },
      { x: -96, y: -300, r: 36, name: "北礁" },
    ];
  }
  return [
    { x: -420, y: -260, r: 70, name: "远岛" },
    { x: 520, y: 310, r: 58, name: "外礁" },
  ];
}

export const LESSONS = [
  {
    id: "lesson-1",
    index: 1,
    title: "认识风向与调帆横风航行",
    subtitle: "第一课",
    briefing:
      "真风从北方吹来。先把帆脚索调到合适角度，让帆效升高，再保持横风航向，驶向黄色浮标。横风时船速通常最快。",
    world: "open",
    windFrom: 0,
    windKn: 12,
    start: { x: -20, y: 40, heading: 90 * DEG, sheet: 0.08, speed: 0.8 },
    marks: [
      { id: "m1", type: "buoy", x: 118, y: 40, r: 34, label: "1", color: "#f0c14a" },
    ],
  },
  {
    id: "lesson-2",
    index: 2,
    title: "迎风之字换舷 Tacking",
    subtitle: "第二课",
    briefing:
      "目标浮标在正上风，船无法直线顶风前进。请以接近 45°–50° 的迎风角左右换舷，走出之字航线，抵达上风标。",
    world: "open",
    windFrom: 0,
    windKn: 12,
    start: { x: 8, y: 70, heading: 50 * DEG, sheet: 0.28, speed: 1.4 },
    marks: [
      { id: "m1", type: "buoy", x: 0, y: -168, r: 36, label: "上风", color: "#f0c14a" },
    ],
  },
  {
    id: "lesson-3",
    index: 3,
    title: "顺风换舷 Jibing 与绕标",
    subtitle: "第三课",
    briefing:
      "顺风时船尾越过风向称为顺风换舷（Jibing）。先绕过下风第一标，再转向另一舷，绕过第二标。注意不要长时间正顺风失速。",
    world: "open",
    windFrom: 0,
    windKn: 13,
    start: { x: -16, y: -30, heading: 168 * DEG, sheet: 0.82, speed: 1.6 },
    marks: [
      { id: "m1", type: "buoy", x: 78, y: 168, r: 34, label: "1", color: "#f0c14a" },
      { id: "m2", type: "buoy", x: -96, y: 214, r: 34, label: "2", color: "#ef7b5a" },
    ],
  },
  {
    id: "lesson-4",
    index: 4,
    title: "综合三角航线",
    subtitle: "第四课",
    briefing:
      "完成一条迷你三角航线：先迎风抵达上风标，再横风驶向翼标，最后顺风回到终点。综合运用调帆、换舷与绕标。",
    world: "open",
    windFrom: 0,
    windKn: 12,
    start: { x: 0, y: 118, heading: 48 * DEG, sheet: 0.3, speed: 1.4 },
    marks: [
      { id: "w", type: "buoy", x: 0, y: -150, r: 36, label: "上风", color: "#f0c14a" },
      { id: "g", type: "buoy", x: 188, y: -16, r: 36, label: "翼标", color: "#5ec8c0" },
      { id: "f", type: "buoy", x: 0, y: 150, r: 38, label: "终点", color: "#ef7b5a" },
    ],
  },
];

export const RACES = [
  {
    id: "harbor",
    title: "港湾绕标赛",
    subtitle: "竞速一",
    briefing:
      "穿过起点门后，按顺序绕过港湾浮标，最后穿过终点门。计时从开赛开始，冲线即停表。",
    world: "harbor",
    windFrom: 0,
    windKn: 13,
    start: { x: -250, y: 36, heading: 88 * DEG, sheet: 0.45, speed: 1.8 },
    marks: [
      {
        id: "start",
        type: "gate",
        x: -196,
        y: -8,
        x2: -196,
        y2: 84,
        label: "起点",
        color: "#d9efe8",
      },
      { id: "b1", type: "buoy", x: -48, y: -168, r: 36, label: "1", color: "#f0c14a" },
      { id: "b2", type: "buoy", x: 176, y: -36, r: 36, label: "2", color: "#5ec8c0" },
      { id: "b3", type: "buoy", x: 168, y: 148, r: 36, label: "3", color: "#ef7b5a" },
      {
        id: "finish",
        type: "gate",
        x: -70,
        y: 132,
        x2: 10,
        y2: 188,
        label: "终点",
        color: "#f0c14a",
      },
    ],
  },
  {
    id: "triangle",
    title: "群岛三角赛",
    subtitle: "竞速二",
    briefing:
      "经典三角航线：上风标、翼标、下风标。岛屿会挡住直线航路，请提前转向并保持帆效。",
    world: "isles",
    windFrom: 0,
    windKn: 12,
    start: { x: -12, y: 132, heading: 48 * DEG, sheet: 0.32, speed: 1.5 },
    marks: [
      { id: "w", type: "buoy", x: 18, y: -156, r: 38, label: "上风", color: "#f0c14a" },
      { id: "g", type: "buoy", x: 198, y: -24, r: 38, label: "翼标", color: "#5ec8c0" },
      { id: "l", type: "buoy", x: -28, y: 156, r: 40, label: "终点", color: "#ef7b5a" },
    ],
  },
];

export const FREE_SAIL = {
  id: "free",
  title: "自由航行",
  world: "open",
  windFrom: 0,
  windKn: 12,
  start: { x: 0, y: 40, heading: 80 * DEG, sheet: 0.45, speed: 1.2 },
  marks: [
    { id: "a", type: "buoy", x: 220, y: -80, r: 26, label: "A", color: "#f0c14a" },
    { id: "b", type: "buoy", x: -180, y: -160, r: 26, label: "B", color: "#5ec8c0" },
    { id: "c", type: "buoy", x: 80, y: 220, r: 26, label: "C", color: "#ef7b5a" },
  ],
};

export function kn(n) {
  return n * KN_TO_MS;
}
