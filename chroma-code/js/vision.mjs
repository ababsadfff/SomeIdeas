/** Locate a ChromaCode in a pixel buffer, calibrate colors, and decode. */

import { decodeLayout } from "./codec.mjs";
import {
  ROLE,
  VERSIONS,
  buildLayout,
  versionForSize,
} from "./format.mjs";
import { getPalette, STRUCT_DARK, STRUCT_LIGHT } from "./palettes.mjs";
import { sampleBilinear } from "./raster.mjs";
import { applyHomography, homography } from "./distort.mjs";

function grayAt(img, x, y) {
  const xi = Math.max(0, Math.min(img.width - 1, x | 0));
  const yi = Math.max(0, Math.min(img.height - 1, y | 0));
  const p = (yi * img.width + xi) * 4;
  return 0.2126 * img.data[p] + 0.7152 * img.data[p + 1] + 0.0722 * img.data[p + 2];
}

function otsuThreshold(img) {
  const hist = new Uint32Array(256);
  const n = img.width * img.height;
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    const g = (0.2126 * img.data[p] + 0.7152 * img.data[p + 1] + 0.0722 * img.data[p + 2]) | 0;
    hist[Math.max(0, Math.min(255, g))]++;
  }
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let max = 0;
  let thresh = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = n - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > max) {
      max = between;
      thresh = t;
    }
  }
  return thresh;
}

function findRuns(binary, length) {
  const runs = [];
  let cur = binary[0];
  let start = 0;
  for (let i = 1; i <= length; i++) {
    const v = i < length ? binary[i] : 1 - cur;
    if (v !== cur) {
      runs.push({ color: cur, start, len: i - start });
      cur = v;
      start = i;
    }
  }
  return runs;
}

function ratioOk(runs) {
  if (runs.length < 5) return false;
  const lens = runs.map((r) => r.len);
  const total = lens.reduce((a, b) => a + b, 0);
  const mod = total / 7;
  if (mod < 1.4) return false;
  const expect = [1, 1, 3, 1, 1];
  for (let i = 0; i < 5; i++) {
    if (Math.abs(lens[i] - expect[i] * mod) > mod * 0.7) return false;
  }
  return true;
}

function scanFinders(img, thresh) {
  const w = img.width;
  const h = img.height;
  const hits = [];
  const step = 1;

  for (let y = 0; y < h; y += step) {
    const binary = new Uint8Array(w);
    for (let x = 0; x < w; x++) binary[x] = grayAt(img, x, y) < thresh ? 1 : 0;
    const runs = findRuns(binary, w);
    for (let i = 0; i + 4 < runs.length; i++) {
      const slice = runs.slice(i, i + 5);
      if (slice[0].color !== 1) continue;
      if (!ratioOk(slice)) continue;
      const start = slice[0].start;
      const end = slice[4].start + slice[4].len;
      const cx = (start + end) / 2;
      const cy = y;
      if (confirmFinder(img, thresh, cx, cy, (end - start) / 7)) {
        hits.push({ x: cx, y: cy, module: (end - start) / 7 });
      }
    }
  }

  for (let x = 0; x < w; x += step) {
    const binary = new Uint8Array(h);
    for (let y = 0; y < h; y++) binary[y] = grayAt(img, x, y) < thresh ? 1 : 0;
    const runs = findRuns(binary, h);
    for (let i = 0; i + 4 < runs.length; i++) {
      const slice = runs.slice(i, i + 5);
      if (slice[0].color !== 1) continue;
      if (!ratioOk(slice)) continue;
      const start = slice[0].start;
      const end = slice[4].start + slice[4].len;
      const cy = (start + end) / 2;
      const cx = x;
      if (confirmFinder(img, thresh, cx, cy, (end - start) / 7)) {
        hits.push({ x: cx, y: cy, module: (end - start) / 7 });
      }
    }
  }
  return clusterHits(hits);
}

function confirmFinder(img, thresh, cx, cy, module) {
  if (module < 1.4) return false;
  // Full 7x7 finder: dark border, light ring, dark 3x3 core.
  let hit = 0;
  let total = 0;
  for (let r = -3; r <= 3; r++) {
    for (let c = -3; c <= 3; c++) {
      const ar = Math.abs(r);
      const ac = Math.abs(c);
      const expectDark = ar === 3 || ac === 3 || (ar <= 1 && ac <= 1);
      const dark = grayAt(img, cx + c * module, cy + r * module) < thresh ? 1 : 0;
      total++;
      if ((dark === 1) === expectDark) hit++;
    }
  }
  return hit / total >= 0.78;
}

