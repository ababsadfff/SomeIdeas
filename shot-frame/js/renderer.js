import { applyExportScale, computeLayout, hasPerspective, projectCardCorners } from './geometry.js';
import { framedSize, getFrameMetrics, trafficLightPositions } from './frames.js';
import { paintBackground, paintCheckerboard, resolveBackground } from './backgrounds.js';

export function measureScene(image, style) {
  const imageWidth = image?.width || image?.naturalWidth || 1280;
  const imageHeight = image?.height || image?.naturalHeight || 800;
  const metrics = getFrameMetrics(style.frame, {
    glassBezel: style.glassBezel,
    radius: style.radius,
    title: style.windowTitle,
    url: style.browserUrl,
  });
  const framed = framedSize(imageWidth, imageHeight, metrics);
  const captionBand = style.caption ? 56 : 0;
  const layout = computeLayout({
    contentWidth: framed.width,
    contentHeight: framed.height,
    padding: style.padding,
    aspectRatio: style.aspect,
    scale: style.scale,
    captionBand,
  });
  return { metrics, framed, layout, imageWidth, imageHeight };
}

export function renderMockup(canvas, image, style, annotations, options = {}) {
  const exportScale = options.exportScale || 1;
  const previewChecker = Boolean(options.previewChecker);
  const scene = measureScene(image, style);
  const scaled = applyExportScale(scene.layout, exportScale);
  canvas.width = scaled.width;
  canvas.height = scaled.height;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const background = resolveBackground(style);
  if (background.type === 'transparent' && previewChecker) {
    paintCheckerboard(ctx, canvas.width, canvas.height, 10 * exportScale);
  } else {
    paintBackground(ctx, canvas.width, canvas.height, background);
  }

  const card = document.createElement('canvas');
  card.width = Math.max(1, Math.round(scene.framed.width * exportScale));
  card.height = Math.max(1, Math.round(scene.framed.height * exportScale));
  const cardCtx = card.getContext('2d');
  drawFramedCard(cardCtx, image, scene, style, exportScale);

  const destW = scene.layout.contentWidth * exportScale;
  const destH = scene.layout.contentHeight * exportScale;
  const destX = scene.layout.contentX * exportScale;
  const destY = scene.layout.contentY * exportScale;
  const cx = destX + destW / 2;
  const cy = destY + destH / 2;

  drawShadow(ctx, destX, destY, destW, destH, style, exportScale, scene.metrics.radius * exportScale);

  if (hasPerspective(style)) {
    const corners = projectCardCorners({
      width: destW,
      height: destH,
      tiltX: style.tiltX,
      tiltY: style.tiltY,
      isometric: style.isometric,
      cx,
      cy,
      perspective: 1400 * exportScale,
    });
    drawPerspectiveImage(ctx, card, corners);
  } else {
    ctx.drawImage(card, destX, destY, destW, destH);
  }

  drawAnnotations(ctx, annotations, canvas.width, canvas.height, exportScale);

  if (style.caption) {
    ctx.fillStyle = background.type === 'transparent' ? '#1f1c18' : captionColor(background);
    ctx.font = `${Math.round(22 * exportScale)}px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(style.caption, canvas.width / 2, canvas.height - (scene.layout.captionBand * exportScale) / 2);
  }

  if (style.watermark) {
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = background.type === 'transparent' ? '#1f1c18' : captionColor(background);
    ctx.font = `${Math.round(13 * exportScale)}px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(style.watermark, canvas.width - 18 * exportScale, canvas.height - 14 * exportScale);
    ctx.restore();
  }

  return { scene, canvas };
}

