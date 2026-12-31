/**
 * Planar kinematic solver for gears, belts, and crank linkages.
 * Positive omega / dir means clockwise (canvas y-down).
 */

import {
  MESH_TOL,
  COLLIDE_EPS,
  SHAFT_EPS,
  RPM_TOL,
  OMEGA_TOL,
  pitchRadius,
} from './constants.js';

const TOOTHED = new Set(['drive', 'gear', 'machine']);
const DISKS = new Set(['drive', 'gear', 'machine', 'pulley']);

export function diskRadius(part) {
  if (!part) return 0;
  if (part.type === 'pulley') return part.radius;
  if (TOOTHED.has(part.type)) return pitchRadius(part.teeth);
  return 0;
}

export function isDisk(part) {
  return part && DISKS.has(part.type);
}

export function isToothed(part) {
  return part && TOOTHED.has(part.type);
}

export function partLayer(part) {
  return Number.isInteger(part?.layer) ? part.layer : 0;
}

export function sameLayer(a, b) {
  return partLayer(a) === partLayer(b);
}

export function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function sameShaftPos(a, b) {
  return dist(a, b) <= SHAFT_EPS;
}

function nearly(a, b, eps = OMEGA_TOL) {
  return Math.abs(a - b) <= eps;
}

function partById(world, id) {
  return world.parts.find((p) => p.id === id) || null;
}

export function listDisks(world) {
  return world.parts.filter(isDisk);
}

/** Group disks that share a center into shafts. */
export function buildShafts(world) {
  const disks = listDisks(world);
  const shafts = [];
  const diskToShaft = new Map();

  for (const disk of disks) {
    let shaft = shafts.find((s) => sameShaftPos(s, disk));
    if (!shaft) {
      shaft = {
        id: `s${shafts.length}`,
        x: disk.x,
        y: disk.y,
        disks: [],
        omega: null,
        driven: false,
      };
      shafts.push(shaft);
    }
    shaft.disks.push(disk);
    diskToShaft.set(disk.id, shaft);
  }
  return { shafts, diskToShaft };
}

export function findMeshes(world) {
  const disks = world.parts.filter(isToothed);
  const meshes = [];
  for (let i = 0; i < disks.length; i += 1) {
    for (let j = i + 1; j < disks.length; j += 1) {
      const a = disks[i];
      const b = disks[j];
      if (sameShaftPos(a, b)) continue;
      if (!sameLayer(a, b)) continue;
      const d = dist(a, b);
      const want = diskRadius(a) + diskRadius(b);
      if (Math.abs(d - want) <= MESH_TOL) {
        meshes.push({ a: a.id, b: b.id, dist: d, want });
      }
    }
  }
  return meshes;
}

export function findCollisions(world) {
  const disks = listDisks(world);
  const collisions = [];
  const meshes = findMeshes(world);
  const meshKey = new Set(meshes.map((m) => pairKey(m.a, m.b)));
  const beltPairs = new Set(
    world.parts
      .filter((p) => p.type === 'belt')
      .map((p) => pairKey(p.a, p.b)),
  );

  for (let i = 0; i < disks.length; i += 1) {
    for (let j = i + 1; j < disks.length; j += 1) {
      const a = disks[i];
      const b = disks[j];
      if (sameShaftPos(a, b)) continue;
      if (!sameLayer(a, b)) continue;
      const d = dist(a, b);
      const minOk = diskRadius(a) + diskRadius(b);
      if (d + COLLIDE_EPS < minOk) {
        const key = pairKey(a.id, b.id);
        if (meshKey.has(key)) continue;
        if (a.type === 'pulley' && b.type === 'pulley' && beltPairs.has(key)) continue;
        collisions.push({ a: a.id, b: b.id, dist: d, minOk });
      }
    }
  }
  return collisions;
}

