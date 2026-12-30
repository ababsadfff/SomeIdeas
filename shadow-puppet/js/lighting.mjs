export const LIGHT_PRESETS = {
  warmLamp: {
    id: 'warmLamp',
    name: '暖灯',
    color: [255, 196, 112],
    ambient: [62, 38, 22],
    intensity: 0.92,
    vignette: 0.55,
  },
  moonNight: {
    id: 'moonNight',
    name: '月夜',
    color: [168, 196, 230],
    ambient: [18, 28, 52],
    intensity: 0.78,
    vignette: 0.68,
  },
  duskGlow: {
    id: 'duskGlow',
    name: '暮霞',
    color: [255, 146, 112],
    ambient: [72, 32, 48],
    intensity: 0.86,
    vignette: 0.5,
  },
  cyanMist: {
    id: 'cyanMist',
    name: '青雾',
    color: [146, 214, 196],
    ambient: [22, 48, 52],
    intensity: 0.8,
    vignette: 0.58,
  },
};

export const BACKDROPS = {
  bambooMoon: { id: 'bambooMoon', name: '竹林月夜' },
  townLanterns: { id: 'townLanterns', name: '古镇灯街' },
  cloudPavilion: { id: 'cloudPavilion', name: '云海山亭' },
  lotusBridge: { id: 'lotusBridge', name: '荷塘小桥' },
};

export function defaultLighting() {
  const p = LIGHT_PRESETS.warmLamp;
  return {
    preset: p.id,
    x: 0.5,
    y: 0.28,
    intensity: p.intensity,
    vignette: p.vignette,
    color: [...p.color],
    ambient: [...p.ambient],
  };
}

export function applyLightPreset(lighting, presetId) {
  const p = LIGHT_PRESETS[presetId] || LIGHT_PRESETS.warmLamp;
  return {
    ...lighting,
    preset: p.id,
    intensity: p.intensity,
    vignette: p.vignette,
    color: [...p.color],
    ambient: [...p.ambient],
  };
}

export function cloneLighting(lighting) {
  const src = lighting || defaultLighting();
  return {
    preset: src.preset || 'warmLamp',
    x: src.x ?? 0.5,
    y: src.y ?? 0.28,
    intensity: src.intensity ?? 0.9,
    vignette: src.vignette ?? 0.55,
    color: [...(src.color || LIGHT_PRESETS.warmLamp.color)],
    ambient: [...(src.ambient || LIGHT_PRESETS.warmLamp.ambient)],
  };
}

export function lerpLighting(a, b, t) {
  const A = cloneLighting(a);
  const B = cloneLighting(b);
  const mix = (u, v) => u + (v - u) * t;
  return {
    preset: t <= 0.5 ? A.preset : B.preset,
    x: mix(A.x, B.x),
    y: mix(A.y, B.y),
    intensity: mix(A.intensity, B.intensity),
    vignette: mix(A.vignette, B.vignette),
    color: A.color.map((c, i) => mix(c, B.color[i])),
    ambient: A.ambient.map((c, i) => mix(c, B.ambient[i])),
  };
}
