import { sampleFamily, screenToComplex } from "./math.js";
import { colorizeSample, getPalette } from "./palettes.js";

function now() {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

export function renderBuffer(width, height, view, options = {}) {
  const step = Math.max(1, options.step || 1);
  const palette = getPalette(view.palette);
  const data = new Uint8ClampedArray(width * height * 4);
  const family = view.family;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const c = screenToComplex(x + 0.5, y + 0.5, width, height, view);
      const sample = sampleFamily(family, c.x, c.y, view);
      const rgb = colorizeSample(sample, family, palette, view.phase, view.maxIter);
      for (let oy = 0; oy < step && y + oy < height; oy += 1) {
        for (let ox = 0; ox < step && x + ox < width; ox += 1) {
          const i = ((y + oy) * width + (x + ox)) * 4;
          data[i] = rgb[0];
          data[i + 1] = rgb[1];
          data[i + 2] = rgb[2];
          data[i + 3] = 255;
        }
      }
    }
  }

  return data;
}

export function paintBuffer(ctx, width, height, data) {
  const image = ctx.createImageData(width, height);
  image.data.set(data);
  ctx.putImageData(image, 0, 0);
}

export function createProgressiveRenderer(canvas, options = {}) {
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  const previewStep = options.previewStep || 4;
  const tile = options.tile || 48;
  const budgetMs = options.budgetMs || 10;
  let job = 0;
  let raf = 0;
  let lastView = null;
  let interacting = false;
  let onStatus = options.onStatus || (() => {});

  function resizeToDisplay() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    return { width, height, dpr };
  }

  function cancel() {
    job += 1;
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  function drawPreview(view) {
    const { width, height } = resizeToDisplay();
    const data = renderBuffer(width, height, view, { step: previewStep });
    paintBuffer(ctx, width, height, data);
    onStatus({ phase: "preview", progress: 0.15, width, height });
  }

  function refine(view, token) {
    const { width, height } = resizeToDisplay();
    const image = ctx.createImageData(width, height);
    const palette = getPalette(view.palette);
    const tilesX = Math.ceil(width / tile);
    const tilesY = Math.ceil(height / tile);
    const total = tilesX * tilesY;
    let index = 0;

    const step = () => {
      if (token !== job) return;
      const start = now();
      while (index < total && now() - start < budgetMs) {
        const tx = index % tilesX;
        const ty = Math.floor(index / tilesX);
        const x0 = tx * tile;
        const y0 = ty * tile;
        const x1 = Math.min(width, x0 + tile);
        const y1 = Math.min(height, y0 + tile);
        for (let y = y0; y < y1; y += 1) {
          for (let x = x0; x < x1; x += 1) {
            const c = screenToComplex(x + 0.5, y + 0.5, width, height, view);
            const sample = sampleFamily(view.family, c.x, c.y, view);
            const rgb = colorizeSample(sample, view.family, palette, view.phase, view.maxIter);
            const i = (y * width + x) * 4;
            image.data[i] = rgb[0];
            image.data[i + 1] = rgb[1];
            image.data[i + 2] = rgb[2];
            image.data[i + 3] = 255;
          }
        }
        ctx.putImageData(image, 0, 0, x0, y0, x1 - x0, y1 - y0);
        index += 1;
      }
      const progress = index / total;
      onStatus({
        phase: index < total ? "refine" : "idle",
        progress,
        width,
        height,
      });
      if (index < total) {
        raf = requestAnimationFrame(step);
      } else {
        raf = 0;
      }
    };

    raf = requestAnimationFrame(step);
  }

  function render(view, { preview = false } = {}) {
    lastView = view;
    interacting = preview;
    cancel();
    const token = job;
    if (preview) {
      drawPreview(view);
      return;
    }
    drawPreview(view);
    refine(view, token);
  }

  function setInteracting(flag) {
    interacting = flag;
    if (!flag && lastView) {
      render(lastView, { preview: false });
    }
  }

  return {
    render,
    cancel,
    resizeToDisplay,
    setInteracting,
    isInteracting() {
      return interacting;
    },
    getContext() {
      return ctx;
    },
  };
}

export function renderJuliaPreview(canvas, juliaRe, juliaIm, view) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const cssW = rect.width || canvas.clientWidth || 280;
  const cssH = rect.height || canvas.clientHeight || 210;
  const width = Math.max(1, Math.round(cssW * dpr));
  const height = Math.max(1, Math.round(cssH * dpr));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const previewView = {
    ...view,
    family: "julia",
    centerX: 0,
    centerY: 0,
    scale: 3.0,
    juliaRe,
    juliaIm,
    maxIter: Math.min(view.maxIter, 180),
  };
  const data = renderBuffer(width, height, previewView, { step: width > 220 ? 2 : 1 });
  paintBuffer(ctx, width, height, data);
}

export async function exportPng(view, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  const data = renderBuffer(width, height, view, { step: 1 });
  paintBuffer(ctx, width, height, data);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  return blob;
}