function pairKey(a, b) {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

function addEdge(edges, from, to, ratio, kind, meta) {
  edges.push({ from, to, ratio, kind, meta });
  edges.push({ from: to, to: from, ratio: 1 / ratio, kind, meta });
}

/**
 * Build transmission edges between shafts.
 * ratio is ω_to / ω_from.
 */
export function buildEdges(world, shafts, diskToShaft) {
  const edges = [];
  const meshes = findMeshes(world);

  for (const mesh of meshes) {
    const a = partById(world, mesh.a);
    const b = partById(world, mesh.b);
    const sa = diskToShaft.get(a.id);
    const sb = diskToShaft.get(b.id);
    if (!sa || !sb || sa === sb) continue;
    const ratio = -(a.teeth / b.teeth);
    addEdge(edges, sa.id, sb.id, ratio, 'mesh', mesh);
  }

  for (const belt of world.parts.filter((p) => p.type === 'belt')) {
    const pa = partById(world, belt.a);
    const pb = partById(world, belt.b);
    if (!pa || !pb || pa.type !== 'pulley' || pb.type !== 'pulley') continue;
    const sa = diskToShaft.get(pa.id);
    const sb = diskToShaft.get(pb.id);
    if (!sa || !sb || sa === sb) continue;
    const mag = pa.radius / pb.radius;
    const ratio = belt.crossed ? -mag : mag;
    addEdge(edges, sa.id, sb.id, ratio, 'belt', { id: belt.id, crossed: !!belt.crossed });
  }

  const cranks = world.parts.filter((p) => p.type === 'crank');
  const crankById = new Map(cranks.map((c) => [c.id, c]));

  for (const rod of world.parts.filter((p) => p.type === 'rod')) {
    const ca = crankById.get(rod.a);
    const cb = crankById.get(rod.b);
    if (!ca || !cb) continue;
    const ma = partById(world, ca.mountId);
    const mb = partById(world, cb.mountId);
    if (!ma || !mb) continue;
    const sa = diskToShaft.get(ma.id);
    const sb = diskToShaft.get(mb.id);
    if (!sa || !sb || sa === sb) continue;
    const ratio = rod.crossed ? -1 : 1;
    addEdge(edges, sa.id, sb.id, ratio, 'rod', {
      id: rod.id,
      crossed: !!rod.crossed,
      lenA: ca.length,
      lenB: cb.length,
    });
  }

  return { edges, meshes };
}

function driveOmega(drive) {
  return drive.dir * drive.rpm;
}

/**
 * Solve angular velocities. Detects jammed / conflicting loops.
 */
export function solve(world) {
  const { shafts, diskToShaft } = buildShafts(world);
  const { edges, meshes } = buildEdges(world, shafts, diskToShaft);
  const collisions = findCollisions(world);
  const conflicts = [];
  const warnings = [];

  const rods = world.parts.filter((p) => p.type === 'rod');
  for (const rod of rods) {
    const ca = world.parts.find((p) => p.id === rod.a);
    const cb = world.parts.find((p) => p.id === rod.b);
    if (ca && cb && Math.abs(ca.length - cb.length) > 0.5) {
      warnings.push({
        type: 'rod-length',
        message: '连杆两端曲柄长度不一致，无法保持匀速传动',
        rodId: rod.id,
      });
    }
  }

  const adj = new Map(shafts.map((s) => [s.id, []]));
  for (const e of edges) {
    adj.get(e.from)?.push(e);
  }

  const shaftById = new Map(shafts.map((s) => [s.id, s]));

  const drives = world.parts.filter((p) => p.type === 'drive');
  for (const drive of drives) {
    const shaft = diskToShaft.get(drive.id);
    if (!shaft) continue;
    const omega = driveOmega(drive);
    if (shaft.omega == null) {
      shaft.omega = omega;
      shaft.driven = true;
    } else if (!nearly(shaft.omega, omega, RPM_TOL)) {
      conflicts.push({
        type: 'drive-conflict',
        message: '同一轴上的发条转速或转向互相矛盾',
        shaftId: shaft.id,
      });
    }
  }

  const queue = shafts.filter((s) => s.omega != null).map((s) => s.id);
  const seen = new Set(queue);

  while (queue.length) {
    const sid = queue.shift();
    const shaft = shaftById.get(sid);
    for (const edge of adj.get(sid) || []) {
      const next = shaftById.get(edge.to);
      if (!next) continue;
      const predicted = shaft.omega * edge.ratio;
      if (next.omega == null) {
        next.omega = predicted;
        next.driven = true;
        if (!seen.has(next.id)) {
          seen.add(next.id);
          queue.push(next.id);
        }
      } else if (!nearly(next.omega, predicted, Math.max(RPM_TOL, Math.abs(predicted) * 1e-4))) {
        conflicts.push({
          type: 'jam',
          message: jamMessage(edge, next.omega, predicted),
          from: edge.from,
          to: edge.to,
          kind: edge.kind,
          expected: predicted,
          actual: next.omega,
        });
      }
    }
  }

  const jammed = conflicts.length > 0;
  const partsState = {};
  for (const part of world.parts) {
    if (!isDisk(part)) continue;
    const shaft = diskToShaft.get(part.id);
    const omega = shaft && shaft.omega != null ? shaft.omega : 0;
    partsState[part.id] = {
      omega,
      rpm: Math.abs(omega),
      dir: omega === 0 ? 0 : omega > 0 ? 1 : -1,
      driven: !!(shaft && shaft.driven && shaft.omega != null),
      shaftId: shaft ? shaft.id : null,
    };
  }

  const machines = world.parts
    .filter((p) => p.type === 'machine')
    .map((m) => evaluateMachine(m, partsState[m.id], jammed, collisions));

  return {
    shafts: shafts.map((s) => ({
      id: s.id,
      x: s.x,
      y: s.y,
      omega: s.omega,
      diskIds: s.disks.map((d) => d.id),
    })),
    partsState,
    meshes,
    collisions,
    conflicts,
    warnings,
    jammed,
    machines,
    ok: !jammed && collisions.length === 0,
  };
}

function jamMessage(edge, actual, predicted) {
  if (edge.kind === 'mesh') {
    return '齿轮回路卡死：转向或齿比互相矛盾（常见于奇数齿轮闭环）';
  }
  if (edge.kind === 'belt') {
    return '皮带回路卡死：同向/交叉或轮径比互相矛盾';
  }
  if (edge.kind === 'rod') {
    return '连杆回路卡死：曲柄转向互相矛盾';
  }
  return `传动冲突：期望 ${predicted.toFixed(2)}，实际 ${actual.toFixed(2)}`;
}

function evaluateMachine(machine, state, jammed, collisions) {
  const hit = collisions.some((c) => c.a === machine.id || c.b === machine.id);
  const rpm = state ? state.rpm : 0;
  const dir = state ? state.dir : 0;
  const driven = !!(state && state.driven);
  const rpmOk = Math.abs(rpm - machine.targetRpm) <= RPM_TOL;
  const dirOk = dir === machine.targetDir;
  const satisfied = driven && !jammed && !hit && rpmOk && dirOk;
  return {
    id: machine.id,
    kind: machine.kind,
    rpm,
    dir,
    driven,
    rpmOk,
    dirOk,
    satisfied,
    targetRpm: machine.targetRpm,
    targetDir: machine.targetDir,
  };
}

export function checkWin(world, analysis = solve(world)) {
  if (!analysis.ok) return false;
  if (!analysis.machines.length) return false;
  return analysis.machines.every((m) => m.satisfied);
}

/** Snap a candidate center to the grid, then optionally to a mesh pose. */
export function snapPlacement(world, part, x, y, grid = 20) {
  let sx = Math.round(x / grid) * grid;
  let sy = Math.round(y / grid) * grid;

  if (!isToothed(part) && part.type !== 'pulley') {
    return { x: sx, y: sy, snapped: 'grid', meshWith: null };
  }

  const radius = part.type === 'pulley' ? part.radius : pitchRadius(part.teeth);
  let best = null;

  const candidates = listDisks(world).filter((d) => d.id !== part.id);
  for (const other of candidates) {
    if (part.type === 'pulley' || other.type === 'pulley') {
      if (sameShaftPos({ x: sx, y: sy }, other) || Math.hypot(x - other.x, y - other.y) < 14) {
        const d = Math.hypot(sx - other.x, sy - other.y);
        if (d <= SHAFT_EPS + 0.1) {
          best = { x: other.x, y: other.y, score: 0, meshWith: other.id, kind: 'shaft' };
        }
      }
      continue;
    }
    if (!isToothed(other) || !isToothed(part)) continue;
    if (!sameLayer(other, part)) continue;
    const want = radius + diskRadius(other);
    const raw = Math.hypot(x - other.x, y - other.y);
    if (Math.abs(raw - want) > grid * 0.85) continue;

    for (let dx = -2; dx <= 2; dx += 1) {
      for (let dy = -2; dy <= 2; dy += 1) {
        const gx = sx + dx * grid;
        const gy = sy + dy * grid;
        const d = Math.hypot(gx - other.x, gy - other.y);
        const err = Math.abs(d - want);
        if (err > MESH_TOL) continue;
        const score = Math.hypot(gx - x, gy - y) + err * 4;
        if (!best || score < best.score) {
          best = { x: gx, y: gy, score, meshWith: other.id, kind: 'mesh' };
        }
      }
    }
  }

  if (best) {
    return { x: best.x, y: best.y, snapped: best.kind, meshWith: best.meshWith };
  }
  return { x: sx, y: sy, snapped: 'grid', meshWith: null };
}

export function previewMeshState(world, ghost) {
  if (!ghost || !isDisk(ghost)) return { meshes: [], collisions: [] };
  const temp = {
    parts: [...world.parts.filter((p) => p.id !== ghost.id), ghost],
  };
  return {
    meshes: findMeshes(temp).filter((m) => m.a === ghost.id || m.b === ghost.id),
    collisions: findCollisions(temp).filter((c) => c.a === ghost.id || c.b === ghost.id),
  };
}

/**
 * Four-bar pose for animation. Returns crank B angle given crank A angle.
 * Angles are canvas clockwise from +x.
 */
export function solveFollowerAngle(ax, ay, bx, by, lenA, lenB, rodLen, angleA, crossed) {
  const pinAx = ax + Math.cos(angleA) * lenA;
  const pinAy = ay + Math.sin(angleA) * lenA;
  const dx = bx - pinAx;
  const dy = by - pinAy;
  const d = Math.hypot(dx, dy) || 1e-6;
  const r = rodLen;
  const reach = Math.min(Math.max(d, Math.abs(lenB - r) + 1e-4), lenB + r - 1e-4);
  const base = Math.atan2(dy, dx);
  const cosArg = (lenB * lenB + reach * reach - r * r) / (2 * lenB * reach);
  const clamped = Math.min(1, Math.max(-1, cosArg));
  const delta = Math.acos(clamped);
  const sign = crossed ? -1 : 1;
  const pinBx = pinAx + Math.cos(base + sign * delta) * r;
  const pinBy = pinAy + Math.sin(base + sign * delta) * r;
  return {
    pinAx,
    pinAy,
    pinBx,
    pinBy,
    angleB: Math.atan2(pinBy - by, pinBx - bx),
  };
}

export function beltTangents(ax, ay, ar, bx, by, br, crossed) {
  const dx = bx - ax;
  const dy = by - ay;
  const d = Math.hypot(dx, dy);
  if (d < 1e-4) return null;
  const vx = dx / d;
  const vy = dy / d;

  if (!crossed) {
    const r = (br - ar) / d;
    if (Math.abs(r) >= 1) return null;
    const h = Math.sqrt(1 - r * r);
    const pairs = [];
    for (const s of [1, -1]) {
      const nx = vx * r - s * h * vy;
      const ny = vy * r + s * h * vx;
      pairs.push({
        a: { x: ax + nx * ar, y: ay + ny * ar },
        b: { x: bx + nx * br, y: by + ny * br },
      });
    }
    return pairs;
  }

  const r = (ar + br) / d;
  if (r >= 1) return null;
  const h = Math.sqrt(1 - r * r);
  const pairs = [];
  for (const s of [1, -1]) {
    const nx = vx * r - s * h * vy;
    const ny = vy * r + s * h * vx;
    pairs.push({
      a: { x: ax + nx * ar, y: ay + ny * ar },
      b: { x: bx - nx * br, y: by - ny * br },
    });
  }
  return pairs;
}

export function cloneWorld(world) {
  return JSON.parse(JSON.stringify(world));
}

export function createEmptyWorld() {
  return { parts: [], nextId: 1 };
}

export function allocId(world) {
  const id = world.nextId;
  world.nextId += 1;
  return id;
}
