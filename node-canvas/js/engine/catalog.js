/**
 * 节点类型目录：端口、默认参数、中文名称。
 */

export const PORT_KIND = {
  image: "image",
  mask: "mask",
};

export const NODE_CATALOG = {
  "input.sample": {
    type: "input.sample",
    title: "内置示例图",
    category: "输入节点",
    hint: "程序生成的测试图，无需上传。",
    inputs: [],
    outputs: [{ id: "image", label: "图像", kind: "image" }],
    defaults: { sample: "landscape" },
    params: [
      {
        key: "sample",
        label: "示例",
        type: "select",
        options: [
          { value: "landscape", label: "动漫风景" },
          { value: "portrait", label: "肖像剪影" },
          { value: "geometric", label: "几何工作室" },
        ],
      },
    ],
  },
  "input.upload": {
    type: "input.upload",
    title: "本地图片",
    category: "输入节点",
    hint: "仅在浏览器本地读取，图片不会上传。",
    inputs: [],
    outputs: [{ id: "image", label: "图像", kind: "image" }],
    defaults: { fileName: "" },
    params: [{ key: "fileName", label: "文件", type: "file" }],
  },
  "color.adjust": {
    type: "color.adjust",
    title: "色彩调整",
    category: "色彩与几何",
    hint: "亮度、对比度、饱和度、色相。",
    inputs: [{ id: "image", label: "图像", kind: "image" }],
    outputs: [{ id: "image", label: "图像", kind: "image" }],
    defaults: { brightness: 0, contrast: 1, saturation: 1, hue: 0 },
    params: [
      { key: "brightness", label: "亮度", type: "range", min: -80, max: 80, step: 1 },
      { key: "contrast", label: "对比度", type: "range", min: 0.2, max: 2.4, step: 0.05 },
      { key: "saturation", label: "饱和度", type: "range", min: 0, max: 2.5, step: 0.05 },
      { key: "hue", label: "色相", type: "range", min: -180, max: 180, step: 1 },
    ],
  },
  "color.levels": {
    type: "color.levels",
    title: "色阶 / 曲线",
    category: "色彩与几何",
    hint: "输入黑白场、伽马，可选 S 曲线与反相。",
    inputs: [{ id: "image", label: "图像", kind: "image" }],
    outputs: [{ id: "image", label: "图像", kind: "image" }],
    defaults: { inBlack: 0, inWhite: 255, gamma: 1, invert: false, curve: "linear" },
    params: [
      { key: "inBlack", label: "输入黑场", type: "range", min: 0, max: 200, step: 1 },
      { key: "inWhite", label: "输入白场", type: "range", min: 55, max: 255, step: 1 },
      { key: "gamma", label: "伽马", type: "range", min: 0.2, max: 3, step: 0.05 },
      {
        key: "curve",
        label: "曲线",
        type: "select",
        options: [
          { value: "linear", label: "线性" },
          { value: "s", label: "S 曲线" },
        ],
      },
      { key: "invert", label: "反相", type: "checkbox" },
    ],
  },
  "geom.resize": {
    type: "geom.resize",
    title: "缩放尺寸",
    category: "色彩与几何",
    hint: "双线性适合照片，邻近采样适合像素风。",
    inputs: [{ id: "image", label: "图像", kind: "image" }],
    outputs: [{ id: "image", label: "图像", kind: "image" }],
    defaults: { width: 160, height: 100, method: "bilinear" },
    params: [
      { key: "width", label: "宽度", type: "range", min: 16, max: 640, step: 1 },
      { key: "height", label: "高度", type: "range", min: 16, max: 400, step: 1 },
      {
        key: "method",
        label: "采样",
        type: "select",
        options: [
          { value: "bilinear", label: "双线性" },
          { value: "nearest", label: "邻近（像素）" },
        ],
      },
    ],
  },
  "filter.blur": {
    type: "filter.blur",
    title: "模糊",
    category: "滤波与边缘",
    hint: "高斯模糊或均值模糊。",
    inputs: [{ id: "image", label: "图像", kind: "image" }],
    outputs: [{ id: "image", label: "图像", kind: "image" }],
    defaults: { mode: "gaussian", radius: 2 },
    params: [
      {
        key: "mode",
        label: "类型",
        type: "select",
        options: [
          { value: "gaussian", label: "高斯模糊" },
          { value: "mean", label: "均值模糊" },
        ],
      },
      { key: "radius", label: "半径", type: "range", min: 1, max: 10, step: 1 },
    ],
  },
  "filter.sharpen": {
    type: "filter.sharpen",
    title: "锐化",
    category: "滤波与边缘",
    hint: "反锐化掩模：原图减去模糊后再叠加。",
    inputs: [{ id: "image", label: "图像", kind: "image" }],
    outputs: [{ id: "image", label: "图像", kind: "image" }],
    defaults: { amount: 1.2 },
    params: [{ key: "amount", label: "强度", type: "range", min: 0, max: 3, step: 0.05 }],
  },
  "filter.sobel": {
    type: "filter.sobel",
    title: "Sobel 边缘",
    category: "滤波与边缘",
    hint: "用 Sobel 算子估计梯度幅值。",
    inputs: [{ id: "image", label: "图像", kind: "image" }],
    outputs: [{ id: "image", label: "图像", kind: "image" }],
    defaults: { strength: 1.2, invert: false },
    params: [
      { key: "strength", label: "强度", type: "range", min: 0.2, max: 3, step: 0.05 },
      { key: "invert", label: "反相（线稿）", type: "checkbox" },
    ],
  },
  "style.cel": {
    type: "style.cel",
    title: "赛璐珞卡通化",
    category: "插画风格化",
    hint: "色阶海报化后再叠加边缘墨线。",
    inputs: [{ id: "image", label: "图像", kind: "image" }],
    outputs: [{ id: "image", label: "图像", kind: "image" }],
    defaults: { levels: 4, edge: 0.45, ink: 22 },
    params: [
      { key: "levels", label: "色阶数", type: "range", min: 2, max: 10, step: 1 },
      { key: "edge", label: "墨线强度", type: "range", min: 0, max: 1, step: 0.05 },
      { key: "ink", label: "墨色深度", type: "range", min: 0, max: 60, step: 1 },
    ],
  },
  "style.halftone": {
    type: "style.halftone",
    title: "网点半调",
    category: "插画风格化",
    hint: "按单元格平均亮度绘制圆点，模拟印刷网点。",
    inputs: [{ id: "image", label: "图像", kind: "image" }],
    outputs: [{ id: "image", label: "图像", kind: "image" }],
    defaults: { cell: 6 },
    params: [{ key: "cell", label: "网点间距", type: "range", min: 3, max: 14, step: 1 }],
  },
  "style.dither": {
    type: "style.dither",
    title: "抖动",
    category: "插画风格化",
    hint: "有序 Bayer 抖动或 Floyd–Steinberg 误差扩散。",
    inputs: [{ id: "image", label: "图像", kind: "image" }],
    outputs: [{ id: "image", label: "图像", kind: "image" }],
    defaults: { mode: "floyd", levels: 2 },
    params: [
      {
        key: "mode",
        label: "算法",
        type: "select",
        options: [
          { value: "ordered", label: "有序抖动" },
          { value: "floyd", label: "Floyd–Steinberg" },
        ],
      },
      { key: "levels", label: "色级数", type: "range", min: 2, max: 6, step: 1 },
    ],
  },
  "mask.luma": {
    type: "mask.luma",
    title: "亮度遮罩",
    category: "遮罩与混合",
    hint: "按亮度生成遮罩，可设阈值与软边。",
    inputs: [{ id: "image", label: "图像", kind: "image" }],
    outputs: [{ id: "mask", label: "遮罩", kind: "mask" }],
    defaults: { threshold: 128, softness: 28, invert: false },
    params: [
      { key: "threshold", label: "阈值", type: "range", min: 0, max: 255, step: 1 },
      { key: "softness", label: "软边", type: "range", min: 0, max: 80, step: 1 },
      { key: "invert", label: "反相", type: "checkbox" },
    ],
  },
  "mask.radial": {
    type: "mask.radial",
    title: "径向遮罩",
    category: "遮罩与混合",
    hint: "从中心向外衰减的圆形遮罩。",
    inputs: [{ id: "image", label: "图像（取尺寸）", kind: "image" }],
    outputs: [{ id: "mask", label: "遮罩", kind: "mask" }],
    defaults: { cx: 0.5, cy: 0.5, radius: 0.42, softness: 0.22, invert: false },
    params: [
      { key: "cx", label: "中心 X", type: "range", min: 0, max: 1, step: 0.01 },
      { key: "cy", label: "中心 Y", type: "range", min: 0, max: 1, step: 0.01 },
      { key: "radius", label: "半径", type: "range", min: 0.05, max: 1.2, step: 0.01 },
      { key: "softness", label: "软边", type: "range", min: 0.02, max: 0.8, step: 0.01 },
      { key: "invert", label: "反相", type: "checkbox" },
    ],
  },
  "blend.layer": {
    type: "blend.layer",
    title: "图层混合",
    category: "遮罩与混合",
    hint: "Normal / Multiply / Screen / Overlay / Add，可调不透明度与遮罩。",
    inputs: [
      { id: "base", label: "底图", kind: "image" },
      { id: "overlay", label: "叠图", kind: "image" },
      { id: "mask", label: "遮罩", kind: "mask", optional: true },
    ],
    outputs: [{ id: "image", label: "图像", kind: "image" }],
    defaults: { mode: "overlay", opacity: 0.75 },
    params: [
      {
        key: "mode",
        label: "混合模式",
        type: "select",
        options: [
          { value: "normal", label: "正常 Normal" },
          { value: "multiply", label: "正片叠底 Multiply" },
          { value: "screen", label: "滤色 Screen" },
          { value: "overlay", label: "叠加 Overlay" },
          { value: "add", label: "相加 Add" },
        ],
      },
      { key: "opacity", label: "不透明度", type: "range", min: 0, max: 1, step: 0.01 },
    ],
  },
  "output.preview": {
    type: "output.preview",
    title: "输出预览",
    category: "输出节点",
    hint: "最终结果，可导出 PNG。",
    inputs: [{ id: "image", label: "图像", kind: "image" }],
    outputs: [],
    defaults: {},
    params: [],
  },
};

export const NODE_ORDER = Object.keys(NODE_CATALOG);

export function getNodeDef(type) {
  return NODE_CATALOG[type] || null;
}

export function defaultParams(type) {
  const def = getNodeDef(type);
  return def ? { ...def.defaults } : {};
}

export function categories() {
  const map = new Map();
  for (const type of NODE_ORDER) {
    const def = NODE_CATALOG[type];
    if (!map.has(def.category)) map.set(def.category, []);
    map.get(def.category).push(def);
  }
  return map;
}

export function portsCompatible(fromKind, toKind) {
  if (fromKind === toKind) return true;
  // 遮罩是单通道可视化图像，允许与图像端口互通，便于学习连线。
  if ((fromKind === "image" && toKind === "mask") || (fromKind === "mask" && toKind === "image")) {
    return true;
  }
  return false;
}
