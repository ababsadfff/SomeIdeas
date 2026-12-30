import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  interpolateScene,
  interpolatePuppet,
  activeSubtitle,
  applyEase,
  lerp,
} from '../js/interpolate.mjs';
import { cloneJoints } from '../js/kinematics.mjs';

function sampleProject() {
  return {
    duration: 10,
    ease: 'linear',
    backdrop: 'bambooMoon',
    lighting: {
      preset: 'warmLamp',
      x: 0.2,
      y: 0.2,
      intensity: 0.4,
      vignette: 0.4,
      color: [200, 100, 50],
      ambient: [20, 10, 10],
    },
    puppets: [{
      id: 'a',
      type: 'hero',
      name: '侠客',
      x: 0,
      y: 0,
      scale: 1,
      facing: 1,
      rotation: 0,
      layer: 0,
      joints: cloneJoints({ head: 0 }),
    }],
    keyframes: [
      {
        id: 'k1',
        time: 0,
        subtitle: '开场',
        backdrop: 'bambooMoon',
        lighting: {
          preset: 'warmLamp', x: 0.2, y: 0.2, intensity: 0.4, vignette: 0.4,
          color: [200, 100, 50], ambient: [20, 10, 10],
        },
        puppets: {
          a: {
            type: 'hero', name: '侠客', x: 100, y: 200, scale: 1, facing: 1, rotation: 0, layer: 1,
            joints: cloneJoints({ head: 0, rightUpperArm: 0 }),
          },
        },
      },
      {
        id: 'k2',
        time: 10,
        subtitle: '落幕',
        backdrop: 'townLanterns',
        lighting: {
          preset: 'moonNight', x: 0.8, y: 0.4, intensity: 0.8, vignette: 0.6,
          color: [100, 140, 210], ambient: [10, 20, 40],
        },
        puppets: {
          a: {
            type: 'hero', name: '侠客', x: 300, y: 240, scale: 1.4, facing: -1, rotation: 0, layer: 2,
            joints: cloneJoints({ head: 0.5, rightUpperArm: 1 }),
          },
        },
      },
    ],
  };
}

describe('keyframe interpolation', () => {
  it('matches keyframe values at exact times', () => {
    const project = sampleProject();
    const start = interpolateScene(project, 0);
    const end = interpolateScene(project, 10);
    assert.equal(start.puppets[0].x, 100);
    assert.equal(start.subtitle, '开场');
    assert.equal(end.puppets[0].x, 300);
    assert.equal(end.subtitle, '落幕');
    assert.equal(end.backdrop, 'townLanterns');
  });

  it('linearly interpolates position, scale, and joint angles at midpoint', () => {
    const project = sampleProject();
    const mid = interpolateScene(project, 5);
    assert.equal(mid.puppets[0].x, 200);
    assert.equal(mid.puppets[0].y, 220);
    assert.ok(Math.abs(mid.puppets[0].scale - 1.2) < 1e-9);
    assert.ok(Math.abs(mid.puppets[0].joints.head - 0.25) < 1e-9);
    assert.ok(Math.abs(mid.puppets[0].joints.rightUpperArm - 0.5) < 1e-9);
  });

  it('interpolates lighting channels and holds the active Chinese subtitle', () => {
    const project = sampleProject();
    const mid = interpolateScene(project, 5);
    assert.ok(Math.abs(mid.lighting.x - 0.5) < 1e-9);
    assert.ok(Math.abs(mid.lighting.intensity - 0.6) < 1e-9);
    assert.ok(Math.abs(mid.lighting.color[0] - 150) < 1e-9);
    assert.equal(activeSubtitle(project.keyframes, 4.9), '开场');
    assert.equal(activeSubtitle(project.keyframes, 10), '落幕');
    assert.equal(mid.subtitle, '开场');
  });

  it('uses ease-in-out so quarter time is not linear', () => {
    const linear = applyEase(0.25, 'linear');
    const eased = applyEase(0.25, 'ease');
    assert.equal(linear, 0.25);
    assert.ok(eased < 0.25);
    const project = sampleProject();
    project.ease = 'ease';
    const quarter = interpolateScene(project, 2.5);
    const expected = lerp(100, 300, eased);
    assert.ok(Math.abs(quarter.puppets[0].x - expected) < 1e-9);
  });

  it('interpolates a single puppet pose helper', () => {
    const a = sampleProject().keyframes[0].puppets.a;
    const b = sampleProject().keyframes[1].puppets.a;
    const mid = interpolatePuppet(a, b, 0.5, 'linear');
    assert.equal(mid.x, 200);
    assert.equal(mid.facing, 1);
    const late = interpolatePuppet(a, b, 0.75, 'linear');
    assert.equal(late.facing, -1);
  });
});
