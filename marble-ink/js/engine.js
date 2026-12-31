import {
  circleSegmentCount,
  clonePoints,
  displaceByComb,
  displaceByDrop,
  displaceByStylus,
  displaceByVortex,
  makeCircle,
  mapPoints,
  subdividePolygon,
} from "./math.js";
import { BATH_DEFAULT, isHexColor } from "./palettes.js";

export const APP_ID = "marble-ink";
export const FORMAT_VERSION = 1;
export const TRAY_SIZE = 1200;
export const MAX_OPS = 2500;
export const MAX_STROKE_POINTS = 800;
export const MAX_VERTS = 720;
export const MAX_EDGE = 9;

const OP_TYPES = new Set(["drop", "stylus", "comb", "vortex"]);

function isFiniteNumber(n) {
  return typeof n === "number" && Number.isFinite(n);
}

function inTrayLoose(n) {
  return isFiniteNumber(n) && n >= -400 && n <= TRAY_SIZE + 400;
}

export function cloneOperation(op) {
  if (op.type === "stylus") {
    return {
      type: "stylus",
      lambda: op.lambda,
      points: op.points.map((p) => [p[0], p[1]]),
    };
  }
  if (op.type === "comb" && Array.isArray(op.path)) {
    return {
      type: "comb",
      spacing: op.spacing,
      lambda: op.lambda,
      path: op.path.map((p) => [p[0], p[1]]),
    };
  }
  return { ...op };
}

export function cloneOperations(ops) {
  return ops.map(cloneOperation);
}

function applyDropToBlobs(blobs, op) {
  for (const blob of blobs) {
    mapPoints(blob.points, (x, y) => displaceByDrop(x, y, op.x, op.y, op.r));
    blob.points = subdividePolygon(blob.points, MAX_EDGE, MAX_VERTS);
  }
  blobs.push({
    color: op.color,
    points: makeCircle(op.x, op.y, op.r, circleSegmentCount(op.r)),
  });
}

function applyStylusToBlobs(blobs, op) {
  const pts = op.points;
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1];
    const b = pts[i];
    for (const blob of blobs) {
      mapPoints(blob.points, (x, y) =>
        displaceByStylus(x, y, a[0], a[1], b[0], b[1], op.lambda),
      );
    }
  }
  for (const blob of blobs) {
    blob.points = subdividePolygon(blob.points, MAX_EDGE, MAX_VERTS);
  }
}

function applySingleComb(blobs, ox, oy, dx, dy, spacing, alpha, lambda) {
  for (const blob of blobs) {
    mapPoints(blob.points, (x, y) =>
      displaceByComb(x, y, ox, oy, dx, dy, spacing, alpha, lambda),
    );
  }
}

function applyCombToBlobs(blobs, op) {
  if (Array.isArray(op.path) && op.path.length >= 2) {
    for (let i = 1; i < op.path.length; i += 1) {
      const a = op.path[i - 1];
      const b = op.path[i];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const alpha = Math.hypot(dx, dy);
      if (alpha < 1e-8) continue;
      applySingleComb(blobs, a[0], a[1], dx, dy, op.spacing, alpha, op.lambda);
    }
  } else {
    applySingleComb(blobs, op.ox, op.oy, op.dx, op.dy, op.spacing, op.alpha, op.lambda);
  }
  for (const blob of blobs) {
    blob.points = subdividePolygon(blob.points, MAX_EDGE, MAX_VERTS);
  }
}

function applyVortexToBlobs(blobs, op) {
  for (const blob of blobs) {
    mapPoints(blob.points, (x, y) => displaceByVortex(x, y, op.x, op.y, op.alpha, op.lambda));
    blob.points = subdividePolygon(blob.points, MAX_EDGE, MAX_VERTS);
  }
}

export function applyOperation(blobs, op) {
  if (op.type === "drop") applyDropToBlobs(blobs, op);
  else if (op.type === "stylus") applyStylusToBlobs(blobs, op);
  else if (op.type === "comb") applyCombToBlobs(blobs, op);
  else if (op.type === "vortex") applyVortexToBlobs(blobs, op);
  else throw new Error(`未知操作: ${op.type}`);
  return blobs;
}

export function replayOperations(operations, bath = BATH_DEFAULT) {
  const blobs = [];
  for (const op of operations) applyOperation(blobs, op);
  return {
    bath,
    blobs: blobs.map((b) => ({ color: b.color, points: clonePoints(b.points) })),
  };
}

export function serializeDocument({ bath, operations, paletteId }) {
  return {
    app: APP_ID,
    version: FORMAT_VERSION,
    tray: TRAY_SIZE,
    bath: isHexColor(bath) ? bath : BATH_DEFAULT,
    paletteId: typeof paletteId === "string" ? paletteId : "qinghua",
    operations: cloneOperations(operations),
  };
}

