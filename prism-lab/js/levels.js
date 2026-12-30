/**
 * Progressive puzzle definitions for Prism Lab.
 * Each level includes a known solution patch used by automated solvability tests.
 */

export const WORLD = { width: 1000, height: 680 };

export const LEVELS = [
  {
    id: 1,
    title: "第一束回光",
    topic: "反射定律",
    hint: "平面镜上，入射角等于反射角。拖动并旋转中央的平面镜，让水平光线折向正下方的接收器。法线两侧的夹角应当对称。",
    teach: "光线射到镜面时，反射角等于入射角，且二者分居法线两侧。",
    objects: [
      { id: "s1", type: "source", x: 70, y: 180, rotation: 0, color: "white", locked: true },
      { id: "m1", type: "mirror", x: 430, y: 180, length: 124, rotation: 0.18, locked: false },
      { id: "t1", type: "target", x: 430, y: 500, radius: 20, require: "any", locked: true },
    ],
    solution: { m1: { rotation: Math.PI / 4 } },
  },
  {
    id: 2,
    title: "双镜接力",
    topic: "多次反射",
    hint: "中间的挡板挡住了直射路径。用两面镜子把光线先引向下方，再折回水平，绕过障碍抵达右侧接收器。",
    teach: "多次反射可以把光送到直线视线之外，每一次仍遵守反射定律。",
    objects: [
      { id: "s1", type: "source", x: 70, y: 160, rotation: 0, color: "red", locked: true },
      { id: "b1", type: "blocker", x: 400, y: 280, length: 280, rotation: Math.PI / 2, locked: true },
      { id: "m1", type: "mirror", x: 280, y: 160, length: 112, rotation: 0.9, locked: false },
      { id: "m2", type: "mirror", x: 280, y: 500, length: 112, rotation: 0.2, locked: false },
      { id: "t1", type: "target", x: 860, y: 500, radius: 20, require: "red", locked: true },
    ],
    solution: {
      m1: { rotation: Math.PI / 4 },
      m2: { rotation: Math.PI / 4 },
    },
  },
  {
    id: 3,
    title: "玻璃砖平移",
    topic: "折射偏移",
    hint: "光线斜着穿过平行玻璃砖时，出射方向不变，但会发生侧向平移。旋转玻璃砖，让平移后的绿光对准接收器。可在右侧微调折射率 n。",
    teach: "斯涅尔定律：n₁ sinθ₁ = n₂ sinθ₂。平行界面使出射光线与入射光线平行，但位置错开。",
    objects: [
      { id: "s1", type: "source", x: 60, y: 300, rotation: 0, color: "green", locked: true },
      {
        id: "g1",
        type: "glass",
        x: 340,
        y: 300,
        w: 90,
        h: 200,
        rotation: 0,
        n: 1.52,
        cauchyB: 0.014,
        locked: false,
      },
      { id: "t1", type: "target", x: 860, y: 319, radius: 16, require: "green", locked: true },
    ],
    solution: { g1: { rotation: 0.55 } },
  },
  {
    id: 4,
    title: "全反射棱镜",
    topic: "全反射",
    hint: "直角棱镜里，光线以 45° 射向斜边。当入射角大于临界角 arcsin(1/n) 时，光不再射出，而是全部反射。旋转棱镜，让蓝光向上进入接收器。",
    teach: "从光密介质射向光疏介质且入射角超过临界角时，发生全反射。",
    objects: [
      { id: "s1", type: "source", x: 70, y: 220, rotation: 0, color: "blue", locked: true },
      {
        id: "p1",
        type: "prism",
        prismKind: "right",
        x: 320,
        y: 220,
        size: 150,
        rotation: 0.7,
        n: 1.52,
        dispersion: false,
        locked: false,
      },
      { id: "t1", type: "target", x: 370, y: 70, radius: 20, require: "blue", locked: true },
    ],
    solution: { p1: { rotation: 0 } },
  },
  {
    id: 5,
    title: "凸透镜焦点",
    topic: "会聚透镜",
    hint: "平行光束经过凸透镜后会聚到焦点。拖动透镜，让五条光线同时落入小小的接收器。焦距会随折射率 n 改变。",
    teach: "薄透镜把平行于主轴的光线折向焦点；焦距 f ≈ R / [2(n−1)]。",
    objects: [
      {
        id: "s1",
        type: "source",
        x: 70,
        y: 320,
        rotation: 0,
        color: "red",
        rayCount: 5,
        aperture: 90,
        spread: 0,
        locked: true,
      },
      {
        id: "l1",
        type: "lens",
        lensKind: "convex",
        x: 300,
        y: 320,
        length: 150,
        rotation: Math.PI / 2,
        n: 1.5,
        curvature: 100,
        locked: false,
      },
      { id: "t1", type: "target", x: 460, y: 320, radius: 16, require: "red", minHits: 5, locked: true },
    ],
    solution: { l1: { x: 360, y: 320 } },
  },
  {
    id: 6,
    title: "滤色选光",
    topic: "滤色片",
    hint: "白光里混着红、绿、蓝。红色接收器只承认红光。把红色滤色片放到光路上，再用平面镜把滤过的红光送到接收器。",
    teach: "滤色片吸收不匹配的波段，只让特定颜色通过。",
    objects: [
      { id: "s1", type: "source", x: 70, y: 200, rotation: 0, color: "white", locked: true },
      {
        id: "f1",
        type: "filter",
        x: 180,
        y: 360,
        length: 92,
        rotation: Math.PI / 2,
        filterColor: "red",
        locked: false,
      },
      { id: "m1", type: "mirror", x: 480, y: 200, length: 112, rotation: 0.3, locked: false },
      { id: "t1", type: "target", x: 480, y: 500, radius: 20, require: "red", locked: true },
    ],
    solution: {
      f1: { x: 260, y: 200, rotation: Math.PI / 2 },
      m1: { rotation: Math.PI / 4 },
    },
  },
  {
    id: 7,
    title: "棱镜七色",
    topic: "色散",
    hint: "白光进入三棱镜后，不同波长的折射率不同，因而偏折角不同。旋转棱镜，让红、绿、蓝三色分别落入对应颜色的接收器。",
    teach: "色散来自 n(λ) 随波长变化：短波（蓝）通常比长波（红）偏折更大。",
    objects: [
      { id: "s1", type: "source", x: 60, y: 180, rotation: 0, color: "white", locked: true },
      {
        id: "p1",
        type: "prism",
        prismKind: "equilateral",
        x: 280,
        y: 200,
        size: 150,
        rotation: 0.02,
        n: 1.55,
        cauchyB: 0.024,
        locked: false,
      },
      { id: "tr", type: "target", x: 620, y: 449.6, radius: 16, require: "red", locked: true },
      { id: "tg", type: "target", x: 620, y: 478.4, radius: 16, require: "green", locked: true },
      { id: "tb", type: "target", x: 620, y: 520.5, radius: 16, require: "blue", locked: true },
    ],
    solution: { p1: { rotation: 0.25 } },
  },
  {
    id: 8,
    title: "凹透镜散开",
    topic: "发散透镜",
    hint: "凹透镜使平行光向外散开。调整透镜位置，让上下两条边缘光线分别击中两侧的接收器。",
    teach: "发散透镜的焦点为虚焦点，出射光线看起来像从虚焦点发出。",
    objects: [
      {
        id: "s1",
        type: "source",
        x: 70,
        y: 320,
        rotation: 0,
        color: "white",
        rayCount: 5,
        aperture: 70,
        spread: 0,
        locked: true,
      },
      {
        id: "l1",
        type: "lens",
        lensKind: "concave",
        x: 240,
        y: 168,
        length: 140,
        rotation: 1.2,
        n: 1.5,
        curvature: 80,
        locked: false,
      },
      { id: "t1", type: "target", x: 800, y: 193, radius: 20, require: "any", locked: true },
      { id: "t2", type: "target", x: 800, y: 447, radius: 20, require: "any", locked: true },
    ],
    solution: { l1: { x: 300, y: 320, rotation: Math.PI / 2 } },
  },
  {
    id: 9,
    title: "综合终章",
    topic: "综合光路",
    hint: "先转动平面镜，把白光折向下方送入三棱镜；再旋转棱镜，让色散后的红、绿、蓝分别命中三个彩色接收器。",
    teach: "真实光路常常串联反射、折射与色散。逐段检查入射角与出射方向即可解开。",
    objects: [
      { id: "s1", type: "source", x: 70, y: 120, rotation: 0, color: "white", locked: true },
      { id: "m1", type: "mirror", x: 220, y: 120, length: 112, rotation: 0.4, locked: false },
      {
        id: "p1",
        type: "prism",
        prismKind: "equilateral",
        x: 220,
        y: 340,
        size: 150,
        rotation: 0.05,
        n: 1.55,
        cauchyB: 0.024,
        locked: false,
      },
      { id: "tr", type: "target", x: 460, y: 641.3, radius: 15, require: "red", locked: true },
      { id: "tg", type: "target", x: 460, y: 615.3, radius: 15, require: "green", locked: true },
      { id: "tb", type: "target", x: 460, y: 586.1, radius: 15, require: "blue", locked: true },
    ],
    solution: {
      m1: { rotation: Math.PI / 4 },
      p1: { rotation: 0.25 },
    },
  },
];

