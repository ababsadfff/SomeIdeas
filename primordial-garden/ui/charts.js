const SERIES = [
  { key: 'herbivores', color: '#7dcea0', width: 1.8 },
  { key: 'predators', color: '#ef8b7b', width: 1.8 },
  { key: 'food', color: '#e8c872', width: 1.5 },
  { key: 'avgSpeed', color: '#7ec8e3', width: 1.3, scale: 18 },
  { key: 'avgSize', color: '#c3a6ff', width: 1.3, scale: 6 },
];

export class TraitChart {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
  }

  resize() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const cssW = this.canvas.clientWidth || 360;
    const cssH = 210;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.cssW = cssW;
    this.cssH = cssH;
  }

  draw(history) {
    const ctx = this.ctx;
    const w = this.cssW;
    const h = this.cssH;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(4, 12, 10, 0.35)';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(164, 214, 186, 0.12)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      const y = (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (!history || history.length < 2) {
      ctx.fillStyle = '#9bb8aa';
      ctx.font = '12px "Noto Sans SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('等待演化数据…', 12, 24);
      return;
    }

    const pad = 8;
    const maxPop = Math.max(
      8,
      ...history.map((p) => Math.max(p.herbivores, p.predators, p.food, p.avgSpeed * 18, p.avgSize * 6)),
    );

    for (const series of SERIES) {
      ctx.beginPath();
      ctx.strokeStyle = series.color;
      ctx.lineWidth = series.width;
      history.forEach((point, i) => {
        const raw = series.scale ? point[series.key] * series.scale : point[series.key];
        const x = pad + (i / (history.length - 1)) * (w - pad * 2);
        const y = h - pad - (raw / maxPop) * (h - pad * 2);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
  }
}
