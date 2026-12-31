import { SEGMENT_NAMES, clampMask, decodeMask } from "./engine.js";

const SEGMENTS = {
  a: "M18 10 H52 L48 16 H22 Z",
  b: "M54 18 V52 L48 48 V22 Z",
  c: "M54 58 V92 L48 88 V62 Z",
  d: "M18 100 H52 L48 94 H22 Z",
  e: "M16 58 V92 L22 88 V62 Z",
  f: "M16 18 V52 L22 48 V22 Z",
  g: "M20 53 H50 L46 59 H24 Z",
};

export function digitCaption(mask) {
  const glyph = decodeMask(mask);
  if (glyph === " ") return "空白";
  if (glyph) return glyph;
  return `0x${clampMask(mask).toString(16).toUpperCase().padStart(2, "0")}`;
}

export function segmentSvg(mask, options = {}) {
  const value = clampMask(mask);
  const preview = options.previewMask == null ? null : clampMask(options.previewMask);
  const selected = Boolean(options.selected);
  const editable = Boolean(options.editable);
  const size = options.size || "lg";
  const paths = SEGMENT_NAMES.map((name, index) => {
    const bit = 1 << index;
    const on = Boolean(value & bit);
    const previewOn = preview == null ? on : Boolean(preview & bit);
    const changed = preview != null && on !== previewOn;
    const cls = [
      "seg",
      previewOn ? "on" : "off",
      changed ? "changed" : "",
      editable ? "editable" : "",
    ]
      .filter(Boolean)
      .join(" ");
    return `<path class="${cls}" data-seg="${index}" d="${SEGMENTS[name]}"></path>`;
  }).join("");

  return `
    <svg class="digit-svg size-${size} ${selected ? "selected" : ""}" viewBox="0 0 70 110" role="img" aria-label="数码管 ${digitCaption(value)}">
      <rect class="tube" x="4" y="3" width="62" height="104" rx="10"></rect>
      ${paths}
    </svg>
  `;
}

export function renderDigitRow(container, masks, options = {}) {
  const preview = options.preview || null;
  const selected = new Set(options.selected || []);
  container.innerHTML = masks
    .map((mask, index) => {
      const previewMask = preview ? preview[index] : null;
      return `
        <button type="button" class="digit-btn ${selected.has(index) ? "is-selected" : ""}" data-digit="${index}" aria-pressed="${selected.has(index)}">
          ${segmentSvg(mask, { previewMask, selected: selected.has(index), editable: options.editable, size: options.size })}
          <span class="digit-cap">${digitCaption(previewMask ?? mask)}</span>
        </button>
      `;
    })
    .join("");
}

export function miniMaskSvg(mask) {
  return segmentSvg(mask, { size: "sm" });
}

export function paintAmbient(canvas, theme) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  const glow = theme === "green" ? "rgba(80,255,140,0.08)" : "rgba(255,176,0,0.09)";
  const g = ctx.createRadialGradient(width * 0.5, height * 0.18, 20, width * 0.5, height * 0.2, width * 0.55);
  g.addColorStop(0, glow);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = theme === "green" ? "rgba(120,255,170,0.035)" : "rgba(255,190,80,0.035)";
  for (let y = 0; y < height; y += 3) {
    ctx.fillRect(0, y, width, 1);
  }
}
