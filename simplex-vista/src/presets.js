import { cloneProblem } from "./engine.js";

function constraint(id, a, b, c, label, enabled = true) {
  return { id, a, b, c, enabled, label };
}

export const PRESETS = [
  {
    id: "production",
    name: "生产排产最大化",
    summary: "两种产品争夺工时与原料，目标是利润最大。",
    problem: {
      version: 1,
      name: "生产排产最大化",
      sense: "max",
      objective: { x: 3, y: 5 },
      constraints: [
        constraint("p1", 1, 0, 4, "x 上限"),
        constraint("p2", 0, 2, 12, "工艺时间"),
        constraint("p3", 3, 2, 18, "原料限额"),
        constraint("p4", -1, 0, 0, "x ≥ 0"),
        constraint("p5", 0, -1, 0, "y ≥ 0"),
      ],
    },
  },
  {
    id: "polygon",
    name: "多边形多拐点",
    summary: "可行域是多顶点凸多边形，单纯形法需要多次枢轴。",
    problem: {
      version: 1,
      name: "多边形多拐点",
      sense: "max",
      objective: { x: 2.2, y: 3.4 },
      constraints: [
        constraint("g1", 1, 0, 7, "东界"),
        constraint("g2", 0, 1, 6.5, "北界"),
        constraint("g3", 1, 1, 10, "东北斜切"),
        constraint("g4", -1, 2, 8, "西北斜切"),
        constraint("g5", -1, 0, 0, "x ≥ 0"),
        constraint("g6", 0, -1, 0, "y ≥ 0"),
        constraint("g7", 2, -1, 10, "东南斜切"),
      ],
    },
  },
  {
    id: "degenerate",
    name: "退化 / 多重最优解",
    summary: "目标等值线与最优边平行，整条边都是最优解。",
    problem: {
      version: 1,
      name: "退化 / 多重最优解",
      sense: "max",
      objective: { x: 1, y: 1 },
      constraints: [
        constraint("d1", 1, 1, 6, "最优平行边"),
        constraint("d2", 1, 0, 5, "x 上限"),
        constraint("d3", 0, 1, 5, "y 上限"),
        constraint("d4", -1, 0, 0, "x ≥ 0"),
        constraint("d5", 0, -1, 0, "y ≥ 0"),
        constraint("d6", 1, 1, 6, "重合冗余边", true),
      ],
    },
  },
  {
    id: "infeasible",
    name: "无可行域演示",
    summary: "互相矛盾的半平面使可行域为空。",
    problem: {
      version: 1,
      name: "无可行域演示",
      sense: "max",
      objective: { x: 1, y: 1 },
      constraints: [
        constraint("i1", 1, 1, 2, "x + y ≤ 2"),
        constraint("i2", -1, -1, -5, "x + y ≥ 5"),
        constraint("i3", -1, 0, 0, "x ≥ 0"),
        constraint("i4", 0, -1, 0, "y ≥ 0"),
      ],
    },
  },
  {
    id: "unbounded",
    name: "无界域演示",
    summary: "可行域向第一象限无限延伸，目标可任意增大。",
    problem: {
      version: 1,
      name: "无界域演示",
      sense: "max",
      objective: { x: 1.2, y: 1 },
      constraints: [
        constraint("u1", -1, 0, 0, "x ≥ 0"),
        constraint("u2", 0, -1, 0, "y ≥ 0"),
        constraint("u3", -1, 1, 2, "y ≤ x + 2"),
      ],
    },
  },
];

export function getPreset(id) {
  const found = PRESETS.find((p) => p.id === id) || PRESETS[0];
  return cloneProblem(found.problem);
}

export function defaultProblem() {
  return getPreset("production");
}
