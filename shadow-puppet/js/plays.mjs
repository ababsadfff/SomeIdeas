import { cloneJoints } from './kinematics.mjs';
import { createPuppet, resetPuppetIds } from './puppets.mjs';
import { applyLightPreset, defaultLighting } from './lighting.mjs';
import { resetKeyIds } from './project.mjs';

function pose(puppet, patch = {}) {
  return {
    type: puppet.type,
    name: puppet.name,
    x: patch.x ?? puppet.x,
    y: patch.y ?? puppet.y,
    scale: patch.scale ?? puppet.scale,
    facing: patch.facing ?? puppet.facing,
    rotation: patch.rotation ?? puppet.rotation ?? 0,
    layer: patch.layer ?? puppet.layer,
    joints: cloneJoints({ ...puppet.joints, ...(patch.joints || {}) }),
  };
}

function withPreset(preset, patch = {}) {
  const base = applyLightPreset(defaultLighting(), preset);
  return {
    ...base,
    ...patch,
    color: patch.color ? [...patch.color] : [...base.color],
    ambient: patch.ambient ? [...patch.ambient] : [...base.ambient],
  };
}

function key(id, time, subtitle, backdrop, lighting, puppets, sound = null) {
  return { id, time, subtitle, backdrop, lighting, puppets, sound };
}

export function buildMoonLanternPlay() {
  resetPuppetIds(1);
  resetKeyIds(1);
  const scholar = createPuppet('scholar', {
    id: 'scholar',
    x: 250,
    y: 400,
    scale: 1.28,
    facing: 1,
    layer: 1,
    joints: { rightLowerArm: -0.35, prop: 0.4, head: 0.08 },
  });
  const fairy = createPuppet('fairy', {
    id: 'fairy',
    x: 820,
    y: 396,
    scale: 1.24,
    facing: -1,
    layer: 2,
    joints: { leftLowerArm: 0.4, rightLowerArm: -0.5, prop: -0.3, head: -0.05 },
  });

  const moon = withPreset('moonNight', { x: 0.72, y: 0.18, intensity: 0.7 });
  const warm = withPreset('warmLamp', { x: 0.42, y: 0.32, intensity: 0.95 });
  const dusk = withPreset('duskGlow', { x: 0.55, y: 0.26, intensity: 0.84 });

  const keyframes = [
    key('m1', 0, '夜色沉沉，书生提着一盏将熄的灯，走在古镇灯街。', 'townLanterns', moon, {
      scholar: pose(scholar, { x: 210, joints: { leftUpperLeg: 0.18, rightUpperLeg: -0.16, rightLowerArm: -0.4, prop: 0.5 } }),
      fairy: pose(fairy, { x: 790, y: 404, scale: 1.18, joints: { head: 0.1 } }),
    }, { type: 'pluck', note: 0 }),
    key('m2', 2.2, '灯芯忽然灭了。街上只剩月色，石板路一片清冷。', 'townLanterns', withPreset('moonNight', { x: 0.78, y: 0.16, intensity: 0.55 }), {
      scholar: pose(scholar, { x: 340, joints: { head: 0.22, rightUpperArm: -0.4, rightLowerArm: -0.8, prop: 0.9, torso: 0.06 } }),
      fairy: pose(fairy, { x: 800, y: 360 }),
    }, { type: 'wood' }),
    key('m3', 4.4, '雾里走出一位花旦，袖中藏着一点暖光。', 'townLanterns', withPreset('cyanMist', { x: 0.7, y: 0.3, intensity: 0.72 }), {
      scholar: pose(scholar, { x: 360, facing: 1, joints: { head: -0.12, torso: -0.04 } }),
      fairy: pose(fairy, { x: 640, y: 366, joints: { leftUpperArm: -0.3, rightUpperArm: 0.55, rightLowerArm: -0.7, prop: -0.4, leftUpperLeg: 0.12 } }),
    }, { type: 'pluck', note: 2 }),
    key('m4', 6.6, '「夜路难行，这盏小灯借你。」她把光轻轻递过来。', 'townLanterns', withPreset('warmLamp', { x: 0.58, y: 0.34, intensity: 0.88 }), {
      scholar: pose(scholar, { x: 390, joints: { rightUpperArm: 0.7, rightLowerArm: -0.9, prop: 0.2, head: 0.1, torso: 0.08 } }),
      fairy: pose(fairy, { x: 560, joints: { leftUpperArm: -0.8, leftLowerArm: -0.4, rightUpperArm: 0.9, rightLowerArm: -1.0, prop: -0.6, head: 0.06 } }),
    }, { type: 'pluck', note: 4 }),
    key('m5', 8.8, '两人并肩走过灯街。熄灭的灯，又慢慢亮了起来。', 'townLanterns', warm, {
      scholar: pose(scholar, { x: 430, joints: { leftUpperLeg: -0.14, rightUpperLeg: 0.16, rightLowerArm: -0.2, prop: 0.15, head: -0.04 } }),
      fairy: pose(fairy, { x: 560, joints: { leftUpperLeg: 0.14, rightUpperLeg: -0.12, leftLowerArm: 0.2, head: -0.02 } }),
    }, { type: 'gong' }),
    key('m6', 11.0, '花旦在桥头停步，把灯留在书生掌心。', 'townLanterns', dusk, {
      scholar: pose(scholar, { x: 500, joints: { torso: 0.12, head: 0.18, rightUpperArm: 0.4, rightLowerArm: -0.5 } }),
      fairy: pose(fairy, { x: 640, facing: 1, joints: { leftUpperArm: 0.2, rightUpperArm: -0.5, head: -0.1, leftUpperLeg: -0.1 } }),
    }, { type: 'pluck', note: 3 }),
    key('m7', 13.5, '灯虽小，也能照一段夜路。幕落，月还在。', 'townLanterns', withPreset('warmLamp', { x: 0.5, y: 0.24, intensity: 0.9 }), {
      scholar: pose(scholar, { x: 520, joints: { torso: 0.2, head: 0.28, leftUpperArm: 0.3, rightUpperArm: -0.2, rightLowerArm: -0.3 } }),
      fairy: pose(fairy, { x: 780, y: 350, scale: 0.9, facing: 1, joints: { head: 0.04 } }),
    }, { type: 'gong' }),
  ];

  return {
    version: 1,
    title: '月夜借灯',
    duration: 13.5,
    loop: true,
    ease: 'ease',
    backdrop: 'townLanterns',
    lighting: moon,
    subtitle: keyframes[0].subtitle,
    puppets: [scholar, fairy],
    keyframes,
    time: 0,
  };
}

