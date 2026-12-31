/** 程序化暗室窗景：无外部素材。 */

export function startBackground(canvas) {
  const ctx = canvas.getContext("2d");
  const petals = Array.from({ length: 28 }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    r: 1.2 + Math.random() * 2.4,
    s: 0.00025 + Math.random() * 0.00045,
    w: Math.random() * Math.PI * 2,
    hue: i % 3,
  }));

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawWindow(w, h) {
    const x = w * 0.62;
    const y = h * 0.08;
    const ww = w * 0.3;
    const hh = h * 0.42;
    ctx.save();
    ctx.strokeStyle = "rgba(140, 196, 255, 0.08)";
    ctx.lineWidth = 10;
    ctx.strokeRect(x, y, ww, hh);
    ctx.beginPath();
    ctx.moveTo(x + ww / 2, y);
    ctx.lineTo(x + ww / 2, y + hh);
    ctx.moveTo(x, y + hh / 2);
    ctx.lineTo(x + ww, y + hh / 2);
    ctx.stroke();
    const g = ctx.createLinearGradient(x, y, x, y + hh);
    g.addColorStop(0, "rgba(80, 140, 220, 0.08)");
    g.addColorStop(1, "rgba(255, 143, 184, 0.04)");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, ww, hh);
    ctx.restore();
  }

  let raf = 0;
  function frame(t) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#0b1224");
    sky.addColorStop(0.55, "#080b14");
    sky.addColorStop(1, "#120814");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = "rgba(108, 231, 255, 0.035)";
    for (let i = 0; i < 40; i++) {
      const x = ((i * 97) % w) + Math.sin(t / 4000 + i) * 8;
      ctx.fillRect(x, 0, 1, h);
    }

    drawWindow(w, h);

    for (const p of petals) {
      p.y += p.s;
      p.x += Math.sin(t / 900 + p.w) * 0.0004;
      if (p.y > 1.05) {
        p.y = -0.05;
        p.x = Math.random();
      }
      ctx.beginPath();
      ctx.fillStyle = p.hue === 0 ? "rgba(255,143,184,0.28)" : p.hue === 1 ? "rgba(108,231,255,0.18)" : "rgba(240,195,106,0.16)";
      ctx.ellipse(p.x * w, p.y * h, p.r * 1.6, p.r, p.w + t / 2000, 0, Math.PI * 2);
      ctx.fill();
    }
    raf = requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener("resize", resize);
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}
