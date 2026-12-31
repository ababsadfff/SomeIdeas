export class Viewport {
  constructor() {
    this.scale = 1;
    this.ox = 0;
    this.oy = 0;
    this.minScale = 0.12;
    this.maxScale = 28;
  }

  reset(scale = 1, ox = 0, oy = 0) {
    this.scale = scale;
    this.ox = ox;
    this.oy = oy;
  }

  worldToScreen(x, y) {
    return {
      x: x * this.scale + this.ox,
      y: y * this.scale + this.oy,
    };
  }

  screenToWorld(x, y) {
    return {
      x: (x - this.ox) / this.scale,
      y: (y - this.oy) / this.scale,
    };
  }

  pan(dx, dy) {
    this.ox += dx;
    this.oy += dy;
  }

  zoomAt(screenX, screenY, factor) {
    const next = Math.min(this.maxScale, Math.max(this.minScale, this.scale * factor));
    const world = this.screenToWorld(screenX, screenY);
    this.scale = next;
    this.ox = screenX - world.x * this.scale;
    this.oy = screenY - world.y * this.scale;
  }

  fitBox(box, width, height, padding = 36) {
    const bw = Math.max(1e-6, box.maxX - box.minX);
    const bh = Math.max(1e-6, box.maxY - box.minY);
    const sx = (width - padding * 2) / bw;
    const sy = (height - padding * 2) / bh;
    this.scale = Math.min(this.maxScale, Math.max(this.minScale, Math.min(sx, sy)));
    const cx = (box.minX + box.maxX) / 2;
    const cy = (box.minY + box.maxY) / 2;
    this.ox = width / 2 - cx * this.scale;
    this.oy = height / 2 - cy * this.scale;
  }
}

export function attachViewportControls(canvas, viewport, { onChange, onHover, onTap } = {}) {
  const pointers = new Map();
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let pinchDist = 0;
  let moved = false;

  const localPoint = (event) => {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const emit = () => onChange?.();

  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    const p = localPoint(event);
    pointers.set(event.pointerId, p);
    moved = false;
    if (pointers.size === 1) {
      dragging = true;
      lastX = p.x;
      lastY = p.y;
    } else if (pointers.size === 2) {
      dragging = false;
      const [a, b] = [...pointers.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });

  canvas.addEventListener("pointermove", (event) => {
    const p = localPoint(event);
    if (pointers.has(event.pointerId)) pointers.set(event.pointerId, p);

    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      if (pinchDist > 0) viewport.zoomAt(midX, midY, dist / pinchDist);
      pinchDist = dist;
      moved = true;
      emit();
      return;
    }

    if (dragging && pointers.size === 1) {
      const dx = p.x - lastX;
      const dy = p.y - lastY;
      if (Math.hypot(dx, dy) > 2) moved = true;
      viewport.pan(dx, dy);
      lastX = p.x;
      lastY = p.y;
      emit();
      return;
    }

    onHover?.(p.x, p.y);
  });

  const endPointer = (event) => {
    const p = localPoint(event);
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinchDist = 0;
    if (pointers.size === 0) {
      if (!moved) onTap?.(p.x, p.y);
      dragging = false;
    } else if (pointers.size === 1) {
      const remain = [...pointers.values()][0];
      dragging = true;
      lastX = remain.x;
      lastY = remain.y;
    }
  };

  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("pointerleave", (event) => {
    if (!pointers.size) onHover?.(null, null);
    if (event.pointerType === "mouse") onHover?.(null, null);
  });

  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const p = localPoint(event);
      const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
      viewport.zoomAt(p.x, p.y, factor);
      emit();
    },
    { passive: false }
  );
}

export function resizeCanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.floor(rect.width));
  const height = Math.max(1, Math.floor(rect.height));
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width, height, dpr };
}
