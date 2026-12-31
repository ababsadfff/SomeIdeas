import { getPalette } from "./palettes.js";
import { createVolume, setVoxel } from "./volume.js";

function put(volume, x, y, z, color) {
  setVoxel(volume, x, y, z, color);
}

function box(volume, x0, y0, z0, x1, y1, z1, color) {
  const xa = Math.min(x0, x1);
  const xb = Math.max(x0, x1);
  const ya = Math.min(y0, y1);
  const yb = Math.max(y0, y1);
  const za = Math.min(z0, z1);
  const zb = Math.max(z0, z1);
  for (let z = za; z <= zb; z += 1) {
    for (let y = ya; y <= yb; y += 1) {
      for (let x = xa; x <= xb; x += 1) put(volume, x, y, z, color);
    }
  }
}

function disk(volume, cx, cy, z, radius, color) {
  const r2 = radius * radius;
  for (let y = 0; y < volume.depth; y += 1) {
    for (let x = 0; x < volume.width; x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= r2) put(volume, x, y, z, color);
    }
  }
}

function ellipsoid(volume, cx, cy, cz, rx, ry, rz, color) {
  for (let z = 0; z < volume.height; z += 1) {
    for (let y = 0; y < volume.depth; y += 1) {
      for (let x = 0; x < volume.width; x += 1) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        const dz = (z + 0.5 - cz) / rz;
        if (dx * dx + dy * dy + dz * dz <= 1) put(volume, x, y, z, color);
      }
    }
  }
}

function column(volume, x, y, z0, z1, color) {
  for (let z = z0; z <= z1; z += 1) put(volume, x, y, z, color);
}

function buildTreehouse() {
  const palette = getPalette("forest");
  const volume = createVolume(16, 16, 16);
  const grass = 4;
  const grassLite = 5;
  const dirt = 8;
  const wood = 9;
  const woodLite = 10;
  const leaf = 3;
  const leafLite = 6;
  const roof = 12;
  const window = 16;
  const door = 2;
  const bark = 1;

  disk(volume, 8, 8, 0, 7.1, dirt);
  disk(volume, 8, 8, 1, 6.4, grass);
  disk(volume, 8, 8, 1, 2.8, grassLite);

  box(volume, 7, 7, 1, 8, 8, 8, wood);
  put(volume, 6, 7, 2, bark);
  put(volume, 9, 8, 3, bark);
  put(volume, 7, 9, 4, bark);

  box(volume, 4, 4, 8, 11, 11, 8, woodLite);
  box(volume, 5, 5, 9, 10, 10, 12, wood);
  box(volume, 6, 6, 9, 9, 9, 11, woodLite);
  put(volume, 7, 5, 9, door);
  put(volume, 8, 5, 9, door);
  put(volume, 7, 5, 10, door);
  put(volume, 8, 5, 10, door);
  put(volume, 5, 7, 10, window);
  put(volume, 5, 8, 10, window);
  put(volume, 10, 7, 10, window);
  put(volume, 10, 8, 10, window);
  put(volume, 7, 10, 10, window);
  put(volume, 8, 10, 10, window);

  box(volume, 4, 4, 13, 11, 11, 13, roof);
  box(volume, 5, 5, 14, 10, 10, 14, roof);
  box(volume, 6, 6, 15, 9, 9, 15, 13);

  ellipsoid(volume, 3.4, 8.2, 11.4, 2.6, 3.0, 2.6, leaf);
  ellipsoid(volume, 12.5, 7.8, 11.6, 2.5, 2.8, 2.5, leafLite);
  ellipsoid(volume, 8.0, 12.6, 12.2, 3.2, 2.2, 2.2, leaf);
  ellipsoid(volume, 4.2, 4.6, 13.4, 2.2, 2.0, 1.6, leafLite);
  ellipsoid(volume, 11.6, 4.8, 13.5, 2.1, 1.9, 1.5, leaf);

  column(volume, 4, 6, 2, 7, woodLite);
  put(volume, 4, 5, 3, woodLite);
  put(volume, 4, 5, 5, woodLite);
  put(volume, 4, 5, 7, woodLite);

  return {
    id: "treehouse",
    name: "像素小树屋",
    paletteId: palette.id,
    palette: [...palette.colors],
    volume,
  };
}

