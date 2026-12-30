import { parseHex } from "./color.js";

function pal(name, id, hexes) {
  return {
    id,
    name,
    colors: hexes.map((h) => parseHex(h)),
  };
}

/** Original curated palettes — not copies of commercial sprite palettes. */
export const PALETTES = [
  pal("二次元赛璐珞", "cel-anime", [
    "#1b1220",
    "#3a2438",
    "#6b3a4a",
    "#c45c6a",
    "#f0a0a8",
    "#f7d7c4",
    "#e8b089",
    "#c98462",
    "#fff4ea",
    "#f2c14e",
    "#e07a3d",
    "#7a3e2e",
    "#2f6f8f",
    "#4aa3c7",
    "#9ad7ea",
    "#2d4a3e",
    "#4f8a62",
    "#8fbf78",
    "#d7ecc4",
    "#5b4b8a",
    "#8b78c2",
    "#d5c8f0",
    "#ffffff",
    "#000000",
  ]),
  pal("复古掌机", "retro-handheld", [
    "#0f1a12",
    "#1c3324",
    "#2f5536",
    "#4d7a45",
    "#7aa35a",
    "#b7d27a",
    "#e4f0b0",
    "#f4f7d8",
    "#243018",
    "#3d4a22",
    "#6a6230",
    "#9a8440",
    "#c4b06a",
    "#efe6b8",
    "#1a2420",
    "#8aa090",
  ]),
  pal("霓虹夜景", "neon-night", [
    "#070814",
    "#12142a",
    "#1d2150",
    "#2b2f78",
    "#ff2e88",
    "#ff6bb5",
    "#ffd1ea",
    "#00e5ff",
    "#7af0ff",
    "#d6fbff",
    "#b8ff3d",
    "#f4ff9a",
    "#ffb703",
    "#ffe08a",
    "#7b5cff",
    "#cbb8ff",
    "#ffffff",
    "#8a90b8",
  ]),
  pal("暖色像素", "warm-pixel", [
    "#2a1810",
    "#4a2a1c",
    "#7a4030",
    "#b85a38",
    "#e07a45",
    "#f0a05a",
    "#f6c98a",
    "#fbe6c4",
    "#fff6e8",
    "#8c3b2a",
    "#c45c3e",
    "#6b4a32",
    "#a67c52",
    "#d4b48a",
    "#3d5a40",
    "#6d8a58",
    "#c9d6a3",
    "#5a3d4a",
    "#a86b78",
    "#f0d0c8",
  ]),
];

export function getPalette(id) {
  return PALETTES.find((p) => p.id === id) || PALETTES[0];
}

export function paletteHexList(palette) {
  return palette.colors.map((c) => {
    const hex = c
      .slice(0, 3)
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("");
    return `#${hex}`;
  });
}

export function clonePaletteColors(colors) {
  return colors.map((c) => [c[0], c[1], c[2], c[3] ?? 255]);
}
