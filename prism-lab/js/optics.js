/**
 * Prism Lab — 2D geometric optics engine.
 * Pure ES module: no DOM, safe to import from Node tests.
 *
 * Coordinate system: +x right, +y down (canvas convention).
 * Angles of optical elements are radians, measured from +x toward +y.
 */

export const EPS = 1e-9;
export const HIT_EPS = 1e-6;
export const AIR_N = 1.0;
export const MAX_DEPTH = 28;
export const MAX_RAYS = 384;
export const MIN_INTENSITY = 0.02;

/** Representative wavelengths (nm) for RGB and a 7-band spectrum. */
export const WAVELENGTHS = {
  r: 680,
  g: 540,
  b: 450,
};

export const SPECTRUM_BANDS = [
  { id: "r", lambda: 680, rgb: [255, 56, 56] },
  { id: "o", lambda: 610, rgb: [255, 140, 40] },
  { id: "y", lambda: 580, rgb: [255, 220, 50] },
  { id: "g", lambda: 540, rgb: [70, 220, 90] },
  { id: "c", lambda: 500, rgb: [40, 210, 220] },
  { id: "b", lambda: 450, rgb: [70, 110, 255] },
  { id: "v", lambda: 410, rgb: [170, 80, 255] },
];

export const BAND_RGB = {
  r: [255, 64, 64],
  g: [64, 220, 96],
  b: [72, 120, 255],
  white: [255, 244, 214],
};

const LAMBDA_REF = 550;

export function vec(x, y) {
  return { x, y };
}

export function add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function mul(a, s) {
  return { x: a.x * s, y: a.y * s };
}

export function dot(a, b) {
  return a.x * b.x + a.y * b.y;
}

export function cross(a, b) {
  return a.x * b.y - a.y * b.x;
}

export function len(a) {
  return Math.hypot(a.x, a.y);
}

export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function norm(a) {
  const l = Math.hypot(a.x, a.y);
  if (l < EPS) return { x: 1, y: 0 };
  return { x: a.x / l, y: a.y / l };
}

export function perp(a) {
  return { x: -a.y, y: a.x };
}

