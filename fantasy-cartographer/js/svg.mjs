import { chaikin, extractContours, offsetPolyline } from './contour.mjs';
import { idx, isSea } from './generate.mjs';
import { createRng } from './rng.mjs';
import { getStyle } from './styles.mjs';

function esc(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function pathFrom(points) {
  if (!points.length) return '';
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
}

function cellTo(x, y, map, layout) {
  return {
    x: layout.ox + (x / map.width) * layout.mw,
    y: layout.oy + (y / map.height) * layout.mh,
  };
}

function layoutFor(width, height, map) {
  const padX = width * 0.06;
  const padY = height * 0.07;
  const availW = width - padX * 2;
  const availH = height - padY * 2;
  const scale = Math.min(availW / map.width, availH / map.height);
  const mw = map.width * scale;
  const mh = map.height * scale;
  return { ox: (width - mw) / 2, oy: (height - mh) / 2, mw, mh, scale };
}

function landmarkGlyph(type, style) {
  const ink = style.ink;
  const fill = style.banner;
  const accent = style.accent;
  if (type === 'castle') {
    return `<g fill="${fill}" stroke="${ink}" stroke-width="1.2"><rect x="-7" y="-1.5" width="14" height="8"/><rect x="-9.5" y="-7" width="4" height="14"/><rect x="5.5" y="-7" width="4" height="14"/><path d="M-9.5-7 L-7.5-10.5 L-5.5-7 M5.5-7 L7.5-10.5 L9.5-7" fill="none"/><rect x="-1.2" y="2" width="2.4" height="4.5" fill="${accent}" stroke="none"/></g>`;
  }
  if (type === 'ruins') {
    return `<g fill="${style.landHigh}" stroke="${ink}" stroke-width="1.2"><rect x="-7" y="-1" width="2.8" height="9"/><rect x="-1.5" y="-5.5" width="2.8" height="13.5"/><path d="M3 8 L4.2 -2 L7 8" fill="none"/></g>`;
  }
  if (type === 'harbor') {
    return `<g fill="none" stroke="${ink}" stroke-width="1.3"><circle cx="0" cy="-1.5" r="2.2"/><path d="M0 0.5 V7 M-4.5 2.8 Q0 9.5 4.5 2.8"/></g>`;
  }
  if (type === 'tower') {
    return `<g fill="${fill}" stroke="${ink}" stroke-width="1.2"><path d="M-3.2 7.5 L-2.2 -4.5 H2.2 L3.2 7.5 Z"/><path d="M-3.4 -4.5 L0 -10.5 L3.4 -4.5 Z" fill="none"/><circle cx="0" cy="-1.8" r="1.2" fill="${accent}" stroke="none"/></g>`;
  }
  if (type === 'lighthouse') {
    return `<g fill="${fill}" stroke="${ink}" stroke-width="1.2"><path d="M-2.2 7.5 L-1.4 -4.5 H1.4 L2.2 7.5 Z"/><rect x="-2" y="-7" width="4" height="2.5" fill="${accent}"/><path d="M2 -5.8 L7 -7.8 M2 -5.8 L7.2 -4.2" fill="none" stroke="${accent}"/></g>`;
  }
  return `<g fill="${fill}" stroke="${ink}" stroke-width="1.1"><rect x="-6.2" y="0.5" width="5.4" height="3.8"/><path d="M-6.8 0.5 L-3.5 -2.6 L-0.2 0.5" fill="none"/><rect x="0.6" y="1.2" width="4.6" height="3.2"/><path d="M0.1 1.2 L2.9 -1.4 L5.7 1.2" fill="none"/></g>`;
}

export function exportSvg(map, width = 1600, height = 1200) {
  const style = getStyle(map.style);
  const layout = layoutFor(width, height, map);
  const rng = createRng(`${map.seed}:svg`);
  const parts = [];

  parts.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`);
  parts.push(`<defs>
    <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${style.paper}"/>
      <stop offset="1" stop-color="${style.paperDark}"/>
    </linearGradient>
    <radialGradient id="vignette" cx="50%" cy="48%" r="70%">
      <stop offset="0" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.38"/>
    </radialGradient>
  </defs>`);
  parts.push(`<rect width="100%" height="100%" fill="url(#paper)"/>`);

  const cw = layout.mw / map.width;
  const ch = layout.mh / map.height;
  parts.push('<g id="terrain">');
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const e = map.elevation[idx(x, y, map.width)];
      const fill = e < map.seaLevel ? style.sea : style.land;
      parts.push(`<rect x="${(layout.ox + x * cw).toFixed(2)}" y="${(layout.oy + y * ch).toFixed(2)}" width="${(cw + 0.4).toFixed(2)}" height="${(ch + 0.4).toFixed(2)}" fill="${fill}"/>`);
    }
  }
  parts.push('</g>');

  parts.push(`<g id="waves" fill="none" stroke="${style.wave}" stroke-width="1.2" stroke-linecap="round">`);
  for (let i = 0; i < 24; i++) {
    const x = 1 + rng() * (map.width - 2);
    const y = 1 + rng() * (map.height - 2);
    if (!isSea(map, Math.floor(x), Math.floor(y))) continue;
    const p = cellTo(x, y, map, layout);
    parts.push(`<path d="M${(p.x - 10).toFixed(1)} ${p.y.toFixed(1)} q 5 -3 10 0 q 5 3 10 0"/>`);
  }
  parts.push('</g>');

  const coasts = extractContours(map.elevation, map.width, map.height, map.seaLevel).map((line) =>
    chaikin(line, 2).map((p) => cellTo(p.x, p.y, map, layout)),
  );
  parts.push(`<g id="coasts" fill="none" stroke-linejoin="round" stroke-linecap="round">`);
  for (const line of coasts) {
    parts.push(`<path d="${pathFrom(offsetPolyline(line, 3.4))}" stroke="${style.wave}" stroke-width="1" stroke-dasharray="3 4"/>`);
    parts.push(`<path d="${pathFrom(line)}" stroke="${style.coast}" stroke-width="2.3"/>`);
    parts.push(`<path d="${pathFrom(offsetPolyline(line, -1.6))}" stroke="${style.inkSoft}" stroke-width="1"/>`);
  }
  parts.push('</g>');

  parts.push(`<g id="rivers" fill="none" stroke="${style.river}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">`);
  for (const river of map.rivers || []) {
    const pts = chaikin(river.points.map((p) => cellTo(p.x, p.y, map, layout)), 2);
    parts.push(`<path d="${pathFrom(pts)}"/>`);
  }
  parts.push('</g>');

  parts.push(`<g id="forests" fill="${style.forest}" stroke="${style.ink}" stroke-width="0.8">`);
  const forestRng = createRng(`${map.seed}:forest`);
  for (let y = 1; y < map.height - 1; y += 2) {
    for (let x = 1; x < map.width - 1; x += 2) {
      if (!map.forest?.[idx(x, y, map.width)]) continue;
      const p = cellTo(x + 0.5, y + 0.5, map, layout);
      if (forestRng() > 0.45) {
        parts.push(`<path d="M${p.x} ${p.y - 6} L${p.x + 3.4} ${p.y + 2.4} H${p.x - 3.4} Z"/>`);
      } else {
        parts.push(`<ellipse cx="${p.x}" cy="${p.y - 1.5}" rx="3.4" ry="2.8"/>`);
      }
    }
  }
  parts.push('</g>');

  parts.push(`<g id="mountains" fill="${style.landHigh}" stroke="${style.ink}" stroke-width="1.1" stroke-linejoin="round">`);
  for (let y = 2; y < map.height - 2; y++) {
    for (let x = 2; x < map.width - 2; x++) {
      if (!map.mountain?.[idx(x, y, map.width)]) continue;
      if ((x + y) % 2) continue;
      const p = cellTo(x + 0.5, y + 0.5, map, layout);
      parts.push(`<path d="M${p.x - 8} ${p.y + 4} L${p.x - 1} ${p.y - 8} L${p.x + 5} ${p.y + 4} Z"/>`);
      parts.push(`<path d="M${p.x - 1} ${p.y + 4} L${p.x + 4} ${p.y - 6} L${p.x + 10} ${p.y + 4} Z"/>`);
    }
  }
  parts.push('</g>');

  parts.push('<g id="landmarks">');
  for (const lm of map.landmarks || []) {
    const p = cellTo(lm.x, lm.y, map, layout);
    parts.push(`<g transform="translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})">${landmarkGlyph(lm.type, style)}</g>`);
    if (lm.label) {
      parts.push(`<text x="${p.x.toFixed(2)}" y="${(p.y + 20).toFixed(2)}" text-anchor="middle" font-size="13" font-family="Songti SC, Noto Serif SC, serif" fill="${style.lettering}">${esc(lm.label)}</text>`);
    }
  }
  parts.push('</g>');

  const cx = layout.ox + layout.mw * 0.9;
  const cy = layout.oy + layout.mh * 0.16;
  parts.push(`<g id="compass" transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)})" fill="${style.banner}" stroke="${style.ink}">
    <circle r="28"/><circle r="22" fill="none"/>
    <polygon points="0,-24 4,0 0,6 -4,0" fill="${style.accent}"/>
    <polygon points="0,18 3,0 0,-4 -3,0" fill="${style.ink}"/>
    <text y="-32" text-anchor="middle" font-size="12" fill="${style.ink}" stroke="none" font-family="Songti SC, serif">北</text>
  </g>`);

  const sx = layout.ox + layout.mw * 0.08;
  const sy = layout.oy + layout.mh * 0.92;
  const sw = layout.mw * 0.16;
  parts.push(`<g id="scale" stroke="${style.ink}" fill="${style.ink}" font-family="Songti SC, serif" font-size="12">
    <path d="M${sx} ${sy} H${sx + sw} M${sx} ${sy - 5} V${sy + 5} M${sx + sw} ${sy - 5} V${sy + 5}" />
    <text x="${sx + sw / 2}" y="${sy + 16}" text-anchor="middle" stroke="none">二十里</text>
  </g>`);

  const title = map.title || { text: '未名舆图', x: 0.5, y: 0.08 };
  const tx = layout.ox + title.x * layout.mw;
  const ty = layout.oy + title.y * layout.mh;
  parts.push(`<g id="title" transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)})">
    <path d="M-90 -16 H90 L100 0 L90 16 H-90 L-100 0 Z" fill="${style.banner}" stroke="${style.bannerEdge}"/>
    <text text-anchor="middle" dominant-baseline="middle" font-size="20" font-family="Songti SC, Noto Serif SC, serif" fill="${style.lettering}">${esc(title.text || '未名舆图')}</text>
  </g>`);

  parts.push(`<rect width="100%" height="100%" fill="url(#vignette)"/>`);
  parts.push(`<rect x="10" y="10" width="${width - 20}" height="${height - 20}" fill="none" stroke="${style.ink}" stroke-width="8"/>`);
  parts.push(`<rect x="18" y="18" width="${width - 36}" height="${height - 36}" fill="none" stroke="${style.ink}" stroke-width="1.4"/>`);
  parts.push('</svg>');
  return parts.join('\n');
}
