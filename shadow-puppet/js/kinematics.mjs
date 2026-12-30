/**
 * Hierarchical 2D forward kinematics for articulated shadow puppets.
 * Pure ES module — safe to import from Node tests.
 *
 * Coordinate system: +x right, +y down (canvas). Joint angles are radians
 * added on top of each bone's rest angle. Facing -1 mirrors the pose
 * around the puppet root.
 */

export const JOINT_IDS = [
  'torso',
  'head',
  'leftUpperArm',
  'leftLowerArm',
  'rightUpperArm',
  'rightLowerArm',
  'leftUpperLeg',
  'leftLowerLeg',
  'rightUpperLeg',
  'rightLowerLeg',
  'prop',
  'tail',
];

export const JOINT_LABELS = {
  torso: '躯干',
  head: '头部',
  leftUpperArm: '左上臂',
  leftLowerArm: '左前臂',
  rightUpperArm: '右上臂',
  rightLowerArm: '右前臂',
  leftUpperLeg: '左大腿',
  leftLowerLeg: '左小腿',
  rightUpperLeg: '右大腿',
  rightLowerLeg: '右小腿',
  prop: '道具',
  tail: '尾巴',
};

const HALF_PI = Math.PI / 2;

/** Rest pose: torso points up, limbs hang, facing +x. */
export const DEFAULT_SKELETON = {
  torso: { parent: null, attach: 'root', ox: 0, oy: 0, length: 48, rest: -HALF_PI },
  head: { parent: 'torso', attach: 'tip', ox: 0, oy: 0, length: 22, rest: 0 },
  leftUpperArm: { parent: 'torso', attach: 'tip', ox: 2, oy: -7, length: 30, rest: HALF_PI + 0.42 },
  leftLowerArm: { parent: 'leftUpperArm', attach: 'tip', ox: 0, oy: 0, length: 28, rest: 0.18 },
  rightUpperArm: { parent: 'torso', attach: 'tip', ox: 2, oy: 7, length: 30, rest: HALF_PI - 0.28 },
  rightLowerArm: { parent: 'rightUpperArm', attach: 'tip', ox: 0, oy: 0, length: 28, rest: 0.12 },
  leftUpperLeg: { parent: 'torso', attach: 'origin', ox: 0, oy: -5, length: 32, rest: Math.PI + 0.08 },
  leftLowerLeg: { parent: 'leftUpperLeg', attach: 'tip', ox: 0, oy: 0, length: 30, rest: 0.06 },
  rightUpperLeg: { parent: 'torso', attach: 'origin', ox: 0, oy: 5, length: 32, rest: Math.PI - 0.1 },
  rightLowerLeg: { parent: 'rightUpperLeg', attach: 'tip', ox: 0, oy: 0, length: 30, rest: -0.04 },
  prop: { parent: 'rightLowerArm', attach: 'tip', ox: 0, oy: 0, length: 26, rest: 0.2 },
  tail: { parent: 'torso', attach: 'origin', ox: -4, oy: 0, length: 34, rest: Math.PI + 0.55 },
};

export const TYPE_BONES = {
  hero: {
    torso: 50, head: 20, leftUpperArm: 31, leftLowerArm: 29,
    rightUpperArm: 31, rightLowerArm: 29, leftUpperLeg: 34, leftLowerLeg: 32,
    rightUpperLeg: 34, rightLowerLeg: 32, prop: 38, tail: 0,
  },
  fairy: {
    torso: 46, head: 21, leftUpperArm: 29, leftLowerArm: 30,
    rightUpperArm: 29, rightLowerArm: 30, leftUpperLeg: 31, leftLowerLeg: 29,
    rightUpperLeg: 31, rightLowerLeg: 29, prop: 28, tail: 0,
  },
  fox: {
    torso: 36, head: 20, leftUpperArm: 22, leftLowerArm: 20,
    rightUpperArm: 22, rightLowerArm: 20, leftUpperLeg: 24, leftLowerLeg: 22,
    rightUpperLeg: 24, rightLowerLeg: 22, prop: 16, tail: 40,
  },
  scholar: {
    torso: 48, head: 21, leftUpperArm: 29, leftLowerArm: 27,
    rightUpperArm: 29, rightLowerArm: 27, leftUpperLeg: 32, leftLowerLeg: 30,
    rightUpperLeg: 32, rightLowerLeg: 30, prop: 24, tail: 0,
  },
};

export function cloneJoints(joints = {}) {
  const out = {};
  for (const id of JOINT_IDS) out[id] = Number(joints[id]) || 0;
  return out;
}

