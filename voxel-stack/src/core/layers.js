import {
  EMPTY,
  MAX_HEIGHT,
  cloneVolume,
  createVolume,
  getVoxel,
  setVoxel,
} from "./volume.js";

function copyLayer(src, srcZ, dest, destZ) {
  for (let y = 0; y < src.depth; y += 1) {
    for (let x = 0; x < src.width; x += 1) {
      setVoxel(dest, x, y, destZ, getVoxel(src, x, y, srcZ));
    }
  }
}

export function addLayer(volume, atIndex = volume.height) {
  if (volume.height >= MAX_HEIGHT) {
    return { volume, layer: Math.min(atIndex, volume.height - 1), changed: false };
  }
  const insertAt = Math.max(0, Math.min(volume.height, atIndex));
  const next = createVolume(volume.width, volume.depth, volume.height + 1);
  for (let z = 0; z < insertAt; z += 1) copyLayer(volume, z, next, z);
  for (let z = insertAt; z < volume.height; z += 1) copyLayer(volume, z, next, z + 1);
  return { volume: next, layer: insertAt, changed: true };
}

export function duplicateLayer(volume, z) {
  if (z < 0 || z >= volume.height) {
    return { volume, layer: z, changed: false };
  }
  if (volume.height >= MAX_HEIGHT) {
    return { volume, layer: z, changed: false };
  }
  const next = createVolume(volume.width, volume.depth, volume.height + 1);
  for (let i = 0; i <= z; i += 1) copyLayer(volume, i, next, i);
  copyLayer(volume, z, next, z + 1);
  for (let i = z + 1; i < volume.height; i += 1) copyLayer(volume, i, next, i + 1);
  return { volume: next, layer: z + 1, changed: true };
}

export function deleteLayer(volume, z) {
  if (volume.height <= 1 || z < 0 || z >= volume.height) {
    return { volume, layer: Math.max(0, Math.min(z, volume.height - 1)), changed: false };
  }
  const next = createVolume(volume.width, volume.depth, volume.height - 1);
  let dest = 0;
  for (let i = 0; i < volume.height; i += 1) {
    if (i === z) continue;
    copyLayer(volume, i, next, dest);
    dest += 1;
  }
  const layer = Math.min(z, next.height - 1);
  return { volume: next, layer, changed: true };
}

export function shiftLayer(volume, z, direction) {
  const target = z + (direction > 0 ? 1 : -1);
  if (z < 0 || z >= volume.height || target < 0 || target >= volume.height) {
    return { volume, layer: z, changed: false };
  }
  const next = cloneVolume(volume);
  for (let y = 0; y < volume.depth; y += 1) {
    for (let x = 0; x < volume.width; x += 1) {
      const a = getVoxel(volume, x, y, z);
      const b = getVoxel(volume, x, y, target);
      setVoxel(next, x, y, z, b);
      setVoxel(next, x, y, target, a);
    }
  }
  return { volume: next, layer: target, changed: true };
}

export function flipLayer(volume, z, axis = "x") {
  if (z < 0 || z >= volume.height) {
    return { volume, layer: z, changed: false };
  }
  const next = cloneVolume(volume);
  for (let y = 0; y < volume.depth; y += 1) {
    for (let x = 0; x < volume.width; x += 1) {
      const sx = axis === "x" || axis === "xy" ? volume.width - 1 - x : x;
      const sy = axis === "y" || axis === "xy" ? volume.depth - 1 - y : y;
      setVoxel(next, x, y, z, getVoxel(volume, sx, sy, z));
    }
  }
  return { volume: next, layer: z, changed: true };
}

export function clearLayer(volume, z) {
  if (z < 0 || z >= volume.height) {
    return { volume, layer: z, changed: false };
  }
  const next = cloneVolume(volume);
  for (let y = 0; y < volume.depth; y += 1) {
    for (let x = 0; x < volume.width; x += 1) {
      setVoxel(next, x, y, z, EMPTY);
    }
  }
  return { volume: next, layer: z, changed: true };
}

export function extractLayer(volume, z) {
  const slice = new Uint8Array(volume.width * volume.depth);
  if (z < 0 || z >= volume.height) return slice;
  for (let y = 0; y < volume.depth; y += 1) {
    for (let x = 0; x < volume.width; x += 1) {
      slice[y * volume.width + x] = getVoxel(volume, x, y, z);
    }
  }
  return slice;
}
