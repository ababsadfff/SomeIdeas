/** 调色板定义与插值。 */

export const PALETTE_STOPS = {
  cyber: ["#050314", "#3d1b8a", "#ff2bd6", "#2de2ff", "#f8f7ff"],
  amber: ["#140c04", "#6b3a08", "#e39a1a", "#ffd27a", "#fff4d6"],
  aurora: ["#031018", "#0b3d5c", "#2bb7c9", "#7dffd2", "#e8fbff"],
  sunset: ["#1a0610", "#7a1848", "#ff5a3c", "#ffb347", "#ffe6c2"],
};

export function hexToRgb(hex) {
  const raw = String(hex || "").replace("#", "").trim();
  const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  const n = Number.parseInt(full, 16);
  if (!Number.isFinite(n) || full.length !== 6) {
    return { r: 0, g: 0, b: 0 };
  }
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

export function rgbToHex({ r, g, b }) {
  const to = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function lerpRgb(a, b, t) {
  const u = Math.max(0, Math.min(1, Number(t) || 0));
  return {
    r: lerp(a.r, b.r, u),
    g: lerp(a.g, b.g, u),
    b: lerp(a.b, b.b, u),
  };
}

export function interpolatePalette(paletteId, t) {
  const stops = PALETTE_STOPS[paletteId] || PALETTE_STOPS.cyber;
  const u = Math.max(0, Math.min(1, Number(t) || 0));
  if (stops.length === 1) return hexToRgb(stops[0]);
  const scaled = u * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(scaled));
  const local = scaled - i;
  return lerpRgb(hexToRgb(stops[i]), hexToRgb(stops[i + 1]), local);
}

export function paletteCss(paletteId, t, alpha = 1) {
  const { r, g, b } = interpolatePalette(paletteId, t);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a})`;
}

export function paletteStops(paletteId) {
  return (PALETTE_STOPS[paletteId] || PALETTE_STOPS.cyber).slice();
}

export function mixTowardWhite(rgb, amount) {
  const u = Math.max(0, Math.min(1, amount));
  return lerpRgb(rgb, { r: 255, g: 255, b: 255 }, u);
}