export function rotate(a, ang) {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function deg(rad) {
  return (rad * 180) / Math.PI;
}

export function rad(degVal) {
  return (degVal * Math.PI) / 180;
}

export function almostEqual(a, b, tol = 1e-6) {
  return Math.abs(a - b) <= tol;
}

/** Cauchy-like index: n(λ) = nRef + B (1/λ² − 1/λref²), λ in µm. */
export function cauchyIndex(lambdaNm, nRef, B = 0.012, lambdaRefNm = LAMBDA_REF) {
  const um = lambdaNm / 1000;
  const umRef = lambdaRefNm / 1000;
  return nRef + B * (1 / (um * um) - 1 / (umRef * umRef));
}

export function criticalAngle(n1, n2) {
  if (n1 <= n2) return null;
  return Math.asin(clamp(n2 / n1, -1, 1));
}

export function snellRefractAngle(incidenceRad, n1, n2) {
  const s = (n1 / n2) * Math.sin(incidenceRad);
  if (Math.abs(s) > 1) return null;
  return Math.asin(clamp(s, -1, 1));
}

/**
 * Incidence angle in radians between a travel direction and a surface normal.
 * `normal` is flipped internally so it faces the incoming ray.
 */
export function incidenceAngle(dir, normal) {
  const d = norm(dir);
  let n = norm(normal);
  if (dot(d, n) > 0) n = mul(n, -1);
  return Math.acos(clamp(-dot(d, n), -1, 1));
}

/** Specular reflection. Normal may point either way. */
export function reflect(dir, normal) {
  const d = norm(dir);
  let n = norm(normal);
  if (dot(d, n) > 0) n = mul(n, -1);
  return norm(sub(d, mul(n, 2 * dot(d, n))));
}

/**
 * Vector Snell's law.
 * Returns { dir, tir, incidence, refraction } with angles in radians.
 * `normal` is oriented to face the incoming ray.
 */
export function refract(dir, normal, n1, n2) {
  const d = norm(dir);
  let n = norm(normal);
  if (dot(d, n) > 0) n = mul(n, -1);

  const cosi = clamp(-dot(d, n), -1, 1);
  const incidence = Math.acos(cosi);
  const eta = n1 / n2;
  const k = 1 - eta * eta * (1 - cosi * cosi);

  if (k < 0) {
    return {
      dir: reflect(d, n),
      tir: true,
      incidence,
      refraction: null,
      normal: n,
    };
  }

  const cost = Math.sqrt(k);
  const t = norm(add(mul(d, eta), mul(n, eta * cosi - cost)));
  // n faces the incident side; transmitted ray continues opposite n.
  const refraction = Math.acos(clamp(-dot(t, n), -1, 1));

  return {
    dir: t,
    tir: false,
    incidence,
    refraction,
    normal: n,
  };
}

export function bandsFromColor(color) {
  if (color === "red" || color === "r") return ["r"];
  if (color === "green" || color === "g") return ["g"];
  if (color === "blue" || color === "b") return ["b"];
  return ["r", "g", "b"];
}

export function colorFromBands(bands) {
  const set = new Set(bands);
  if (set.has("r") && set.has("g") && set.has("b") && set.size === 3) return "white";
  if (set.size === 1) {
    if (set.has("r")) return "red";
    if (set.has("g")) return "green";
    if (set.has("b")) return "blue";
  }
  return "mixed";
}

export function filterTransmit(bands, filterColor) {
  const allow = {
    red: ["r"],
    green: ["g"],
    blue: ["b"],
    yellow: ["r", "g"],
    cyan: ["g", "b"],
    magenta: ["r", "b"],
    white: ["r", "g", "b"],
  };
  const ok = new Set(allow[filterColor] || ["r", "g", "b"]);
  return bands.filter((b) => ok.has(b) || (b !== "r" && b !== "g" && b !== "b" && ok.has(bandToRgbKey(b))));
}

function bandToRgbKey(band) {
  if (band === "o" || band === "y" || band === "r") return "r";
  if (band === "g" || band === "c") return "g";
  return "b";
}

export function bandsToMask(bands) {
  let m = 0;
  for (const b of bands) {
    const k = b === "r" || b === "g" || b === "b" ? b : bandToRgbKey(b);
    if (k === "r") m |= 1;
    if (k === "g") m |= 2;
    if (k === "b") m |= 4;
  }
  return m;
}

export function maskHas(mask, require) {
  if (require === "any" || require === "white") return mask !== 0;
  if (require === "red") return (mask & 1) !== 0;
  if (require === "green") return (mask & 2) !== 0;
  if (require === "blue") return (mask & 4) !== 0;
  return mask !== 0;
}

function lambdaForBand(band) {
  if (WAVELENGTHS[band]) return WAVELENGTHS[band];
  const found = SPECTRUM_BANDS.find((s) => s.id === band);
  return found ? found.lambda : LAMBDA_REF;
}

function nOf(obj, lambdaNm) {
  const nRef = obj.n ?? 1.52;
  const B = obj.dispersion === false ? 0 : obj.cauchyB ?? 0.014;
  if (!lambdaNm) return nRef;
  return cauchyIndex(lambdaNm, nRef, B);
}

export function objectVertices(obj) {
  if (obj.type === "glass") {
    const hw = obj.w / 2;
    const hh = obj.h / 2;
    const local = [
      { x: -hw, y: -hh },
      { x: hw, y: -hh },
      { x: hw, y: hh },
      { x: -hw, y: hh },
    ];
    return local.map((p) => add({ x: obj.x, y: obj.y }, rotate(p, obj.rotation || 0)));
  }
  if (obj.type === "prism") {
    const kind = obj.prismKind || "equilateral";
    let local;
    if (kind === "right") {
      const s = obj.size;
      local = [
        { x: -s / 3, y: -s / 3 },
        { x: (2 * s) / 3, y: -s / 3 },
        { x: -s / 3, y: (2 * s) / 3 },
      ];
    } else {
      const s = obj.size;
      const h = (s * Math.sqrt(3)) / 2;
      local = [
        { x: 0, y: (-2 * h) / 3 },
        { x: -s / 2, y: h / 3 },
        { x: s / 2, y: h / 3 },
      ];
    }
    return local.map((p) => add({ x: obj.x, y: obj.y }, rotate(p, obj.rotation || 0)));
  }
  return [];
}

export function segmentEnds(obj) {
  const half = (obj.length || 80) / 2;
  const ang = obj.rotation || 0;
  const dx = Math.cos(ang) * half;
  const dy = Math.sin(ang) * half;
  return [
    { x: obj.x - dx, y: obj.y - dy },
    { x: obj.x + dx, y: obj.y + dy },
  ];
}

export function lensFocalLength(obj) {
  const n = obj.n ?? 1.52;
  const R = obj.curvature ?? 90;
  const mag = R / (2 * Math.max(0.05, n - 1));
  return obj.lensKind === "concave" ? -mag : mag;
}

function pointInConvex(point, verts) {
  let sign = 0;
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    const c = cross(sub(b, a), sub(point, a));
    if (Math.abs(c) < 1e-10) continue;
    const s = c > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

function intersectRaySegment(origin, dir, a, b) {
  const rx = dir.x;
  const ry = dir.y;
  const sx = b.x - a.x;
  const sy = b.y - a.y;
  const qpx = a.x - origin.x;
  const qpy = a.y - origin.y;
  const rxs = rx * sy - ry * sx;
  if (Math.abs(rxs) < 1e-14) return null;
  const t = (qpx * sy - qpy * sx) / rxs;
  const u = (qpx * ry - qpy * rx) / rxs;
  if (t > HIT_EPS && u >= -1e-8 && u <= 1 + 1e-8) {
    return { t, u, point: { x: origin.x + dir.x * t, y: origin.y + dir.y * t } };
  }
  return null;
}

function intersectRayCircle(origin, dir, center, radius) {
  const oc = sub(origin, center);
  const b = dot(oc, dir);
  const c = dot(oc, oc) - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  let t = -b - s;
  if (t <= HIT_EPS) t = -b + s;
  if (t <= HIT_EPS) return null;
  return { t, point: add(origin, mul(dir, t)) };
}

function outwardNormal(a, b, verts) {
  const edge = sub(b, a);
  let n = norm(perp(edge));
  const mid = mul(add(a, b), 0.5);
  const centroid = verts.reduce((acc, p) => add(acc, p), { x: 0, y: 0 });
  centroid.x /= verts.length;
  centroid.y /= verts.length;
  if (dot(n, sub(mid, centroid)) < 0) n = mul(n, -1);
  return n;
}

function nearestHit(ray, objects) {
  let best = null;
  for (const obj of objects) {
    if (obj.type === "source") continue;
    const hit = hitObject(ray, obj);
    if (hit && (!best || hit.t < best.t)) best = hit;
  }
  return best;
}

function hitObject(ray, obj) {
  if (obj.type === "mirror" || obj.type === "filter" || obj.type === "blocker" || obj.type === "lens") {
    const [a, b] = segmentEnds(obj);
    const hit = intersectRaySegment(ray.origin, ray.dir, a, b);
    if (!hit) return null;
    const tangent = norm(sub(b, a));
    let normal = norm(perp(tangent));
    if (dot(ray.dir, normal) > 0) normal = mul(normal, -1);
    return { t: hit.t, point: hit.point, normal, object: obj, edge: [a, b] };
  }

  if (obj.type === "target") {
    const hit = intersectRayCircle(ray.origin, ray.dir, { x: obj.x, y: obj.y }, obj.radius || 16);
    if (!hit) return null;
    const normal = norm(sub(hit.point, { x: obj.x, y: obj.y }));
    return { t: hit.t, point: hit.point, normal, object: obj };
  }

  if (obj.type === "glass" || obj.type === "prism") {
    const verts = objectVertices(obj);
    let best = null;
    for (let i = 0; i < verts.length; i++) {
      const a = verts[i];
      const b = verts[(i + 1) % verts.length];
      const hit = intersectRaySegment(ray.origin, ray.dir, a, b);
      if (!hit) continue;
      if (!best || hit.t < best.t) {
        const normal = outwardNormal(a, b, verts);
        best = { t: hit.t, point: hit.point, normal, object: obj, edge: [a, b], verts };
      }
    }
    return best;
  }

  return null;
}

function cloneBands(bands) {
  return bands.slice();
}

function emitFromSource(source, spectrum) {
  const dir = { x: Math.cos(source.rotation || 0), y: Math.sin(source.rotation || 0) };
  const color = source.color || "white";
  const bands = bandsFromColor(color);
  const count = Math.max(1, source.rayCount || 1);
  const spread = source.spread || 0;
  const aperture = source.aperture || 0;
  const tangent = perp(dir);
  const rays = [];

  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1) - 0.5;
    const offset = mul(tangent, t * aperture);
    const ang = (source.rotation || 0) + t * spread;
    const d = { x: Math.cos(ang), y: Math.sin(ang) };
    rays.push({
      origin: add({ x: source.x, y: source.y }, offset),
      dir: d,
      bands: cloneBands(bands),
      lambda: bands.length === 1 ? lambdaForBand(bands[0]) : null,
      intensity: 1,
      depth: 0,
      mediumId: null,
      sourceId: source.id,
      spectrum: Boolean(spectrum) && bands.length === 3,
    });
  }
  return rays;
}