function drawFramedCard(ctx, image, scene, style, dpr) {
  const { metrics, framed } = scene;
  const w = framed.width * dpr;
  const h = framed.height * dpr;
  const radius = Math.max(0, metrics.radius * dpr);
  const bezel = metrics.bezel * dpr;

  ctx.save();
  roundRectPath(ctx, 0, 0, w, h, radius);
  ctx.clip();

  if (metrics.mobile) {
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, 0, w, h);
  } else if (metrics.id === 'macos-dark') {
    ctx.fillStyle = '#2c2c2e';
    ctx.fillRect(0, 0, w, h);
  } else if (metrics.id === 'macos-light' || metrics.id === 'browser') {
    ctx.fillStyle = metrics.id === 'browser' ? '#dee1e6' : '#ececec';
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, 0, w, h);
  }

  if (metrics.glassBezel || metrics.mobile) {
    const glass = ctx.createLinearGradient(0, 0, w, h);
    if (metrics.mobile) {
      glass.addColorStop(0, '#2a2a2c');
      glass.addColorStop(1, '#0c0c0d');
    } else {
      glass.addColorStop(0, 'rgba(255,255,255,0.55)');
      glass.addColorStop(1, 'rgba(255,255,255,0.18)');
    }
    ctx.fillStyle = glass;
    ctx.fillRect(0, 0, w, h);
  }

  drawChrome(ctx, metrics, framed, dpr, style);

  const ix = framed.imageX * dpr;
  const iy = framed.imageY * dpr;
  const iw = framed.imageWidth * dpr;
  const ih = framed.imageHeight * dpr;
  const imageRadius = metrics.id === 'rounded' ? Math.max(0, radius - bezel) : metrics.mobile ? 18 * dpr : 0;

  ctx.save();
  roundRectPath(ctx, ix, iy, iw, ih, imageRadius);
  ctx.clip();
  if (image) {
    ctx.drawImage(image, ix, iy, iw, ih);
  } else {
    ctx.fillStyle = '#2a2622';
    ctx.fillRect(ix, iy, iw, ih);
  }
  ctx.restore();

  if (metrics.mobile) {
    ctx.fillStyle = '#0a0a0a';
    roundRectPath(ctx, w / 2 - 46 * dpr, 12 * dpr, 92 * dpr, 18 * dpr, 10 * dpr);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    roundRectPath(ctx, w / 2 - 42 * dpr, h - 16 * dpr, 84 * dpr, 5 * dpr, 3 * dpr);
    ctx.fill();
  }

  ctx.restore();

  ctx.save();
  ctx.strokeStyle = metrics.glassBezel ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.18)';
  ctx.lineWidth = Math.max(1, dpr);
  roundRectPath(ctx, 0.5 * dpr, 0.5 * dpr, w - dpr, h - dpr, radius);
  ctx.stroke();
  ctx.restore();
}

