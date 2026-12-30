export const BACKGROUNDS = [
  {
    id: 'dusk',
    name: '暮色',
    type: 'linear',
    angle: 145,
    stops: [
      [0, '#1b2438'],
      [0.48, '#6b3f5b'],
      [1, '#e09f3e'],
    ],
  },
  {
    id: 'ocean',
    name: '深海',
    type: 'linear',
    angle: 160,
    stops: [
      [0, '#071a2b'],
      [0.55, '#0e4d6c'],
      [1, '#3dccc7'],
    ],
  },
  {
    id: 'forest',
    name: '林雾',
    type: 'linear',
    angle: 135,
    stops: [
      [0, '#10231c'],
      [0.5, '#2f6f4e'],
      [1, '#c6d5a8'],
    ],
  },
  {
    id: 'peach',
    name: '蜜桃',
    type: 'linear',
    angle: 120,
    stops: [
      [0, '#f6d6c9'],
      [0.5, '#f2a48a'],
      [1, '#c96b6b'],
    ],
  },
  {
    id: 'inkwash',
    name: '水墨',
    type: 'linear',
    angle: 180,
    stops: [
      [0, '#ece7dc'],
      [1, '#cfc6b6'],
    ],
  },
  {
    id: 'aurora',
    name: '极光',
    type: 'mesh',
    base: '#0b1220',
    blobs: [
      { x: 0.18, y: 0.22, r: 0.55, color: 'rgba(61, 204, 199, 0.72)' },
      { x: 0.82, y: 0.18, r: 0.48, color: 'rgba(224, 159, 62, 0.55)' },
      { x: 0.55, y: 0.78, r: 0.62, color: 'rgba(107, 63, 91, 0.7)' },
      { x: 0.3, y: 0.7, r: 0.4, color: 'rgba(80, 120, 220, 0.45)' },
    ],
  },
  {
    id: 'ember',
    name: '余烬',
    type: 'mesh',
    base: '#1a100c',
    blobs: [
      { x: 0.2, y: 0.8, r: 0.6, color: 'rgba(196, 69, 45, 0.7)' },
      { x: 0.78, y: 0.24, r: 0.5, color: 'rgba(232, 165, 75, 0.62)' },
      { x: 0.5, y: 0.5, r: 0.42, color: 'rgba(90, 40, 28, 0.55)' },
    ],
  },
  {
    id: 'mist',
    name: '薄雾',
    type: 'mesh',
    base: '#d9e2ea',
    blobs: [
      { x: 0.15, y: 0.2, r: 0.5, color: 'rgba(255,255,255,0.9)' },
      { x: 0.8, y: 0.3, r: 0.46, color: 'rgba(164, 196, 214, 0.8)' },
      { x: 0.45, y: 0.82, r: 0.55, color: 'rgba(232, 214, 196, 0.75)' },
    ],
  },
  { id: 'solid-ink', name: '墨黑', type: 'solid', color: '#141210' },
  { id: 'solid-paper', name: '宣纸', type: 'solid', color: '#f4efe6' },
  { id: 'solid-slate', name: '青灰', type: 'solid', color: '#3d4a55' },
  { id: 'solid-cinnabar', name: '朱砂', type: 'solid', color: '#9c2f2f' },
];

export function getBackgroundById(id) {
  return BACKGROUNDS.find((item) => item.id === id) || BACKGROUNDS[0];
}

export function resolveBackground(style) {
  if (!style) return getBackgroundById('dusk');
  if (style.backgroundMode === 'transparent') {
    return { id: 'transparent', name: '透明', type: 'transparent' };
  }
  if (style.backgroundMode === 'solid') {
    return { id: 'solid-custom', name: '纯色', type: 'solid', color: style.solidColor || '#1b1a17' };
  }
  if (style.backgroundMode === 'custom') {
    const g = style.customGradient || {};
    return {
      id: 'custom',
      name: '自定义渐变',
      type: 'linear',
      angle: Number(g.angle) || 135,
      stops: [
        [0, g.from || '#1d3557'],
        [1, g.to || '#e09f3e'],
      ],
    };
  }
  return getBackgroundById(style.backgroundId);
}

export function paintBackground(ctx, width, height, background) {
  if (!background || background.type === 'transparent') {
    ctx.clearRect(0, 0, width, height);
    return;
  }

  if (background.type === 'solid') {
    ctx.fillStyle = background.color;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  if (background.type === 'mesh') {
    ctx.fillStyle = background.base || '#111';
    ctx.fillRect(0, 0, width, height);
    for (const blob of background.blobs || []) {
      const cx = blob.x * width;
      const cy = blob.y * height;
      const radius = blob.r * Math.max(width, height);
      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      gradient.addColorStop(0, blob.color);
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    }
    return;
  }

  const angle = ((Number(background.angle) || 135) * Math.PI) / 180;
  const cx = width / 2;
  const cy = height / 2;
  const len = Math.hypot(width, height) / 2;
  const x0 = cx - Math.cos(angle) * len;
  const y0 = cy - Math.sin(angle) * len;
  const x1 = cx + Math.cos(angle) * len;
  const y1 = cy + Math.sin(angle) * len;
  const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [stop, color] of background.stops || []) {
    gradient.addColorStop(stop, color);
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

export function paintCheckerboard(ctx, width, height, size = 12) {
  ctx.fillStyle = '#d8d2c8';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#c4bdb2';
  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      if (((x / size) + (y / size)) % 2 === 0) {
        ctx.fillRect(x, y, size, size);
      }
    }
  }
}
