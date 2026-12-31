import { TreeError } from "./errors.js";

const EXPLICIT_SKIP = new Set(["children", "links"]);

let nextId = 1;

function freshId() {
  const id = `n${nextId}`;
  nextId += 1;
  return id;
}

export function resetIds() {
  nextId = 1;
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isExplicitTree(value) {
  return isPlainObject(value) && typeof value.name === "string" && Array.isArray(value.children);
}

function isNamedRecord(value) {
  return isPlainObject(value) && typeof value.name === "string";
}

function primitiveKind(value) {
  if (value === null) return "null";
  return typeof value;
}

function displayNameForItem(item, index) {
  if (isPlainObject(item)) {
    for (const key of ["name", "id", "title", "label", "tag"]) {
      if (typeof item[key] === "string" && item[key]) return item[key];
      if (typeof item[key] === "number") return String(item[key]);
    }
  }
  return `[${index}]`;
}

function encodeSegment(name) {
  return String(name).replaceAll("/", "%2F");
}

function joinPath(parentPath, name) {
  if (!parentPath || parentPath === "/") return `/${encodeSegment(name)}`;
  return `${parentPath}/${encodeSegment(name)}`;
}

function makeNode({ name, kind, value = null, attrs = {}, parent = null }) {
  const path = parent ? joinPath(parent.path, name) : `/${encodeSegment(name)}`;
  return {
    id: freshId(),
    name: String(name),
    kind,
    value,
    attrs: { ...attrs },
    children: [],
    parent,
    path,
    depth: parent ? parent.depth + 1 : 0,
    links: [],
  };
}

function copyPrimitiveAttrs(target, source) {
  if (!isPlainObject(source)) return;
  for (const [key, value] of Object.entries(source)) {
    if (EXPLICIT_SKIP.has(key)) continue;
    if (key === "name" && target.attrs.name != null) continue;
    if (value === null || ["string", "number", "boolean"].includes(typeof value)) {
      target.attrs[key] = value;
    }
  }
}

function attachLink(node, rel, target) {
  if (!rel || !target) return;
  node.links.push({
    rel: String(rel),
    targetId: target.id,
    targetPath: target.path,
    targetName: target.name,
  });
}

function indexByIdAndPath(root) {
  const byId = new Map();
  const byPath = new Map();
  const byName = new Map();
  walk(root, (node) => {
    byId.set(node.id, node);
    byPath.set(node.path, node);
    if (node.attrs.id != null) byId.set(String(node.attrs.id), node);
    const list = byName.get(node.name) || [];
    list.push(node);
    byName.set(node.name, list);
  });
  return { byId, byPath, byName };
}

function resolveTarget(token, index) {
  if (token == null) return null;
  const raw = String(token);
  if (index.byId.has(raw)) return index.byId.get(raw);
  if (index.byPath.has(raw)) return index.byPath.get(raw);
  if (raw.startsWith("#/")) {
    const pointer = `/${raw.slice(2)}`;
    if (index.byPath.has(pointer)) return index.byPath.get(pointer);
  }
  if (raw.startsWith("/")) {
    if (index.byPath.has(raw)) return index.byPath.get(raw);
    const suffix = [...index.byPath.keys()].find((path) => path.endsWith(raw));
    if (suffix) return index.byPath.get(suffix);
  }
  const named = index.byName.get(raw);
  if (named && named.length === 1) return named[0];
  return null;
}

function collectPendingLinks(node, source) {
  const pending = [];
  if (!isPlainObject(source)) return pending;
  if (Array.isArray(source.links)) {
    for (const link of source.links) {
      if (!link) continue;
      if (typeof link === "string") pending.push({ rel: "link", to: link });
      else pending.push({ rel: link.rel || link.type || "link", to: link.to || link.target || link.href });
    }
  }
  if (typeof source.$ref === "string") pending.push({ rel: "$ref", to: source.$ref });
  if (typeof source.href === "string" && source.href.startsWith("#")) {
    pending.push({ rel: "href", to: source.href });
  }
  if (typeof source.for === "string") pending.push({ rel: "for", to: source.for });
  if (source.manager != null) pending.push({ rel: "manager", to: source.manager });
  if (source.managerId != null) pending.push({ rel: "manager", to: source.managerId });
  if (source.symlink != null) pending.push({ rel: "symlink", to: source.symlink });
  node._pendingLinks = pending;
  return pending;
}

function convertValue(value, name, parent) {
  if (isNamedRecord(value)) {
    const node = makeNode({
      name: value.name || name,
      kind: value.type || value.tag || value.kind || "node",
      value: value.value ?? value.text ?? null,
      parent,
    });
    copyPrimitiveAttrs(node, value);
    if (value.id != null) node.attrs.id = value.id;
    collectPendingLinks(node, value);
    if (Array.isArray(value.children)) {
      for (const child of value.children) {
        const childName = isNamedRecord(child)
          ? child.name
          : displayNameForItem(child, node.children.length);
        node.children.push(convertValue(child, childName, node));
      }
    } else {
      for (const [key, child] of Object.entries(value)) {
        if (key === "name" || key === "links" || key === "$ref" || key === "children") continue;
        if (child !== null && typeof child === "object") {
          node.children.push(convertValue(child, key, node));
        }
      }
    }
    return node;
  }

  if (Array.isArray(value)) {
    const node = makeNode({
      name,
      kind: "array",
      value: null,
      attrs: { type: "array", length: value.length },
      parent,
    });
    value.forEach((item, index) => {
      node.children.push(convertValue(item, displayNameForItem(item, index), node));
    });
    return node;
  }

  if (isPlainObject(value)) {
    const node = makeNode({
      name,
      kind: value.type || value.tag || "object",
      value: null,
      parent,
    });
    copyPrimitiveAttrs(node, value);
    collectPendingLinks(node, value);
    for (const [key, child] of Object.entries(value)) {
      if (key === "links" || key === "$ref") continue;
      node.children.push(convertValue(child, key, node));
    }
    return node;
  }

  return makeNode({
    name,
    kind: primitiveKind(value),
    value,
    attrs: { type: primitiveKind(value), value },
    parent,
  });
}

function repath(node, parent) {
  node.parent = parent;
  node.depth = parent ? parent.depth + 1 : 0;
  node.path = parent ? joinPath(parent.path, node.name) : `/${encodeSegment(node.name)}`;
  for (const child of node.children) repath(child, node);
}

export function walk(node, visit) {
  visit(node);
  for (const child of node.children) walk(child, visit);
}

export function descendants(node, includeSelf = false) {
  const out = [];
  walk(node, (current) => {
    if (includeSelf || current !== node) out.push(current);
  });
  return out;
}

export function ancestors(node, includeSelf = false) {
  const out = [];
  let current = includeSelf ? node : node.parent;
  while (current) {
    out.push(current);
    current = current.parent;
  }
  return out;
}

export function serializeNode(node, { includeChildren = false } = {}) {
  const payload = {
    id: node.id,
    name: node.name,
    kind: node.kind,
    path: node.path,
    depth: node.depth,
    value: node.value,
    attrs: { ...node.attrs },
    childCount: node.children.length,
    links: node.links.map((link) => ({ ...link })),
  };
  if (includeChildren) {
    payload.children = node.children.map((child) => serializeNode(child, { includeChildren: true }));
  }
  return payload;
}

export function jsonToTree(data, options = {}) {
  resetIds();
  if (data === undefined) {
    throw new TreeError("无法把空值转换成树。");
  }

  const rootName = options.rootName || (isNamedRecord(data) ? data.name : "根");
  const root = convertValue(data, rootName, null);
  if (root.name !== rootName) {
    root.name = rootName;
  }
  repath(root, null);

  const index = indexByIdAndPath(root);
  walk(root, (node) => {
    const pending = node._pendingLinks || [];
    delete node._pendingLinks;
    for (const item of pending) {
      const target = resolveTarget(item.to, index);
      if (target) attachLink(node, item.rel, target);
    }
  });

  const nodes = [];
  walk(root, (node) => nodes.push(node));
  return {
    root,
    nodes,
    byId: new Map(nodes.map((node) => [node.id, node])),
    byPath: new Map(nodes.map((node) => [node.path, node])),
  };
}

export function readProp(node, prop) {
  if (!prop || prop === "" || prop === "." || prop === "value") {
    if (node.value !== null && node.value !== undefined) return node.value;
    if (Object.prototype.hasOwnProperty.call(node.attrs, "value")) return node.attrs.value;
    return node.name;
  }
  if (prop === "name") return node.name;
  if (prop === "path") return node.path;
  if (prop === "depth") return node.depth;
  if (prop === "kind" || prop === "type") return node.attrs.type ?? node.kind;
  if (prop === "id") return node.attrs.id ?? node.id;
  if (prop === "leaf") return node.children.length === 0;
  if (prop === "childCount") return node.children.length;
  if (prop === "size") {
    if (node.attrs.size != null) return node.attrs.size;
    if (typeof node.value === "string") return node.value.length;
    if (Array.isArray(node.value)) return node.value.length;
    return node.children.length;
  }
  if (Object.prototype.hasOwnProperty.call(node.attrs, prop)) return node.attrs[prop];
  const child = node.children.find((item) => item.name === prop);
  if (child) {
    if (child.value !== null && child.value !== undefined) return child.value;
    if (child.attrs.value !== undefined) return child.attrs.value;
    return child.name;
  }
  return undefined;
}

export function nodeLabel(node) {
  if (node.value !== null && node.value !== undefined && node.children.length === 0) {
    return `${node.name}: ${String(node.value)}`;
  }
  return node.name;
}
