import { isoProject } from "./iso.js";

export function createCamera() {
  return {
    x: 0,
    y: 280,
    zoom: 0.92,
    followId: null,
    dragging: false,
    lastX: 0,
    lastY: 0,
  };
}

export function worldToScreen(cam, canvas, wx, wy, wz = 0) {
  const p = isoProject(wx, wy, wz);
  return {
    x: (p.x - cam.x) * cam.zoom + canvas.width / 2,
    y: (p.y - cam.y) * cam.zoom + canvas.height / 2,
  };
}

export function screenToWorld(cam, canvas, sx, sy) {
  const ix = (sx - canvas.width / 2) / cam.zoom + cam.x;
  const iy = (sy - canvas.height / 2) / cam.zoom + cam.y;
  const a = ix / 29;
  const b = iy / 15;
  return {
    x: (a + b) / 2,
    y: (b - a) / 2,
  };
}

export function panCamera(cam, dx, dy) {
  cam.x -= dx / cam.zoom;
  cam.y -= dy / cam.zoom;
  cam.followId = null;
}

export function zoomCamera(cam, factor, sx, sy, canvas) {
  const before = screenToWorld(cam, canvas, sx, sy);
  cam.zoom = Math.max(0.45, Math.min(2.2, cam.zoom * factor));
  const after = worldToScreen(cam, canvas, before.x, before.y);
  cam.x += (after.x - sx) / cam.zoom;
  cam.y += (after.y - sy) / cam.zoom;
}

export function followVehicle(cam, canvas, pos, dt) {
  if (!pos) return;
  const p = isoProject(pos.x, pos.y);
  const k = 1 - Math.pow(0.001, dt);
  cam.x += (p.x - cam.x) * Math.min(1, k * 1.8);
  cam.y += (p.y - cam.y) * Math.min(1, k * 1.8);
}

export function centerOnCity(cam, city) {
  const mid = isoProject(city.width / 2, city.height / 2);
  cam.x = mid.x;
  cam.y = mid.y;
  cam.followId = null;
}

export function fitCity(cam, canvas, city) {
  const corners = [
    isoProject(0, 0),
    isoProject(city.width, 0),
    isoProject(0, city.height),
    isoProject(city.width, city.height),
  ];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of corners) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const pad = 80;
  const zx = (canvas.width - pad) / Math.max(1, maxX - minX);
  const zy = (canvas.height - pad) / Math.max(1, maxY - minY + 90);
  cam.zoom = Math.max(0.42, Math.min(1.15, Math.min(zx, zy)));
  cam.x = (minX + maxX) / 2;
  cam.y = (minY + maxY) / 2 - 10;
  cam.followId = null;
}