function pushRay(queue, ray) {
  if (queue.length >= MAX_RAYS) return;
  if (ray.intensity < MIN_INTENSITY) return;
  if (ray.depth > MAX_DEPTH) return;
  if (!ray.bands.length) return;
  queue.push(ray);
}

function recordInteraction(list, data) {
  list.push(data);
}

/**
 * Trace every source in the scene.
 * Returns segments, interaction records (with angles), and target hits.
 */
export function traceScene(scene, options = {}) {
  const objects = scene.objects || [];
  const sources = objects.filter((o) => o.type === "source");
  const interactables = objects.filter((o) => o.type !== "source");
  const spectrum = options.spectrum !== false;
  const bounds = scene.bounds || { minX: -40, minY: -40, maxX: 1040, maxY: 760 };

  const segments = [];
  const interactions = [];
  const targetHits = {};
  for (const obj of objects) {
    if (obj.type === "target") {
      targetHits[obj.id] = {
        id: obj.id,
        mask: 0,
        hits: 0,
        require: obj.require || "any",
        minHits: obj.minHits || 1,
      };
    }
  }

  const queue = [];
  for (const source of sources) {
    for (const ray of emitFromSource(source, spectrum)) pushRay(queue, ray);
  }

  let safety = 0;
  while (queue.length && safety < MAX_RAYS * 4) {
    safety += 1;
    const ray = queue.shift();
    const hit = nearestHit(ray, interactables);

    if (!hit) {
      const end = extendToBounds(ray, bounds);
      segments.push(makeSegment(ray, end));
      continue;
    }

    segments.push(makeSegment(ray, hit.point));
    handleHit(ray, hit, queue, interactions, targetHits, spectrum);
  }

  const targets = Object.values(targetHits).map((t) => ({
    ...t,
    satisfied: maskHas(t.mask, t.require) && t.hits >= (t.minHits || 1),
  }));
  const solved = targets.length > 0 && targets.every((t) => t.satisfied);

  return { segments, interactions, targets, solved, targetHits };
}

