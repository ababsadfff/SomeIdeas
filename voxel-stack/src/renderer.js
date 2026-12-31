import { EMPTY, getVoxel, occupied } from "./core/volume.js";
import {
  applyShade,
  computeVoxelNormal,
  hexToRgb,
  lambertShade,
  rotateNormalYaw,
  sunDirection,
} from "./core/normals.js";
import { extractLayer } from "./core/layers.js";
import { describeStrip } from "./core/strip.js";

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function createStudioState() {
  return {
    yaw: 0.7,
    pitch: 0.92,
    autoSpin: true,
    spinSpeed: 0.45,
    sunAzimuth: 38,
    sunElevation: 52,
    ambient: 0.3,
    showShadow: true,
    zoom: 1,
  };
}

function shadeLayerCanvas(volume, z, palette, yaw, sun, ambient) {
  const canvas = makeCanvas(volume.width, volume.depth);
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(volume.width, volume.depth);
  const data = image.data;

  for (let y = 0; y < volume.depth; y += 1) {
    for (let x = 0; x < volume.width; x += 1) {
      const color = getVoxel(volume, x, y, z);
      const i = (y * volume.width + x) * 4;
      if (color === EMPTY) {
        data[i + 3] = 0;
        continue;
      }
      const rgb = hexToRgb(palette[color] || "#ff00ff");
      const local = computeVoxelNormal(volume, x, y, z);
      const world = rotateNormalYaw(local, yaw);
      const shade = lambertShade(world, sun, ambient);
      const lit = applyShade(rgb, shade);
      data[i] = lit.r;
      data[i + 1] = lit.g;
      data[i + 2] = lit.b;
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(image, 0, 0);
  return canvas;
}

function occupancyMask(volume) {
  const mask = new Uint8Array(volume.width * volume.depth);
  for (let y = 0; y < volume.depth; y += 1) {
    for (let x = 0; x < volume.width; x += 1) {
      for (let z = 0; z < volume.height; z += 1) {
        if (occupied(volume, x, y, z)) {
          mask[y * volume.width + x] = 1;
          break;
        }
      }
    }
  }
  return mask;
}

function drawGround(ctx, cx, cy, radius, pitch) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, Math.max(0.28, Math.sin(pitch) * 0.72 + 0.18));
  const glow = ctx.createRadialGradient(0, 0, radius * 0.1, 0, 0, radius);
  glow.addColorStop(0, "rgba(232, 196, 138, 0.16)");
  glow.addColorStop(0.55, "rgba(90, 70, 42, 0.18)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(232, 196, 138, 0.18)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawShadow(ctx, volume, mask, cx, cy, scale, yaw, pitch) {
  ctx.save();
  ctx.translate(cx, cy + scale * 1.4);
  ctx.rotate(yaw);
  ctx.scale(1, Math.max(0.22, Math.cos(pitch) * 0.55 + 0.18));
  ctx.translate((-volume.width * scale) / 2, (-volume.depth * scale) / 2);

  for (let pass = 3; pass >= 1; pass -= 1) {
    ctx.fillStyle = `rgba(8, 10, 8, ${0.07 * pass})`;
    const grow = pass * 0.55;
    for (let y = 0; y < volume.depth; y += 1) {
      for (let x = 0; x < volume.width; x += 1) {
        if (!mask[y * volume.width + x]) continue;
        ctx.fillRect(
          x * scale - grow,
          y * scale - grow,
          scale + grow * 2,
          scale + grow * 2,
        );
      }
    }
  }
  ctx.restore();
}

export function renderTurntable(canvas, volume, palette, studio) {
  const ctx = canvas.getContext("2d");
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const cssW = canvas.clientWidth || 640;
  const cssH = canvas.clientHeight || 480;
  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const bg = ctx.createLinearGradient(0, 0, 0, cssH);
  bg.addColorStop(0, "#1a221c");
  bg.addColorStop(0.55, "#121612");
  bg.addColorStop(1, "#0c100e");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cssW, cssH);

  ctx.fillStyle = "rgba(232, 196, 138, 0.035)";
  for (let i = 0; i < 28; i += 1) {
    const px = ((i * 97) % cssW) + 8;
    const py = ((i * 53) % cssH) + 6;
    ctx.fillRect(px, py, 2, 2);
  }

  const sun = sunDirection(studio.sunAzimuth, studio.sunElevation);
  const maxDim = Math.max(volume.width, volume.depth, volume.height);
  const fit = Math.min(cssW, cssH) * 0.62 * studio.zoom;
  const scale = Math.max(4, fit / maxDim);
  const spacing = scale * Math.max(0.28, Math.cos(studio.pitch) * 0.92);
  const stackHeight = (volume.height - 1) * spacing;
  const cx = cssW / 2;
  const cy = cssH / 2 + stackHeight * 0.28;

  drawGround(ctx, cx, cy + scale * 1.8, Math.max(volume.width, volume.depth) * scale * 0.95, studio.pitch);

  if (studio.showShadow) {
    drawShadow(ctx, volume, occupancyMask(volume), cx, cy, scale, studio.yaw, studio.pitch);
  }

  ctx.imageSmoothingEnabled = false;

  for (let z = 0; z < volume.height; z += 1) {
    const layer = shadeLayerCanvas(volume, z, palette, studio.yaw, sun, studio.ambient);
    const oy = cy - z * spacing;
    ctx.save();
    ctx.translate(cx, oy);
    ctx.rotate(studio.yaw);
    ctx.drawImage(
      layer,
      (-volume.width * scale) / 2,
      (-volume.depth * scale) / 2,
      volume.width * scale,
      volume.depth * scale,
    );
    ctx.restore();
  }

  return { scale, cx, cy };
}

