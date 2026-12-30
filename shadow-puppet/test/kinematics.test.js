import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  forwardKinematics,
  angleFromPointer,
  hitTestJoint,
} from '../js/kinematics.mjs';
import { createPuppet, resetPuppetIds } from '../js/puppets.mjs';

describe('forward kinematics', () => {
  it('places the head above the root and the feet below in the rest pose', () => {
    resetPuppetIds(1);
    const puppet = createPuppet('scholar', { x: 200, y: 300, facing: 1 });
    const fk = forwardKinematics(puppet);
    assert.ok(fk.head.tipY < puppet.y, 'head tip should be above the hip');
    assert.ok(fk.leftLowerLeg.tipY > puppet.y, 'left foot should be below the hip');
    assert.ok(fk.rightLowerLeg.tipY > puppet.y, 'right foot should be below the hip');
    assert.ok(fk.torso.tipY < fk.torso.y, 'torso should point upward');
  });

  it('moves the head along an arc when the torso rotates', () => {
    const rest = createPuppet('hero', { x: 100, y: 200, joints: { torso: 0 } });
    const turned = createPuppet('hero', { x: 100, y: 200, joints: { torso: Math.PI / 2 } });
    const a = forwardKinematics(rest);
    const b = forwardKinematics(turned);
    const dx = Math.abs(a.head.x - b.head.x);
    const dy = Math.abs(a.head.y - b.head.y);
    assert.ok(dx + dy > 20, 'head world position should change with torso rotation');
    assert.ok(b.head.x > a.head.x, 'positive torso rotation swings the head toward +x');
  });

  it('makes the lower arm follow the upper arm', () => {
    const rest = createPuppet('fairy', { x: 0, y: 0, joints: { leftUpperArm: 0, leftLowerArm: 0 } });
    const bent = createPuppet('fairy', { x: 0, y: 0, joints: { leftUpperArm: 0.9, leftLowerArm: 0 } });
    const a = forwardKinematics(rest);
    const b = forwardKinematics(bent);
    const moved = Math.hypot(a.leftLowerArm.tipX - b.leftLowerArm.tipX, a.leftLowerArm.tipY - b.leftLowerArm.tipY);
    assert.ok(moved > 12, 'forearm tip should follow upper-arm rotation');
    assert.equal(b.leftLowerArm.x, b.leftUpperArm.tipX);
    assert.equal(b.leftLowerArm.y, b.leftUpperArm.tipY);
  });

  it('mirrors joint x around the root when facing left', () => {
    const right = createPuppet('fox', { x: 150, y: 180, facing: 1, joints: { rightUpperArm: 0.4 } });
    const left = createPuppet('fox', { x: 150, y: 180, facing: -1, joints: { rightUpperArm: 0.4 } });
    const a = forwardKinematics(right);
    const b = forwardKinematics(left);
    assert.ok(Math.abs((a.rightLowerArm.tipX - 150) + (b.rightLowerArm.tipX - 150)) < 1e-6);
    assert.ok(Math.abs(a.rightLowerArm.tipY - b.rightLowerArm.tipY) < 1e-6);
    assert.ok(Math.abs(a.head.tipY - b.head.tipY) < 1e-6);
  });

  it('scales bone lengths with puppet scale', () => {
    const small = createPuppet('scholar', { x: 0, y: 0, scale: 1 });
    const large = createPuppet('scholar', { x: 0, y: 0, scale: 2 });
    const a = forwardKinematics(small);
    const b = forwardKinematics(large);
    assert.ok(Math.abs(b.torso.length - a.torso.length * 2) < 1e-9);
    assert.ok(Math.abs((b.head.tipY - 0) - (a.head.tipY - 0) * 2) < 1e-6);
  });

  it('recovers a joint angle from a pointer near the bone tip', () => {
    const puppet = createPuppet('hero', { x: 50, y: 80, facing: 1, joints: { head: 0.3 } });
    const fk = forwardKinematics(puppet);
    const recovered = angleFromPointer(puppet, fk, 'head', fk.head.tipX, fk.head.tipY);
    assert.ok(Math.abs(recovered - 0.3) < 1e-6);
  });

  it('hit-tests the nearest joint handle', () => {
    const puppet = createPuppet('scholar', { x: 120, y: 220 });
    const fk = forwardKinematics(puppet);
    const hit = hitTestJoint(fk, fk.head.x + 2, fk.head.y - 1, 16);
    assert.equal(hit, 'head');
  });
});