export function getLevel(id) {
  return LEVELS.find((lv) => lv.id === id) || LEVELS[0];
}

export function cloneLevelObjects(level) {
  return level.objects.map((o) => ({ ...o }));
}

export function applyLevelSolution(level) {
  return cloneLevelObjects(level).map((o) =>
    level.solution[o.id] ? { ...o, ...level.solution[o.id] } : o
  );
}

export const SANDBOX_PRESET = [
  { id: "s1", type: "source", x: 80, y: 240, rotation: 0.08, color: "white" },
  {
    id: "p1",
    type: "prism",
    prismKind: "equilateral",
    x: 340,
    y: 280,
    size: 150,
    rotation: 0.2,
    n: 1.55,
    cauchyB: 0.024,
  },
  { id: "m1", type: "mirror", x: 220, y: 460, length: 130, rotation: 0.7 },
  {
    id: "l1",
    type: "lens",
    lensKind: "convex",
    x: 620,
    y: 200,
    length: 140,
    rotation: Math.PI / 2,
    n: 1.5,
    curvature: 96,
  },
  {
    id: "g1",
    type: "glass",
    x: 560,
    y: 430,
    w: 80,
    h: 150,
    rotation: 0.4,
    n: 1.5,
    cauchyB: 0.014,
  },
  {
    id: "f1",
    type: "filter",
    x: 760,
    y: 300,
    length: 90,
    rotation: Math.PI / 2,
    filterColor: "cyan",
  },
  { id: "b1", type: "blocker", x: 860, y: 180, length: 80, rotation: 0.2 },
  { id: "t1", type: "target", x: 900, y: 500, radius: 18, require: "any" },
];
