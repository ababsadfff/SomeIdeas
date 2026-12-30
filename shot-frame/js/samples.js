export const SAMPLE_IDS = ['editor', 'terminal', 'dashboard'];

export const SAMPLE_LABELS = {
  editor: '代码编辑器界面',
  terminal: '终端命令行',
  dashboard: '仪表盘卡片',
};

export function createSampleCanvas(id, width = 1280, height = 800) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (id === 'terminal') drawTerminal(ctx, width, height);
  else if (id === 'dashboard') drawDashboard(ctx, width, height);
  else drawEditor(ctx, width, height);
  return canvas;
}

function drawEditor(ctx, w, h) {
  ctx.fillStyle = '#1e1e1e';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#252526';
  ctx.fillRect(0, 0, 56, h);
  ctx.fillStyle = '#333337';
  ctx.fillRect(56, 0, 220, h);

  const icons = ['#c9c9c9', '#8a8a8a', '#8a8a8a', '#8a8a8a'];
  icons.forEach((color, i) => {
    ctx.fillStyle = color;
    roundRect(ctx, 16, 22 + i * 42, 24, 24, 6);
    ctx.fill();
  });

  ctx.fillStyle = '#bbbbbb';
  ctx.font = '12px "Noto Sans SC", "PingFang SC", sans-serif';
  ctx.fillText('资源管理器', 72, 28);
  const files = ['src/', '  app.js', '  renderer.js', '  samples.js', 'index.html', 'README.md'];
  files.forEach((name, i) => {
    ctx.fillStyle = i === 1 ? '#ffffff' : '#c8c8c8';
    if (i === 1) {
      ctx.fillStyle = '#37373d';
      ctx.fillRect(56, 48 + i * 26, 220, 26);
      ctx.fillStyle = '#ffffff';
    }
    ctx.fillText(name, 72, 66 + i * 26);
  });

  ctx.fillStyle = '#2d2d2d';
  ctx.fillRect(276, 0, w - 276, 36);
  ctx.fillStyle = '#1e1e1e';
  ctx.fillRect(276, 0, 128, 36);
  ctx.fillStyle = '#d4d4d4';
  ctx.font = '13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('app.js', 296, 23);
  ctx.fillStyle = '#9a9a9a';
  ctx.fillText('renderer.js', 430, 23);

  const lines = [
    ['#6a9955', '// 本地渲染产品样机'],
    ['#c586c0', 'export ', '#dcdcaa', 'function ', '#d4d4d4', 'composeMockup(state) {'],
    ['#d4d4d4', '  const layout = computeLayout(state);'],
    ['#d4d4d4', '  const frame = getFrameMetrics(state.frame);'],
    ['#569cd6', '  if ', '#d4d4d4', '(!state.image) ', '#c586c0', 'return ', '#d4d4d4', 'layout;'],
    ['#d4d4d4', '  paintBackground(ctx, layout, state.background);'],
    ['#d4d4d4', '  drawFramedShot(ctx, state.image, frame);'],
    ['#d4d4d4', '  drawAnnotations(ctx, state.annotations);'],
    ['#c586c0', '  return ', '#d4d4d4', 'canvas.toBlob();'],
    ['#d4d4d4', '}'],
    ['', ''],
    ['#6a9955', '// 导出 2x PNG，无需上传'],
    ['#dcdcaa', 'await ', '#d4d4d4', 'downloadPng(composeMockup(state), 2);'],
  ];

  ctx.font = '15px ui-monospace, SFMono-Regular, Menlo, monospace';
  lines.forEach((parts, row) => {
    const y = 72 + row * 28;
    ctx.fillStyle = '#858585';
    ctx.fillText(String(row + 1).padStart(2, ' '), 292, y);
    let x = 332;
    for (let i = 0; i < parts.length; i += 2) {
      ctx.fillStyle = parts[i] || '#d4d4d4';
      const text = parts[i + 1] || '';
      ctx.fillText(text, x, y);
      x += ctx.measureText(text).width;
    }
  });

  ctx.fillStyle = '#007acc';
  ctx.fillRect(276, h - 24, w - 276, 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('UTF-8    LF    JavaScript    镜框 Shot Frame', 292, h - 8);
}

function drawTerminal(ctx, w, h) {
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#161b22';
  ctx.fillRect(0, 0, w, 40);
  ctx.fillStyle = '#8b949e';
  ctx.font = '13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('shot-frame — zsh — 96×28', 18, 25);

  const lines = [
    { prompt: true, text: 'cd shot-frame && npm start' },
    { prompt: false, text: 'Shot Frame 已启动：http://127.0.0.1:8087', color: '#3fb950' },
    { prompt: true, text: 'npm test' },
    { prompt: false, text: '▶ geometry  画幅与边距计算', color: '#8b949e' },
    { prompt: false, text: '  ✔ 自适应画幅包裹内容与边距', color: '#3fb950' },
    { prompt: false, text: '  ✔ 16:9 会扩展较短边', color: '#3fb950' },
    { prompt: false, text: '▶ annotations  标注坐标钳制', color: '#8b949e' },
    { prompt: false, text: '  ✔ 越界箭头被限制在画布内', color: '#3fb950' },
    { prompt: false, text: '▶ presets  样式预设导入导出', color: '#8b949e' },
    { prompt: false, text: '  ✔ 合法 JSON 可往返还原', color: '#3fb950' },
    { prompt: false, text: 'tests 18  pass 18  fail 0', color: '#58a6ff' },
    { prompt: true, text: 'echo "本地完成，无需上传截图"' },
    { prompt: false, text: '本地完成，无需上传截图', color: '#e6edf3' },
    { prompt: true, text: '' },
  ];

  ctx.font = '16px ui-monospace, SFMono-Regular, Menlo, monospace';
  lines.forEach((line, i) => {
    const y = 78 + i * 32;
    if (line.prompt) {
      ctx.fillStyle = '#3fb950';
      ctx.fillText('➜', 24, y);
      ctx.fillStyle = '#79c0ff';
      ctx.fillText('shot-frame', 48, y);
      ctx.fillStyle = '#e6edf3';
      ctx.fillText(line.text, 168, y);
      if (i === lines.length - 1) {
        ctx.fillStyle = '#e6edf3';
        ctx.fillRect(168, y - 14, 9, 18);
      }
    } else {
      ctx.fillStyle = line.color || '#e6edf3';
      ctx.fillText(line.text, 24, y);
    }
  });
}

function drawDashboard(ctx, w, h) {
  ctx.fillStyle = '#f3f0ea';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#1f1c18';
  ctx.fillRect(0, 0, 220, h);
  ctx.fillStyle = '#e8a54b';
  ctx.font = '700 20px "Noto Sans SC", "PingFang SC", sans-serif';
  ctx.fillText('镜框数据', 28, 48);
  ctx.font = '14px "Noto Sans SC", "PingFang SC", sans-serif';
  ['总览', '导出记录', '样机模板', '团队空间'].forEach((item, i) => {
    ctx.fillStyle = i === 0 ? '#ffffff' : '#b7b1a6';
    ctx.fillText(item, 28, 108 + i * 36);
  });

  ctx.fillStyle = '#1f1c18';
  ctx.font = '700 28px "Noto Sans SC", "PingFang SC", sans-serif';
  ctx.fillText('本周导出概览', 252, 56);
  ctx.fillStyle = '#6f675c';
  ctx.font = '14px "Noto Sans SC", "PingFang SC", sans-serif';
  ctx.fillText('全部处理均在浏览器本地完成', 252, 82);

  const cards = [
    { title: '导出次数', value: '1,284', hint: '+12.4%' },
    { title: '平均耗时', value: '180ms', hint: '本地渲染' },
    { title: '常用画幅', value: '16:9', hint: '发布会封面' },
  ];
  cards.forEach((card, i) => {
    const x = 252 + i * 330;
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, x, 112, 310, 128, 16);
    ctx.fill();
    ctx.fillStyle = '#6f675c';
    ctx.font = '13px "Noto Sans SC", "PingFang SC", sans-serif';
    ctx.fillText(card.title, x + 20, 144);
    ctx.fillStyle = '#1f1c18';
    ctx.font = '700 32px "Noto Sans SC", "PingFang SC", sans-serif';
    ctx.fillText(card.value, x + 20, 188);
    ctx.fillStyle = '#2f6f4e';
    ctx.font = '13px "Noto Sans SC", "PingFang SC", sans-serif';
    ctx.fillText(card.hint, x + 20, 216);
  });

  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 252, 264, 640, 490, 16);
  ctx.fill();
  ctx.fillStyle = '#1f1c18';
  ctx.font = '700 16px "Noto Sans SC", "PingFang SC", sans-serif';
  ctx.fillText('近七日导出', 276, 300);

  const bars = [42, 68, 55, 90, 74, 110, 96];
  bars.forEach((value, i) => {
    const x = 300 + i * 80;
    const bh = value * 2.4;
    ctx.fillStyle = i === 5 ? '#c4452d' : '#e8a54b';
    roundRect(ctx, x, 700 - bh, 36, bh, 8);
    ctx.fill();
    ctx.fillStyle = '#6f675c';
    ctx.font = '12px "Noto Sans SC", "PingFang SC", sans-serif';
    ctx.fillText(`周${'一二三四五六日'[i]}`, x + 2, 728);
  });

  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 912, 264, 336, 490, 16);
  ctx.fill();
  ctx.fillStyle = '#1f1c18';
  ctx.font = '700 16px "Noto Sans SC", "PingFang SC", sans-serif';
  ctx.fillText('最近样机', 936, 300);
  const recents = [
    ['发布会封面', 'macOS 深色'],
    ['功能说明图', '浏览器窗口'],
    ['小红书配图', '极简圆角'],
    ['更新日志', '手机边框'],
  ];
  recents.forEach((row, i) => {
    const y = 332 + i * 92;
    ctx.fillStyle = '#f6f1e8';
    roundRect(ctx, 936, y, 288, 76, 12);
    ctx.fill();
    ctx.fillStyle = '#1f1c18';
    ctx.font = '14px "Noto Sans SC", "PingFang SC", sans-serif';
    ctx.fillText(row[0], 952, y + 32);
    ctx.fillStyle = '#6f675c';
    ctx.font = '12px "Noto Sans SC", "PingFang SC", sans-serif';
    ctx.fillText(row[1], 952, y + 54);
  });
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
