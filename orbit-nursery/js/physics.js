/** Pure N-body gravity engine. Safe to import from Node tests. */

export const G = 80;
export const SOFTENING = 1.15;
export const TRAIL_LIMIT = 420;

export const BODY_TYPES = {
  star: { id: "star", label: "恒星", mass: 1200, radius: 20, color: "#ffd27a" },
  planet: { id: "planet", label: "行星", mass: 12, radius: 8, color: "#6ec8ff" },
  moon: { id: "moon", label: "卫星", mass: 1.2, radius: 4.2, color: "#d7c4ff" },
  asteroid: { id: "asteroid", label: "小行星", mass: 0.25, radius: 2.6, color: "#c9b39a" },
};

const STYLE_BY_TYPE = {
  star: ["solar", "crimson", "azure"],
  planet: ["ocean", "lava", "ringed", "ice", "forest"],
  moon: ["luna", "rose", "mint"],
  asteroid: ["rock", "iron"],
};

let nextId = 1;

export function resetIds(value = 1) {
  nextId = value;
}

export function peekNextId() {
  return nextId;
}

export function vec(x = 0, y = 0) {
  return { x, y };
}

export function cloneBody(body) {
  return {
    ...body,
    trail: body.trail ? body.trail.map((p) => ({ x: p.x, y: p.y })) : [],
  };
}

export function createBody(partial = {}) {
  const type = BODY_TYPES[partial.type] ? partial.type : "planet";
  const spec = BODY_TYPES[type];
  const styles = STYLE_BY_TYPE[type];
  const id = partial.id ?? nextId++;
  if (id >= nextId) nextId = id + 1;
  return {
    id,
    type,
    name: partial.name || `${spec.label}·${id}`,
    mass: partial.mass ?? spec.mass,
    radius: partial.radius ?? spec.radius,
    x: partial.x ?? 0,
    y: partial.y ?? 0,
    vx: partial.vx ?? 0,
    vy: partial.vy ?? 0,
    color: partial.color || spec.color,
    style: partial.style || styles[id % styles.length],
    trail: partial.trail ? partial.trail.map((p) => ({ x: p.x, y: p.y })) : [],
    alive: partial.alive !== false,
  };
}

export function createWorld(options = {}) {
  const bodies = (options.bodies || []).map((b) => createBody(b));
  return {
    bodies,
    time: options.time ?? 0,
    G: options.G ?? G,
    softening: options.softening ?? SOFTENING,
    trailLimit: options.trailLimit ?? TRAIL_LIMIT,
    merges: options.merges ?? 0,
  };
}

export function cloneWorld(world) {
  return {
    bodies: world.bodies.map(cloneBody),
    time: world.time,
    G: world.G,
    softening: world.softening,
    trailLimit: world.trailLimit,
    merges: world.merges,
  };
}

export function findBody(world, id) {
  return world.bodies.find((b) => b.id === id) || null;
}

export function mostMassive(bodies, excludeId = null) {
  let best = null;
  for (const body of bodies) {
    if (!body.alive || body.id === excludeId) continue;
    if (!best || body.mass > best.mass) best = body;
  }
  return best;
}

export function findOrbitAnchor(world, body) {
  const others = world.bodies.filter((b) => b.alive !== false && (!body || b.id !== body.id));
  const stars = others.filter((b) => b.type === "star");
  if (body && stars.length >= 2) {
    const com = centerOfMass(stars);
    let separation = 0;
    for (let i = 0; i < stars.length; i++) {
      for (let j = i + 1; j < stars.length; j++) {
        separation = Math.max(
          separation,
          Math.hypot(stars[i].x - stars[j].x, stars[i].y - stars[j].y),
        );
      }
    }
    const distCom = Math.hypot(body.x - com.x, body.y - com.y);
    const nearest = findPrimary({ bodies: others }, body);
    const distNear = nearest ? Math.hypot(body.x - nearest.x, body.y - nearest.y) : Infinity;
    if (distCom > separation * 2.3 && distNear > separation * 1.35) {
      return {
        id: -1,
        name: "系统质心",
        type: "star",
        mass: com.mass,
        radius: 0,
        x: com.x,
        y: com.y,
        vx: com.vx,
        vy: com.vy,
      };
    }
  }
  return findPrimary(world, body);
}

export function findPrimary(world, body) {
  if (!body) return mostMassive(world.bodies);
  let best = null;
  let bestScore = -Infinity;
  for (const other of world.bodies) {
    if (!other.alive || other.id === body.id) continue;
    const dx = other.x - body.x;
    const dy = other.y - body.y;
    const dist = Math.hypot(dx, dy) + 1;
    const score = other.mass / (dist * dist);
    if (score > bestScore) {
      bestScore = score;
      best = other;
    }
  }
  return best || mostMassive(world.bodies, body.id);
}

