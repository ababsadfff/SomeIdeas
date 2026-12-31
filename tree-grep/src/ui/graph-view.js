const NODE_W = 132;
const NODE_H = 54;
const GAP_X = 36;
const GAP_Y = 18;

function layoutTree(node, collapsed, depth, cursor) {
  const visibleChildren = collapsed.has(node.id) ? [] : node.children;
  if (!visibleChildren.length) {
    const y = cursor.y;
    cursor.y += NODE_H + GAP_Y;
    return { node, x: depth * (NODE_W + GAP_X), y, children: [] };
  }
  const children = visibleChildren.map((child) => layoutTree(child, collapsed, depth + 1, cursor));
  const y = (children[0].y + children[children.length - 1].y) / 2;
  return { node, x: depth * (NODE_W + GAP_X), y, children };
}

function walkLayout(item, visit) {
  visit(item);
  for (const child of item.children) walkLayout(child, visit);
}

export function createGraphView(container) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("graph-svg");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "树状拓扑图");
  container.replaceChildren(svg);

  const camera = { x: 24, y: 24, scale: 1 };
  let dragging = false;
  let last = null;
  let pinch = null;
  let graphSize = { w: 0, h: 0 };

  function applyCamera() {
    svg.style.transform = `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})`;
    svg.style.transformOrigin = "0 0";
  }

  function fit() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height || !graphSize.w || !graphSize.h) return;
    const scale = Math.min(
      1.2,
      Math.max(0.22, Math.min((width - 20) / graphSize.w, (height - 20) / graphSize.h))
    );
    camera.scale = scale;
    camera.x = Math.max(8, (width - graphSize.w * scale) / 2);
    camera.y = Math.max(8, (height - graphSize.h * scale) / 2);
    applyCamera();
  }

  container.addEventListener("pointerdown", (event) => {
    if (event.target.closest(".graph-node")) return;
    dragging = true;
    last = { x: event.clientX, y: event.clientY };
    container.classList.add("is-panning");
    container.setPointerCapture(event.pointerId);
  });

  container.addEventListener("pointermove", (event) => {
    if (!dragging || !last) return;
    camera.x += event.clientX - last.x;
    camera.y += event.clientY - last.y;
    last = { x: event.clientX, y: event.clientY };
    applyCamera();
  });

  function endPan(event) {
    dragging = false;
    last = null;
    container.classList.remove("is-panning");
    if (event && container.hasPointerCapture?.(event.pointerId)) {
      container.releasePointerCapture(event.pointerId);
    }
  }

  container.addEventListener("pointerup", endPan);
  container.addEventListener("pointercancel", endPan);

  container.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const factor = event.deltaY > 0 ? 0.92 : 1.08;
      camera.scale = Math.min(2.4, Math.max(0.4, camera.scale * factor));
      applyCamera();
    },
    { passive: false }
  );

  container.addEventListener("touchstart", (event) => {
    if (event.touches.length === 2) {
      const [a, b] = event.touches;
      pinch = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    }
  });

  container.addEventListener("touchmove", (event) => {
    if (event.touches.length === 2 && pinch) {
      event.preventDefault();
      const [a, b] = event.touches;
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      camera.scale = Math.min(2.4, Math.max(0.4, camera.scale * (dist / pinch)));
      pinch = dist;
      applyCamera();
    }
  }, { passive: false });

  container.addEventListener("touchend", () => {
    pinch = null;
  });

  applyCamera();
  const observer = new ResizeObserver(() => fit());
  observer.observe(container);

  return {
    zoom(delta) {
      camera.scale = Math.min(2.4, Math.max(0.28, camera.scale + delta));
      applyCamera();
    },
    reset() {
      fit();
    },
    fit,
    render(tree, state) {
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      if (!tree) return;
      const layout = layoutTree(tree.root, state.collapsed, 0, { y: 0 });
      const positions = new Map();
      let maxX = 0;
      let maxY = 0;
      walkLayout(layout, (item) => {
        positions.set(item.node.id, item);
        maxX = Math.max(maxX, item.x + NODE_W);
        maxY = Math.max(maxY, item.y + NODE_H);
      });
      graphSize = { w: maxX + 40, h: maxY + 40 };
      svg.setAttribute("width", String(graphSize.w));
      svg.setAttribute("height", String(graphSize.h));
      svg.setAttribute("viewBox", `0 0 ${graphSize.w} ${graphSize.h}`);

      const hit = new Set(state.matchedIds);
      const path = new Set(state.pathIds);

      walkLayout(layout, (item) => {
        for (const child of item.children) {
          const edge = document.createElementNS("http://www.w3.org/2000/svg", "path");
          const x1 = item.x + NODE_W;
          const y1 = item.y + NODE_H / 2;
          const x2 = child.x;
          const y2 = child.y + NODE_H / 2;
          const mx = (x1 + x2) / 2;
          edge.setAttribute("d", `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`);
          edge.classList.add("graph-edge");
          if (path.has(item.node.id) && path.has(child.node.id)) edge.classList.add("is-path");
          svg.append(edge);
        }
      });

      for (const node of tree.nodes) {
        const from = positions.get(node.id);
        if (!from) continue;
        for (const link of node.links) {
          const to = positions.get(link.targetId);
          if (!to) continue;
          const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
          const x1 = from.x + NODE_W / 2;
          const y1 = from.y + NODE_H;
          const x2 = to.x + NODE_W / 2;
          const y2 = to.y;
          line.setAttribute("d", `M ${x1} ${y1} C ${x1} ${y1 + 28}, ${x2} ${y2 - 28}, ${x2} ${y2}`);
          line.classList.add("graph-link");
          svg.append(line);
        }
      }

      walkLayout(layout, (item) => {
        const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
        group.classList.add("graph-node");
        group.setAttribute("transform", `translate(${item.x}, ${item.y})`);
        if (hit.has(item.node.id)) group.classList.add("is-hit");
        if (path.has(item.node.id)) group.classList.add("is-path");
        if (state.selectedId === item.node.id) group.classList.add("is-selected");

        const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        rect.setAttribute("width", String(NODE_W));
        rect.setAttribute("height", String(NODE_H));
        rect.setAttribute("rx", "14");
        rect.setAttribute("fill", hit.has(item.node.id) ? "#6a3b2c" : "#24342c");
        rect.setAttribute("stroke", hit.has(item.node.id) ? "#e08a62" : path.has(item.node.id) ? "#7fb7a4" : "#8aa394");
        rect.setAttribute("stroke-width", hit.has(item.node.id) ? "2.4" : "1.5");

        const title = document.createElementNS("http://www.w3.org/2000/svg", "text");
        title.setAttribute("x", "12");
        title.setAttribute("y", "22");
        title.textContent = item.node.name;

        const sub = document.createElementNS("http://www.w3.org/2000/svg", "text");
        sub.setAttribute("x", "12");
        sub.setAttribute("y", "40");
        sub.setAttribute("fill", "#93a89a");
        const extra = item.node.attrs.role || item.node.attrs.type || item.node.kind;
        sub.textContent = String(extra ?? "");

        group.append(rect, title, sub);
        group.addEventListener("click", (event) => {
          event.stopPropagation();
          state.onSelect(item.node.id);
        });
        svg.append(group);
      });
      fit();
      requestAnimationFrame(fit);
    },
  };
}