function makeSegment(ray, end) {
  return {
    x1: ray.origin.x,
    y1: ray.origin.y,
    x2: end.x,
    y2: end.y,
    bands: cloneBands(ray.bands),
    lambda: ray.lambda,
    intensity: ray.intensity,
    visualBand: ray.visualBand || null,
    color: colorFromBands(ray.bands),
  };
}

function extendToBounds(ray, bounds) {
  const { origin, dir } = ray;
  let tMax = 2400;
  if (dir.x > EPS) tMax = Math.min(tMax, (bounds.maxX - origin.x) / dir.x);
  if (dir.x < -EPS) tMax = Math.min(tMax, (bounds.minX - origin.x) / dir.x);
  if (dir.y > EPS) tMax = Math.min(tMax, (bounds.maxY - origin.y) / dir.y);
  if (dir.y < -EPS) tMax = Math.min(tMax, (bounds.minY - origin.y) / dir.y);
  tMax = Math.max(0, tMax);
  return add(origin, mul(dir, tMax));
}

function advance(point, dir) {
  return add(point, mul(dir, 0.04));
}

function handleHit(ray, hit, queue, interactions, targetHits, spectrum) {
  const obj = hit.object;
  const inc = incidenceAngle(ray.dir, hit.normal);

  if (obj.type === "blocker") {
    recordInteraction(interactions, {
      objectId: obj.id,
      type: "absorb",
      point: hit.point,
      normal: hit.normal,
      incidence: inc,
      incidenceDeg: deg(inc),
    });
    return;
  }

  if (obj.type === "target") {
    const rec = targetHits[obj.id];
    if (rec) {
      rec.mask |= bandsToMask(ray.bands);
      rec.hits += 1;
    }
    recordInteraction(interactions, {
      objectId: obj.id,
      type: "target",
      point: hit.point,
      normal: hit.normal,
      incidence: inc,
      incidenceDeg: deg(inc),
      bands: cloneBands(ray.bands),
    });
    return;
  }

  if (obj.type === "filter") {
    const nextBands = filterTransmit(ray.bands, obj.filterColor || "red");
    recordInteraction(interactions, {
      objectId: obj.id,
      type: "filter",
      point: hit.point,
      normal: hit.normal,
      incidence: inc,
      incidenceDeg: deg(inc),
      transmitted: nextBands,
    });
    if (!nextBands.length) return;
    pushRay(queue, {
      ...ray,
      origin: advance(hit.point, ray.dir),
      bands: nextBands,
      lambda: nextBands.length === 1 ? lambdaForBand(nextBands[0]) : null,
      depth: ray.depth + 1,
    });
    return;
  }

  if (obj.type === "mirror") {
    const rdir = reflect(ray.dir, hit.normal);
    recordInteraction(interactions, {
      objectId: obj.id,
      type: "reflect",
      point: hit.point,
      normal: hit.normal,
      incidence: inc,
      reflection: inc,
      incidenceDeg: deg(inc),
      reflectionDeg: deg(inc),
      refractionDeg: null,
      tir: false,
    });
    pushRay(queue, {
      ...ray,
      origin: advance(hit.point, rdir),
      dir: rdir,
      depth: ray.depth + 1,
    });
    return;
  }

  if (obj.type === "lens") {
    const f = lensFocalLength(obj);
    const rot = obj.rotation || 0;
    const tangent = { x: Math.cos(rot), y: Math.sin(rot) };
    // Optical axis is perpendicular to the lens plane, preferring +x.
    const axis = { x: Math.sin(rot), y: -Math.cos(rot) };
    const h = dot(sub(hit.point, { x: obj.x, y: obj.y }), tangent);
    const along = dot(ray.dir, axis);
    const trans = dot(ray.dir, tangent);
    if (Math.abs(along) < 1e-5) {
      pushRay(queue, {
        ...ray,
        origin: advance(hit.point, ray.dir),
        depth: ray.depth + 1,
      });
      return;
    }
    const sign = along >= 0 ? 1 : -1;
    const newTrans = trans - sign * along * (h / f);
    const out = norm(add(mul(axis, along), mul(tangent, newTrans)));
    const outAngle = Math.acos(clamp(Math.abs(dot(out, axis)), -1, 1));
    recordInteraction(interactions, {
      objectId: obj.id,
      type: "lens",
      point: hit.point,
      normal: mul(axis, along >= 0 ? -1 : 1),
      incidence: inc,
      incidenceDeg: deg(inc),
      refraction: outAngle,
      refractionDeg: deg(outAngle),
      focalLength: f,
      height: h,
    });
    pushRay(queue, {
      ...ray,
      origin: advance(hit.point, out),
      dir: out,
      depth: ray.depth + 1,
    });
    return;
  }

  if (obj.type === "glass" || obj.type === "prism") {
    handleDielectric(ray, hit, queue, interactions, spectrum);
  }
}