function fail(message) {
  const err = new Error(message);
  err.code = "INVALID_DOCUMENT";
  throw err;
}

function validateDrop(op, index) {
  if (!inTrayLoose(op.x) || !inTrayLoose(op.y)) fail(`第 ${index + 1} 步滴墨坐标无效`);
  if (!isFiniteNumber(op.r) || op.r < 2 || op.r > 480) fail(`第 ${index + 1} 步滴墨半径无效`);
  if (!isHexColor(op.color)) fail(`第 ${index + 1} 步滴墨颜色无效`);
  return { type: "drop", x: op.x, y: op.y, r: op.r, color: op.color.toLowerCase() };
}

function validateStylus(op, index) {
  if (!Array.isArray(op.points) || op.points.length < 2) {
    fail(`第 ${index + 1} 步细针轨迹点数不足`);
  }
  if (op.points.length > MAX_STROKE_POINTS) fail(`第 ${index + 1} 步细针轨迹过长`);
  if (!isFiniteNumber(op.lambda) || op.lambda < 1 || op.lambda > 80) {
    fail(`第 ${index + 1} 步细针锐度无效`);
  }
  const points = op.points.map((pt, i) => {
    if (!Array.isArray(pt) || pt.length < 2 || !inTrayLoose(pt[0]) || !inTrayLoose(pt[1])) {
      fail(`第 ${index + 1} 步细针第 ${i + 1} 个点无效`);
    }
    return [pt[0], pt[1]];
  });
  return { type: "stylus", points, lambda: op.lambda };
}

function validateComb(op, index) {
  if (!isFiniteNumber(op.spacing) || op.spacing < 8 || op.spacing > 160) {
    fail(`第 ${index + 1} 步梳齿间距无效`);
  }
  if (!isFiniteNumber(op.lambda) || op.lambda < 1 || op.lambda > 80) {
    fail(`第 ${index + 1} 步梳齿锐度无效`);
  }
  if (Array.isArray(op.path)) {
    if (op.path.length < 2) fail(`第 ${index + 1} 步梳齿轨迹点数不足`);
    if (op.path.length > MAX_STROKE_POINTS) fail(`第 ${index + 1} 步梳齿轨迹过长`);
    const path = op.path.map((pt, i) => {
      if (!Array.isArray(pt) || pt.length < 2 || !inTrayLoose(pt[0]) || !inTrayLoose(pt[1])) {
        fail(`第 ${index + 1} 步梳齿第 ${i + 1} 个点无效`);
      }
      return [pt[0], pt[1]];
    });
    return { type: "comb", path, spacing: op.spacing, lambda: op.lambda };
  }
  if (!inTrayLoose(op.ox) || !inTrayLoose(op.oy)) fail(`第 ${index + 1} 步梳齿原点无效`);
  if (!isFiniteNumber(op.dx) || !isFiniteNumber(op.dy)) fail(`第 ${index + 1} 步梳齿方向无效`);
  if (Math.hypot(op.dx, op.dy) < 1e-8) fail(`第 ${index + 1} 步梳齿方向为零`);
  if (!isFiniteNumber(op.alpha) || Math.abs(op.alpha) > 800) fail(`第 ${index + 1} 步梳齿位移无效`);
  return {
    type: "comb",
    ox: op.ox,
    oy: op.oy,
    dx: op.dx,
    dy: op.dy,
    spacing: op.spacing,
    alpha: op.alpha,
    lambda: op.lambda,
  };
}

function validateVortex(op, index) {
  if (!inTrayLoose(op.x) || !inTrayLoose(op.y)) fail(`第 ${index + 1} 步漩涡中心无效`);
  if (!isFiniteNumber(op.alpha) || Math.abs(op.alpha) > 720) fail(`第 ${index + 1} 步漩涡强度无效`);
  if (!isFiniteNumber(op.lambda) || op.lambda < 1 || op.lambda > 160) {
    fail(`第 ${index + 1} 步漩涡范围无效`);
  }
  return { type: "vortex", x: op.x, y: op.y, alpha: op.alpha, lambda: op.lambda };
}

export function validateOperation(op, index = 0) {
  if (!op || typeof op !== "object") fail(`第 ${index + 1} 步不是对象`);
  if (!OP_TYPES.has(op.type)) fail(`第 ${index + 1} 步类型不受支持`);
  if (op.type === "drop") return validateDrop(op, index);
  if (op.type === "stylus") return validateStylus(op, index);
  if (op.type === "comb") return validateComb(op, index);
  return validateVortex(op, index);
}

