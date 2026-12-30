import { GRID, pinLayout, sevenSegmentBits } from "./engine.js";

export const SIZES = {
  INPUT: { w: 92, h: 48 },
  CLOCK: { w: 92, h: 48 },
  OUTPUT: { w: 78, h: 48 },
  SEG7: { w: 86, h: 112 },
  AND: { w: 100, h: 64 },
  OR: { w: 100, h: 64 },
  NOT: { w: 92, h: 52 },
  NAND: { w: 108, h: 64 },
  NOR: { w: 108, h: 64 },
  XOR: { w: 108, h: 64 },
  XNOR: { w: 116, h: 64 },
};

export function sizeOf(type) {
  return SIZES[type] || { w: 96, h: 60 };
}

export function pinOffset(component, kind, index) {
  const { w, h } = sizeOf(component.type);
  const layout = pinLayout(component.type);
  const count = kind === "in" ? layout.inputs.length : layout.outputs.length;
  const y = count <= 1 ? h / 2 : ((index + 1) * h) / (count + 1);
  const x = kind === "in" ? 0 : w;
  return { x: component.x + x, y: component.y + y };
}

export function hitPin(component, wx, wy, radius = 10) {
  const layout = pinLayout(component.type);
  for (let i = 0; i < layout.outputs.length; i += 1) {
    const p = pinOffset(component, "out", i);
    if (Math.hypot(wx - p.x, wy - p.y) <= radius) {
      return { kind: "out", index: i, ...p };
    }
  }
  for (let i = 0; i < layout.inputs.length; i += 1) {
    const p = pinOffset(component, "in", i);
    if (Math.hypot(wx - p.x, wy - p.y) <= radius) {
      return { kind: "in", index: i, ...p };
    }
  }
  return null;
}

export function hitComponent(component, wx, wy) {
  const { w, h } = sizeOf(component.type);
  return wx >= component.x && wx <= component.x + w && wy >= component.y && wy <= component.y + h;
}

export function orthogonalPath(x1, y1, x2, y2) {
  const mid = Math.round((x1 + x2) / 2 / GRID) * GRID;
  if (Math.abs(y1 - y2) < 1) return `M ${x1} ${y1} L ${x2} ${y2}`;
  return `M ${x1} ${y1} L ${mid} ${y1} L ${mid} ${y2} L ${x2} ${y2}`;
}

export function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function hitWire(circuit, wire, wx, wy, threshold = 7) {
  const from = circuit.components.find((c) => c.id === wire.from);
  const to = circuit.components.find((c) => c.id === wire.to);
  if (!from || !to) return false;
  const a = pinOffset(from, "out", wire.fromPin);
  const b = pinOffset(to, "in", wire.toPin);
  const mid = Math.round((a.x + b.x) / 2 / GRID) * GRID;
  const segs =
    Math.abs(a.y - b.y) < 1
      ? [[a.x, a.y, b.x, b.y]]
      : [
          [a.x, a.y, mid, a.y],
          [mid, a.y, mid, b.y],
          [mid, b.y, b.x, b.y],
        ];
  return segs.some(([x1, y1, x2, y2]) => distToSegment(wx, wy, x1, y1, x2, y2) <= threshold);
}

export function gatePath(type, w, h) {
  const bubble = type === "NAND" || type === "NOR" || type === "XNOR" || type === "NOT";
  const bodyW = bubble ? w - 12 : w;
  if (type === "AND" || type === "NAND") {
    return `M 8 6 H ${bodyW * 0.48} A ${h / 2 - 6} ${h / 2 - 6} 0 0 1 ${bodyW * 0.48} ${h - 6} H 8 Z`;
  }
  if (type === "OR" || type === "NOR" || type === "XOR" || type === "XNOR") {
    return `M 10 6 Q ${bodyW * 0.42} ${h / 2} 10 ${h - 6} Q ${bodyW * 0.55} ${h - 4} ${bodyW - 8} ${h / 2} Q ${bodyW * 0.55} 4 10 6 Z`;
  }
  if (type === "NOT") {
    return `M 10 8 L ${bodyW - 16} ${h / 2} L 10 ${h - 8} Z`;
  }
  return `M 6 6 H ${w - 6} V ${h - 6} H 6 Z`;
}

export function segmentRects(value) {
  const bits = sevenSegmentBits(value);
  const on = (mask) => (bits & mask ? 1 : 0);
  return [
    { id: "a", x: 22, y: 16, w: 36, h: 6, on: on(0b1000000) },
    { id: "b", x: 56, y: 20, w: 6, h: 28, on: on(0b0100000) },
    { id: "c", x: 56, y: 54, w: 6, h: 28, on: on(0b0010000) },
    { id: "d", x: 22, y: 82, w: 36, h: 6, on: on(0b0001000) },
    { id: "e", x: 18, y: 54, w: 6, h: 28, on: on(0b0000100) },
    { id: "f", x: 18, y: 20, w: 6, h: 28, on: on(0b0000010) },
    { id: "g", x: 22, y: 49, w: 36, h: 6, on: on(0b0000001) },
  ];
}