export function buildBambooSwordPlay() {
  resetPuppetIds(1);
  resetKeyIds(1);
  const hero = createPuppet('hero', {
    id: 'hero',
    x: 300,
    y: 398,
    scale: 1.26,
    facing: 1,
    layer: 1,
    joints: { rightUpperArm: 0.4, rightLowerArm: -0.6, prop: -0.2, head: -0.04 },
  });
  const fox = createPuppet('fox', {
    id: 'fox',
    x: 760,
    y: 418,
    facing: -1,
    scale: 1.18,
    layer: 2,
    joints: { tail: 0.3, head: 0.08 },
  });

  const moon = withPreset('moonNight', { x: 0.62, y: 0.14, intensity: 0.74 });
  const mist = withPreset('cyanMist', { x: 0.48, y: 0.28, intensity: 0.8 });
  const warm = withPreset('warmLamp', { x: 0.4, y: 0.3, intensity: 0.86 });

  const keyframes = [
    key('b1', 0, '竹林月夜，侠客独自练剑，叶影如刀。', 'bambooMoon', moon, {
      hero: pose(hero, { x: 280, joints: { rightUpperArm: 0.9, rightLowerArm: -1.1, prop: -0.5, leftUpperArm: -0.3, leftUpperLeg: 0.2 } }),
      fox: pose(fox, { x: 820, y: 400, joints: { tail: 0.4, head: 0.12 } }),
    }, { type: 'wood' }),
    key('b2', 2.0, '剑风过处，竹叶纷落。忽然，一只灵狐从影中跃出。', 'bambooMoon', withPreset('moonNight', { x: 0.55, y: 0.18, intensity: 0.68 }), {
      hero: pose(hero, { x: 320, joints: { torso: -0.08, rightUpperArm: 1.2, rightLowerArm: -0.4, prop: -0.8, head: 0.1 } }),
      fox: pose(fox, { x: 640, y: 340, joints: { leftUpperLeg: -0.4, rightUpperLeg: 0.5, tail: -0.4, head: -0.1 } }),
    }, { type: 'pluck', note: 1 }),
    key('b3', 4.2, '灵狐落地，以尾作剑，向侠客拱了拱手。', 'bambooMoon', mist, {
      hero: pose(hero, { x: 340, joints: { rightUpperArm: 0.2, rightLowerArm: -0.3, prop: 0.1, torso: 0.04, head: 0.06 } }),
      fox: pose(fox, { x: 560, y: 388, joints: { tail: 1.1, leftUpperArm: -0.5, rightUpperArm: 0.6, head: -0.08 } }),
    }, { type: 'wood' }),
    key('b4', 6.4, '「剑不在快，在心。」一人一狐，竹影里对拆三招。', 'bambooMoon', withPreset('duskGlow', { x: 0.5, y: 0.22, intensity: 0.8 }), {
      hero: pose(hero, { x: 380, joints: { torso: 0.1, rightUpperArm: 1.0, rightLowerArm: -1.2, prop: -0.7, leftUpperLeg: -0.2, rightUpperLeg: 0.25 } }),
      fox: pose(fox, { x: 530, y: 380, joints: { tail: -0.8, rightUpperArm: -0.9, rightLowerArm: 0.4, leftUpperLeg: 0.3, head: 0.14 } }),
    }, { type: 'gong' }),
    key('b5', 8.6, '第三招停在半空。月光穿过竹隙，照见彼此的眼睛。', 'bambooMoon', moon, {
      hero: pose(hero, { x: 400, joints: { rightUpperArm: 0.55, rightLowerArm: -0.7, prop: -0.3, head: -0.1, torso: -0.02 } }),
      fox: pose(fox, { x: 545, joints: { tail: 0.2, head: -0.16, rightUpperArm: 0.3 } }),
    }, { type: 'pluck', note: 4 }),
    key('b6', 10.8, '侠客收剑入鞘。灵狐跃上石亭，尾巴扫过一缕青雾。', 'cloudPavilion', mist, {
      hero: pose(hero, { x: 360, joints: { rightUpperArm: -0.2, rightLowerArm: 0.4, prop: 0.8, torso: 0.06, head: 0.04 } }),
      fox: pose(fox, { x: 620, y: 330, joints: { leftUpperLeg: -0.5, rightUpperLeg: 0.35, tail: -0.6, head: -0.05 } }),
    }, { type: 'wood' }),
    key('b7', 13.2, '竹林论剑，不论输赢，只论一夜清风。', 'bambooMoon', warm, {
      hero: pose(hero, { x: 340, joints: { torso: 0.16, head: 0.2, leftUpperArm: 0.25, rightUpperArm: -0.15 } }),
      fox: pose(fox, { x: 600, y: 318, scale: 0.88, joints: { tail: 0.5, head: 0.1 } }),
    }, { type: 'gong' }),
  ];

  return {
    version: 1,
    title: '竹林论剑',
    duration: 13.2,
    loop: true,
    ease: 'ease',
    backdrop: 'bambooMoon',
    lighting: moon,
    subtitle: keyframes[0].subtitle,
    puppets: [hero, fox],
    keyframes,
    time: 0,
  };
}

