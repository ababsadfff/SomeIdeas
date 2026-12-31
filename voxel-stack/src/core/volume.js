export const EMPTY = 0;
export const MIN_SIZE = 4;
export const MAX_SIZE = 64;
export const MAX_HEIGHT = 64;

export function voxelIndex(volume, x, y, z) {
  return z * volume.width * volume.depth + y * volume.width + x;
}

export function inBounds(volume, x, y, z) {
  return (
    x >= 0 &&
    y >= 0 &&
    z >= 0 &&
    x < volume.width &&
    y < volume.depth &&
    z < volume.height
  );
}

export function createVolume(width, depth, height, fill = EMPTY) {
  const w = clampSize(width);
  const d = clampSize(depth);
  const h = clampHeight(height);
  return {
    width: w,
    depth: d,
    height: h,
    data: new Uint8Array(w * d * h).fill(fill & 255),
  };
}

export function cloneVolume(volume) {
  return {
    width: volume.width,
    depth: volume.depth,
    height: volume.height,
    data: new Uint8Array(volume.data),
  };
}

export function volumesEqual(a, b) {
  if (a.width !== b.width || a.depth !== b.depth || a.height !== b.height) {
    return false;
  }
  if (a.data.length !== b.data.length) return false;
  for (let i = 0; i < a.data.length; i += 1) {
    if (a.data[i] !== b.data[i]) return false;
  }
  return true;
}

export function getVoxel(volume, x, y, z) {
  if (!inBounds(volume, x, y, z)) return EMPTY;
  return volume.data[voxelIndex(volume, x, y, z)];
}

export function setVoxel(volume, x, y, z, value) {
  if (!inBounds(volume, x, y, z)) return false;
  volume.data[voxelIndex(volume, x, y, z)] = value & 255;
  return true;
}

export function occupied(volume, x, y, z) {
  return getVoxel(volume, x, y, z) !== EMPTY;
}

export function countOccupied(volume) {
  let n = 0;
  for (let i = 0; i < volume.data.length; i += 1) {
    if (volume.data[i] !== EMPTY) n += 1;
  }
  return n;
}

export function clampSize(value) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return 16;
  return Math.min(MAX_SIZE, Math.max(MIN_SIZE, n));
}

export function clampHeight(value) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return 16;
  return Math.min(MAX_HEIGHT, Math.max(1, n));
}

export function resizeVolume(volume, width, depth, height) {
  const next = createVolume(width, depth, height);
  const copyW = Math.min(volume.width, next.width);
  const copyD = Math.min(volume.depth, next.depth);
  const copyH = Math.min(volume.height, next.height);
  for (let z = 0; z < copyH; z += 1) {
    for (let y = 0; y < copyD; y += 1) {
      for (let x = 0; x < copyW; x += 1) {
        setVoxel(next, x, y, z, getVoxel(volume, x, y, z));
      }
    }
  }
  return next;
}

export function forEachVoxel(volume, fn) {
  for (let z = 0; z < volume.height; z += 1) {
    for (let y = 0; y < volume.depth; y += 1) {
      for (let x = 0; x < volume.width; x += 1) {
        fn(x, y, z, getVoxel(volume, x, y, z));
      }
    }
  }
}
