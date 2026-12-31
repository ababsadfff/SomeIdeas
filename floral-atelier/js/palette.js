export const PALETTES = [
  {
    id: "sakura",
    name: "春日樱庭",
    bg: "#f7efe6",
    paper: "#fff8f1",
    ink: "#5a3a42",
    outline: "#7a4554",
    petal: "#f4a7be",
    petalAlt: "#ffd0dc",
    center: "#f2c14e",
    leaf: "#7eae72",
    leafAlt: "#c5ddb0",
    bud: "#e989a6",
    accent: "#c45c78",
  },
  {
    id: "summer",
    name: "夏阳向日",
    bg: "#eef6ea",
    paper: "#fbfff6",
    ink: "#2f4a32",
    outline: "#3d5c38",
    petal: "#f0c43a",
    petalAlt: "#ffe28a",
    center: "#6b3b1f",
    leaf: "#4f8f4a",
    leafAlt: "#b7d98a",
    bud: "#e8b84a",
    accent: "#d9892b",
  },
  {
    id: "night",
    name: "夜樱物语",
    bg: "#1b1730",
    paper: "#262044",
    ink: "#f3e6ff",
    outline: "#d7b8ff",
    petal: "#e38ad4",
    petalAlt: "#f7c6ef",
    center: "#f6d36b",
    leaf: "#6f8fbf",
    leafAlt: "#b7c8ea",
    bud: "#c56bb8",
    accent: "#9b7dff",
  },
  {
    id: "washi",
    name: "和风绘卷",
    bg: "#f3ead7",
    paper: "#fbf4e4",
    ink: "#3b2a22",
    outline: "#5a4034",
    petal: "#d4543c",
    petalAlt: "#f0a080",
    center: "#e0b14a",
    leaf: "#5d7a4a",
    leafAlt: "#c2b48a",
    bud: "#b84332",
    accent: "#8c2f2f",
  },
  {
    id: "mint",
    name: "薄荷花房",
    bg: "#e7f4f1",
    paper: "#f5fffc",
    ink: "#234944",
    outline: "#2f615b",
    petal: "#f7f3ea",
    petalAlt: "#ffffff",
    center: "#f0c14d",
    leaf: "#4ea392",
    leafAlt: "#b7e0d4",
    bud: "#d9efe8",
    accent: "#2f8f80",
  },
];

export function getPalette(id) {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0];
}

export function resolvePalette(id, custom) {
  if (id === "custom" && custom) {
    const base = getPalette("sakura");
    return {
      ...base,
      id: "custom",
      name: "自定义",
      petal: custom.petal || base.petal,
      petalAlt: custom.petalAlt || lighten(custom.petal || base.petal, 0.28),
      center: custom.center || base.center,
      leaf: custom.leaf || base.leaf,
      leafAlt: custom.leafAlt || lighten(custom.leaf || base.leaf, 0.28),
      bg: custom.bg || base.bg,
      paper: custom.bg || base.paper,
      bud: custom.petal || base.bud,
      accent: custom.petal || base.accent,
      outline: custom.outline || base.outline,
      ink: custom.outline || base.ink,
    };
  }
  return getPalette(id);
}

export function isHexColor(value) {
  return typeof value === "string" && /^#([0-9a-fA-F]{6})$/.test(value);
}

function lighten(hex, amount) {
  const n = hex.replace("#", "");
  const rgb = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16));
  const mixed = rgb.map((c) => Math.round(c + (255 - c) * amount));
  return `#${mixed.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

export function defaultCustomColors() {
  const p = getPalette("sakura");
  return {
    petal: p.petal,
    center: p.center,
    leaf: p.leaf,
    bg: p.bg,
    outline: p.outline,
  };
}
