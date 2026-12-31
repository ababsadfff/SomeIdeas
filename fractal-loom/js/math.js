/** Pure fractal math kernel — usable in the browser and in Node tests. */

export const FAMILIES = Object.freeze({
  mandelbrot: "mandelbrot",
  julia: "julia",
  burningShip: "burningShip",
  newton: "newton",
});

export const FAMILY_LABELS = Object.freeze({
  mandelbrot: "曼德勃罗集",
  julia: "朱利亚集",
  burningShip: "燃烧船分形",
  newton: "牛顿分形",
});

export const NEWTON_ROOTS = Object.freeze([
  { re: 1, im: 0 },
  { re: -0.5, im: Math.sqrt(3) / 2 },
  { re: -0.5, im: -Math.sqrt(3) / 2 },
]);

const ESCAPE_R2 = 256;
const NEWTON_EPS2 = 1e-12;

export function defaultView(family = FAMILIES.mandelbrot) {
  switch (family) {
    case FAMILIES.julia:
      return {
        family,
        centerX: 0,
        centerY: 0,
        scale: 3.0,
        juliaRe: -0.8,
        juliaIm: 0.156,
        maxIter: 256,
        palette: "aurora",
        phase: 0,
      };
    case FAMILIES.burningShip:
      return {
        family,
        centerX: -0.4,
        centerY: -0.5,
        scale: 3.2,
        juliaRe: -0.8,
        juliaIm: 0.156,
        maxIter: 256,
        palette: "lava",
        phase: 0,
      };
    case FAMILIES.newton:
      return {
        family,
        centerX: 0,
        centerY: 0,
        scale: 3.6,
        juliaRe: -0.8,
        juliaIm: 0.156,
        maxIter: 64,
        palette: "nebula",
        phase: 0,
      };
    default:
      return {
        family: FAMILIES.mandelbrot,
        centerX: -0.5,
        centerY: 0,
        scale: 2.7,
        juliaRe: -0.8,
        juliaIm: 0.156,
        maxIter: 256,
        palette: "aurora",
        phase: 0,
      };
  }
}

export function cloneView(view) {
  return {
    family: view.family,
    centerX: view.centerX,
    centerY: view.centerY,
    scale: view.scale,
    juliaRe: view.juliaRe,
    juliaIm: view.juliaIm,
    maxIter: view.maxIter,
    palette: view.palette,
    phase: view.phase,
  };
}

export function viewsEqual(a, b) {
  if (!a || !b) return false;
  return (
    a.family === b.family &&
    a.centerX === b.centerX &&
    a.centerY === b.centerY &&
    a.scale === b.scale &&
    a.juliaRe === b.juliaRe &&
    a.juliaIm === b.juliaIm &&
    a.maxIter === b.maxIter &&
    a.palette === b.palette &&
    a.phase === b.phase
  );
}

/** `scale` is the plane span of the shorter canvas side, keeping square pixels. */
export function planeExtents(width, height, scale) {
  if (width >= height) {
    return { planeW: scale * (width / height), planeH: scale };
  }
  return { planeW: scale, planeH: scale * (height / width) };
}

export function screenToComplex(px, py, width, height, view) {
  const { planeW, planeH } = planeExtents(width, height, view.scale);
  const x = view.centerX + (px / width - 0.5) * planeW;
  const y = view.centerY + (0.5 - py / height) * planeH;
  return { x, y };
}

export function complexToScreen(x, y, width, height, view) {
  const { planeW, planeH } = planeExtents(width, height, view.scale);
  const px = ((x - view.centerX) / planeW + 0.5) * width;
  const py = (0.5 - (y - view.centerY) / planeH) * height;
  return { px, py };
}

export function zoomAt(view, px, py, width, height, factor) {
  const before = screenToComplex(px, py, width, height, view);
  const next = cloneView(view);
  next.scale = clamp(view.scale * factor, 1e-12, 16);
  const after = screenToComplex(px, py, width, height, next);
  next.centerX += before.x - after.x;
  next.centerY += before.y - after.y;
  return next;
}

