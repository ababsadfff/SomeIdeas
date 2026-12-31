import { flowerToSvg, polygonPath } from "./flowers.js";

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function buildSvg({ width, height, shape, elements, palette, showOutline }) {
  const holes = (shape.holes ?? [])
    .map((hole, i) => `<path d="${polygonPath(hole)}" fill="${palette.bg}" stroke="${showOutline ? palette.outline : "none"}" stroke-width="1.4" data-hole="${i}" />`)
    .join("");
  const flowers = elements.map((el) => flowerToSvg(el, palette)).join("");
  const outline = showOutline
    ? `<path d="${polygonPath(shape.outer)}" fill="none" stroke="${palette.outline}" stroke-width="2" />`
    : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="${palette.bg}" />
  <path d="${polygonPath(shape.outer)}" fill="${palette.paper}" />
  <g>${flowers}</g>
  ${holes}
  ${outline}
</svg>
`;
}

export function exportSvgFile(payload) {
  const svg = buildSvg(payload);
  downloadBlob(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), "floral-atelier.svg");
}

export function exportPngFile(canvas, filename = "floral-atelier.png") {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, filename);
      resolve(Boolean(blob));
    }, "image/png");
  });
}
