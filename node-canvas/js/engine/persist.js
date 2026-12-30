/**
 * 节点图 JSON 序列化 / 校验。浏览器侧再写入文件或 localStorage。
 */

import { getNodeDef } from "./catalog.js";
import { Graph } from "./dag.js";

export const GRAPH_FORMAT = "node-canvas-graph";
export const GRAPH_VERSION = 1;
export const STORAGE_PREFIX = "node-canvas-slot-";

export function serializeGraph(graph, extras = {}) {
  const state = graph.toState();
  return {
    format: GRAPH_FORMAT,
    version: GRAPH_VERSION,
    savedAt: extras.savedAt || new Date().toISOString(),
    title: extras.title || "未命名工作流",
    uploads: extras.uploads || {},
    graph: state,
  };
}

export function stringifyGraph(graph, extras = {}) {
  return JSON.stringify(serializeGraph(graph, extras), null, 2);
}

export function validateDocument(doc) {
  if (!doc || typeof doc !== "object") {
    return { ok: false, message: "文件不是有效的 JSON 对象" };
  }
  if (doc.format !== GRAPH_FORMAT) {
    return { ok: false, message: "不是 Node Canvas 工作流文件" };
  }
  if (doc.version !== GRAPH_VERSION) {
    return { ok: false, message: `不支持的版本：${doc.version}` };
  }
  const g = doc.graph;
  if (!g || !Array.isArray(g.nodes) || !Array.isArray(g.edges)) {
    return { ok: false, message: "缺少节点或连线数据" };
  }
  const ids = new Set();
  for (const n of g.nodes) {
    if (!n || typeof n.id !== "string" || typeof n.type !== "string") {
      return { ok: false, message: "节点字段不完整" };
    }
    if (!getNodeDef(n.type)) {
      return { ok: false, message: `未知节点类型：${n.type}` };
    }
    if (ids.has(n.id)) return { ok: false, message: "存在重复节点 ID" };
    ids.add(n.id);
  }
  for (const e of g.edges) {
    if (!e || !ids.has(e.from) || !ids.has(e.to)) {
      return { ok: false, message: "连线引用了不存在的节点" };
    }
  }
  const graph = new Graph(g);
  if (graph.detectCycle()) {
    return { ok: false, message: "工作流含有循环依赖，已拒绝加载" };
  }
  return { ok: true, graph, uploads: doc.uploads || {}, title: doc.title || "" };
}

export function parseGraphJson(text) {
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    return { ok: false, message: "JSON 解析失败" };
  }
  return validateDocument(doc);
}

export function slotKey(slot) {
  const n = Number(slot);
  if (!Number.isInteger(n) || n < 1 || n > 5) {
    throw new Error("槽位编号须为 1–5");
  }
  return STORAGE_PREFIX + n;
}

export function roundTrip(graph, extras = {}) {
  const text = stringifyGraph(graph, extras);
  return parseGraphJson(text);
}
