export const ASPECT_PRESETS = {
  auto: null,
  '16:9': 16 / 9,
  '4:3': 4 / 3,
  '1:1': 1,
  '3:4': 3 / 4,
  xiaohongshu: 3 / 4,
  twitter: 16 / 9,
};

export const ASPECT_LABELS = {
  auto: '自适应',
  '16:9': '16:9',
  '4:3': '4:3',
  '1:1': '1:1',
  '3:4': '小红书 3:4',
  xiaohongshu: '小红书 3:4',
  twitter: 'X/Twitter 16:9',
};

export function parseAspectRatio(preset) {
  if (preset == null || preset === 'auto') return null;
  if (typeof preset === 'number' && Number.isFinite(preset) && preset > 0) {
    return preset;
  }
  if (Object.prototype.hasOwnProperty.call(ASPECT_PRESETS, preset)) {
    return ASPECT_PRESETS[preset];
  }
  return null;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function computeLayout({
  contentWidth,
  contentHeight,
  padding = 64,
  aspectRatio = null,
  scale = 1,
  minSize = 64,
  captionBand = 0,
} = {}) {
  const srcW = Math.max(1, Number(contentWidth) || 1);
  const srcH = Math.max(1, Number(contentHeight) || 1);
  const pad = Math.max(0, Number(padding) || 0);
  const scl = clamp(Number(scale) || 1, 0.2, 1.5);
  const band = Math.max(0, Number(captionBand) || 0);

  const scaledW = srcW * scl;
  const scaledH = srcH * scl;

  let width = scaledW + pad * 2;
  let height = scaledH + pad * 2 + band;

  const ratio = parseAspectRatio(aspectRatio);
  if (ratio) {
    const current = width / height;
    if (current > ratio) {
      height = width / ratio;
    } else if (current < ratio) {
      width = height * ratio;
    }
  }

  width = Math.max(minSize, width);
  height = Math.max(minSize, height);

  const contentX = (width - scaledW) / 2;
  const contentY = (height - band - scaledH) / 2;

  return {
    width,
    height,
    contentX,
    contentY,
    contentWidth: scaledW,
    contentHeight: scaledH,
    padding: pad,
    scale: scl,
    captionBand: band,
    aspectRatio: ratio,
  };
}

export function applyExportScale(layout, exportScale = 1) {
  const dpr = Math.max(1, Number(exportScale) || 1);
  return {
    width: Math.round(layout.width * dpr),
    height: Math.round(layout.height * dpr),
    contentX: layout.contentX * dpr,
    contentY: layout.contentY * dpr,
    contentWidth: layout.contentWidth * dpr,
    contentHeight: layout.contentHeight * dpr,
    padding: layout.padding * dpr,
    scale: layout.scale,
    captionBand: layout.captionBand * dpr,
    dpr,
  };
}

export function fitPreviewSize(layoutWidth, layoutHeight, maxWidth, maxHeight) {
  const w = Math.max(1, layoutWidth);
  const h = Math.max(1, layoutHeight);
  const mw = Math.max(1, maxWidth);
  const mh = Math.max(1, maxHeight);
  const factor = Math.min(mw / w, mh / h, 1);
  return {
    width: w * factor,
    height: h * factor,
    factor,
  };
}

export function projectCardCorners({
  width,
  height,
  tiltX = 0,
  tiltY = 0,
  isometric = false,
  cx,
  cy,
  perspective = 1400,
} = {}) {
  const rotX = ((isometric ? 18 : 0) + Number(tiltX) || 0) * (Math.PI / 180);
  const rotY = ((isometric ? -22 : 0) + Number(tiltY) || 0) * (Math.PI / 180);
  const hw = width / 2;
  const hh = height / 2;
  const local = [
    { x: -hw, y: -hh, z: 0 },
    { x: hw, y: -hh, z: 0 },
    { x: hw, y: hh, z: 0 },
    { x: -hw, y: hh, z: 0 },
  ];

  const cosX = Math.cos(rotX);
  const sinX = Math.sin(rotX);
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);
  const fov = Math.max(200, Number(perspective) || 1400);

  return local.map((p) => {
    const x1 = p.x * cosY + p.z * sinY;
    const z1 = -p.x * sinY + p.z * cosY;
    const y2 = p.y * cosX - z1 * sinX;
    const z2 = p.y * sinX + z1 * cosX;
    const denom = fov + z2;
    const s = fov / (denom === 0 ? 0.0001 : denom);
    return {
      x: cx + x1 * s,
      y: cy + y2 * s,
    };
  });
}

export function hasPerspective({ tiltX = 0, tiltY = 0, isometric = false } = {}) {
  return Boolean(isometric) || Math.abs(Number(tiltX) || 0) > 0.05 || Math.abs(Number(tiltY) || 0) > 0.05;
}