function drawChrome(ctx, metrics, framed, dpr, style) {
  if (metrics.titleBar && !metrics.addressBar) {
    ctx.fillStyle = metrics.theme === 'dark' ? '#3a3a3c' : '#e4e4e4';
    ctx.fillRect(0, 0, framed.width * dpr, (metrics.bezel + metrics.chromeTop) * dpr);
    ctx.fillStyle = metrics.theme === 'dark' ? '#d0d0d0' : '#4a4a4a';
    ctx.font = `${Math.round(13 * dpr)}px "Noto Sans SC", "PingFang SC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(style.windowTitle || '未命名窗口', (framed.width * dpr) / 2, (metrics.bezel + metrics.chromeTop / 2) * dpr);
  }

  if (metrics.addressBar) {
    ctx.fillStyle = '#e8eaed';
    ctx.fillRect(0, 0, framed.width * dpr, (metrics.bezel + metrics.chromeTop) * dpr);
    ctx.fillStyle = '#ffffff';
    roundRectPath(
      ctx,
      (metrics.bezel + 78) * dpr,
      (metrics.bezel + 40) * dpr,
      (framed.width - metrics.bezel * 2 - 96) * dpr,
      30 * dpr,
      15 * dpr,
    );
    ctx.fill();
    ctx.fillStyle = '#202124';
    ctx.font = `${Math.round(15 * dpr)}px "Noto Sans SC", "PingFang SC", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const url = style.browserUrl || 'https://';
    ctx.fillText(url, (metrics.bezel + 94) * dpr, (metrics.bezel + 55) * dpr);
  }

  for (const light of trafficLightPositions(metrics)) {
    ctx.beginPath();
    ctx.fillStyle = light.color;
    ctx.arc(light.x * dpr, light.y * dpr, 6 * dpr, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawShadow(ctx, x, y, w, h, style, dpr, radius) {
  const intensity = Math.max(0, Number(style.shadow) || 0) / 100;
  if (intensity <= 0) return;
  ctx.save();
  ctx.shadowColor = `rgba(12, 10, 8, ${0.18 + intensity * 0.42})`;
  ctx.shadowBlur = (12 + intensity * 48) * dpr;
  ctx.shadowOffsetY = (8 + intensity * 18) * dpr;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fill();
  ctx.restore();
}

function drawAnnotations(ctx, annotations, width, height, dpr) {
  const list = Array.isArray(annotations) ? annotations : [];
  for (const item of list) {
    if (item.type === 'redact') {
      applyRedact(ctx, item, dpr);
    }
  }
  for (const item of list) {
    if (item.type === 'highlight') drawHighlight(ctx, item, dpr);
    if (item.type === 'arrow') drawArrow(ctx, item, dpr);
    if (item.type === 'callout') drawCallout(ctx, item, dpr);
  }
}

function applyRedact(ctx, item, dpr) {
  const x = Math.max(0, Math.floor(item.x * dpr));
  const y = Math.max(0, Math.floor(item.y * dpr));
  const w = Math.max(1, Math.floor(item.w * dpr));
  const h = Math.max(1, Math.floor(item.h * dpr));
  if (w < 2 || h < 2) return;
  const canvas = ctx.canvas;
  const maxW = Math.min(w, canvas.width - x);
  const maxH = Math.min(h, canvas.height - y);
  if (maxW < 2 || maxH < 2) return;

  if (item.mode === 'blur') {
    const snapshot = document.createElement('canvas');
    snapshot.width = canvas.width;
    snapshot.height = canvas.height;
    snapshot.getContext('2d').drawImage(canvas, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, maxW, maxH);
    ctx.clip();
    ctx.filter = `blur(${Math.max(10, 16 * dpr)}px)`;
    ctx.drawImage(snapshot, 0, 0);
    ctx.restore();
    ctx.save();
    ctx.filter = 'none';
    ctx.fillStyle = 'rgba(20,18,16,0.18)';
    ctx.fillRect(x, y, maxW, maxH);
    ctx.strokeStyle = 'rgba(255,248,238,0.35)';
    ctx.lineWidth = Math.max(1, dpr);
    ctx.strokeRect(x + 0.5, y + 0.5, maxW - 1, maxH - 1);
    ctx.restore();
    return;
  }

  const block = Math.max(6, Math.round(10 * dpr));
  const image = ctx.getImageData(x, y, maxW, maxH);
  const data = image.data;
  for (let by = 0; by < maxH; by += block) {
    for (let bx = 0; bx < maxW; bx += block) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let count = 0;
      const bh = Math.min(block, maxH - by);
      const bw = Math.min(block, maxW - bx);
      for (let yy = 0; yy < bh; yy += 1) {
        for (let xx = 0; xx < bw; xx += 1) {
          const i = ((by + yy) * maxW + (bx + xx)) * 4;
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          a += data[i + 3];
          count += 1;
        }
      }
      r = Math.round(r / count);
      g = Math.round(g / count);
      b = Math.round(b / count);
      a = Math.round(a / count);
      for (let yy = 0; yy < bh; yy += 1) {
        for (let xx = 0; xx < bw; xx += 1) {
          const i = ((by + yy) * maxW + (bx + xx)) * 4;
          data[i] = r;
          data[i + 1] = g;
          data[i + 2] = b;
          data[i + 3] = a;
        }
      }
    }
  }
  ctx.putImageData(image, x, y);
}

function drawHighlight(ctx, item, dpr) {
  ctx.save();
  ctx.strokeStyle = item.color || '#e8a54b';
  ctx.fillStyle = hexAlpha(item.color || '#e8a54b', 0.16);
  ctx.lineWidth = 3 * dpr;
  roundRectPath(ctx, item.x * dpr, item.y * dpr, item.w * dpr, item.h * dpr, 8 * dpr);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawArrow(ctx, item, dpr) {
  const x1 = item.x1 * dpr;
  const y1 = item.y1 * dpr;
  const x2 = item.x2 * dpr;
  const y2 = item.y2 * dpr;
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const head = 16 * dpr;
  ctx.save();
  ctx.strokeStyle = item.color || '#e24b3b';
  ctx.fillStyle = item.color || '#e24b3b';
  ctx.lineWidth = 4 * dpr;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(angle - 0.4), y2 - head * Math.sin(angle - 0.4));
  ctx.lineTo(x2 - head * Math.cos(angle + 0.4), y2 - head * Math.sin(angle + 0.4));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCallout(ctx, item, dpr) {
  const x = item.x * dpr;
  const y = item.y * dpr;
  const r = 16 * dpr;
  ctx.save();
  ctx.beginPath();
  ctx.fillStyle = item.color || '#c4452d';
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2 * dpr;
  ctx.strokeStyle = '#fff8ee';
  ctx.stroke();
  ctx.fillStyle = '#fff8ee';
  ctx.font = `700 ${Math.round(14 * dpr)}px "Noto Sans SC", "PingFang SC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(item.number || 1), x, y + 0.5 * dpr);
  ctx.restore();
}

function drawPerspectiveImage(ctx, image, corners) {
  const [tl, tr, br, bl] = corners;
  const grid = 28;
  for (let y = 0; y < grid; y += 1) {
    for (let x = 0; x < grid; x += 1) {
      const u0 = x / grid;
      const v0 = y / grid;
      const u1 = (x + 1) / grid;
      const v1 = (y + 1) / grid;
      const p00 = bilerp(tl, tr, br, bl, u0, v0);
      const p10 = bilerp(tl, tr, br, bl, u1, v0);
      const p11 = bilerp(tl, tr, br, bl, u1, v1);
      const p01 = bilerp(tl, tr, br, bl, u0, v1);
      drawTexturedTriangle(ctx, image, 
        { x: u0 * image.width, y: v0 * image.height },
        { x: u1 * image.width, y: v0 * image.height },
        { x: u0 * image.width, y: v1 * image.height },
        p00, p10, p01);
      drawTexturedTriangle(ctx, image,
        { x: u1 * image.width, y: v0 * image.height },
        { x: u1 * image.width, y: v1 * image.height },
        { x: u0 * image.width, y: v1 * image.height },
        p10, p11, p01);
    }
  }
}

function drawTexturedTriangle(ctx, image, s0, s1, s2, d0, d1, d2) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(d0.x, d0.y);
  ctx.lineTo(d1.x, d1.y);
  ctx.lineTo(d2.x, d2.y);
  ctx.closePath();
  ctx.clip();

  const denom = (s0.x * (s1.y - s2.y) + s1.x * (s2.y - s0.y) + s2.x * (s0.y - s1.y));
  if (Math.abs(denom) < 0.0001) {
    ctx.restore();
    return;
  }
  const m11 = (d0.x * (s1.y - s2.y) + d1.x * (s2.y - s0.y) + d2.x * (s0.y - s1.y)) / denom;
  const m12 = (d0.x * (s2.x - s1.x) + d1.x * (s0.x - s2.x) + d2.x * (s1.x - s0.x)) / denom;
  const m13 = (d0.x * (s1.x * s2.y - s2.x * s1.y) + d1.x * (s2.x * s0.y - s0.x * s2.y) + d2.x * (s0.x * s1.y - s1.x * s0.y)) / denom;
  const m21 = (d0.y * (s1.y - s2.y) + d1.y * (s2.y - s0.y) + d2.y * (s0.y - s1.y)) / denom;
  const m22 = (d0.y * (s2.x - s1.x) + d1.y * (s0.x - s2.x) + d2.y * (s1.x - s0.x)) / denom;
  const m23 = (d0.y * (s1.x * s2.y - s2.x * s1.y) + d1.y * (s2.x * s0.y - s0.x * s2.y) + d2.y * (s0.x * s1.y - s1.x * s0.y)) / denom;
  ctx.setTransform(m11, m21, m12, m22, m13, m23);
  ctx.drawImage(image, 0, 0);
  ctx.restore();
}

function bilerp(tl, tr, br, bl, u, v) {
  const top = { x: tl.x + (tr.x - tl.x) * u, y: tl.y + (tr.y - tl.y) * u };
  const bot = { x: bl.x + (br.x - bl.x) * u, y: bl.y + (br.y - bl.y) * u };
  return { x: top.x + (bot.x - top.x) * v, y: top.y + (bot.y - top.y) * v };
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function hexAlpha(hex, alpha) {
  const raw = (hex || '#e8a54b').replace('#', '');
  const n = Number.parseInt(raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function captionColor(background) {
  if (background.type === 'solid') {
    return isLight(background.color) ? '#1f1c18' : '#f4efe6';
  }
  if (background.type === 'mesh') {
    return isLight(background.base) ? '#1f1c18' : '#f4efe6';
  }
  const last = background.stops?.[background.stops.length - 1]?.[1];
  return isLight(last) ? '#1f1c18' : '#f4efe6';
}

function isLight(hex) {
  if (!hex || typeof hex !== 'string' || !hex.startsWith('#') || hex.length < 7) return false;
  const n = Number.parseInt(hex.slice(1, 7), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 160;
}
