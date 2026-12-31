/** Procedural anime-style floral drawing for canvas and SVG. */

function hexToRgb(hex) {
  const n = hex.replace("#", "");
  return {
    r: parseInt(n.slice(0, 2), 16),
    g: parseInt(n.slice(2, 4), 16),
    b: parseInt(n.slice(4, 6), 16),
  };
}

function rgbToHex({ r, g, b }) {
  return `#${[r, g, b].map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, "0")).join("")}`;
}

export function shiftHue(hex, deg) {
  const { r, g, b } = hexToRgb(hex);
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  const d = max - min;
  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
    }
    h *= 60;
  }
  h = (h + deg + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (h < 60) [rp, gp, bp] = [c, x, 0];
  else if (h < 120) [rp, gp, bp] = [x, c, 0];
  else if (h < 180) [rp, gp, bp] = [0, c, x];
  else if (h < 240) [rp, gp, bp] = [0, x, c];
  else if (h < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return rgbToHex({ r: (rp + m) * 255, g: (gp + m) * 255, b: (bp + m) * 255 });
}

function petalPath(len, width, notch = 0) {
  const tip = -len;
  const n = notch * len;
  return [
    `M 0 0`,
    `C ${width} ${-len * 0.28} ${width * 0.92} ${-len * 0.78} ${n * 0.15} ${tip + n}`,
    `Q 0 ${tip + n * 1.7} ${-n * 0.15} ${tip + n}`,
    `C ${-width * 0.92} ${-len * 0.78} ${-width} ${-len * 0.28} 0 0`,
    `Z`,
  ].join(" ");
}

function leafPath(len, width) {
  return [
    `M 0 0`,
    `C ${width} ${-len * 0.22} ${width * 0.72} ${-len * 0.78} 0 ${-len}`,
    `C ${-width * 0.72} ${-len * 0.78} ${-width} ${-len * 0.22} 0 0`,
    `Z`,
  ].join(" ");
}

function budPath(len, width) {
  return [
    `M 0 ${len * 0.18}`,
    `C ${width} ${len * 0.05} ${width * 0.7} ${-len * 0.72} 0 ${-len}`,
    `C ${-width * 0.7} ${-len * 0.72} ${-width} ${len * 0.05} 0 ${len * 0.18}`,
    `Z`,
  ].join(" ");
}

function svgEl(tag, attrs, children = "") {
  const a = Object.entries(attrs)
    .map(([k, v]) => `${k}="${v}"`)
    .join(" ");
  return children ? `<${tag} ${a}>${children}</${tag}>` : `<${tag} ${a} />`;
}

function flowerColors(el, palette) {
  const petal = shiftHue(palette.petal, el.hueShift);
  const petalAlt = shiftHue(palette.petalAlt, el.hueShift * 0.6);
  return {
    petal,
    petalAlt,
    center: palette.center,
    leaf: shiftHue(palette.leaf, el.hueShift * 0.3),
    leafAlt: palette.leafAlt,
    bud: shiftHue(palette.bud, el.hueShift),
    outline: palette.outline,
  };
}

function drawPetalCanvas(ctx, len, width, fill, outline, notch = 0) {
  const tip = -len;
  const n = notch * len;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(width, -len * 0.28, width * 0.92, -len * 0.78, n * 0.15, tip + n);
  ctx.quadraticCurveTo(0, tip + n * 1.7, -n * 0.15, tip + n);
  ctx.bezierCurveTo(-width * 0.92, -len * 0.78, -width, -len * 0.28, 0, 0);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = Math.max(0.8, len * 0.035);
  ctx.stroke();
}

export function drawFlower(ctx, el, palette, bloom = 1) {
  const t = Math.max(0, Math.min(1, bloom));
  if (t <= 0.001) return;
  const ease = t * t * (3 - 2 * t);
  const scale = 0.18 + 0.82 * ease;
  const open = 0.25 + 0.75 * ease;
  const colors = flowerColors(el, palette);
  ctx.save();
  ctx.translate(el.x, el.y);
  ctx.rotate(el.rotation);
  ctx.scale(scale, scale);
  ctx.globalAlpha = 0.2 + 0.8 * ease;

  if (el.type === "leaf") {
    drawLeaf(ctx, el, colors, open);
  } else if (el.type === "bud") {
    drawBud(ctx, el, colors, open);
  } else if (el.type === "daisy") {
    drawDaisy(ctx, el, colors, open);
  } else if (el.type === "sunflower") {
    drawSunflower(ctx, el, colors, open);
  } else {
    drawSakura(ctx, el, colors, open);
  }
  ctx.restore();
}

function drawSakura(ctx, el, colors, open) {
  const r = el.r * 0.92;
  for (let i = 0; i < 5; i += 1) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 5);
    drawPetalCanvas(ctx, r * open * el.petalJitter, r * 0.38, i % 2 ? colors.petalAlt : colors.petal, colors.outline, 0.16);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
  ctx.fillStyle = colors.center;
  ctx.fill();
  ctx.strokeStyle = colors.outline;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = colors.outline;
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.1, Math.sin(a) * r * 0.1, r * 0.035, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDaisy(ctx, el, colors, open) {
  const r = el.r * 0.94;
  const petals = 12;
  for (let i = 0; i < petals; i += 1) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / petals);
    drawPetalCanvas(ctx, r * open, r * 0.16, i % 2 ? colors.petalAlt : colors.petal, colors.outline, 0.02);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
  ctx.fillStyle = colors.center;
  ctx.fill();
  ctx.strokeStyle = colors.outline;
  ctx.stroke();
  ctx.fillStyle = colors.outline;
  for (let i = 0; i < 10; i += 1) {
    const a = i * 2.399;
    const rad = r * 0.16 * Math.sqrt(i / 10);
    ctx.beginPath();
    ctx.arc(Math.cos(a) * rad, Math.sin(a) * rad, r * 0.03, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSunflower(ctx, el, colors, open) {
  const r = el.r * 0.95;
  for (let ring = 0; ring < 2; ring += 1) {
    const petals = ring === 0 ? 16 : 12;
    const len = r * (ring === 0 ? 1 : 0.78) * open;
    ctx.save();
    ctx.rotate(ring * 0.18);
    for (let i = 0; i < petals; i += 1) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / petals);
      drawPetalCanvas(ctx, len, r * 0.13, ring ? colors.petalAlt : colors.petal, colors.outline, 0.04);
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
  ctx.fillStyle = colors.center;
  ctx.fill();
  ctx.strokeStyle = colors.outline;
  ctx.stroke();
  ctx.fillStyle = shiftHue(colors.center, -18);
  for (let i = 0; i < 28; i += 1) {
    const a = i * 2.399963;
    const rad = r * 0.26 * Math.sqrt(i / 28);
    ctx.beginPath();
    ctx.arc(Math.cos(a) * rad, Math.sin(a) * rad, r * 0.028, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBud(ctx, el, colors, open) {
  const r = el.r * 0.96;
  ctx.save();
  ctx.scale(0.85 + 0.15 * open, 0.7 + 0.3 * open);
  ctx.beginPath();
  ctx.moveTo(0, r * 0.18);
  ctx.bezierCurveTo(r * 0.42, r * 0.05, r * 0.3, -r * 0.72, 0, -r);
  ctx.bezierCurveTo(-r * 0.3, -r * 0.72, -r * 0.42, r * 0.05, 0, r * 0.18);
  ctx.closePath();
  ctx.fillStyle = colors.bud;
  ctx.fill();
  ctx.strokeStyle = colors.outline;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-r * 0.28, r * 0.08);
  ctx.quadraticCurveTo(0, r * 0.42, r * 0.28, r * 0.08);
  ctx.quadraticCurveTo(0, -r * 0.05, -r * 0.28, r * 0.08);
  ctx.fillStyle = colors.leaf;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawLeaf(ctx, el, colors, open) {
  const r = el.r * 0.98;
  ctx.save();
  ctx.scale(open, open);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(r * 0.42, -r * 0.22, r * 0.3, -r * 0.78, 0, -r);
  ctx.bezierCurveTo(-r * 0.3, -r * 0.78, -r * 0.42, -r * 0.22, 0, 0);
  ctx.closePath();
  ctx.fillStyle = colors.leaf;
  ctx.fill();
  ctx.strokeStyle = colors.outline;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.06);
  ctx.quadraticCurveTo(r * 0.04, -r * 0.5, 0, -r * 0.9);
  ctx.strokeStyle = colors.leafAlt;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.strokeStyle = colors.outline;
  ctx.globalAlpha *= 0.55;
  ctx.lineWidth = 0.8;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.35);
    ctx.quadraticCurveTo(side * r * 0.18, -r * 0.42, side * r * 0.22, -r * 0.58);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.55);
    ctx.quadraticCurveTo(side * r * 0.14, -r * 0.62, side * r * 0.16, -r * 0.74);
    ctx.stroke();
  }
  ctx.restore();
}

function svgGroup(el, inner) {
  return `<g transform="translate(${el.x.toFixed(2)} ${el.y.toFixed(2)}) rotate(${((el.rotation * 180) / Math.PI).toFixed(2)})">${inner}</g>`;
}

export function flowerToSvg(el, palette) {
  const colors = flowerColors(el, palette);
  const r = el.r * 0.94;
  let inner = "";
  if (el.type === "leaf") {
    inner += svgEl("path", {
      d: leafPath(r, r * 0.42),
      fill: colors.leaf,
      stroke: colors.outline,
      "stroke-width": 1.1,
    });
    inner += svgEl("path", {
      d: `M 0 ${-r * 0.06} Q ${r * 0.04} ${-r * 0.5} 0 ${-r * 0.9}`,
      fill: "none",
      stroke: colors.leafAlt,
      "stroke-width": 1.2,
    });
  } else if (el.type === "bud") {
    inner += svgEl("path", {
      d: budPath(r, r * 0.42),
      fill: colors.bud,
      stroke: colors.outline,
      "stroke-width": 1.1,
    });
    inner += svgEl("path", {
      d: `M ${-r * 0.28} ${r * 0.08} Q 0 ${r * 0.42} ${r * 0.28} ${r * 0.08} Q 0 ${-r * 0.05} ${-r * 0.28} ${r * 0.08} Z`,
      fill: colors.leaf,
      stroke: colors.outline,
      "stroke-width": 1,
    });
  } else {
    const count = el.type === "sunflower" ? 16 : el.type === "daisy" ? 12 : 5;
    const width = el.type === "sakura" ? r * 0.38 : r * 0.15;
    const notch = el.type === "sakura" ? 0.16 : 0.03;
    const rings = el.type === "sunflower" ? 2 : 1;
    for (let ring = 0; ring < rings; ring += 1) {
      const n = ring === 0 ? count : 12;
      const len = r * (ring === 0 ? 1 : 0.78) * el.petalJitter;
      for (let i = 0; i < n; i += 1) {
        const rot = ((i * 360) / n + ring * 10).toFixed(2);
        inner += `<g transform="rotate(${rot})">${svgEl("path", {
          d: petalPath(len, width, notch),
          fill: i % 2 ? colors.petalAlt : colors.petal,
          stroke: colors.outline,
          "stroke-width": Math.max(0.8, len * 0.035).toFixed(2),
        })}</g>`;
      }
    }
    const cr = el.type === "sakura" ? r * 0.18 : el.type === "daisy" ? r * 0.26 : r * 0.32;
    inner += svgEl("circle", {
      cx: 0,
      cy: 0,
      r: cr.toFixed(2),
      fill: colors.center,
      stroke: colors.outline,
      "stroke-width": 1,
    });
  }
  return svgGroup(el, inner);
}

export function polygonPath(points) {
  if (!points.length) return "";
  return `${points.map((p, i) => `${i ? "L" : "M"} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(" ")} Z`;
}