export function centerOfMass(bodies) {
  let m = 0;
  let x = 0;
  let y = 0;
  let vx = 0;
  let vy = 0;
  for (const b of bodies) {
    if (!b.alive) continue;
    m += b.mass;
    x += b.mass * b.x;
    y += b.mass * b.y;
    vx += b.mass * b.vx;
    vy += b.mass * b.vy;
  }
  if (m <= 0) return { mass: 0, x: 0, y: 0, vx: 0, vy: 0 };
  return { mass: m, x: x / m, y: y / m, vx: vx / m, vy: vy / m };
}

export function totalMomentum(bodies) {
  let px = 0;
  let py = 0;
  let mass = 0;
  for (const b of bodies) {
    if (!b.alive) continue;
    px += b.mass * b.vx;
    py += b.mass * b.vy;
    mass += b.mass;
  }
  return { px, py, mass };
}

export function computeAccelerations(bodies, gravity = G, softening = SOFTENING) {
  const n = bodies.length;
  const ax = new Float64Array(n);
  const ay = new Float64Array(n);
  const eps2 = softening * softening;
  for (let i = 0; i < n; i++) {
    const bi = bodies[i];
    if (!bi.alive) continue;
    for (let j = i + 1; j < n; j++) {
      const bj = bodies[j];
      if (!bj.alive) continue;
      const dx = bj.x - bi.x;
      const dy = bj.y - bi.y;
      const distSq = dx * dx + dy * dy + eps2;
      const invDist = 1 / Math.sqrt(distSq);
      const invDist3 = invDist * invDist * invDist;
      const f = gravity * invDist3;
      ax[i] += f * bj.mass * dx;
      ay[i] += f * bj.mass * dy;
      ax[j] -= f * bi.mass * dx;
      ay[j] -= f * bi.mass * dy;
    }
  }
  return { ax, ay };
}

export function kineticEnergy(bodies) {
  let e = 0;
  for (const b of bodies) {
    if (!b.alive) continue;
    e += 0.5 * b.mass * (b.vx * b.vx + b.vy * b.vy);
  }
  return e;
}

export function potentialEnergy(bodies, gravity = G, softening = SOFTENING) {
  let e = 0;
  const eps2 = softening * softening;
  for (let i = 0; i < bodies.length; i++) {
    const bi = bodies[i];
    if (!bi.alive) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const bj = bodies[j];
      if (!bj.alive) continue;
      const dx = bj.x - bi.x;
      const dy = bj.y - bi.y;
      const dist = Math.sqrt(dx * dx + dy * dy + eps2);
      e -= (gravity * bi.mass * bj.mass) / dist;
    }
  }
  return e;
}

export function orbitalDiagnostics(body, primary, gravity = G) {
  if (!body || !primary) {
    return {
      distance: 0,
      speed: body ? Math.hypot(body.vx, body.vy) : 0,
      relativeSpeed: 0,
      specificEnergy: 0,
      bound: false,
    };
  }
  const dx = body.x - primary.x;
  const dy = body.y - primary.y;
  const distance = Math.hypot(dx, dy);
  const dvx = body.vx - primary.vx;
  const dvy = body.vy - primary.vy;
  const relativeSpeed = Math.hypot(dvx, dvy);
  const specificEnergy =
    0.5 * relativeSpeed * relativeSpeed - (gravity * primary.mass) / Math.max(distance, 1e-6);
  return {
    distance,
    speed: Math.hypot(body.vx, body.vy),
    relativeSpeed,
    specificEnergy,
    bound: specificEnergy < 0,
  };
}

export function circularOrbitVelocity(body, primary, gravity = G, direction = 1) {
  const dx = body.x - primary.x;
  const dy = body.y - primary.y;
  const r = Math.hypot(dx, dy);
  if (r < 1e-6) {
    return { vx: primary.vx, vy: primary.vy, speed: 0 };
  }
  const speed = Math.sqrt((gravity * (primary.mass + body.mass)) / r);
  const tx = (-dy / r) * direction;
  const ty = (dx / r) * direction;
  return {
    vx: primary.vx + tx * speed,
    vy: primary.vy + ty * speed,
    speed,
  };
}

export function applyCircularOrbit(body, primary, gravity = G, direction = 1) {
  const v = circularOrbitVelocity(body, primary, gravity, direction);
  body.vx = v.vx;
  body.vy = v.vy;
  return v;
}

export function setTwoBodyCircular(primary, body, gravity = G, direction = 1) {
  const dx = body.x - primary.x;
  const dy = body.y - primary.y;
  const r = Math.hypot(dx, dy);
  if (r < 1e-6) return { speed: 0 };
  const mass = primary.mass + body.mass;
  const speed = Math.sqrt((gravity * mass) / r);
  const tx = (-dy / r) * direction;
  const ty = (dx / r) * direction;
  const vcmx = (primary.mass * primary.vx + body.mass * body.vx) / mass;
  const vcmy = (primary.mass * primary.vy + body.mass * body.vy) / mass;
  primary.vx = vcmx - tx * speed * (body.mass / mass);
  primary.vy = vcmy - ty * speed * (body.mass / mass);
  body.vx = vcmx + tx * speed * (primary.mass / mass);
  body.vy = vcmy + ty * speed * (primary.mass / mass);
  return { speed };
}

