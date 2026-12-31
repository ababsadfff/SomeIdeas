/**
 * Perceptual color engine: sRGB ↔ linear RGB ↔ CIE Lab / OKLab.
 * Pure functions, safe to import from Node.js and the browser.
 */

const SRGB_TO_LINEAR_CUTOFF = 0.04045;
const LINEAR_TO_SRGB_CUTOFF = 0.0031308;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function clamp01(value) {
  return clamp(value, 0, 1);
}

export function srgbChannelToLinear(channel) {
  const c = clamp01(channel);
  return c <= SRGB_TO_LINEAR_CUTOFF
    ? c / 12.92
    : ((c + 0.055) / 1.055) ** 2.4;
}

export function linearChannelToSrgb(channel) {
  const c = clamp01(channel);
  return c <= LINEAR_TO_SRGB_CUTOFF
    ? 12.92 * c
    : 1.055 * c ** (1 / 2.4) - 0.055;
}

export function hexToRgb(hex) {
  const normalized = normalizeHex(hex);
  if (!normalized) {
    throw new Error(`无效的颜色值: ${hex}`);
  }
  return {
    r: parseInt(normalized.slice(1, 3), 16) / 255,
    g: parseInt(normalized.slice(3, 5), 16) / 255,
    b: parseInt(normalized.slice(5, 7), 16) / 255,
  };
}

export function rgbToHex({ r, g, b }) {
  const toByte = (channel) =>
    Math.round(clamp01(channel) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

export function normalizeHex(input) {
  if (typeof input !== "string") return null;
  let hex = input.trim().toLowerCase();
  if (hex.startsWith("#")) hex = hex.slice(1);
  if (/^[0-9a-f]{3}$/.test(hex)) {
    hex = hex
      .split("")
      .map((ch) => ch + ch)
      .join("");
  }
  if (!/^[0-9a-f]{6}$/.test(hex)) return null;
  return `#${hex}`;
}

export function isValidHex(input) {
  return normalizeHex(input) !== null;
}

function rgbToLinear({ r, g, b }) {
  return {
    r: srgbChannelToLinear(r),
    g: srgbChannelToLinear(g),
    b: srgbChannelToLinear(b),
  };
}

function linearToRgb({ r, g, b }) {
  return {
    r: linearChannelToSrgb(r),
    g: linearChannelToSrgb(g),
    b: linearChannelToSrgb(b),
  };
}

/** CIE XYZ (D65) from linear sRGB. */
function linearRgbToXyz({ r, g, b }) {
  return {
    x: 0.4124564 * r + 0.3575761 * g + 0.1804375 * b,
    y: 0.2126729 * r + 0.7151522 * g + 0.072175 * b,
    z: 0.0193339 * r + 0.119192 * g + 0.9503041 * b,
  };
}

function xyzToLinearRgb({ x, y, z }) {
  return {
    r: 3.2404542 * x - 1.5371385 * y - 0.4985314 * z,
    g: -0.969266 * x + 1.8760108 * y + 0.041556 * z,
    b: 0.0556434 * x - 0.2040259 * y + 1.0572252 * z,
  };
}

const D65 = { x: 0.95047, y: 1, z: 1.08883 };
const LAB_EPSILON = 216 / 24389;
const LAB_KAPPA = 24389 / 27;

function labF(t) {
  return t > LAB_EPSILON ? Math.cbrt(t) : (LAB_KAPPA * t + 16) / 116;
}

function labFInv(t) {
  const t3 = t ** 3;
  return t3 > LAB_EPSILON ? t3 : (116 * t - 16) / LAB_KAPPA;
}

export function srgbToLab(rgb) {
  const xyz = linearRgbToXyz(rgbToLinear(rgb));
  const fx = labF(xyz.x / D65.x);
  const fy = labF(xyz.y / D65.y);
  const fz = labF(xyz.z / D65.z);
  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

export function labToSrgb({ L, a, b }) {
  const fy = (L + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const xyz = {
    x: D65.x * labFInv(fx),
    y: D65.y * labFInv(fy),
    z: D65.z * labFInv(fz),
  };
  return linearToRgb(xyzToLinearRgb(xyz));
}

export function srgbToOklab(rgb) {
  const { r, g, b } = rgbToLinear(rgb);
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;
  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);
  return {
    L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

export function oklabToSrgb({ L, a, b }) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  return linearToRgb({
    r: 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  });
}

export function mixOklab(rgbA, rgbB, t) {
  const a = srgbToOklab(rgbA);
  const b = srgbToOklab(rgbB);
  const u = clamp01(t);
  return oklabToSrgb({
    L: a.L + (b.L - a.L) * u,
    a: a.a + (b.a - a.a) * u,
    b: a.b + (b.b - a.b) * u,
  });
}

export function mixLab(rgbA, rgbB, t) {
  const a = srgbToLab(rgbA);
  const b = srgbToLab(rgbB);
  const u = clamp01(t);
  return labToSrgb({
    L: a.L + (b.L - a.L) * u,
    a: a.a + (b.a - a.a) * u,
    b: a.b + (b.b - a.b) * u,
  });
}

export function mixRgb(rgbA, rgbB, t) {
  const u = clamp01(t);
  return {
    r: rgbA.r + (rgbB.r - rgbA.r) * u,
    g: rgbA.g + (rgbB.g - rgbA.g) * u,
    b: rgbA.b + (rgbB.b - rgbA.b) * u,
  };
}

export function mixColor(rgbA, rgbB, t, space = "oklab") {
  if (space === "lab") return mixLab(rgbA, rgbB, t);
  if (space === "srgb") return mixRgb(rgbA, rgbB, t);
  return mixOklab(rgbA, rgbB, t);
}

export function relativeLuminance(rgb) {
  const { r, g, b } = rgbToLinear(rgb);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastInk(rgb) {
  return relativeLuminance(rgb) > 0.45 ? "#1c1812" : "#f6f0e6";
}

export function rgbDistance(a, b) {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

export function hexToOklab(hex) {
  return srgbToOklab(hexToRgb(hex));
}

export function oklabToHex(oklab) {
  return rgbToHex(oklabToSrgb(oklab));
}