export function renderSliceEditor(canvas, volume, palette, layer, options) {
  const ctx = canvas.getContext("2d");
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const cssW = canvas.clientWidth || 320;
  const cssH = canvas.clientHeight || 320;
  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const pad = 10;
  const cell = Math.floor(Math.min((cssW - pad * 2) / volume.width, (cssH - pad * 2) / volume.depth));
  const gridW = cell * volume.width;
  const gridH = cell * volume.depth;
  const ox = Math.floor((cssW - gridW) / 2);
  const oy = Math.floor((cssH - gridH) / 2);

  ctx.fillStyle = "#efe4cc";
  ctx.fillRect(0, 0, cssW, cssH);

  const drawSlice = (z, alpha, tint) => {
    if (z < 0 || z >= volume.height) return;
    for (let y = 0; y < volume.depth; y += 1) {
      for (let x = 0; x < volume.width; x += 1) {
        const color = getVoxel(volume, x, y, z);
        if (color === EMPTY) continue;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = tint || palette[color] || "#ff00ff";
        ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
      }
    }
    ctx.globalAlpha = 1;
  };

  if (options.onion) {
    drawSlice(layer - 1, 0.28, "#3a6d88");
    drawSlice(layer + 1, 0.22, "#b86a3a");
  }

  for (let y = 0; y < volume.depth; y += 1) {
    for (let x = 0; x < volume.width; x += 1) {
      const color = getVoxel(volume, x, y, layer);
      ctx.fillStyle = (x + y) % 2 === 0 ? "#f6eedc" : "#eadfc8";
      ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
      if (color !== EMPTY) {
        ctx.fillStyle = palette[color] || "#ff00ff";
        ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
      }
    }
  }

  if (options.grid !== false) {
    ctx.strokeStyle = "rgba(70, 52, 32, 0.22)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= volume.width; x += 1) {
      ctx.beginPath();
      ctx.moveTo(ox + x * cell + 0.5, oy);
      ctx.lineTo(ox + x * cell + 0.5, oy + gridH);
      ctx.stroke();
    }
    for (let y = 0; y <= volume.depth; y += 1) {
      ctx.beginPath();
      ctx.moveTo(ox, oy + y * cell + 0.5);
      ctx.lineTo(ox + gridW, oy + y * cell + 0.5);
      ctx.stroke();
    }
  }

  if (options.mirrorX) {
    ctx.strokeStyle = "rgba(196, 90, 58, 0.7)";
    ctx.beginPath();
    ctx.moveTo(ox + gridW / 2, oy);
    ctx.lineTo(ox + gridW / 2, oy + gridH);
    ctx.stroke();
  }
  if (options.mirrorY) {
    ctx.strokeStyle = "rgba(58, 109, 136, 0.7)";
    ctx.beginPath();
    ctx.moveTo(ox, oy + gridH / 2);
    ctx.lineTo(ox + gridW, oy + gridH / 2);
    ctx.stroke();
  }

  if (options.hover) {
    const { x, y } = options.hover;
    if (x >= 0 && y >= 0 && x < volume.width && y < volume.depth) {
      ctx.strokeStyle = "#c45a3a";
      ctx.lineWidth = 2;
      ctx.strokeRect(ox + x * cell + 1, oy + y * cell + 1, cell - 2, cell - 2);
    }
  }

  return { ox, oy, cell, gridW, gridH };
}

export function hitTestSlice(layout, clientX, clientY, canvas) {
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const gx = Math.floor((x - layout.ox) / layout.cell);
  const gy = Math.floor((y - layout.oy) / layout.cell);
  return { x: gx, y: gy };
}

export function exportTurntablePng(canvas) {
  return canvas.toDataURL("image/png");
}

export function exportSliceStripPng(volume, palette, options = {}) {
  const layout = describeStrip(volume, options);
  const canvas = makeCanvas(layout.width, layout.height);
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;

  for (const cell of layout.cells) {
    const slice = extractLayer(volume, cell.layer);
    for (let y = 0; y < volume.depth; y += 1) {
      for (let x = 0; x < volume.width; x += 1) {
        const color = slice[y * volume.width + x];
        if (color === EMPTY) continue;
        ctx.fillStyle = palette[color] || "#ff00ff";
        ctx.fillRect(cell.x + x, cell.y + y, 1, 1);
      }
    }
  }

  return {
    dataUrl: canvas.toDataURL("image/png"),
    width: canvas.width,
    height: canvas.height,
    layout,
  };
}

export function downloadDataUrl(dataUrl, filename) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

export function downloadText(text, filename, type = "application/json") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  downloadDataUrl(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