export function volumeConservingRadius(r1, r2) {
  return Math.cbrt(r1 * r1 * r1 + r2 * r2 * r2);
}

function dominantType(a, b) {
  const rank = { star: 4, planet: 3, moon: 2, asteroid: 1 };
  return (rank[a.type] || 0) >= (rank[b.type] || 0) ? a.type : b.type;
}

export function mergePair(a, b) {
  const mass = a.mass + b.mass;
  const merged = {
    id: a.mass >= b.mass ? a.id : b.id,
    type: dominantType(a, b),
    name: a.mass >= b.mass ? a.name : b.name,
    mass,
    radius: volumeConservingRadius(a.radius, b.radius),
    x: (a.mass * a.x + b.mass * b.x) / mass,
    y: (a.mass * a.y + b.mass * b.y) / mass,
    vx: (a.mass * a.vx + b.mass * b.vx) / mass,
    vy: (a.mass * a.vy + b.mass * b.vy) / mass,
    color: a.mass >= b.mass ? a.color : b.color,
    style: a.mass >= b.mass ? a.style : b.style,
    trail: [],
    alive: true,
  };
  if (merged.mass >= 400) merged.type = "star";
  else if (merged.mass >= 6 && merged.type !== "star") merged.type = "planet";
  return merged;
}

export function resolveCollisions(world) {
  const events = [];
  let guard = 0;
  let merged = true;
  while (merged && guard < 32) {
    merged = false;
    guard += 1;
    outer: for (let i = 0; i < world.bodies.length; i++) {
      const a = world.bodies[i];
      if (a.alive === false) continue;
      for (let j = i + 1; j < world.bodies.length; j++) {
        const b = world.bodies[j];
        if (b.alive === false) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= a.radius + b.radius) {
          const child = mergePair(a, b);
          events.push({ a: a.id, b: b.id, result: child.id, mass: child.mass });
          world.bodies.splice(j, 1);
          world.bodies.splice(i, 1, child);
          world.merges += 1;
          merged = true;
          break outer;
        }
      }
    }
  }
  world.bodies = world.bodies.filter((b) => b.alive !== false);
  return events;
}

function recordTrails(world) {
  const limit = world.trailLimit || TRAIL_LIMIT;
  for (const body of world.bodies) {
    body.trail.push({ x: body.x, y: body.y });
    if (body.trail.length > limit) body.trail.splice(0, body.trail.length - limit);
  }
}

export function integrate(world, dt) {
  const bodies = world.bodies;
  const first = computeAccelerations(bodies, world.G, world.softening);
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    b.vx += first.ax[i] * dt * 0.5;
    b.vy += first.ay[i] * dt * 0.5;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }
  const events = resolveCollisions(world);
  const second = computeAccelerations(world.bodies, world.G, world.softening);
  for (let i = 0; i < world.bodies.length; i++) {
    const b = world.bodies[i];
    b.vx += second.ax[i] * dt * 0.5;
    b.vy += second.ay[i] * dt * 0.5;
  }
  world.time += dt;
  recordTrails(world);
  return events;
}

export function stepWorld(world, dt, substeps = 1) {
  const n = Math.max(1, substeps | 0);
  const h = dt / n;
  const events = [];
  for (let i = 0; i < n; i++) {
    events.push(...integrate(world, h));
  }
  return events;
}

export function predictTrajectory(world, bodyId, options = {}) {
  const steps = options.steps ?? 180;
  const dt = options.dt ?? 0.045;
  const clone = cloneWorld(world);
  clone.trailLimit = 0;
  for (const b of clone.bodies) b.trail = [];
  const path = [];
  const start = findBody(clone, bodyId);
  if (!start) return path;
  path.push({ x: start.x, y: start.y });
  for (let i = 0; i < steps; i++) {
    stepWorld(clone, dt, 1);
    const body = findBody(clone, bodyId);
    if (!body) break;
    path.push({ x: body.x, y: body.y });
  }
  return path;
}

export function addBody(world, partial) {
  const body = createBody(partial);
  world.bodies.push(body);
  return body;
}

export function removeBody(world, id) {
  const before = world.bodies.length;
  world.bodies = world.bodies.filter((b) => b.id !== id);
  return world.bodies.length !== before;
}

export function sanitizeWorld(world) {
  for (const body of world.bodies) {
    for (const key of ["mass", "radius", "x", "y", "vx", "vy"]) {
      if (!Number.isFinite(body[key])) {
        throw new Error(`Invalid numeric field ${key} on body ${body.id}`);
      }
    }
    if (body.mass <= 0 || body.radius <= 0) {
      throw new Error(`Non-positive mass/radius on body ${body.id}`);
    }
  }
  return true;
}

export function snapshotBody(body) {
  return {
    id: body.id,
    type: body.type,
    name: body.name,
    mass: body.mass,
    radius: body.radius,
    x: body.x,
    y: body.y,
    vx: body.vx,
    vy: body.vy,
    color: body.color,
    style: body.style,
  };
}
