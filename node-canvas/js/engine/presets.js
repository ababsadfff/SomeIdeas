/**
 * 内置预设工作流：完整连线 + 中文原理解析。
 */

import { Graph } from "./dag.js";
import { defaultParams } from "./catalog.js";

function add(graph, type, x, y, params = {}) {
  return graph.addNode(type, x, y, { ...defaultParams(type), ...params });
}

function wire(graph, a, ap, b, bp) {
  const res = graph.connect(a.id, ap, b.id, bp);
  if (!res.ok) throw new Error(res.message);
}

export const PRESETS = [
  {
    id: "cel-lineart",
    title: "赛璐珞插画线稿",
    summary: "先拉开色彩，再色阶合并，最后用边缘当墨线。",
    explanation:
      "这条链路模仿赛璐珞动画：色彩调整提高饱和度与对比，让色块更干净；赛璐珞节点把连续色调量化成少量色阶（Posterize），再用 Sobel 梯度找出轮廓并压成深色墨线。你可以单独查看每个节点的缩略图，理解「上色」和「描线」是两步经典算法，而不是模型推理。",
    build() {
      const g = new Graph();
      const src = add(g, "input.sample", 40, 80, { sample: "landscape" });
      const color = add(g, "color.adjust", 280, 60, { brightness: 6, contrast: 1.18, saturation: 1.35, hue: 0 });
      const cel = add(g, "style.cel", 520, 80, { levels: 4, edge: 0.52, ink: 18 });
      const out = add(g, "output.preview", 780, 90);
      wire(g, src, "image", color, "image");
      wire(g, color, "image", cel, "image");
      wire(g, cel, "image", out, "image");
      return g;
    },
  },
  {
    id: "newsprint",
    title: "复古报纸网点",
    summary: "先提高对比，再按亮度铺印刷圆点。",
    explanation:
      "报纸印刷无法直接印连续灰度，只能用大小不同的圆点模拟明暗。本预设先用色阶节点压暗中间调、抬高对比，再进入网点半调：每个小格子统计平均亮度，暗处画大点、亮处画小点。放大查看缩略图，就能看到点阵如何组成画面。",
    build() {
      const g = new Graph();
      const src = add(g, "input.sample", 40, 90, { sample: "landscape" });
      const color = add(g, "color.adjust", 290, 70, { brightness: 8, contrast: 1.28, saturation: 0.15, hue: 0 });
      const levels = add(g, "color.levels", 540, 70, { inBlack: 12, inWhite: 242, gamma: 1.05, curve: "s", invert: false });
      const ht = add(g, "style.halftone", 790, 90, { cell: 5 });
      const out = add(g, "output.preview", 1040, 100);
      wire(g, src, "image", color, "image");
      wire(g, color, "image", levels, "image");
      wire(g, levels, "image", ht, "image");
      wire(g, ht, "image", out, "image");
      return g;
    },
  },
  {
    id: "dither-poster",
    title: "像素抖动海报",
    summary: "缩小像素网格，误差扩散后再放大回海报尺寸。",
    explanation:
      "抖动用有限颜色假装出更多层次。先把图缩小，让每个像素变成可见色块；Floyd–Steinberg 把量化误差扩散到邻近像素，比简单阈值更细腻。最后用邻近采样放大，保留硬边像素感。可把抖动算法切换成有序 Bayer，对比规则纹理与扩散噪声的差别。",
    build() {
      const g = new Graph();
      const src = add(g, "input.sample", 40, 120, { sample: "geometric" });
      const small = add(g, "geom.resize", 290, 40, { width: 80, height: 50, method: "bilinear" });
      const dither = add(g, "style.dither", 540, 120, { mode: "floyd", levels: 3 });
      const big = add(g, "geom.resize", 790, 40, { width: 320, height: 200, method: "nearest" });
      const out = add(g, "output.preview", 1040, 120);
      wire(g, src, "image", small, "image");
      wire(g, small, "image", dither, "image");
      wire(g, dither, "image", big, "image");
      wire(g, big, "image", out, "image");
      return g;
    },
  },
  {
    id: "soft-glow",
    title: "高对比柔光滤镜",
    summary: "模糊副本与原图 Overlay 混合，再拉对比。",
    explanation:
      "柔光并不是「加一层白雾」这么简单。先复制原图做高斯模糊，得到低频光晕；再用 Overlay 把模糊层叠回清晰底图——暗部更暗、亮部更亮，同时保留部分细节。径向遮罩让效果集中在画面中心。最后用色彩调整略提对比。整条链路都是卷积、混合与遮罩这些经典运算。",
    build() {
      const g = new Graph();
      const src = add(g, "input.sample", 30, 140, { sample: "landscape" });
      const blur = add(g, "filter.blur", 260, 40, { mode: "gaussian", radius: 4 });
      const mask = add(g, "mask.radial", 260, 250, { cx: 0.5, cy: 0.48, radius: 0.5, softness: 0.28, invert: false });
      const blend = add(g, "blend.layer", 520, 120, { mode: "overlay", opacity: 0.82 });
      const color = add(g, "color.adjust", 760, 120, { brightness: 4, contrast: 1.22, saturation: 1.12, hue: 0 });
      const out = add(g, "output.preview", 1000, 140);
      wire(g, src, "image", blur, "image");
      wire(g, src, "image", mask, "image");
      wire(g, src, "image", blend, "base");
      wire(g, blur, "image", blend, "overlay");
      wire(g, mask, "mask", blend, "mask");
      wire(g, blend, "image", color, "image");
      wire(g, color, "image", out, "image");
      return g;
    },
  },
];

export function getPreset(id) {
  return PRESETS.find((p) => p.id === id) || null;
}

export function buildPreset(id) {
  const preset = getPreset(id);
  if (!preset) return null;
  return { preset, graph: preset.build() };
}

export function starterGraph() {
  return buildPreset("cel-lineart").graph;
}