export function defaultJoints() {
  return cloneJoints({});
}

function boneLength(type, id, skeleton) {
  const table = TYPE_BONES[type] || TYPE_BONES.scholar;
  if (table[id] === 0) return 0;
  if (typeof table[id] === 'number') return table[id];
  return skeleton[id]?.length ?? 0;
}

function rotate(x, y, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: x * c - y * s, y: x * s + y * c };
}

/**
 * Compute world-space joint transforms for a puppet.
 * @returns {Record<string, {x:number,y:number,angle:number,tipX:number,tipY:number,length:number}>}
 */
export function forwardKinematics(puppet, skeleton = DEFAULT_SKELETON) {
  const type = puppet.type || 'scholar';
  const scale = Number.isFinite(puppet.scale) ? puppet.scale : 1;
  const joints = puppet.joints || {};
  const rootX = Number(puppet.x) || 0;
  const rootY = Number(puppet.y) || 0;
  const out = {};

  function resolve(id) {
    if (out[id]) return out[id];
    const bone = skeleton[id];
    if (!bone) {
      out[id] = { x: rootX, y: rootY, angle: 0, tipX: rootX, tipY: rootY, length: 0 };
      return out[id];
    }
    const length = boneLength(type, id, skeleton) * scale;
    const local = Number(joints[id]) || 0;

    let originX;
    let originY;
    let parentAngle = 0;

    if (!bone.parent) {
      originX = rootX;
      originY = rootY;
      parentAngle = Number(puppet.rotation) || 0;
    } else {
      const parent = resolve(bone.parent);
      parentAngle = parent.angle;
      const baseX = bone.attach === 'origin' ? parent.x : parent.tipX;
      const baseY = bone.attach === 'origin' ? parent.y : parent.tipY;
      const offset = rotate((bone.ox || 0) * scale, (bone.oy || 0) * scale, parentAngle);
      originX = baseX + offset.x;
      originY = baseY + offset.y;
    }

    const angle = parentAngle + (bone.rest || 0) + local;
    const tipX = originX + Math.cos(angle) * length;
    const tipY = originY + Math.sin(angle) * length;
    out[id] = { x: originX, y: originY, angle, tipX, tipY, length };
    return out[id];
  }

  for (const id of JOINT_IDS) resolve(id);

  const facing = puppet.facing < 0 ? -1 : 1;
  if (facing < 0) {
    for (const id of JOINT_IDS) {
      const t = out[id];
      t.x = rootX - (t.x - rootX);
      t.tipX = rootX - (t.tipX - rootX);
      t.angle = Math.PI - t.angle;
    }
  }

  return out;
}

export function jointWorldPosition(transforms, jointId) {
  const t = transforms[jointId];
  if (!t) return null;
  return { x: t.x, y: t.y };
}

/**
 * Convert a pointer position into a local joint angle, given parent world angle
 * and the bone rest angle. Facing mirrors the pointer around the root first.
 */
export function angleFromPointer(puppet, transforms, jointId, pointerX, pointerY, skeleton = DEFAULT_SKELETON) {
  const bone = skeleton[jointId];
  const joint = transforms[jointId];
  if (!bone || !joint) return 0;

  let px = pointerX;
  const facing = puppet.facing < 0 ? -1 : 1;
  if (facing < 0) px = puppet.x - (pointerX - puppet.x);

  const parentAngle = bone.parent ? transforms[bone.parent].angle : (Number(puppet.rotation) || 0);
  const world = Math.atan2(pointerY - joint.y, px - joint.x);
  let local = world - parentAngle - (bone.rest || 0);
  while (local > Math.PI) local -= Math.PI * 2;
  while (local < -Math.PI) local += Math.PI * 2;
  return local;
}

export function hitTestJoint(transforms, x, y, radius = 14, jointIds = JOINT_IDS) {
  let best = null;
  let bestDist = radius;
  for (const id of jointIds) {
    const t = transforms[id];
    if (!t || t.length === 0 && id !== 'torso') continue;
    const d = Math.hypot(t.x - x, t.y - y);
    if (d <= bestDist) {
      bestDist = d;
      best = id;
    }
  }
  return best;
}

export function puppetBounds(transforms) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const t of Object.values(transforms)) {
    minX = Math.min(minX, t.x, t.tipX);
    minY = Math.min(minY, t.y, t.tipY);
    maxX = Math.max(maxX, t.x, t.tipX);
    maxY = Math.max(maxY, t.y, t.tipY);
  }
  return { minX, minY, maxX, maxY };
}
