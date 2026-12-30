/**
 * 按拓扑顺序执行节点图。缺输入时该节点不产出，下游跳过。
 */

import { getNodeDef } from "./catalog.js";
import {
  blendImages,
  blurFilter,
  celShade,
  colorAdjust,
  ditherFilter,
  halftone,
  levelsAdjust,
  lumaMask,
  radialMask,
  resizeFilter,
  sharpenFilter,
  sobelEdges,
} from "./filters.js";
import { cloneImage } from "./image.js";
import { makePlaceholder, makeSample } from "./samples.js";

export function evaluateNode(node, inputs, ctx = {}) {
  const p = node.params || {};
  switch (node.type) {
    case "input.sample":
      return { image: makeSample(p.sample || "landscape") };
    case "input.upload": {
      const uploaded = ctx.uploads?.[node.id];
      return { image: uploaded ? cloneImage(uploaded) : makePlaceholder() };
    }
    case "color.adjust":
      return inputs.image ? { image: colorAdjust(inputs.image, p) } : {};
    case "color.levels":
      return inputs.image ? { image: levelsAdjust(inputs.image, p) } : {};
    case "geom.resize":
      return inputs.image ? { image: resizeFilter(inputs.image, p) } : {};
    case "filter.blur":
      return inputs.image ? { image: blurFilter(inputs.image, p) } : {};
    case "filter.sharpen":
      return inputs.image ? { image: sharpenFilter(inputs.image, p) } : {};
    case "filter.sobel":
      return inputs.image ? { image: sobelEdges(inputs.image, p) } : {};
    case "style.cel":
      return inputs.image ? { image: celShade(inputs.image, p) } : {};
    case "style.halftone":
      return inputs.image ? { image: halftone(inputs.image, p) } : {};
    case "style.dither":
      return inputs.image ? { image: ditherFilter(inputs.image, p) } : {};
    case "mask.luma":
      return inputs.image ? { mask: lumaMask(inputs.image, p) } : {};
    case "mask.radial":
      return inputs.image ? { mask: radialMask(inputs.image, p) } : {};
    case "blend.layer":
      if (!inputs.base && !inputs.overlay) return {};
      return {
        image: blendImages(inputs.base || inputs.overlay, inputs.overlay || inputs.base, p, inputs.mask || null),
      };
    case "output.preview":
      return inputs.image ? { image: cloneImage(inputs.image) } : {};
    default:
      return {};
  }
}

export function collectInputs(graph, node, outputs) {
  const def = getNodeDef(node.type);
  const inputs = {};
  if (!def) return inputs;
  for (const port of def.inputs) {
    const edge = graph.edges.find((e) => e.to === node.id && e.toPort === port.id);
    if (!edge) continue;
    const src = outputs.get(edge.from);
    if (!src) continue;
    const value = src[edge.fromPort] || src.image || src.mask;
    if (value) inputs[port.id] = value;
  }
  return inputs;
}

export function primaryImage(result) {
  if (!result) return null;
  return result.image || result.mask || null;
}

export function executeGraph(graph, ctx = {}) {
  const sort = graph.topologicalSort();
  if (!sort.ok) {
    return {
      ok: false,
      code: "cycle",
      message: sort.message,
      cycleNodes: sort.cycleNodes,
      outputs: new Map(),
      order: sort.order,
    };
  }
  const outputs = new Map();
  const errors = [];
  for (const id of sort.order) {
    const node = graph.getNode(id);
    if (!node) continue;
    try {
      const inputs = collectInputs(graph, node, outputs);
      outputs.set(id, evaluateNode(node, inputs, ctx));
    } catch (err) {
      errors.push({ id, message: String(err && err.message ? err.message : err) });
      outputs.set(id, {});
    }
  }
  return { ok: errors.length === 0, outputs, order: sort.order, errors, cycleNodes: [] };
}

export function findOutputImage(graph, execResult) {
  const outputNodes = graph.nodes.filter((n) => n.type === "output.preview");
  for (const n of outputNodes) {
    const img = primaryImage(execResult.outputs.get(n.id));
    if (img) return { node: n, image: img };
  }
  return { node: outputNodes[0] || null, image: null };
}

export function findSourceImage(graph, execResult) {
  const inputs = graph.nodes.filter((n) => n.type === "input.sample" || n.type === "input.upload");
  for (const n of inputs) {
    const img = primaryImage(execResult.outputs.get(n.id));
    if (img) return img;
  }
  return null;
}
