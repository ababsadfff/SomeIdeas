import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyShade,
  computeVoxelNormal,
  createVolume,
  lambertShade,
  rotateNormalYaw,
  setVoxel,
  shadeVoxel,
  sunDirection,
} from "../src/core/index.js";

describe("2.5D normal and shading math", () => {
  it("points a top-exposed voxel mostly upward", () => {
    const volume = createVolume(4, 4, 3);
    setVoxel(volume, 1, 1, 1, 2);
    const n = computeVoxelNormal(volume, 1, 1, 1);
    assert.ok(n.z > 0.5);
    assert.ok(Math.abs(Math.hypot(n.x, n.y, n.z) - 1) < 1e-6);
  });

  it("leans the normal toward an exposed side", () => {
    const volume = createVolume(5, 5, 2);
    setVoxel(volume, 2, 2, 0, 3);
    setVoxel(volume, 3, 2, 0, 3);
    const n = computeVoxelNormal(volume, 2, 2, 0);
    assert.ok(n.x < 0);
  });

  it("builds a unit sun direction from azimuth and elevation", () => {
    const sun = sunDirection(0, 90);
    assert.ok(Math.abs(sun.z - 1) < 1e-6);
    const east = sunDirection(0, 0);
    assert.ok(east.x > 0.99);
    assert.ok(Math.abs(Math.hypot(east.x, east.y, east.z) - 1) < 1e-6);
  });

  it("rotates a local normal around yaw", () => {
    const rotated = rotateNormalYaw({ x: 1, y: 0, z: 0 }, Math.PI / 2);
    assert.ok(Math.abs(rotated.x) < 1e-6);
    assert.ok(rotated.y > 0.99);
  });

  it("returns brighter lambert values when the normal faces the sun", () => {
    const sun = { x: 0, y: 0, z: 1 };
    const facing = lambertShade({ x: 0, y: 0, z: 1 }, sun, 0.2);
    const away = lambertShade({ x: 0, y: 0, z: -1 }, sun, 0.2);
    assert.ok(facing > away);
    assert.ok(facing <= 1);
    assert.ok(away >= 0.2);
  });

  it("shades a voxel with ambient plus directional light", () => {
    const volume = createVolume(4, 4, 2);
    setVoxel(volume, 1, 1, 1, 4);
    const sun = sunDirection(40, 55);
    const lit = shadeVoxel(volume, 1, 1, 1, 0.3, sun, 0.25);
    assert.ok(lit > 0.25);
    assert.ok(lit <= 1);
    const rgb = applyShade({ r: 200, g: 100, b: 50 }, 0.5);
    assert.equal(rgb.r, 100);
    assert.equal(rgb.g, 50);
    assert.equal(rgb.b, 25);
  });
});
