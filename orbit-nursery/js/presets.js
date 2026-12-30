import {
  G,
  addBody,
  applyCircularOrbit,
  createWorld,
  resetIds,
  setTwoBodyCircular,
} from "./physics.js";

function star(partial) {
  return { type: "star", style: "solar", color: "#ffd27a", ...partial };
}

function planet(partial) {
  return { type: "planet", ...partial };
}

function moon(partial) {
  return { type: "moon", ...partial };
}

function asteroid(partial) {
  return { type: "asteroid", ...partial };
}

export const PRESETS = [
  {
    id: "binary-waltz",
    name: "双星华尔兹",
    blurb: "两颗质量相近的恒星绕共同质心旋转，拖出金色与玫红的光轨。",
    build() {
      resetIds(1);
      const world = createWorld({
        bodies: [
          star({
            id: 1,
            name: "赤曜",
            mass: 700,
            radius: 16,
            x: -70,
            y: 0,
            style: "crimson",
            color: "#ff8aa0",
          }),
          star({
            id: 2,
            name: "苍曜",
            mass: 700,
            radius: 16,
            x: 70,
            y: 0,
            style: "azure",
            color: "#8ad7ff",
          }),
        ],
      });
      setTwoBodyCircular(world.bodies[0], world.bodies[1], G, 1);
      return world;
    },
  },
  {
    id: "mini-solar",
    name: "迷你太阳系",
    blurb: "一颗暖阳带着海洋、熔岩、环带与冰原行星缓缓公转。",
    build() {
      resetIds(1);
      const world = createWorld({
        bodies: [
          star({ id: 1, name: "暖阳", mass: 1400, radius: 24, x: 0, y: 0, style: "solar" }),
          planet({
            id: 2,
            name: "沧澜",
            mass: 2.4,
            radius: 7.2,
            x: 120,
            y: 0,
            style: "ocean",
            color: "#5ec8ff",
          }),
          planet({
            id: 3,
            name: "赤炉",
            mass: 2.8,
            radius: 8.2,
            x: 0,
            y: 200,
            style: "lava",
            color: "#ff7a45",
          }),
          planet({
            id: 4,
            name: "环歌",
            mass: 3.2,
            radius: 9.0,
            x: -300,
            y: 0,
            style: "ringed",
            color: "#e7c98a",
          }),
          planet({
            id: 5,
            name: "霜见",
            mass: 2.2,
            radius: 6.6,
            x: 40,
            y: -430,
            style: "ice",
            color: "#c9f3ff",
          }),
        ],
      });
      const sun = world.bodies[0];
      applyCircularOrbit(world.bodies[1], sun, G, 1);
      applyCircularOrbit(world.bodies[2], sun, G, 1);
      applyCircularOrbit(world.bodies[3], sun, G, 1);
      applyCircularOrbit(world.bodies[4], sun, G, 1);
      return world;
    },
  },
  {
    id: "moon-court",
    name: "卫星环绕",
    blurb: "行星带着一颗小卫星绕恒星巡游，适合观察层级轨道。",
    build() {
      resetIds(1);
      const world = createWorld({
        bodies: [
          star({ id: 1, name: "庭灯", mass: 1400, radius: 22, x: 0, y: 0 }),
          planet({
            id: 2,
            name: "青丘",
            mass: 78,
            radius: 11,
            x: 210,
            y: 0,
            style: "forest",
            color: "#7ddea0",
          }),
          moon({
            id: 3,
            name: "珠儿",
            mass: 0.8,
            radius: 3.2,
            x: 234,
            y: 0,
            style: "luna",
            color: "#efe6ff",
          }),
        ],
      });
      applyCircularOrbit(world.bodies[1], world.bodies[0], G, 1);
      applyCircularOrbit(world.bodies[2], world.bodies[1], G, 1);
      return world;
    },
  },
  {
    id: "gravity-assist",
    name: "彗星擦掠",
    blurb: "一颗高速小行星擦过巨行星，被引力甩向更远的深空。",
    build() {
      resetIds(1);
      const world = createWorld({
        bodies: [
          star({ id: 1, name: "远灯", mass: 1250, radius: 21, x: 0, y: 0 }),
          planet({
            id: 2,
            name: "津梁",
            mass: 70,
            radius: 12,
            x: 210,
            y: 0,
            style: "ringed",
            color: "#f0c27a",
          }),
          asteroid({
            id: 3,
            name: "羽矢",
            mass: 0.3,
            radius: 2.8,
            x: 40,
            y: -250,
            vx: 18,
            vy: 10,
            style: "iron",
            color: "#d9c2a3",
          }),
        ],
      });
      applyCircularOrbit(world.bodies[1], world.bodies[0], G, 1);
      return world;
    },
  },
  {
    id: "trojan-garden",
    name: "特洛伊花园",
    blurb: "巨行星两侧点缀着小行星群，像一座缓慢旋转的花圃。",
    build() {
      resetIds(1);
      const world = createWorld({
        bodies: [
          star({ id: 1, name: "园心", mass: 1350, radius: 22, x: 0, y: 0 }),
          planet({
            id: 2,
            name: "守望",
            mass: 40,
            radius: 11.5,
            x: 210,
            y: 0,
            style: "ocean",
            color: "#67b7ff",
          }),
        ],
      });
      applyCircularOrbit(world.bodies[1], world.bodies[0], G, 1);
      const extras = [
        { name: "芽一", ang: Math.PI / 3, rad: 210 },
        { name: "芽三", ang: -Math.PI / 3, rad: 210 },
        { name: "尘环", ang: 2.55, rad: 292 },
      ];
      extras.forEach((item, i) => {
        const body = addBody(world, {
          type: "asteroid",
          name: item.name,
          mass: 0.22,
          radius: 2.4,
          x: Math.cos(item.ang) * item.rad,
          y: Math.sin(item.ang) * item.rad,
          style: i % 2 ? "iron" : "rock",
        });
        applyCircularOrbit(body, world.bodies[0], G, 1);
      });
      return world;
    },
  },
];

export function listPresets() {
  return PRESETS.map(({ id, name, blurb }) => ({ id, name, blurb }));
}

export function loadPreset(id) {
  const preset = PRESETS.find((p) => p.id === id);
  if (!preset) throw new Error(`未知预设: ${id}`);
  return preset.build();
}
