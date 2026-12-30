export const ANNOTATION_TYPES = ['arrow', 'highlight', 'callout', 'redact'];

export function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function clampPoint(x, y, width, height) {
  return {
    x: clamp(x, 0, Math.max(0, width)),
    y: clamp(y, 0, Math.max(0, height)),
  };
}

export function normalizeRect(x1, y1, x2, y2) {
  const left = Math.min(x1, x2);
  const top = Math.min(y1, y2);
  const right = Math.max(x1, x2);
  const bottom = Math.max(y1, y2);
  return {
    x: left,
    y: top,
    w: Math.max(0, right - left),
    h: Math.max(0, bottom - top),
  };
}

export function clampAnnotation(annotation, canvasWidth, canvasHeight) {
  if (!annotation || typeof annotation !== 'object') return null;
  const width = Math.max(0, Number(canvasWidth) || 0);
  const height = Math.max(0, Number(canvasHeight) || 0);
  const type = annotation.type;
  if (!ANNOTATION_TYPES.includes(type)) return null;

  const id = typeof annotation.id === 'string' && annotation.id ? annotation.id : `ann-${Date.now()}`;
  const color = typeof annotation.color === 'string' ? annotation.color : '#e24b3b';

  if (type === 'arrow') {
    const a = clampPoint(annotation.x1, annotation.y1, width, height);
    const b = clampPoint(annotation.x2, annotation.y2, width, height);
    return { id, type, color, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  }

  if (type === 'callout') {
    const p = clampPoint(annotation.x, annotation.y, width, height);
    const number = Math.max(1, Math.round(Number(annotation.number) || 1));
    return { id, type, color, x: p.x, y: p.y, number };
  }

  const rect = normalizeRect(
    annotation.x ?? 0,
    annotation.y ?? 0,
    (annotation.x ?? 0) + (annotation.w ?? 0),
    (annotation.y ?? 0) + (annotation.h ?? 0),
  );
  const x = clamp(rect.x, 0, width);
  const y = clamp(rect.y, 0, height);
  const w = clamp(rect.w, 0, Math.max(0, width - x));
  const h = clamp(rect.h, 0, Math.max(0, height - y));
  const mode = annotation.mode === 'blur' ? 'blur' : 'mosaic';
  if (type === 'redact') {
    return { id, type, color, x, y, w, h, mode };
  }
  return { id, type, color, x, y, w, h };
}

export function clampAnnotations(list, canvasWidth, canvasHeight) {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => clampAnnotation(item, canvasWidth, canvasHeight))
    .filter(Boolean);
}

export function serializeAnnotations(list) {
  return clampAnnotations(list, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER).map((item) => ({ ...item }));
}

export function deserializeAnnotations(data, canvasWidth, canvasHeight) {
  let parsed = data;
  if (typeof data === 'string') {
    try {
      parsed = JSON.parse(data);
    } catch {
      return { ok: false, annotations: [], error: '标注 JSON 无法解析' };
    }
  }
  if (!Array.isArray(parsed)) {
    return { ok: false, annotations: [], error: '标注数据必须是数组' };
  }
  return {
    ok: true,
    annotations: clampAnnotations(parsed, canvasWidth, canvasHeight),
  };
}

export function nextCalloutNumber(annotations) {
  const nums = (Array.isArray(annotations) ? annotations : [])
    .filter((item) => item && item.type === 'callout')
    .map((item) => Number(item.number) || 0);
  return nums.length ? Math.max(...nums) + 1 : 1;
}

export function hitTestAnnotation(annotation, x, y, padding = 8) {
  if (!annotation) return false;
  if (annotation.type === 'arrow') {
    return distanceToSegment(x, y, annotation.x1, annotation.y1, annotation.x2, annotation.y2) <= padding + 4;
  }
  if (annotation.type === 'callout') {
    const dx = x - annotation.x;
    const dy = y - annotation.y;
    return Math.hypot(dx, dy) <= 16 + padding;
  }
  return (
    x >= annotation.x - padding &&
    y >= annotation.y - padding &&
    x <= annotation.x + annotation.w + padding &&
    y <= annotation.y + annotation.h + padding
  );
}

export function findAnnotationAt(annotations, x, y) {
  const list = Array.isArray(annotations) ? annotations : [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (hitTestAnnotation(list[i], x, y)) return list[i];
  }
  return null;
}

export function moveAnnotation(annotation, dx, dy, canvasWidth, canvasHeight) {
  if (!annotation) return null;
  if (annotation.type === 'arrow') {
    return clampAnnotation(
      {
        ...annotation,
        x1: annotation.x1 + dx,
        y1: annotation.y1 + dy,
        x2: annotation.x2 + dx,
        y2: annotation.y2 + dy,
      },
      canvasWidth,
      canvasHeight,
    );
  }
  if (annotation.type === 'callout') {
    return clampAnnotation(
      { ...annotation, x: annotation.x + dx, y: annotation.y + dy },
      canvasWidth,
      canvasHeight,
    );
  }
  return clampAnnotation(
    { ...annotation, x: annotation.x + dx, y: annotation.y + dy },
    canvasWidth,
    canvasHeight,
  );
}

export function createHistory(limit = 80) {
  return {
    past: [],
    future: [],
    limit,
  };
}

export function pushHistory(history, snapshot) {
  const next = {
    past: [...history.past, cloneSnapshot(snapshot)],
    future: [],
    limit: history.limit,
  };
  if (next.past.length > next.limit) next.past.shift();
  return next;
}

export function undoHistory(history, current) {
  if (!history.past.length) {
    return { history, snapshot: current, changed: false };
  }
  const past = history.past.slice(0, -1);
  const snapshot = history.past[history.past.length - 1];
  return {
    history: {
      past,
      future: [cloneSnapshot(current), ...history.future],
      limit: history.limit,
    },
    snapshot: cloneSnapshot(snapshot),
    changed: true,
  };
}

export function redoHistory(history, current) {
  if (!history.future.length) {
    return { history, snapshot: current, changed: false };
  }
  const [snapshot, ...future] = history.future;
  return {
    history: {
      past: [...history.past, cloneSnapshot(current)],
      future,
      limit: history.limit,
    },
    snapshot: cloneSnapshot(snapshot),
    changed: true,
  };
}

function cloneSnapshot(snapshot) {
  return JSON.parse(JSON.stringify(snapshot ?? []));
}

function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