function clusterHits(hits) {
  const clusters = [];
  for (const h of hits) {
    let found = null;
    for (const c of clusters) {
      if (Math.hypot(c.x - h.x, c.y - h.y) < Math.max(6, h.module * 2.2)) {
        found = c;
        break;
      }
    }
    if (found) {
      found.x = (found.x * found.n + h.x) / (found.n + 1);
      found.y = (found.y * found.n + h.y) / (found.n + 1);
      found.module = (found.module * found.n + h.module) / (found.n + 1);
      found.n++;
    } else {
      clusters.push({ x: h.x, y: h.y, module: h.module, n: 1 });
    }
  }
  clusters.sort((a, b) => b.n - a.n);
  return clusters.filter((c) => c.n >= 3);
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pickFinderTriple(clusters) {
  if (clusters.length < 3) return null;
  const top = clusters.slice(0, Math.min(8, clusters.length));
  let best = null;
  let bestScore = Infinity;
  for (let i = 0; i < top.length; i++) {
    for (let j = i + 1; j < top.length; j++) {
      for (let k = j + 1; k < top.length; k++) {
        const pts = [top[i], top[j], top[k]];
        const ordered = orderFinders(pts);
        if (!ordered) continue;
        const d1 = dist(ordered.tl, ordered.tr);
        const d2 = dist(ordered.tl, ordered.bl);
        const d3 = dist(ordered.tr, ordered.bl);
        const ratio = d1 / d2;
        if (ratio < 0.65 || ratio > 1.55) continue;
        const mods = [ordered.tl.module, ordered.tr.module, ordered.bl.module];
        const mMin = Math.min(...mods);
        const mMax = Math.max(...mods);
        if (mMax > mMin * 1.35) continue;
        const hyp = Math.hypot(d1, d2);
        const score = Math.abs(d3 - hyp) + Math.abs(d1 - d2) * 0.25 + (mMax - mMin);
        if (score < bestScore) {
          bestScore = score;
          best = ordered;
        }
      }
    }
  }
  return best;
}

function orderFinders(pts) {
  // TL is the vertex whose opposite side is longest (hypotenuse).
  const d01 = dist(pts[0], pts[1]);
  const d02 = dist(pts[0], pts[2]);
  const d12 = dist(pts[1], pts[2]);
  let tl, a, b;
  if (d12 >= d01 && d12 >= d02) {
    tl = pts[0];
    a = pts[1];
    b = pts[2];
  } else if (d02 >= d01 && d02 >= d12) {
    tl = pts[1];
    a = pts[0];
    b = pts[2];
  } else {
    tl = pts[2];
    a = pts[0];
    b = pts[1];
  }
  const v1 = { x: a.x - tl.x, y: a.y - tl.y };
  const v2 = { x: b.x - tl.x, y: b.y - tl.y };
  const cross = v1.x * v2.y - v1.y * v2.x;
  // Image y grows downward: positive cross means b is clockwise from a? 
  // Standard code: TR is roughly +x, BL is +y, cross(TR, BL) = x1*y2 - y1*x2 > 0.
  let tr, bl;
  if (cross > 0) {
    tr = a;
    bl = b;
  } else {
    tr = b;
    bl = a;
  }
  return { tl, tr, bl };
}

function estimateSize(finders) {
  const module = (finders.tl.module + finders.tr.module + finders.bl.module) / 3;
  const spanX = dist(finders.tl, finders.tr) / module;
  const spanY = dist(finders.tl, finders.bl) / module;
  const n = Math.round((spanX + spanY) / 2 + 7);
  let best = VERSIONS[0].size;
  let bestD = Infinity;
  for (const v of VERSIONS) {
    const d = Math.abs(v.size - n);
    if (d < bestD) {
      bestD = d;
      best = v.size;
    }
  }
  return { size: best, module };
}

function alignmentCenterModule(size) {
  const align0 = size >= 25 ? size - 9 : size - 8;
  return { x: align0 + 2.5, y: align0 + 2.5 };
}

function scoreAlignment(img, thresh, cx, cy, module) {
  // 5x5 alignment: dark ring, light ring, dark center.
  const probes = [
    [0, 0, 1],
    [-2, 0, 1],
    [2, 0, 1],
    [0, -2, 1],
    [0, 2, 1],
    [-1, 0, 0],
    [1, 0, 0],
    [0, -1, 0],
    [0, 1, 0],
    [-2, -2, 1],
    [2, 2, 1],
    [-2, 2, 1],
    [2, -2, 1],
  ];
  let score = 0;
  for (const [dx, dy, dark] of probes) {
    const g = grayAt(img, cx + dx * module, cy + dy * module);
    const isDark = g < thresh ? 1 : 0;
    score += isDark === dark ? 1 : -1;
  }
  return score;
}

function darkCentroid(img, thresh, cx, cy, radius) {
  let sx = 0, sy = 0, n = 0;
  const x0 = Math.max(0, Math.floor(cx - radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const x1 = Math.min(img.width - 1, Math.ceil(cx + radius));
  const y1 = Math.min(img.height - 1, Math.ceil(cy + radius));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > radius * radius) continue;
      if (grayAt(img, x, y) < thresh) {
        sx += x;
        sy += y;
        n++;
      }
    }
  }
  if (n < 4) return { x: cx, y: cy };
  return { x: sx / n, y: sy / n };
}

