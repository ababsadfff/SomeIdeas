/** 原创程序化动漫风花园背景：夜空、月亮、远山、樱花与飘落花瓣。 */

export function startGardenCanvas(canvas) {
  const ctx = canvas.getContext("2d");
  const petals = [];
  const fireflies = [];
  let width = 0;
  let height = 0;
  let raf = 0;
  let running = true;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (petals.length === 0) seed();
  }

  function seed() {
    petals.length = 0;
    fireflies.length = 0;
    for (let i = 0; i < 36; i += 1) petals.push(makePetal(true));
    for (let i = 0; i < 18; i += 1) {
      fireflies.push({
        x: Math.random() * width,
        y: height * 0.45 + Math.random() * height * 0.4,
        r: 1.2 + Math.random() * 1.8,
        p: Math.random() * Math.PI * 2,
        s: 0.3 + Math.random() * 0.6,
      });
    }
  }

  function makePetal(randomY) {
    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : -12,
      s: 6 + Math.random() * 8,
      a: Math.random() * Math.PI,
      v: 0.4 + Math.random() * 0.8,
      w: 0.01 + Math.random() * 0.02,
      hue: 330 + Math.random() * 20,
    };
  }

  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, height);
    g.addColorStop(0, "#1b1840");
    g.addColorStop(0.45, "#2a2458");
    g.addColorStop(1, "#1a332c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "rgba(255,255,255,0.7)";
    for (let i = 0; i < 40; i += 1) {
      const x = ((i * 97) % width) + 8;
      const y = ((i * 53) % Math.floor(height * 0.45)) + 6;
      ctx.globalAlpha = 0.25 + ((i * 13) % 10) / 20;
      ctx.beginPath();
      ctx.arc(x, y, i % 5 === 0 ? 1.4 : 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const mx = width * 0.82;
    const my = height * 0.16;
    const moon = ctx.createRadialGradient(mx, my, 8, mx, my, 54);
    moon.addColorStop(0, "#fff6d8");
    moon.addColorStop(0.7, "#f3d48a");
    moon.addColorStop(1, "rgba(243,212,138,0)");
    ctx.fillStyle = moon;
    ctx.beginPath();
    ctx.arc(mx, my, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffe9b0";
    ctx.beginPath();
    ctx.arc(mx, my, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHills() {
    ctx.fillStyle = "#17352f";
    ctx.beginPath();
    ctx.moveTo(0, height * 0.72);
    ctx.quadraticCurveTo(width * 0.25, height * 0.62, width * 0.5, height * 0.74);
    ctx.quadraticCurveTo(width * 0.75, height * 0.84, width, height * 0.7);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.fill();

    ctx.fillStyle = "#21463c";
    ctx.beginPath();
    ctx.moveTo(0, height * 0.82);
    ctx.quadraticCurveTo(width * 0.3, height * 0.74, width * 0.62, height * 0.86);
    ctx.quadraticCurveTo(width * 0.82, height * 0.92, width, height * 0.8);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.fill();
  }

  function drawTree(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "#3a2a28";
    ctx.fillRect(-6, -10, 12, 70);
    ctx.fillStyle = "#2b211f";
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.quadraticCurveTo(-28, -8, -46, 8);
    ctx.quadraticCurveTo(-20, 6, 0, 18);
    ctx.quadraticCurveTo(24, 4, 48, 10);
    ctx.quadraticCurveTo(22, -10, 0, 10);
    ctx.fill();

    const blossoms = [
      [-30, -18], [-12, -34], [10, -30], [28, -16], [-40, 0], [36, 2], [0, -12], [-8, 6], [16, 8],
    ];
    for (const [bx, by] of blossoms) {
      ctx.fillStyle = "#f4a8c4";
      ctx.beginPath();
      ctx.arc(bx, by, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffd0e0";
      ctx.beginPath();
      ctx.arc(bx - 3, by - 3, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawLantern(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "#5a3a28";
    ctx.fillRect(-2, -28, 4, 18);
    ctx.fillStyle = "#f0b15a";
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 214, 140, 0.25)";
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPetals() {
    for (const p of petals) {
      p.y += p.v;
      p.x += Math.sin(p.a) * 0.6;
      p.a += p.w;
      if (p.y > height + 16) Object.assign(p, makePetal(false), { x: Math.random() * width });
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      ctx.fillStyle = `hsla(${p.hue}, 80%, 78%, 0.85)`;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.s * 0.45, p.s, 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawFireflies(t) {
    for (const f of fireflies) {
      f.p += 0.02 * f.s;
      const x = f.x + Math.sin(f.p) * 10;
      const y = f.y + Math.cos(f.p * 0.8) * 6;
      const glow = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t / 400 + f.p));
      ctx.fillStyle = `rgba(210, 255, 170, ${0.15 * glow})`;
      ctx.beginPath();
      ctx.arc(x, y, f.r * 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(236, 255, 190, ${0.85 * glow})`;
      ctx.beginPath();
      ctx.arc(x, y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function frame(t) {
    if (!running) return;
    drawSky();
    drawHills();
    drawTree(width * 0.12, height * 0.78, Math.max(0.8, width / 1400));
    drawTree(width * 0.9, height * 0.8, Math.max(0.7, width / 1600));
    drawLantern(width * 0.22, height * 0.7);
    drawLantern(width * 0.78, height * 0.73);
    drawPetals();
    drawFireflies(t);
    raf = requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener("resize", resize);
  raf = requestAnimationFrame(frame);

  return {
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    },
  };
}