export function panByPixels(view, dx, dy, width, height) {
  const next = cloneView(view);
  const { planeW, planeH } = planeExtents(width, height, view.scale);
  next.centerX -= (dx / width) * planeW;
  next.centerY += (dy / height) * planeH;
  return next;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function mandelbrotInterior(cx, cy) {
  const x = cx - 0.25;
  const y2 = cy * cy;
  const q = x * x + y2;
  if (q * (q + x) <= 0.25 * y2) return true;
  const dx = cx + 1;
  return dx * dx + y2 <= 0.0625;
}

/**
 * Smooth escape-time: iter + 1 - log2(log2(|z|)).
 * Interior / non-escape returns { escaped:false, iter:maxIter, smooth:maxIter }.
 */
export function iterateEscape(zx, zy, cx, cy, maxIter, mutate) {
  let x = zx;
  let y = zy;
  let x2 = x * x;
  let y2 = y * y;
  let iter = 0;

  while (x2 + y2 <= ESCAPE_R2 && iter < maxIter) {
    if (mutate === "burningShip") {
      x = Math.abs(x);
      y = Math.abs(y);
      x2 = x * x;
      y2 = y * y;
    }
    const xt = x2 - y2 + cx;
    y = 2 * x * y + cy;
    x = xt;
    x2 = x * x;
    y2 = y * y;
    iter += 1;
  }

  if (iter >= maxIter) {
    return { escaped: false, iter: maxIter, smooth: maxIter, zx: x, zy: y };
  }

  const mag = Math.sqrt(x2 + y2);
  const smooth = iter + 1 - Math.log2(Math.log2(mag));
  return { escaped: true, iter, smooth, zx: x, zy: y };
}

export function mandelbrot(cx, cy, maxIter = 256) {
  if (mandelbrotInterior(cx, cy)) {
    return { escaped: false, iter: maxIter, smooth: maxIter, zx: 0, zy: 0 };
  }
  return iterateEscape(0, 0, cx, cy, maxIter, "square");
}

export function julia(zx, zy, cx, cy, maxIter = 256) {
  return iterateEscape(zx, zy, cx, cy, maxIter, "square");
}

export function burningShip(cx, cy, maxIter = 256) {
  return iterateEscape(0, 0, cx, cy, maxIter, "burningShip");
}

export function newton(zx, zy, maxIter = 64) {
  let x = zx;
  let y = zy;
  let iter = 0;

  while (iter < maxIter) {
    const x2 = x * x;
    const y2 = y * y;
    const r2 = x2 + y2;
    if (r2 < 1e-24) {
      return { root: -1, iter, smooth: iter, zx: x, zy: y, converged: false };
    }

    // z^2
    const z2x = x2 - y2;
    const z2y = 2 * x * y;
    // z^3
    const z3x = z2x * x - z2y * y;
    const z3y = z2x * y + z2y * x;
    // f = z^3 - 1
    const fx = z3x - 1;
    const fy = z3y;
    // f' = 3 z^2
    const dx = 3 * z2x;
    const dy = 3 * z2y;
    const d2 = dx * dx + dy * dy;
    // f / f'
    const qx = (fx * dx + fy * dy) / d2;
    const qy = (fy * dx - fx * dy) / d2;
    x -= qx;
    y -= qy;
    iter += 1;

    for (let i = 0; i < NEWTON_ROOTS.length; i += 1) {
      const rx = x - NEWTON_ROOTS[i].re;
      const ry = y - NEWTON_ROOTS[i].im;
      if (rx * rx + ry * ry < NEWTON_EPS2) {
        const dist = Math.sqrt(rx * rx + ry * ry);
        const smooth = iter + Math.log(NEWTON_EPS2) / Math.log(Math.max(dist, 1e-18));
        return { root: i, iter, smooth, zx: x, zy: y, converged: true };
      }
    }
  }

  return { root: -1, iter: maxIter, smooth: maxIter, zx: x, zy: y, converged: false };
}

export function sampleFamily(family, x, y, view) {
  switch (family) {
    case FAMILIES.julia:
      return julia(x, y, view.juliaRe, view.juliaIm, view.maxIter);
    case FAMILIES.burningShip:
      return burningShip(x, y, view.maxIter);
    case FAMILIES.newton:
      return newton(x, y, view.maxIter);
    default:
      return mandelbrot(x, y, view.maxIter);
  }
}

export function isBoundedMandelbrot(cx, cy, maxIter = 256) {
  return !mandelbrot(cx, cy, maxIter).escaped;
}

export function formatComplex(re, im, digits = 6) {
  const sign = im < 0 ? "−" : "+";
  return `${re.toFixed(digits)} ${sign} ${Math.abs(im).toFixed(digits)}i`;
}

export function zoomLevel(scale) {
  return 2.7 / scale;
}