function findAlignment(img, thresh, predicted, module) {
  let best = { x: predicted.x, y: predicted.y, score: scoreAlignment(img, thresh, predicted.x, predicted.y, module) };
  const span = Math.max(4, module * 3.5);
  const step = Math.max(0.6, module * 0.18);
  for (let y = predicted.y - span; y <= predicted.y + span; y += step) {
    for (let x = predicted.x - span; x <= predicted.x + span; x += step) {
      const score = scoreAlignment(img, thresh, x, y, module);
      if (score > best.score) best = { x, y, score };
    }
  }
  if (best.score < 5) return predicted;
  const centroid = darkCentroid(img, thresh, best.x, best.y, module * 0.7);
  const refinedScore = scoreAlignment(img, thresh, centroid.x, centroid.y, module);
  if (refinedScore >= best.score - 1) {
    return { x: centroid.x, y: centroid.y, score: refinedScore };
  }
  return best;
}

function buildSampler(finders, size, alignment) {
  const { tl, tr, bl } = finders;
  const ac = alignmentCenterModule(size);
  const predicted = {
    x: tr.x + bl.x - tl.x,
    y: tr.y + bl.y - tl.y,
  };
  // Affine prediction of alignment is not the BR finder; shift from BR-finder guess.
  const brFinder = predicted;
  const alignGuess = alignment || {
    x: tl.x + ((ac.x - 3.5) / (size - 7)) * (tr.x - tl.x) + ((ac.y - 3.5) / (size - 7)) * (bl.x - tl.x),
    y: tl.y + ((ac.x - 3.5) / (size - 7)) * (tr.y - tl.y) + ((ac.y - 3.5) / (size - 7)) * (bl.y - tl.y),
  };
  void brFinder;
  const src = [
    [3.5, 3.5],
    [size - 3.5, 3.5],
    [ac.x, ac.y],
    [3.5, size - 3.5],
  ];
  const dst = [
    [tl.x, tl.y],
    [tr.x, tr.y],
    [alignGuess.x, alignGuess.y],
    [bl.x, bl.y],
  ];
  const H = homography(src, dst);
  const mapModule = (x, y) => applyHomography(H, x, y);
  const mapCell = (c, r) => mapModule(c + 0.5, r + 0.5);
  mapCell.module = mapModule;
  return mapCell;
}

function sampleCell(img, map, r, c, module) {
  const [x, y] = map(c, r);
  const rad = Math.max(0.6, module * 0.22);
  let R = 0, G = 0, B = 0, n = 0;
  for (const dy of [-rad, 0, rad]) {
    for (const dx of [-rad, 0, rad]) {
      const rgb = sampleBilinear(img, x + dx, y + dy);
      R += rgb[0];
      G += rgb[1];
      B += rgb[2];
      n++;
    }
  }
  return [R / n, G / n, B / n];
}

