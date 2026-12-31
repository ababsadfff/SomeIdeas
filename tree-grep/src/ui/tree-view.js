import { nodeLabel } from "../engine/tree.js";

function metaText(node) {
  const bits = [];
  if (node.attrs.type) bits.push(String(node.attrs.type));
  if (node.attrs.size != null) bits.push(`${node.attrs.size}`);
  if (node.attrs.role) bits.push(String(node.attrs.role));
  if (node.value !== null && node.value !== undefined && node.children.length === 0) {
    bits.push(String(node.value));
  }
  return bits.join(" · ");
}

export function renderTreeView(container, tree, state) {
  container.replaceChildren();
  if (!tree) return;

  const hit = new Set(state.matchedIds);
  const path = new Set(state.pathIds);

  function renderNode(node) {
    const wrap = document.createElement("div");
    wrap.className = "tree-node";
    wrap.dataset.id = node.id;

    const row = document.createElement("button");
    row.type = "button";
    row.className = "tree-row";
    if (hit.has(node.id)) row.classList.add("is-hit");
    if (path.has(node.id)) row.classList.add("is-path");
    if (state.selectedId === node.id) row.classList.add("is-selected");

    const twist = document.createElement("span");
    twist.className = "tree-twist";
    const collapsed = state.collapsed.has(node.id);
    twist.textContent = node.children.length ? (collapsed ? "▸" : "▾") : "·";

    const name = document.createElement("span");
    name.className = "tree-name";
    name.textContent = nodeLabel(node);

    const meta = document.createElement("span");
    meta.className = "tree-meta";
    meta.textContent = metaText(node);

    row.append(twist, name, meta);
    row.addEventListener("click", (event) => {
      event.stopPropagation();
      if (node.children.length && event.target === twist) {
        state.onToggle(node.id);
        return;
      }
      if (node.children.length && event.detail === 2) {
        state.onToggle(node.id);
        return;
      }
      state.onSelect(node.id);
    });
    twist.addEventListener("click", (event) => {
      event.stopPropagation();
      if (node.children.length) state.onToggle(node.id);
    });

    wrap.append(row);

    if (node.children.length && !collapsed) {
      const kids = document.createElement("div");
      kids.className = "tree-children";
      for (const child of node.children) kids.append(renderNode(child));
      wrap.append(kids);
    }
    return wrap;
  }

  container.append(renderNode(tree.root));
}

export function defaultCollapsed(tree, depthLimit = 2) {
  const collapsed = new Set();
  for (const node of tree.nodes) {
    if (node.depth >= depthLimit && node.children.length) collapsed.add(node.id);
  }
  return collapsed;
}

export function expandAncestors(tree, ids, collapsed) {
  const next = new Set(collapsed);
  for (const id of ids) {
    let node = tree.byId.get(id);
    while (node) {
      next.delete(node.id);
      node = node.parent;
    }
  }
  return next;
}
