/** Pixel-buffer renderer that works in Node and the browser. */

import { ROLE } from "./format.mjs";
import { QUIET_COLOR, STRUCT_DARK, STRUCT_LIGHT } from "./palettes.mjs";

export function createImage(width, height, fill = QUIET_COLOR) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = fill[0];
    data[i * 4 + 1] = fill[1];
    data[i * 4 + 2] = fill[2];
    data[i * 4 + 3] = 255;
  }
  return { width, height, data };
}

export function cloneImage(img) {
  return { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) };
}

export function cellColor(layout, palette, r, c) {
  const i = r * layout.size + c;
  const role = layout.roles[i];
  const v = layout.values[i];
  switch (role) {
    case ROLE.FINDER_DARK:
    case ROLE.TIMING_DARK:
    case ROLE.ALIGN_DARK:
      return STRUCT_DARK;
    case ROLE.FINDER_LIGHT:
    case ROLE.SEPARATOR:
    case ROLE.TIMING_LIGHT:
    case ROLE.ALIGN_LIGHT:
      return STRUCT_LIGHT;
    case ROLE.FORMAT:
      return v ? STRUCT_DARK : STRUCT_LIGHT;
    case ROLE.CALIBRATION:
    case ROLE.DATA:
    default:
      return palette.rgb[v % palette.rgb.length];
  }
}

export function renderMatrix(encoded, options = {}) {
  const cellSize = options.cellSize ?? 10;
  const quiet = options.quiet ?? 4;
  const layout = encoded.layout;
  const palette = encoded.palette;
  const size = layout.size;
  const dim = (size + quiet * 2) * cellSize;
  const img = createImage(dim, dim, QUIET_COLOR);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const [R, G, B] = cellColor(layout, palette, r, c);
      const x0 = (c + quiet) * cellSize;
      const y0 = (r + quiet) * cellSize;
      for (let y = 0; y < cellSize; y++) {
        for (let x = 0; x < cellSize; x++) {
          const p = ((y0 + y) * dim + (x0 + x)) * 4;
          img.data[p] = R;
          img.data[p + 1] = G;
          img.data[p + 2] = B;
          img.data[p + 3] = 255;
        }
      }
    }
  }
  return { image: img, cellSize, quiet, size };
}

export function imageToSvg(encoded, options = {}) {
  const cellSize = options.cellSize ?? 10;
  const quiet = options.quiet ?? 4;
  const layout = encoded.layout;
  const palette = encoded.palette;
  const size = layout.size;
  const dim = (size + quiet * 2) * cellSize;
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${dim}" height="${dim}" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges">`,
    `<rect width="100%" height="100%" fill="rgb(${QUIET_COLOR.join(",")})"/>`,
  ];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const [R, G, B] = cellColor(layout, palette, r, c);
      const x = (c + quiet) * cellSize;
      const y = (r + quiet) * cellSize;
      parts.push(
        `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" fill="rgb(${R},${G},${B})"/>`
      );
    }
  }
  parts.push("</svg>");
  return parts.join("");
}

export function sampleBilinear(img, x, y) {
  const { width, height, data } = img;
  if (x < 0 || y < 0 || x >= width - 1 || y >= height - 1) {
    const xi = Math.max(0, Math.min(width - 1, Math.round(x)));
    const yi = Math.max(0, Math.min(height - 1, Math.round(y)));
    const p = (yi * width + xi) * 4;
    return [data[p], data[p + 1], data[p + 2]];
  }
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = x0 + 1;
  const y1 = y0 + 1;
  const fx = x - x0;
  const fy = y - y0;
  const p00 = (y0 * width + x0) * 4;
  const p10 = (y0 * width + x1) * 4;
  const p01 = (y1 * width + x0) * 4;
  const p11 = (y1 * width + x1) * 4;
  const out = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const v0 = data[p00 + k] * (1 - fx) + data[p10 + k] * fx;
    const v1 = data[p01 + k] * (1 - fx) + data[p11 + k] * fx;
    out[k] = v0 * (1 - fy) + v1 * fy;
  }
  return out;
}

export function putImageData(ctx, img) {
  const id = ctx.createImageData(img.width, img.height);
  id.data.set(img.data);
  ctx.putImageData(id, 0, 0);
}

export function canvasToImage(canvas) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const id = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { width: canvas.width, height: canvas.height, data: id.data };
}
