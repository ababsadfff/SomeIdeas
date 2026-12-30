import {
  G,
  addBody,
  applyCircularOrbit,
  centerOfMass,
  createWorld,
  findBody,
  orbitalDiagnostics,
  resetIds,
  setTwoBodyCircular,
  stepWorld,
} from "./physics.js";

function star(partial) {
  return { type: "star", style: "solar", color: "#ffd27a", ...partial };
}

function wrapAngle(delta) {
  let a = delta;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export const CHALLENGES = [
  {
    id: "stable-orbit",
    name: "稳定绕行",
    goal: "发射停泊的行星，让它围绕中央恒星完成至少一整圈稳定公转。轨道须保持束缚，且不能坠入恒星或飞出苗圃。",
    hint: "选中「待发行星」，点「圆轨道速度」，或沿切线方向拖出接近圆轨道的速度矢量。半径大约 170 时，速率大约 24。",
    success: "行星完成稳定公转，苗圃记录下第一圈花轨。",
    fail: "行星未能维持稳定绕行。试试更接近切线、速度更接近圆轨道的发射。",
  },
  {
    id: "binary-escort",
    name: "双星护航",
    goal: "在双星系统中放置一颗卫星或行星，让它在双星外侧安全巡航，坚持足够长时间且不被吞噬或抛射。",
    hint: "先缩小镜头，把卫星放在画面右侧、距质心约 460–560 的外侧，再点「圆轨道速度」。此时助手会绕双星质心给速度。不要放进两颗恒星中间。",
    success: "护航天体在双星外侧安然度过巡航窗口。",
    fail: "护航天体被吞噬、靠得太近，或被抛出双星系统。",
  },
  {
    id: "slingshot",
    name: "引力弹弓",
    goal: "拖拽探测器，借助巨行星的引力把它送进远处的粉色目标轨道区。探测器必须先靠近行星，再进入目标区。",
    hint: "让探测器从行星运动方向的后方擦过，借行星的公转速度把自己甩向目标区。可先暂停，观察预测弧线。",
    success: "探测器完成引力弹弓，准确进入目标轨道区。",
    fail: "探测器撞上恒星或行星，或飞出苗圃却没有进入目标区。",
  },
];

export function listChallenges() {
  return CHALLENGES.map((c) => ({ ...c }));
}

export function getChallenge(id) {
  const found = CHALLENGES.find((c) => c.id === id);
  if (!found) throw new Error(`未知挑战: ${id}`);
  return found;
}

export function createChallengeWorld(id) {
  resetIds(1);
  if (id === "stable-orbit") {
    const world = createWorld({
      bodies: [
        star({ id: 1, name: "育星", mass: 1200, radius: 20, x: 0, y: 0 }),
        {
          id: 2,
          type: "planet",
          name: "待发行星",
          mass: 10,
          radius: 7.5,
          x: 170,
          y: 0,
          vx: 0,
          vy: 0,
          style: "ocean",
          color: "#6ec8ff",
        },
      ],
    });
    return {
      world,
      state: createChallengeState(id, world),
    };
  }

  if (id === "binary-escort") {
    const world = createWorld({
      bodies: [
        star({
          id: 1,
          name: "赤双",
          mass: 640,
          radius: 15,
          x: -55,
          y: 0,
          style: "crimson",
          color: "#ff8aa0",
        }),
        star({
          id: 2,
          name: "苍双",
          mass: 640,
          radius: 15,
          x: 55,
          y: 0,
          style: "azure",
          color: "#8ad7ff",
        }),
      ],
    });
    setTwoBodyCircular(world.bodies[0], world.bodies[1], G, 1);
    return {
      world,
      state: createChallengeState(id, world),
    };
  }

  if (id === "slingshot") {
    const world = createWorld({
      bodies: [
        star({ id: 1, name: "航标", mass: 1200, radius: 20, x: 0, y: 0 }),
        {
          id: 2,
          type: "planet",
          name: "津梁",
          mass: 90,
          radius: 13,
          x: 200,
          y: 0,
          style: "ringed",
          color: "#f0c27a",
        },
        {
          id: 3,
          type: "asteroid",
          name: "探测器",
          mass: 0.28,
          radius: 3,
          x: -30,
          y: -250,
          vx: 0,
          vy: 0,
          style: "iron",
          color: "#ffe08a",
        },
      ],
    });
    applyCircularOrbit(world.bodies[1], world.bodies[0], G, 1);
    return {
      world,
      state: createChallengeState(id, world),
    };
  }

  throw new Error(`未知挑战: ${id}`);
}

export function createChallengeState(id, world) {
  const challenge = getChallenge(id);
  const base = {
    id,
    name: challenge.name,
    status: "playing",
    message: "挑战进行中，按提示完成目标。",
    progress: 0,
    elapsed: 0,
    starIds: world.bodies.filter((b) => b.type === "star").map((b) => b.id),
  };

  if (id === "stable-orbit") {
    const planet = world.bodies.find((b) => b.type === "planet");
    return {
      ...base,
      candidateId: planet ? planet.id : null,
      lastAngle: planet ? Math.atan2(planet.y, planet.x) : 0,
      swept: 0,
      minR: Infinity,
      maxR: 0,
      launched: false,
    };
  }

  if (id === "binary-escort") {
    return {
      ...base,
      candidateId: null,
      surviveNeed: 78,
      placed: false,
    };
  }

  if (id === "slingshot") {
    return {
      ...base,
      probeId: 3,
      planetId: 2,
      approached: false,
      target: { x: -340, y: 150, r: 46 },
      launched: false,
    };
  }

  return base;
}

function setResult(state, status, message, progress) {
  state.status = status;
  state.message = message;
  if (progress != null) state.progress = progress;
  return state;
}

export function noteChallengeBodies(world, state) {
  if (!state || state.status !== "playing") return state;
  if (state.id === "binary-escort" && !state.candidateId) {
    const extra = world.bodies.find((b) => !state.starIds.includes(b.id));
    if (extra) {
      state.candidateId = extra.id;
      state.placed = true;
      state.message = "护航天体已就位，开始巡航计时。";
    }
  }
  if (state.id === "stable-orbit" && !state.candidateId) {
    const extra = world.bodies.find((b) => b.type !== "star");
    if (extra) state.candidateId = extra.id;
  }
  return state;
}

export function evaluateChallenge(world, state, dt = 0) {
  if (!state || state.status !== "playing") return state;
  noteChallengeBodies(world, state);
  state.elapsed += dt;
  const challenge = getChallenge(state.id);

  if (state.id === "stable-orbit") {
    const star = world.bodies.find((b) => b.type === "star") || world.bodies[0];
    const body = state.candidateId ? findBody(world, state.candidateId) : null;
    if (!star) return setResult(state, "lost", challenge.fail, state.progress);
    if (!body) return setResult(state, "lost", "待发行星已与恒星合并。", 0);
    const speed = Math.hypot(body.vx - star.vx, body.vy - star.vy);
    if (speed > 1.2) state.launched = true;
    const dx = body.x - star.x;
    const dy = body.y - star.y;
    const r = Math.hypot(dx, dy);
    state.minR = Math.min(state.minR, r);
    state.maxR = Math.max(state.maxR, r);
    const angle = Math.atan2(dy, dx);
    if (state.launched) {
      state.swept += wrapAngle(angle - state.lastAngle);
    }
    state.lastAngle = angle;
    const diag = orbitalDiagnostics(body, star, world.G);
    const turns = Math.abs(state.swept) / (Math.PI * 2);
    state.progress = Math.max(0, Math.min(1, turns));
    if (r > 460) return setResult(state, "lost", "行星飞出了苗圃边界。", state.progress);
    if (state.launched && (state.maxR > 340 || state.minR < 48)) {
      return setResult(state, "lost", challenge.fail, state.progress);
    }
    if (state.launched && turns >= 1 && diag.bound && r > 60 && r < 300) {
      return setResult(state, "won", challenge.success, 1);
    }
    if (state.launched) {
      state.message = `已绕行 ${(turns * 100).toFixed(0)}% 圈，保持轨道稳定。`;
    }
    return state;
  }

  if (state.id === "binary-escort") {
    if (!state.candidateId) {
      state.message = challenge.goal;
      state.progress = 0;
      return state;
    }
    const body = findBody(world, state.candidateId);
    if (!body) return setResult(state, "lost", "护航天体已被恒星吞噬。", state.progress);
    const com = centerOfMass(world.bodies.filter((b) => state.starIds.includes(b.id)));
    const dist = Math.hypot(body.x - com.x, body.y - com.y);
    let nearest = Infinity;
    for (const star of world.bodies.filter((b) => state.starIds.includes(b.id))) {
      nearest = Math.min(nearest, Math.hypot(body.x - star.x, body.y - star.y));
    }
    state.progress = Math.max(0, Math.min(1, state.elapsed / state.surviveNeed));
    if (nearest < 42) return setResult(state, "lost", "护航天体靠双星太近，轨道失稳。", state.progress);
    if (dist > 820) return setResult(state, "lost", "护航天体被抛出双星系统。", state.progress);
    if (dist < 150) return setResult(state, "lost", "护航天体闯入双星内侧危险区。", state.progress);
    if (state.elapsed >= state.surviveNeed && dist > 180 && dist < 760) {
      return setResult(state, "won", challenge.success, 1);
    }
    state.message = `巡航中 ${Math.min(100, (state.progress * 100).toFixed(0))}% ，保持在双星外侧。`;
    return state;
  }

  if (state.id === "slingshot") {
    const probe = findBody(world, state.probeId);
    const planet = findBody(world, state.planetId);
    const star = world.bodies.find((b) => b.type === "star");
    if (!probe) return setResult(state, "lost", "探测器已与其他天体合并。", state.progress);
    const speed = Math.hypot(probe.vx, probe.vy);
    if (speed > 1) state.launched = true;
    if (planet) {
      const dPlanet = Math.hypot(probe.x - planet.x, probe.y - planet.y);
      if (dPlanet < 58) state.approached = true;
    }
    const dTarget = Math.hypot(probe.x - state.target.x, probe.y - state.target.y);
    const dStar = star ? Math.hypot(probe.x - star.x, probe.y - star.y) : 0;
    state.progress = state.approached ? Math.max(0.45, 1 - Math.min(1, dTarget / 420)) : Math.min(0.4, state.elapsed / 40);
    if (dStar > 620) return setResult(state, "lost", challenge.fail, state.progress);
    if (state.launched && dTarget <= state.target.r) {
      if (!state.approached) {
        return setResult(state, "lost", "探测器进入了目标区，但没有先靠近巨行星完成弹弓。", state.progress);
      }
      return setResult(state, "won", challenge.success, 1);
    }
    if (state.launched) {
      state.message = state.approached
        ? "已完成近行星飞掠，继续飞向目标轨道区。"
        : "探测器已发射，设法擦过巨行星。";
    }
    return state;
  }

  return state;
}

export function applyChallengeSolution(id, world, state) {
  if (id === "stable-orbit") {
    const star = world.bodies.find((b) => b.type === "star");
    const planet = findBody(world, state.candidateId) || world.bodies.find((b) => b.type === "planet");
    applyCircularOrbit(planet, star, world.G, 1);
    state.launched = true;
    return { world, state };
  }

  if (id === "binary-escort") {
    const escort = addBody(world, {
      type: "moon",
      name: "护航卫星",
      mass: 1.4,
      radius: 4,
      x: 510,
      y: 0,
      style: "mint",
      color: "#b8ffd9",
    });
    const com = centerOfMass(world.bodies.filter((b) => b.type === "star"));
    const fakePrimary = {
      x: com.x,
      y: com.y,
      vx: com.vx,
      vy: com.vy,
      mass: com.mass,
    };
    applyCircularOrbit(escort, fakePrimary, world.G, 1);
    state.candidateId = escort.id;
    state.placed = true;
    return { world, state };
  }

  if (id === "slingshot") {
    const probe = findBody(world, state.probeId);
    probe.vx = 19;
    probe.vy = 11;
    state.launched = true;
    return { world, state };
  }

  throw new Error(`未知挑战: ${id}`);
}

export function simulateChallenge(id, options = {}) {
  const dt = options.dt ?? 0.04;
  const maxTime = options.maxTime ?? 140;
  const { world, state } = createChallengeWorld(id);
  applyChallengeSolution(id, world, state);
  const steps = Math.ceil(maxTime / dt);
  for (let i = 0; i < steps; i++) {
    stepWorld(world, dt, 2);
    evaluateChallenge(world, state, dt);
    if (state.status !== "playing") break;
  }
  return { world, state };
}
