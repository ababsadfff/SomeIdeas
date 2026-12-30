import { cloneJoints, defaultJoints } from './kinematics.mjs';

export const PUPPET_TYPES = {
  hero: {
    id: 'hero',
    name: '侠客',
    prop: 'sword',
    fill: 'rgba(46, 92, 110, 0.82)',
    shade: 'rgba(22, 48, 62, 0.92)',
    accent: 'rgba(196, 72, 54, 0.88)',
    trim: 'rgba(232, 196, 112, 0.9)',
  },
  fairy: {
    id: 'fairy',
    name: '花旦',
    prop: 'fan',
    fill: 'rgba(196, 86, 112, 0.8)',
    shade: 'rgba(122, 42, 68, 0.92)',
    accent: 'rgba(244, 214, 150, 0.9)',
    trim: 'rgba(255, 232, 196, 0.92)',
  },
  fox: {
    id: 'fox',
    name: '灵狐',
    prop: 'pearl',
    fill: 'rgba(214, 122, 58, 0.82)',
    shade: 'rgba(132, 62, 28, 0.92)',
    accent: 'rgba(248, 232, 196, 0.9)',
    trim: 'rgba(255, 214, 140, 0.9)',
  },
  scholar: {
    id: 'scholar',
    name: '书生',
    prop: 'lantern',
    fill: 'rgba(72, 86, 138, 0.82)',
    shade: 'rgba(36, 44, 82, 0.92)',
    accent: 'rgba(214, 176, 96, 0.9)',
    trim: 'rgba(236, 220, 176, 0.9)',
  },
};

let nextId = 1;

export function resetPuppetIds(value = 1) {
  nextId = value;
}

export function createPuppet(type = 'scholar', overrides = {}) {
  const spec = PUPPET_TYPES[type] || PUPPET_TYPES.scholar;
  const id = overrides.id || `p${nextId++}`;
  return {
    id,
    type: spec.id,
    name: overrides.name || spec.name,
    x: overrides.x ?? 480,
    y: overrides.y ?? 360,
    scale: overrides.scale ?? 1.2,
    facing: overrides.facing ?? 1,
    rotation: overrides.rotation ?? 0,
    layer: overrides.layer ?? 0,
    joints: cloneJoints(overrides.joints || defaultJoints()),
  };
}

export function clonePuppet(puppet) {
  return {
    ...puppet,
    joints: cloneJoints(puppet.joints),
  };
}

export function listPuppetTypes() {
  return Object.values(PUPPET_TYPES);
}
