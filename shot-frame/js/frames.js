export const FRAME_IDS = ['rounded', 'macos-light', 'macos-dark', 'browser', 'mobile'];

export const FRAME_LABELS = {
  rounded: '极简圆角',
  'macos-light': 'macOS 浅色',
  'macos-dark': 'macOS 深色',
  browser: '浏览器窗口',
  mobile: '手机边框',
};

const BASE = {
  rounded: {
    chromeTop: 0,
    chromeBottom: 0,
    chromeLeft: 0,
    chromeRight: 0,
    radius: 18,
    trafficLights: false,
    titleBar: false,
    addressBar: false,
    mobile: false,
    defaultBezel: 0,
  },
  'macos-light': {
    chromeTop: 38,
    chromeBottom: 0,
    chromeLeft: 0,
    chromeRight: 0,
    radius: 12,
    trafficLights: true,
    titleBar: true,
    addressBar: false,
    mobile: false,
    defaultBezel: 0,
    theme: 'light',
  },
  'macos-dark': {
    chromeTop: 38,
    chromeBottom: 0,
    chromeLeft: 0,
    chromeRight: 0,
    radius: 12,
    trafficLights: true,
    titleBar: true,
    addressBar: false,
    mobile: false,
    defaultBezel: 0,
    theme: 'dark',
  },
  browser: {
    chromeTop: 78,
    chromeBottom: 0,
    chromeLeft: 0,
    chromeRight: 0,
    radius: 12,
    trafficLights: true,
    titleBar: true,
    addressBar: true,
    mobile: false,
    defaultBezel: 0,
    theme: 'light',
  },
  mobile: {
    chromeTop: 36,
    chromeBottom: 28,
    chromeLeft: 14,
    chromeRight: 14,
    radius: 42,
    trafficLights: false,
    titleBar: false,
    addressBar: false,
    mobile: true,
    defaultBezel: 12,
  },
};

export function getFrameMetrics(frameId, options = {}) {
  const id = FRAME_IDS.includes(frameId) ? frameId : 'rounded';
  const base = BASE[id];
  const glassBezel = Boolean(options.glassBezel);
  const extraBezel = glassBezel ? Math.max(8, Number(options.bezelWidth) || 12) : 0;
  const bezel = Math.max(base.defaultBezel, extraBezel);
  const radius = options.radius == null ? base.radius : Math.max(0, Number(options.radius) || 0);

  return {
    id,
    chromeTop: base.chromeTop,
    chromeBottom: base.chromeBottom,
    chromeLeft: base.chromeLeft,
    chromeRight: base.chromeRight,
    bezel,
    radius,
    trafficLights: base.trafficLights,
    titleBar: base.titleBar,
    addressBar: base.addressBar,
    mobile: base.mobile,
    glassBezel,
    theme: base.theme || 'light',
    title: typeof options.title === 'string' ? options.title : '',
    url: typeof options.url === 'string' ? options.url : '',
  };
}

export function framedSize(imageWidth, imageHeight, metrics) {
  const w = Math.max(1, Number(imageWidth) || 1);
  const h = Math.max(1, Number(imageHeight) || 1);
  const m = metrics || getFrameMetrics('rounded');
  return {
    width: w + m.chromeLeft + m.chromeRight + m.bezel * 2,
    height: h + m.chromeTop + m.chromeBottom + m.bezel * 2,
    imageX: m.bezel + m.chromeLeft,
    imageY: m.bezel + m.chromeTop,
    imageWidth: w,
    imageHeight: h,
  };
}

export function trafficLightPositions(metrics) {
  if (!metrics?.trafficLights) return [];
  const y = metrics.bezel + (metrics.addressBar ? 18 : metrics.chromeTop / 2);
  const startX = metrics.bezel + 16;
  return [
    { x: startX, y, color: '#ff5f57', name: 'close' },
    { x: startX + 18, y, color: '#febc2e', name: 'minimize' },
    { x: startX + 36, y, color: '#28c840', name: 'zoom' },
  ];
}