function distRgb(a, b) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

function calibrate(img, map, layout, module) {
  const buckets = Array.from({ length: layout._colorCount }, () => []);
  for (const cell of layout.calibrationCells) {
    const rgb = sampleCell(img, map, cell.r, cell.c, module);
    const expect = layout.values[cell.r * layout.size + cell.c];
    buckets[expect].push(rgb);
  }
  const observed = buckets.map((list, i) => {
    if (!list.length) return layout._paletteRgb[i];
    const acc = [0, 0, 0];
    for (const p of list) {
      acc[0] += p[0];
      acc[1] += p[1];
      acc[2] += p[2];
    }
    return [acc[0] / list.length, acc[1] / list.length, acc[2] / list.length];
  });
  return observed;
}

function nearestIndex(rgb, palette) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const d = distRgb(rgb, palette[i]);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function classifyBinary(rgb, darkRef, lightRef) {
  return distRgb(rgb, darkRef) < distRgb(rgb, lightRef) ? 1 : 0;
}

function meanRgb(samples) {
  if (!samples.length) return [128, 128, 128];
  const a = [0, 0, 0];
  for (const s of samples) {
    a[0] += s[0];
    a[1] += s[1];
    a[2] += s[2];
  }
  return [a[0] / samples.length, a[1] / samples.length, a[2] / samples.length];
}

function extractLayout(img, map, size, colorCount, familyId, module) {
  const layout = buildLayout(size, colorCount);
  const palette = getPalette(familyId, colorCount);
  layout._colorCount = colorCount;
  layout._paletteRgb = palette.rgb;

  // Structural refs from finder interiors
  const darkSamples = [];
  const lightSamples = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const role = layout.roles[r * size + c];
      if (role === ROLE.FINDER_DARK) darkSamples.push(sampleCell(img, map, r, c, module));
      if (role === ROLE.FINDER_LIGHT) lightSamples.push(sampleCell(img, map, r, c, module));
    }
  }
  const darkRef = meanRgb(darkSamples) || STRUCT_DARK;
  const lightRef = meanRgb(lightSamples) || STRUCT_LIGHT;

  const observed = calibrate(img, map, layout, module);

  let mismatches = 0;
  let compared = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const i = r * size + c;
      const role = layout.roles[i];
      const rgb = sampleCell(img, map, r, c, module);
      if (role === ROLE.FORMAT) {
        layout.values[i] = classifyBinary(rgb, darkRef, lightRef);
      } else if (role === ROLE.DATA) {
        layout.values[i] = nearestIndex(rgb, observed);
      } else if (role === ROLE.CALIBRATION) {
        const got = nearestIndex(rgb, observed);
        if (got !== layout.values[i]) mismatches++;
        compared++;
      }
    }
  }
  return { layout, observed, mismatches, compared, darkRef, lightRef };
}

function tryDecodeWithFamily(img, map, size, module, hint) {
  const families = hint.palette
    ? [hint.palette, "spectral", "bauhaus", "neon", "print"]
    : ["spectral", "bauhaus", "neon", "print"];
  const unique = [...new Set(families)];

  // First pass: assume a color count from hint or try 8/16/4, read format
  const colorTries = hint.colorCount ? [hint.colorCount, 8, 16, 4] : [8, 16, 4];
  let best = null;

  const eccTries = hint.eccLevel ? [hint.eccLevel, "medium", "low", "high"] : ["medium", "low", "high"];

  for (const familyId of unique) {
    for (const colorCount of [...new Set(colorTries)]) {
      let extracted = extractLayout(img, map, size, colorCount, familyId, module);
      const attempts = [];
      attempts.push(
        decodeLayout(extracted.layout, {
          colorCount,
          eccLevel: hint.eccLevel,
          format: hint.format,
        })
      );
      // Format strip may be damaged; brute-force the small parameter space and trust CRC-32.
      for (const eccLevel of [...new Set(eccTries)]) {
        attempts.push(
          decodeLayout(extracted.layout, {
            colorCount,
            eccLevel,
            format: { version: null, colorCount, eccLevel },
          })
        );
      }

      for (let decoded of attempts) {
        const formatColor = decoded.format?.colorCount;
        if (formatColor && formatColor !== colorCount) {
          extracted = extractLayout(img, map, size, formatColor, familyId, module);
          decoded = decodeLayout(extracted.layout, {
            colorCount: formatColor,
            eccLevel: decoded.format.eccLevel || hint.eccLevel,
            format: decoded.format,
          });
        }
        const score =
          (decoded.ok ? 1000 : 0) +
          (decoded.crcOk ? 200 : 0) -
          extracted.mismatches +
          (decoded.rsCorrected ? 1 : 0);
        const candidate = {
          decoded,
          extracted,
          familyId,
          colorCount: formatColor || colorCount,
          score,
        };
        if (!best || candidate.score > best.score) best = candidate;
        if (decoded.ok) return candidate;
      }
    }
  }
  return best;
}

