import { closePolygon, mapPolygonToBox } from "./geometry.js";

export const PRESET_KINDS = ["heart", "circle", "star", "polygon"];

function heartPoints(samples = 96) {
  const pts = [];
  for (let i = 0; i < samples; i += 1) {
    const t = (i / samples) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3;
    const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
    pts.push({ x, y });
  }
  return pts;
}

function circlePoints(samples = 80, radius = 1) {
  const pts = [];
  for (let i = 0; i < samples; i += 1) {
    const t = (i / samples) * Math.PI * 2;
    pts.push({ x: Math.cos(t) * radius, y: Math.sin(t) * radius });
  }
  return pts;
}

function starPoints(spikes = 5, outer = 1, inner = 0.42) {
  const pts = [];
  const total = spikes * 2;
  for (let i = 0; i < total; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / spikes;
    pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
  }
  return pts;
}

function holedPolygon() {
  const outer = [];
  const sides = 8;
  for (let i = 0; i < sides; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / sides;
    const wobble = i % 2 === 0 ? 1 : 0.86;
    outer.push({ x: Math.cos(a) * wobble, y: Math.sin(a) * wobble });
  }
  const holeA = circlePoints(36, 0.22).map((p) => ({ x: p.x - 0.18, y: p.y + 0.08 }));
  const holeB = [
    { x: 0.22, y: -0.28 },
    { x: 0.42, y: -0.18 },
    { x: 0.38, y: 0.06 },
    { x: 0.16, y: 0.02 },
  ];
  return { outer, holes: [holeA, holeB] };
}

export function presetShape(kind, box, padding = 28) {
  let raw;
  if (kind === "heart") raw = { outer: heartPoints(), holes: [] };
  else if (kind === "circle") raw = { outer: circlePoints(), holes: [] };
  else if (kind === "star") raw = { outer: starPoints(), holes: [] };
  else raw = holedPolygon();

  const outer = mapPolygonToBox(raw.outer, box, padding);
  const holes = raw.holes.map((hole) => {
    const mappedOuter = mapPolygonToBox(raw.outer, box, padding);
    const scaleInfo = inferScale(raw.outer, mappedOuter);
    return hole.map((p) => ({
      x: scaleInfo.tx + (p.x - scaleInfo.cx) * scaleInfo.scale,
      y: scaleInfo.ty + (p.y - scaleInfo.cy) * scaleInfo.scale,
    }));
  });
  return { kind, outer: closePolygon(outer), holes: holes.map(closePolygon) };
}

function inferScale(srcPoints, mappedPoints) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of srcPoints) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  let mMinX = Infinity;
  let mMinY = Infinity;
  let mMaxX = -Infinity;
  let mMaxY = -Infinity;
  for (const p of mappedPoints) {
    mMinX = Math.min(mMinX, p.x);
    mMinY = Math.min(mMinY, p.y);
    mMaxX = Math.max(mMaxX, p.x);
    mMaxY = Math.max(mMaxY, p.y);
  }
  const srcW = Math.max(maxX - minX, 1e-6);
  const srcH = Math.max(maxY - minY, 1e-6);
  const scale = Math.min((mMaxX - mMinX) / srcW, (mMaxY - mMinY) / srcH);
  return {
    scale,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    tx: (mMinX + mMaxX) / 2,
    ty: (mMinY + mMaxY) / 2,
  };
}

export function shapeLabel(kind) {
  switch (kind) {
    case "heart":
      return "心形";
    case "circle":
      return "圆形";
    case "star":
      return "星形";
    case "polygon":
      return "带孔多边形";
    case "freehand":
      return "手绘形状";
    default:
      return "形状";
  }
}
