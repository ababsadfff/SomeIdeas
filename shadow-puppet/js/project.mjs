import { cloneJoints } from './kinematics.mjs';
import { clonePuppet, createPuppet, resetPuppetIds } from './puppets.mjs';
import { cloneLighting, defaultLighting } from './lighting.mjs';
import { interpolateScene, snapshotPose, sortKeyframes } from './interpolate.mjs';
import { cloneValue } from './history.mjs';

export const PROJECT_VERSION = 1;

let keySeq = 1;

export function resetKeyIds(value = 1) {
  keySeq = value;
}

export function createKeyframe(time, project, extras = {}) {
  return {
    id: extras.id || `k${keySeq++}`,
    time: Number(time) || 0,
    subtitle: extras.subtitle ?? project.subtitle ?? '',
    lighting: cloneLighting(extras.lighting || project.lighting),
    backdrop: extras.backdrop || project.backdrop,
    sound: extras.sound ?? null,
    puppets: extras.puppets || snapshotPose(project),
  };
}

export function createEmptyProject() {
  resetPuppetIds(1);
  resetKeyIds(1);
  const scholar = createPuppet('scholar', { x: 420, y: 400, layer: 1, scale: 1.28 });
  const project = {
    version: PROJECT_VERSION,
    title: '未名小剧',
    duration: 12,
    loop: true,
    ease: 'ease',
    backdrop: 'bambooMoon',
    lighting: defaultLighting(),
    subtitle: '',
    puppets: [scholar],
    keyframes: [],
    time: 0,
  };
  project.keyframes = [
    createKeyframe(0, project, { subtitle: '拉开幕布，好戏开场。' }),
    createKeyframe(12, project, { subtitle: '且听下回分解。' }),
  ];
  return project;
}

export function cloneProject(project) {
  return cloneValue(project);
}

export function findPuppet(project, id) {
  return project.puppets.find((p) => p.id === id) || null;
}

export function upsertKeyframeAtTime(project, time, extras = {}) {
  const t = Math.max(0, Number(time) || 0);
  const existing = project.keyframes.find((k) => Math.abs(k.time - t) < 0.04);
  const snap = createKeyframe(t, project, extras);
  if (existing) {
    existing.subtitle = extras.subtitle ?? project.subtitle ?? existing.subtitle;
    existing.lighting = cloneLighting(project.lighting);
    existing.backdrop = project.backdrop;
    existing.sound = extras.sound !== undefined ? extras.sound : existing.sound;
    existing.puppets = snapshotPose(project);
    return existing;
  }
  project.keyframes.push(snap);
  project.keyframes = sortKeyframes(project.keyframes);
  if (t > project.duration) project.duration = t;
  return snap;
}

export function deleteKeyframe(project, id) {
  project.keyframes = project.keyframes.filter((k) => k.id !== id);
  return project;
}

export function nearestKeyframe(project, time, epsilon = 0.05) {
  return project.keyframes.find((k) => Math.abs(k.time - time) <= epsilon) || null;
}

export function syncLiveFromTimeline(project, time) {
  const scene = interpolateScene(project, time);
  project.time = scene.time;
  project.puppets = scene.puppets.map((p) => {
    const live = findPuppet(project, p.id);
    return clonePuppet({ ...p, name: live?.name || p.name, type: live?.type || p.type });
  });
  project.lighting = cloneLighting(scene.lighting);
  project.backdrop = scene.backdrop;
  project.subtitle = scene.subtitle;
  return scene;
}

export function writeLivePoseIntoKeyframe(project, time) {
  const key = nearestKeyframe(project, time);
  if (!key) return null;
  key.puppets = snapshotPose(project);
  key.lighting = cloneLighting(project.lighting);
  key.backdrop = project.backdrop;
  key.subtitle = project.subtitle;
  return key;
}

export function addPuppetToProject(project, type, extras = {}) {
  const maxLayer = project.puppets.reduce((m, p) => Math.max(m, p.layer || 0), 0);
  const puppet = createPuppet(type, {
    x: extras.x ?? 480,
    y: extras.y ?? 368,
    layer: extras.layer ?? maxLayer + 1,
    facing: extras.facing ?? 1,
  });
  project.puppets.push(puppet);
  for (const key of project.keyframes) {
    key.puppets[puppet.id] = {
      type: puppet.type,
      name: puppet.name,
      x: puppet.x,
      y: puppet.y,
      scale: puppet.scale,
      facing: puppet.facing,
      rotation: puppet.rotation || 0,
      layer: puppet.layer,
      joints: cloneJoints(puppet.joints),
    };
  }
  return puppet;
}

export function removePuppetFromProject(project, id) {
  project.puppets = project.puppets.filter((p) => p.id !== id);
  for (const key of project.keyframes) {
    delete key.puppets[id];
  }
  return project;
}

export function validateProject(data) {
  if (!data || typeof data !== 'object') return { ok: false, error: '无效的剧目数据' };
  if (!Array.isArray(data.puppets)) return { ok: false, error: '缺少角色列表' };
  if (!Array.isArray(data.keyframes)) return { ok: false, error: '缺少关键帧' };
  if (data.keyframes.length < 1) return { ok: false, error: '至少需要一帧关键帧' };
  for (const puppet of data.puppets) {
    if (!puppet.id || !puppet.type) return { ok: false, error: '角色缺少编号或类型' };
  }
  for (const key of data.keyframes) {
    if (!Number.isFinite(key.time)) return { ok: false, error: '关键帧时间无效' };
    if (!key.puppets || typeof key.puppets !== 'object') return { ok: false, error: '关键帧缺少角色姿态' };
  }
  return { ok: true };
}

export function normalizeProject(data) {
  const lighting = cloneLighting(data.lighting);
  const puppets = (data.puppets || []).map((p) => clonePuppet({
    ...createPuppet(p.type, p),
    ...p,
    joints: cloneJoints(p.joints),
  }));
  const keyframes = sortKeyframes((data.keyframes || []).map((k, i) => ({
    id: k.id || `k${i + 1}`,
    time: Number(k.time) || 0,
    subtitle: k.subtitle || '',
    lighting: cloneLighting(k.lighting || lighting),
    backdrop: k.backdrop || data.backdrop || 'bambooMoon',
    sound: k.sound || null,
    puppets: k.puppets || {},
  })));
  return {
    version: data.version || PROJECT_VERSION,
    title: data.title || '未名小剧',
    duration: Number(data.duration) || (keyframes.at(-1)?.time ?? 12),
    loop: data.loop !== false,
    ease: data.ease === 'linear' ? 'linear' : 'ease',
    backdrop: data.backdrop || 'bambooMoon',
    lighting,
    subtitle: data.subtitle || '',
    puppets,
    keyframes,
    time: Number(data.time) || 0,
  };
}