export function decodeImage(img, hint = {}) {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const thresh = otsuThreshold(img);
  let clusters = scanFinders(img, thresh);
  if (clusters.length < 3) {
    clusters = scanFinders(img, Math.min(220, thresh + 24));
  }
  if (clusters.length < 3) {
    clusters = scanFinders(img, Math.max(40, thresh - 24));
  }
  const finders = pickFinderTriple(clusters);
  if (!finders) {
    return {
      ok: false,
      text: "",
      crcOk: false,
      rsCorrected: 0,
      rawErrorRate: null,
      decodeTimeMs: elapsed(t0),
      error: "未能定位三个角点寻像图案",
      correctedCells: [],
      overlay: null,
    };
  }

  const estimated = estimateSize(finders);
  const module = estimated.module;
  const sizeCandidates = [];
  const pushSize = (s) => {
    if (versionForSize(s) && !sizeCandidates.includes(s)) sizeCandidates.push(s);
  };
  pushSize(estimated.size);
  for (const v of VERSIONS) {
    if (Math.abs(v.size - estimated.size) <= 8) pushSize(v.size);
  }

  let best = null;
  for (const size of sizeCandidates) {
    const attempt = decodeWithSize(img, finders, size, module, thresh, hint);
    if (!attempt) continue;
    if (!best || attempt.score > best.score) best = attempt;
    if (attempt.decoded.ok) {
      best = attempt;
      break;
    }
  }

  if (!best) {
    return {
      ok: false,
      text: "",
      crcOk: false,
      error: "采样失败",
      decodeTimeMs: elapsed(t0),
      correctedCells: [],
    };
  }

  const { decoded, extracted, familyId, size, map } = best;
  const rawErrorRate =
    extracted.compared > 0 ? extracted.mismatches / extracted.compared : decoded.rawErrorRate;

  return {
    ...decoded,
    rawErrorRate,
    decodeTimeMs: elapsed(t0),
    familyId,
    size,
    module,
    finders,
    map,
    observedPalette: extracted.observed,
    overlay: {
      size,
      map,
      correctedCells: decoded.correctedCells || [],
    },
  };
}

function decodeWithSize(img, finders, size, module, thresh, hint) {
  const affineMap = buildSampler(finders, size, null);
  const ac = alignmentCenterModule(size);
  const predictedPt = affineMap.module(ac.x, ac.y);
  const predicted = { x: predictedPt[0], y: predictedPt[1] };
  const alignment = findAlignment(img, thresh, predicted, module);
  const mapAligned = buildSampler(finders, size, alignment);
  let attempt = tryDecodeWithFamily(img, mapAligned, size, module, hint);
  if (attempt) attempt.map = mapAligned;
  if (!attempt || !attempt.decoded.ok) {
    const mapAffine = buildSampler(finders, size, null);
    const fallback = tryDecodeWithFamily(img, mapAffine, size, module, hint);
    if (fallback) fallback.map = mapAffine;
    if (fallback && (!attempt || fallback.score > attempt.score || fallback.decoded.ok)) {
      attempt = fallback;
    }
  }
  if (attempt) attempt.size = size;
  return attempt;
}

function elapsed(t0) {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  return now - t0;
}

export function decodeCleanRender(encoded) {
  // Fast path used when the caller already has a layout; still available for tests.
  return decodeLayout(encoded.layout, {
    colorCount: encoded.colorCount,
    eccLevel: encoded.eccLevel,
  });
}
