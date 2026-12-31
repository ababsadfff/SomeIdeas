import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { gx, gy } from '../js/constants.js';
import { solve, checkWin, findMeshes } from '../js/kinematics.js';

function world(parts) {
  const nextId = parts.reduce((m, p) => Math.max(m, p.id), 0) + 1;
  return { parts, nextId };
}

describe('gear speed ratios and directions', () => {
  it('reverses and scales by tooth counts', () => {
    const w = world([
      { id: 1, type: 'drive', x: gx(8), y: gy(10), teeth: 8, rpm: 48, dir: 1 },
      { id: 2, type: 'gear', x: gx(14), y: gy(10), teeth: 16 },
    ]);
    const a = solve(w);
    assert.equal(a.jammed, false);
    assert.equal(a.partsState[2].rpm, 24);
    assert.equal(a.partsState[2].dir, -1);
  });

  it('an idler restores direction and preserves speed for equal teeth', () => {
    const w = world([
      { id: 1, type: 'drive', x: gx(8), y: gy(10), teeth: 16, rpm: 30, dir: 1 },
      { id: 2, type: 'gear', x: gx(16), y: gy(10), teeth: 16 },
      { id: 3, type: 'machine', kind: 'fountain', x: gx(24), y: gy(10), teeth: 16, targetRpm: 30, targetDir: 1 },
    ]);
    const a = solve(w);
    assert.equal(a.partsState[3].rpm, 30);
    assert.equal(a.partsState[3].dir, 1);
    assert.equal(checkWin(w, a), true);
  });

  it('compound stacked gears share shaft speed', () => {
    const w = world([
      { id: 1, type: 'drive', x: gx(8), y: gy(12), teeth: 8, rpm: 72, dir: 1, layer: 0 },
      { id: 2, type: 'gear', x: gx(16), y: gy(12), teeth: 24, layer: 0 },
      { id: 3, type: 'gear', x: gx(16), y: gy(12), teeth: 8, layer: 1 },
      { id: 4, type: 'machine', kind: 'clock', x: gx(24), y: gy(12), teeth: 24, targetRpm: 8, targetDir: 1, layer: 1 },
    ]);
    const a = solve(w);
    assert.equal(a.jammed, false);
    assert.equal(a.partsState[2].rpm, 24);
    assert.equal(a.partsState[3].rpm, 24);
    assert.equal(a.partsState[4].rpm, 8);
    assert.equal(a.partsState[4].dir, 1);
    assert.equal(checkWin(w, a), true);
  });
});

describe('belt speed ratios and directions', () => {
  it('open belt keeps direction and scales by radii', () => {
    const w = world([
      { id: 1, type: 'drive', x: gx(8), y: gy(10), teeth: 16, rpm: 40, dir: 1 },
      { id: 2, type: 'pulley', x: gx(8), y: gy(10), radius: 40 },
      { id: 3, type: 'pulley', x: gx(28), y: gy(10), radius: 50 },
      { id: 4, type: 'belt', a: 2, b: 3, crossed: false },
      { id: 5, type: 'machine', kind: 'mill', x: gx(28), y: gy(10), teeth: 16, targetRpm: 32, targetDir: 1 },
    ]);
    const a = solve(w);
    assert.equal(a.jammed, false);
    assert.equal(a.partsState[5].dir, 1);
    assert.ok(Math.abs(a.partsState[5].rpm - 32) < 1e-6);
    assert.equal(checkWin(w, a), true);
  });

  it('crossed belt reverses direction', () => {
    const w = world([
      { id: 1, type: 'drive', x: gx(8), y: gy(10), teeth: 16, rpm: 40, dir: 1 },
      { id: 2, type: 'pulley', x: gx(8), y: gy(10), radius: 40 },
      { id: 3, type: 'pulley', x: gx(28), y: gy(12), radius: 40 },
      { id: 4, type: 'belt', a: 2, b: 3, crossed: true },
      { id: 5, type: 'machine', kind: 'fountain', x: gx(28), y: gy(12), teeth: 16, targetRpm: 40, targetDir: -1 },
    ]);
    const a = solve(w);
    assert.equal(a.partsState[5].dir, -1);
    assert.equal(a.partsState[5].rpm, 40);
    assert.equal(checkWin(w, a), true);
  });
});

describe('linkage transmission', () => {
  it('equal parallel cranks keep speed and direction', () => {
    const w = world([
      { id: 1, type: 'drive', x: gx(10), y: gy(10), teeth: 16, rpm: 18, dir: 1 },
      { id: 2, type: 'crank', mountId: 1, x: gx(10), y: gy(10), length: 36 },
      { id: 3, type: 'crank', mountId: 5, x: gx(26), y: gy(16), length: 36 },
      { id: 4, type: 'rod', a: 2, b: 3, crossed: false, length: 200 },
      { id: 5, type: 'machine', kind: 'sprinkler', x: gx(26), y: gy(16), teeth: 16, targetRpm: 18, targetDir: 1 },
    ]);
    const a = solve(w);
    assert.equal(a.partsState[5].rpm, 18);
    assert.equal(a.partsState[5].dir, 1);
    assert.equal(checkWin(w, a), true);
  });
});

describe('conflicting and jammed loops', () => {
  it('detects an odd gear triangle lock', () => {
    const w = world([
      { id: 1, type: 'drive', x: gx(16), y: gy(20), teeth: 8, rpm: 24, dir: 1 },
      { id: 2, type: 'gear', x: gx(22), y: gy(20), teeth: 16 },
      { id: 3, type: 'gear', x: gx(16), y: gy(12), teeth: 24 },
    ]);
    const meshes = findMeshes(w);
    assert.equal(meshes.length, 3);
    const a = solve(w);
    assert.equal(a.jammed, true);
    assert.ok(a.conflicts.some((c) => c.type === 'jam'));
  });

  it('detects contradictory ratios from gear mesh plus open belt', () => {
    const w = world([
      { id: 1, type: 'drive', x: gx(10), y: gy(12), teeth: 16, rpm: 20, dir: 1 },
      { id: 2, type: 'pulley', x: gx(10), y: gy(12), radius: 40 },
      { id: 3, type: 'machine', kind: 'mill', x: gx(18), y: gy(12), teeth: 16, targetRpm: 20, targetDir: -1 },
      { id: 4, type: 'pulley', x: gx(18), y: gy(12), radius: 40 },
      { id: 5, type: 'belt', a: 2, b: 4, crossed: false },
    ]);
    const a = solve(w);
    assert.equal(a.jammed, true);
  });

  it('an even gear square stays consistent', () => {
    const w = world([
      { id: 1, type: 'drive', x: gx(10), y: gy(10), teeth: 16, rpm: 16, dir: 1 },
      { id: 2, type: 'gear', x: gx(18), y: gy(10), teeth: 16 },
      { id: 3, type: 'gear', x: gx(18), y: gy(18), teeth: 16 },
      { id: 4, type: 'gear', x: gx(10), y: gy(18), teeth: 16 },
    ]);
    const a = solve(w);
    assert.equal(findMeshes(w).length, 4);
    assert.equal(a.jammed, false);
    assert.equal(a.partsState[4].dir, -1);
    assert.equal(a.partsState[3].dir, 1);
  });
});
