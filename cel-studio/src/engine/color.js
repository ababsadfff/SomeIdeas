/** Color helpers for Cel Studio. Pure ES module, Node-safe. */

export function clampByte(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(255, Math.round(v)));
}

export function rgba(r, g, b, a = 255) {
  return [clampByte(r), clampByte(g), clampByte(b), clampByte(a)];
}

export function colorsEqual(a, b) {
  if (!a || !b) return a === b;
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
}

export function cloneColor(c) {
  return [c[0], c[1], c[2], c[3]];
}

export function parseHex(hex) {
  if (typeof hex !== "string") throw new Error("颜色必须是十六进制字符串");
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3) {
    h = h.split("").map((ch) => ch + ch).join("");
  }
  if (h.length === 6) h += "ff";
  if (!/^[0-9a-fA-F]{8}$/.test(h)) throw new Error(`无效颜色: ${hex}`);
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
    parseInt(h.slice(6, 8), 16),
  ];
}

export function toHex(color, withAlpha = false) {
  const [r, g, b, a] = color;
  const hex = [r, g, b].map((v) => clampByte(v).toString(16).padStart(2, "0")).join("");
  if (!withAlpha) return `#${hex}`;
  return `#${hex}${clampByte(a).toString(16).padStart(2, "0")}`;
}

export function colorDistanceSq(a, b) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  const da = (a[3] ?? 255) - (b[3] ?? 255);
  return dr * dr + dg * dg + db * db + da * da;
}

export function mixColors(src, dst, opacity) {
  const sa = ((src[3] ?? 255) / 255) * opacity;
  const da = (dst[3] ?? 255) / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) return [0, 0, 0, 0];
  const out = [0, 0, 0, 0];
  for (let i = 0; i < 3; i++) {
    out[i] = clampByte((src[i] * sa + dst[i] * da * (1 - sa)) / outA);
  }
  out[3] = clampByte(outA * 255);
  return out;
}

export function tintColor(color, tint, amount) {
  const t = Math.max(0, Math.min(1, amount));
  return [
    clampByte(color[0] * (1 - t) + tint[0] * t),
    clampByte(color[1] * (1 - t) + tint[1] * t),
    clampByte(color[2] * (1 - t) + tint[2] * t),
    color[3],
  ];
}

export const TRANSPARENT = Object.freeze([0, 0, 0, 0]);
