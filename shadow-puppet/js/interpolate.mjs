import { cloneJoints, JOINT_IDS } from './kinematics.mjs';
import { clonePuppet } from './puppets.mjs';
import { cloneLighting, lerpLighting } from './lighting.mjs';

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function easeInOut(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2;
}

export function applyEase(t, mode = 'ease') {
  const x = clamp(t, 0, 1);
  return mode === 'linear' ? x : easeInOut(x);
}

export function lerpAngle(a, b, t) {
  let delta = b - a;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return a + delta * t;
}

export function sortKeyframes(keyframes) {
  return [...keyframes].sort((a, b) => a.time - b.time || String(a.id).localeCompare(String(b.id)));
}

export function findKeyframeWindow(keyframes, time) {
  const keys = sortKeyframes(keyframes);
  if (keys.length === 0) return { prev: null, next: null, t: 0 };
  if (time <= keys[0].time) return { prev: keys[0], next: keys[0], t: 0 };
  if (time >= keys[keys.length - 1].time) {
    const last = keys[keys.length - 1];
    return { prev: last, next: last, t: 0 };
  }
  for (let i = 0; i < keys.length - 1; i += 1) {
    const prev = keys[i];
    const next = keys[i + 1];
    if (time >= prev.time && time <= next.time) {
      const span = next.time - prev.time || 1;
      return { prev, next, t: (time - prev.time) / span };
    }
  }
  const last = keys[keys.length - 1];
  return { prev: last, next: last, t: 0 };
}

function poseFromKeyframe(key, puppetId, fallback) {
  const pose = key?.puppets?.[puppetId];
  if (!pose) return fallback ? clonePuppet(fallback) : null;
  return {
    id: puppetId,
    type: pose.type || fallback?.type,
    name: pose.name || fallback?.name,
    x: pose.x ?? fallback?.x ?? 0,
    y: pose.y ?? fallback?.y ?? 0,
    scale: pose.scale ?? fallback?.scale ?? 1,
    facing: pose.facing ?? fallback?.facing ?? 1,
    rotation: pose.rotation ?? fallback?.rotation ?? 0,
    layer: pose.layer ?? fallback?.layer ?? 0,
    joints: cloneJoints(pose.joints || fallback?.joints),
  };
}

export function interpolatePuppet(prevPose, nextPose, t, easeMode = 'ease') {
  if (!prevPose && !nextPose) return null;
  if (!prevPose) return clonePuppet(nextPose);
  if (!nextPose) return clonePuppet(prevPose);
  const u = applyEase(t, easeMode);
  const joints = {};
  for (const id of JOINT_IDS) {
    joints[id] = lerpAngle(prevPose.joints?.[id] || 0, nextPose.joints?.[id] || 0, u);
  }
  return {
    id: prevPose.id || nextPose.id,
    type: u <= 0.5 ? prevPose.type : nextPose.type,
    name: u <= 0.5 ? prevPose.name : nextPose.name,
    x: lerp(prevPose.x, nextPose.x, u),
    y: lerp(prevPose.y, nextPose.y, u),
    scale: lerp(prevPose.scale, nextPose.scale, u),
    facing: u <= 0.5 ? prevPose.facing : nextPose.facing,
    rotation: lerpAngle(prevPose.rotation || 0, nextPose.rotation || 0, u),
    layer: u <= 0.5 ? prevPose.layer : nextPose.layer,
    joints,
  };
}

export function activeSubtitle(keyframes, time) {
  const keys = sortKeyframes(keyframes);
  let text = '';
  for (const key of keys) {
    if (key.time <= time + 1e-6) text = key.subtitle || '';
    else break;
  }
  return text;
}

export function interpolateScene(project, time) {
  const duration = project.duration || 0;
  const t = clamp(time, 0, duration || time);
  const { prev, next, t: raw } = findKeyframeWindow(project.keyframes || [], t);
  const easeMode = project.ease || 'ease';
  const u = applyEase(raw, easeMode);

  const puppets = (project.puppets || []).map((puppet) => {
    if (!prev) return clonePuppet(puppet);
    const a = poseFromKeyframe(prev, puppet.id, puppet);
    const b = poseFromKeyframe(next, puppet.id, puppet);
    const mixed = interpolatePuppet(a, b, raw, easeMode);
    return mixed || clonePuppet(puppet);
  });

  const lighting = prev
    ? lerpLighting(prev.lighting || project.lighting, next.lighting || project.lighting, u)
    : cloneLighting(project.lighting);

  const backdrop = (u <= 0.5 ? prev?.backdrop : next?.backdrop) || project.backdrop;
  const subtitle = activeSubtitle(project.keyframes || [], t);
  const sound = raw < 0.04 ? prev?.sound || null : null;

  return {
    time: t,
    puppets,
    lighting,
    backdrop,
    subtitle,
    sound,
    ease: easeMode,
  };
}

export function snapshotPose(project) {
  const puppets = {};
  for (const puppet of project.puppets || []) {
    puppets[puppet.id] = {
      type: puppet.type,
      name: puppet.name,
      x: puppet.x,
      y: puppet.y,
      scale: puppet.scale,
      facing: puppet.facing,
      rotation: puppet.rotation || 0,
      layer: puppet.layer || 0,
      joints: cloneJoints(puppet.joints),
    };
  }
  return puppets;
}

export function applySceneToProject(project, scene) {
  project.puppets = scene.puppets.map(clonePuppet);
  project.lighting = cloneLighting(scene.lighting);
  project.backdrop = scene.backdrop;
  project.subtitle = scene.subtitle;
  return project;
}
