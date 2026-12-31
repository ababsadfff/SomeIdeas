export const BATH_DEFAULT = "#f3ead7";

export const PALETTES = [
  {
    id: "qinghua",
    name: "青花水墨",
    bath: "#f4efe4",
    colors: ["#1b3a4b", "#245c7a", "#3d7ea6", "#d9e6ef", "#0f1c24", "#7aa0b8", "#f7f1e4"],
  },
  {
    id: "sakura",
    name: "浮世春樱",
    bath: "#f7efe8",
    colors: ["#c45c78", "#e8a0b0", "#f3d5c8", "#6b8f71", "#3d4a3e", "#f6e7c1", "#8b4d6b"],
  },
  {
    id: "peacock",
    name: "孔雀琉璃",
    bath: "#eef4ef",
    colors: ["#0e6b5c", "#14919b", "#1d4e89", "#d4af37", "#083d3a", "#7dcfb6", "#f2e8c9"],
  },
  {
    id: "amber",
    name: "落日琥珀",
    bath: "#f6ead8",
    colors: ["#b85c38", "#e09f3e", "#9e2a2b", "#540b0e", "#f2c14e", "#fff3d6", "#6f1d1b"],
  },
];

export function paletteById(id) {
  return PALETTES.find((p) => p.id === id) || PALETTES[0];
}

export function isHexColor(value) {
  return typeof value === "string" && /^#([0-9a-fA-F]{6})$/.test(value);
}
