export const STATE_W = 132;
export const STATE_H = 56;

export function hitState(state, x, y) {
  return (
    x >= state.x - STATE_W / 2 &&
    x <= state.x + STATE_W / 2 &&
    y >= state.y - STATE_H / 2 &&
    y <= state.y + STATE_H / 2
  );
}

export function pairKey(a, b) {
  return [a, b].sort().join("::");
}

export function edgeGeometry(from, to, index, total) {
  if (from.id === to.id) {
    const top = from.y - STATE_H / 2;
    return {
      d: `M ${from.x - 18} ${top} C ${from.x - 52} ${top - 70}, ${from.x + 52} ${top - 70}, ${from.x + 18} ${top}`,
      lx: from.x,
      ly: top - 62,
    };
  }
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const spread = (index - (total - 1) / 2) * 30;
  const startX = from.x + ux * (STATE_W / 2 - 6);
  const startY = from.y + uy * (STATE_H / 2 - 4);
  const endX = to.x - ux * (STATE_W / 2 + 4);
  const endY = to.y - uy * (STATE_H / 2 + 2);
  const mx = (startX + endX) / 2 + nx * spread;
  const my = (startY + endY) / 2 + ny * spread;
  return {
    d: `M ${startX} ${startY} Q ${mx} ${my} ${endX} ${endY}`,
    lx: mx,
    ly: my - 8,
  };
}

export function screenToWorld(svg, clientX, clientY, view) {
  const rect = svg.getBoundingClientRect();
  const x = (clientX - rect.left - view.x) / view.scale;
  const y = (clientY - rect.top - view.y) / view.scale;
  return { x, y };
}