function handleDielectric(ray, hit, queue, interactions, spectrum) {
  const obj = hit.object;
  const entering = ray.mediumId !== obj.id;
  const dispersive = obj.dispersion !== false && (obj.cauchyB ?? 0.014) > 0;
  const needsSplit =
    entering &&
    dispersive &&
    ray.bands.length > 1 &&
    incidenceAngle(ray.dir, hit.normal) > 0.02;

  if (needsSplit) {
    const bands = spectrum ? SPECTRUM_BANDS.map((s) => s.id) : ray.bands;
    const intensity = ray.intensity / bands.length;
    for (const band of bands) {
      const rgb = band === "r" || band === "g" || band === "b" ? band : bandToRgbKey(band);
      const child = {
        ...ray,
        bands: [rgb],
        lambda: lambdaForBand(band),
        intensity,
        visualBand: band,
      };
      refractOrTir(child, hit, queue, interactions, entering);
    }
    return;
  }

  refractOrTir(ray, hit, queue, interactions, entering);
}

function refractOrTir(ray, hit, queue, interactions, entering) {
  const obj = hit.object;
  const lambda = ray.lambda || LAMBDA_REF;
  const nGlass = nOf(obj, lambda);
  const n1 = entering ? AIR_N : nGlass;
  const n2 = entering ? nGlass : AIR_N;
  const result = refract(ray.dir, hit.normal, n1, n2);
  const inc = result.incidence;

  recordInteraction(interactions, {
    objectId: obj.id,
    type: result.tir ? "tir" : "refract",
    point: hit.point,
    normal: result.normal,
    incidence: inc,
    incidenceDeg: deg(inc),
    reflection: result.tir ? inc : null,
    reflectionDeg: result.tir ? deg(inc) : null,
    refraction: result.refraction,
    refractionDeg: result.refraction == null ? null : deg(result.refraction),
    tir: result.tir,
    n1,
    n2,
    entering,
    lambda,
  });

  if (result.tir) {
    pushRay(queue, {
      ...ray,
      origin: advance(hit.point, result.dir),
      dir: result.dir,
      depth: ray.depth + 1,
      mediumId: obj.id,
    });
    return;
  }

  pushRay(queue, {
    ...ray,
    origin: advance(hit.point, result.dir),
    dir: result.dir,
    depth: ray.depth + 1,
    mediumId: entering ? obj.id : null,
    lambda: ray.lambda,
  });
}

export function evaluateScene(scene, options) {
  return traceScene(scene, options);
}

export function cloneObjects(objects) {
  return objects.map((o) => ({ ...o }));
}

export function applyPatch(objects, patch) {
  return objects.map((o) => (patch[o.id] ? { ...o, ...patch[o.id] } : { ...o }));
}

/**
 * Convenience: fire a single ray and return the first interaction of a type.
 */
export function firstInteraction(scene, type) {
  const result = traceScene(scene, { spectrum: false });
  return result.interactions.find((it) => !type || it.type === type) || null;
}

export { pointInConvex };
