/** High-contrast palettes for 4 / 8 / 16 color depths. */

export const PALETTE_FAMILIES = {
  spectral: {
    id: "spectral",
    name: "鲜艳光谱",
    colors16: [
      "#111111", "#F4F1EA", "#E10600", "#FF6A00",
      "#FFD000", "#7CB518", "#00A86B", "#00B4D8",
      "#1D4ED8", "#5B21B6", "#C026D3", "#F72585",
      "#7F5539", "#6B7280", "#84CC16", "#22D3EE",
    ],
  },
  bauhaus: {
    id: "bauhaus",
    name: "包豪斯",
    colors16: [
      "#1A1A1A", "#F7F3E9", "#D7263D", "#F46036",
      "#F2C14E", "#2E86AB", "#1B4965", "#A23B72",
      "#3D348B", "#119822", "#F18F01", "#C73E1D",
      "#5C4B51", "#8D99AE", "#2B2D42", "#E9C46A",
    ],
  },
  neon: {
    id: "neon",
    name: "霓虹暗夜",
    colors16: [
      "#050508", "#F8FAFC", "#FF2E63", "#FF9F1C",
      "#F9F871", "#39FF14", "#00F5D4", "#00BBF9",
      "#4361EE", "#7B2CBF", "#F72585", "#FF006E",
      "#FFBE0B", "#80FFDB", "#B5179E", "#4CC9F0",
    ],
  },
  print: {
    id: "print",
    name: "印刷安全",
    colors16: [
      "#000000", "#FFFFFF", "#0072B2", "#E69F00",
      "#009E73", "#D55E00", "#CC79A7", "#56B4E9",
      "#F0E442", "#882255", "#332288", "#117733",
      "#AA4499", "#44AA99", "#999933", "#661100",
    ],
  },
};

export const PALETTE_IDS = Object.keys(PALETTE_FAMILIES);

export function hexToRgb(hex) {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

export function rgbToHex(r, g, b) {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
      .join("")
  );
}

function luminance(rgb) {
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function dist2(a, b) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

/** Pick a well-separated subset: keep darkest, lightest, then farthest-point sampling. */
function subset(colors16, n) {
  if (n >= colors16.length) return colors16.slice();
  const rgb = colors16.map(hexToRgb);
  const chosen = [];
  let darkest = 0;
  let lightest = 0;
  for (let i = 1; i < rgb.length; i++) {
    if (luminance(rgb[i]) < luminance(rgb[darkest])) darkest = i;
    if (luminance(rgb[i]) > luminance(rgb[lightest])) lightest = i;
  }
  chosen.push(darkest);
  if (lightest !== darkest) chosen.push(lightest);
  while (chosen.length < n) {
    let best = -1;
    let bestScore = -1;
    for (let i = 0; i < rgb.length; i++) {
      if (chosen.includes(i)) continue;
      let minD = Infinity;
      for (const c of chosen) minD = Math.min(minD, dist2(rgb[i], rgb[c]));
      if (minD > bestScore) {
        bestScore = minD;
        best = i;
      }
    }
    chosen.push(best);
  }
  return chosen.map((i) => colors16[i]);
}

export function getPalette(familyId, colorCount) {
  const family = PALETTE_FAMILIES[familyId] || PALETTE_FAMILIES.spectral;
  const hexes = subset(family.colors16, colorCount);
  return {
    familyId: family.id,
    name: family.name,
    colorCount,
    bits: Math.log2(colorCount),
    hexes,
    rgb: hexes.map(hexToRgb),
  };
}

export function bitsPerCell(colorCount) {
  if (colorCount === 4) return 2;
  if (colorCount === 8) return 3;
  if (colorCount === 16) return 4;
  throw new Error("色深仅支持 4 / 8 / 16 色");
}

export const STRUCT_DARK = [18, 18, 20];
export const STRUCT_LIGHT = [247, 244, 236];
export const QUIET_COLOR = [247, 244, 236];