export function parseDocument(input) {
  let data = input;
  if (typeof input === "string") {
    try {
      data = JSON.parse(input);
    } catch {
      fail("JSON 无法解析");
    }
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) fail("文档必须是对象");
  if (data.app !== APP_ID) fail("不是浮墨画坊文档");
  if (data.version !== FORMAT_VERSION) fail("文档版本不受支持");
  if (data.tray !== undefined && data.tray !== TRAY_SIZE) fail("画盘尺寸不匹配");
  if (data.bath !== undefined && !isHexColor(data.bath)) fail("水色无效");
  if (!Array.isArray(data.operations)) fail("缺少操作列表");
  if (data.operations.length > MAX_OPS) fail("操作数量超出上限");
  const operations = data.operations.map((op, i) => validateOperation(op, i));
  return {
    app: APP_ID,
    version: FORMAT_VERSION,
    tray: TRAY_SIZE,
    bath: data.bath ? data.bath.toLowerCase() : BATH_DEFAULT,
    paletteId: typeof data.paletteId === "string" ? data.paletteId : "qinghua",
    operations,
  };
}

export function documentsEqual(a, b) {
  return JSON.stringify(serializeDocument(a)) === JSON.stringify(serializeDocument(b));
}

export class MarbleEngine {
  constructor() {
    this.bath = BATH_DEFAULT;
    this.paletteId = "qinghua";
    this.operations = [];
    this.blobs = [];
    this.undoStack = [];
    this.redoStack = [];
    this.liveSnapshot = null;
  }

  snapshot() {
    return {
      bath: this.bath,
      paletteId: this.paletteId,
      operations: cloneOperations(this.operations),
    };
  }

  restore(snap) {
    this.bath = snap.bath;
    this.paletteId = snap.paletteId;
    this.operations = cloneOperations(snap.operations);
    const replayed = replayOperations(this.operations, this.bath);
    this.blobs = replayed.blobs;
  }

  rebuild() {
    const replayed = replayOperations(this.operations, this.bath);
    this.blobs = replayed.blobs;
  }

  commit(op) {
    const valid = validateOperation(op, this.operations.length);
    this.undoStack.push(this.snapshot());
    this.redoStack = [];
    this.operations.push(valid);
    applyOperation(this.blobs, valid);
    this.liveSnapshot = null;
    return valid;
  }

  beginLive() {
    this.liveSnapshot = {
      blobs: this.blobs.map((b) => ({ color: b.color, points: clonePoints(b.points) })),
    };
  }

  applyLive(op) {
    if (!this.liveSnapshot) this.beginLive();
    applyOperation(this.blobs, op);
  }

  cancelLive() {
    if (!this.liveSnapshot) return;
    this.blobs = this.liveSnapshot.blobs;
    this.liveSnapshot = null;
  }

  endLive(op) {
    if (this.liveSnapshot) {
      this.blobs = this.liveSnapshot.blobs;
      this.liveSnapshot = null;
    }
    return this.commit(op);
  }

  undo() {
    if (!this.undoStack.length) return false;
    this.redoStack.push(this.snapshot());
    this.restore(this.undoStack.pop());
    return true;
  }

  redo() {
    if (!this.redoStack.length) return false;
    this.undoStack.push(this.snapshot());
    this.restore(this.redoStack.pop());
    return true;
  }

  canUndo() {
    return this.undoStack.length > 0;
  }

  canRedo() {
    return this.redoStack.length > 0;
  }

  clear() {
    if (!this.operations.length && this.bath === BATH_DEFAULT) return false;
    this.undoStack.push(this.snapshot());
    this.redoStack = [];
    this.operations = [];
    this.blobs = [];
    this.liveSnapshot = null;
    return true;
  }

  setBath(color) {
    if (!isHexColor(color) || color.toLowerCase() === this.bath) return false;
    this.undoStack.push(this.snapshot());
    this.redoStack = [];
    this.bath = color.toLowerCase();
    return true;
  }

  loadDocument(doc) {
    const parsed = parseDocument(doc);
    this.undoStack.push(this.snapshot());
    this.redoStack = [];
    this.bath = parsed.bath;
    this.paletteId = parsed.paletteId;
    this.operations = parsed.operations;
    this.rebuild();
    return parsed;
  }

  loadExample(example) {
    return this.loadDocument({
      app: APP_ID,
      version: FORMAT_VERSION,
      tray: TRAY_SIZE,
      bath: example.bath,
      paletteId: example.paletteId,
      operations: example.operations,
    });
  }

  toJSON() {
    return serializeDocument({
      bath: this.bath,
      paletteId: this.paletteId,
      operations: this.operations,
    });
  }

  fingerprint() {
    const parts = [this.bath, String(this.operations.length)];
    for (const blob of this.blobs) {
      parts.push(blob.color, String(blob.points.length));
      if (blob.points.length) {
        const p0 = blob.points[0];
        const pm = blob.points[(blob.points.length / 2) | 0];
        parts.push(p0.x.toFixed(6), p0.y.toFixed(6), pm.x.toFixed(6), pm.y.toFixed(6));
      }
    }
    return parts.join("|");
  }
}