export const PLAYS = {
  moonLantern: {
    id: 'moonLantern',
    title: '月夜借灯',
    build: buildMoonLanternPlay,
  },
  bambooSword: {
    id: 'bambooSword',
    title: '竹林论剑',
    build: buildBambooSwordPlay,
  },
};

export function listPlays() {
  return Object.values(PLAYS).map(({ id, title }) => ({ id, title }));
}

export function loadPlay(id) {
  const play = PLAYS[id];
  if (!play) throw new Error(`未知剧目：${id}`);
  return play.build();
}

export function validatePlay(project) {
  const errors = [];
  if (!project?.title) errors.push('缺少标题');
  if (!Array.isArray(project?.puppets) || project.puppets.length < 1) errors.push('缺少角色');
  if (!Array.isArray(project?.keyframes) || project.keyframes.length < 4) errors.push('关键帧不足');
  const times = (project.keyframes || []).map((k) => k.time);
  for (let i = 1; i < times.length; i += 1) {
    if (times[i] < times[i - 1]) errors.push('关键帧时间未排序');
  }
  for (const keyframe of project.keyframes || []) {
    if (!keyframe.subtitle) errors.push(`关键帧 ${keyframe.id} 缺少字幕`);
    if (!keyframe.lighting) errors.push(`关键帧 ${keyframe.id} 缺少灯光`);
    if (!keyframe.backdrop) errors.push(`关键帧 ${keyframe.id} 缺少背景`);
    for (const puppet of project.puppets || []) {
      if (!keyframe.puppets?.[puppet.id]) errors.push(`关键帧 ${keyframe.id} 缺少角色 ${puppet.id}`);
    }
  }
  return { ok: errors.length === 0, errors };
}