function buildSpaceship() {
  const palette = getPalette("cosmos");
  const volume = createVolume(16, 16, 16);
  const hull = 4;
  const hullLite = 5;
  const dark = 2;
  const glass = 11;
  const engine = 9;
  const flame = 10;
  const accent = 8;
  const wing = 3;
  const glow = 12;

  box(volume, 5, 2, 5, 10, 12, 9, hull);
  box(volume, 6, 1, 6, 9, 3, 8, hullLite);
  box(volume, 7, 0, 6, 8, 1, 8, accent);

  box(volume, 6, 3, 9, 9, 6, 10, glass);
  put(volume, 7, 4, 11, glass);
  put(volume, 8, 4, 11, glass);
  put(volume, 6, 3, 10, glow);
  put(volume, 9, 5, 10, glow);

  box(volume, 0, 6, 6, 5, 10, 7, wing);
  box(volume, 10, 6, 6, 15, 10, 7, wing);
  box(volume, 0, 7, 8, 1, 9, 9, hullLite);
  box(volume, 14, 7, 8, 15, 9, 9, hullLite);
  put(volume, 0, 6, 7, accent);
  put(volume, 15, 6, 7, accent);

  box(volume, 5, 12, 5, 10, 13, 9, dark);
  box(volume, 6, 14, 6, 9, 14, 8, engine);
  put(volume, 7, 15, 6, flame);
  put(volume, 8, 15, 6, flame);
  put(volume, 7, 15, 7, flame);
  put(volume, 8, 15, 7, flame);
  put(volume, 6, 15, 7, engine);
  put(volume, 9, 15, 7, engine);

  box(volume, 7, 8, 10, 8, 12, 12, hullLite);
  put(volume, 7, 12, 13, accent);
  put(volume, 8, 12, 13, accent);
  box(volume, 5, 5, 4, 10, 12, 4, dark);
  put(volume, 3, 8, 5, accent);
  put(volume, 12, 8, 5, accent);

  return {
    id: "spaceship",
    name: "复古太空飞船",
    paletteId: palette.id,
    palette: [...palette.colors],
    volume,
  };
}

function buildLuckyCat() {
  const palette = getPalette("fortune");
  const volume = createVolume(16, 16, 16);
  const white = 2;
  const cream = 3;
  const shade = 4;
  const ink = 7;
  const red = 8;
  const gold = 11;
  const goldDark = 13;
  const pink = 15;
  const blush = 16;

  ellipsoid(volume, 8, 8.8, 4.2, 4.6, 4.0, 3.6, white);
  ellipsoid(volume, 8, 7.4, 8.6, 3.8, 3.4, 3.2, white);

  box(volume, 4, 6, 11, 6, 8, 14, white);
  box(volume, 9, 6, 11, 11, 8, 14, white);
  put(volume, 5, 6, 14, pink);
  put(volume, 10, 6, 14, pink);
  put(volume, 5, 7, 13, blush);
  put(volume, 10, 7, 13, blush);

  put(volume, 6, 4, 8, ink);
  put(volume, 9, 4, 8, ink);
  put(volume, 6, 4, 9, ink);
  put(volume, 9, 4, 9, ink);
  put(volume, 7, 4, 7, pink);
  put(volume, 8, 4, 7, pink);
  put(volume, 5, 4, 7, blush);
  put(volume, 10, 4, 7, blush);
  put(volume, 7, 4, 8, cream);
  put(volume, 8, 4, 8, cream);

  box(volume, 5, 6, 6, 10, 10, 6, red);
  put(volume, 7, 5, 6, gold);
  put(volume, 8, 5, 6, gold);
  put(volume, 7, 4, 5, goldDark);
  put(volume, 8, 4, 5, goldDark);

  box(volume, 12, 6, 5, 13, 8, 10, white);
  box(volume, 12, 4, 10, 14, 7, 13, cream);
  put(volume, 13, 4, 13, white);
  put(volume, 14, 5, 12, white);
  put(volume, 14, 6, 11, shade);

  box(volume, 4, 8, 1, 6, 11, 2, cream);
  box(volume, 9, 8, 1, 11, 11, 2, cream);
  ellipsoid(volume, 8, 12.0, 3.2, 2.1, 1.7, 1.6, shade);

  disk(volume, 8, 3.2, 1, 2.5, gold);
  disk(volume, 8, 3.2, 2, 2.2, gold);
  put(volume, 8, 3, 2, goldDark);
  put(volume, 7, 3, 2, red);

  return {
    id: "luckycat",
    name: "招财猫摆件",
    paletteId: palette.id,
    palette: [...palette.colors],
    volume,
  };
}

