import { occupied } from "./volume.js";

export function normalize3(x, y, z) {
  const len = Math.hypot(x, y, z);
  if (len < 1e-8) return { x: 0, y: 0, z: 1 };
  return { x: x / len, y: y / len, z: z / len };
}

export function sunDirection(azimuthDeg, elevationDeg) {
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (elevationDeg * Math.PI) / 180;
  const c = Math.cos(el);
  return normalize3(c * Math.cos(az), c * Math.sin(az), Math.sin(el));
}

export function computeVoxelNormal(volume, x, y, z) {
  if (!occupied(volume, x, y, z)) {
    return { x: 0, y: 0, z: 1 };
  }

  let nx = 0;
  let ny = 0;
  let nz = 0;

  if (!occupied(volume, x - 1, y, z)) nx -= 1;
  if (!occupied(volume, x + 1, y, z)) nx += 1;
  if (!occupied(volume, x, y - 1, z)) ny -= 1;
  if (!occupied(volume, x, y + 1, z)) ny += 1;
  if (!occupied(volume, x, y, z - 1)) nz -= 0.35;
  if (!occupied(volume, x, y, z + 1)) nz += 1;

  if (nx === 0 && ny === 0 && nz === 0) {
    nz = 0.25;
  }

  return normalize3(nx, ny, nz);
}

export function rotateNormalYaw(normal, yawRad) {
  const c = Math.cos(yawRad);
  const s = Math.sin(yawRad);
  return {
    x: normal.x * c - normal.y * s,
    y: normal.x * s + normal.y * c,
    z: normal.z,
  };
}

export function lambertShade(normal, sun, ambient = 0.28) {
  const ndotl = Math.max(0, normal.x * sun.x + normal.y * sun.y + normal.z * sun.z);
  const wrap = Math.max(0, normal.x * sun.x + normal.y * sun.y + normal.z * sun.z * 0.65 + 0.12);
  const lit = ambient + (1 - ambient) * (0.72 * ndotl + 0.28 * wrap);
  return Math.min(1, Math.max(0, lit));
}

export function shadeVoxel(volume, x, y, z, yawRad, sun, ambient = 0.28) {
  const local = computeVoxelNormal(volume, x, y, z);
  const world = rotateNormalYaw(local, yawRad);
  return lambertShade(world, sun, ambient);
}

export function hexToRgb(hex) {
  const raw = String(hex || "").replace("#", "");
  const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  const n = Number.parseInt(full, 16);
  if (!Number.isFinite(n)) return { r: 255, g: 0, b: 255 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function applyShade(rgb, shade) {
  return {
    r: Math.round(rgb.r * shade),
    g: Math.round(rgb.g * shade),
    b: Math.round(rgb.b * shade),
  };
}