function buildChest() {
  const palette = getPalette("workshop");
  const volume = createVolume(16, 16, 16);
  const dark = 1;
  const wood = 3;
  const woodLite = 4;
  const gold = 18;
  const goldLite = 19;
  const gem = 13;
  const inside = 2;
  const jewel = 12;

  box(volume, 3, 4, 1, 12, 12, 6, wood);
  box(volume, 4, 5, 2, 11, 11, 5, inside);
  box(volume, 3, 4, 1, 12, 12, 1, dark);
  box(volume, 3, 4, 6, 12, 12, 6, woodLite);

  box(volume, 3, 4, 1, 3, 12, 6, gold);
  box(volume, 12, 4, 1, 12, 12, 6, gold);
  box(volume, 3, 4, 1, 12, 4, 6, gold);
  box(volume, 3, 12, 1, 12, 12, 6, gold);
  box(volume, 7, 4, 1, 8, 4, 6, goldLite);
  put(volume, 7, 3, 4, goldLite);
  put(volume, 8, 3, 4, goldLite);
  put(volume, 7, 3, 3, gem);
  put(volume, 8, 3, 3, gem);

  box(volume, 3, 6, 7, 12, 12, 8, woodLite);
  box(volume, 3, 7, 9, 12, 12, 10, wood);
  box(volume, 4, 8, 11, 11, 12, 11, woodLite);
  box(volume, 3, 6, 7, 3, 12, 10, gold);
  box(volume, 12, 6, 7, 12, 12, 10, gold);
  box(volume, 3, 12, 7, 12, 12, 11, gold);
  box(volume, 7, 6, 8, 8, 6, 9, goldLite);

  put(volume, 6, 8, 5, goldLite);
  put(volume, 8, 7, 5, gold);
  put(volume, 9, 9, 5, goldLite);
  put(volume, 7, 9, 4, gem);
  put(volume, 10, 8, 4, jewel);
  put(volume, 5, 7, 5, gold);

  return {
    id: "chest",
    name: "勇者宝箱",
    paletteId: palette.id,
    palette: [...palette.colors],
    volume,
  };
}

export const PRESET_BUILDERS = {
  treehouse: buildTreehouse,
  spaceship: buildSpaceship,
  luckycat: buildLuckyCat,
  chest: buildChest,
};

export const PRESETS = [
  { id: "treehouse", name: "像素小树屋" },
  { id: "spaceship", name: "复古太空飞船" },
  { id: "luckycat", name: "招财猫摆件" },
  { id: "chest", name: "勇者宝箱" },
];

export function loadPreset(id) {
  const build = PRESET_BUILDERS[id];
  if (!build) return null;
  return build();
}

export function listPresets() {
  return PRESETS.map((p) => ({ ...p }));
}
