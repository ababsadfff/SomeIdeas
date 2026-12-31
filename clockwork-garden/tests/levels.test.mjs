import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, applySolution, inventoryCatalog } from '../js/levels.js';
import { solve, checkWin } from '../js/kinematics.js';
import { PRESETS } from '../js/presets.js';

function usedInventory(level) {
  const used = {};
  for (const part of level.solution) {
    let key = null;
    if (part.type === 'gear') key = `gear${part.teeth}`;
    else if (part.type === 'pulley') key = `pulley${part.radius}`;
    else key = part.type;
    used[key] = (used[key] || 0) + 1;
  }
  return used;
}

describe('scripted level solutions', () => {
  it('contains at least eight progressive levels', () => {
    assert.ok(LEVELS.length >= 8);
  });

  for (const level of LEVELS) {
    it(`${level.id} ${level.title} is solvable with the scripted build`, () => {
      const catalog = inventoryCatalog();
      const used = usedInventory(level);
      for (const [key, count] of Object.entries(used)) {
        assert.ok(catalog[key], `unknown inventory key ${key}`);
        assert.ok((level.inventory[key] || 0) >= count, `${level.id} inventory short for ${key}`);
      }
      const world = applySolution(level);
      const analysis = solve(world);
      assert.equal(analysis.collisions.length, 0, `${level.id} collisions`);
      assert.equal(analysis.jammed, false, `${level.id} jammed: ${JSON.stringify(analysis.conflicts)}`);
      for (const machine of analysis.machines) {
        assert.equal(
          machine.satisfied,
          true,
          `${level.id} ${machine.kind} rpm=${machine.rpm} dir=${machine.dir} target ${machine.targetRpm}/${machine.targetDir}`,
        );
      }
      assert.equal(checkWin(world, analysis), true);
    });
  }
});

describe('sandbox presets', () => {
  it('working presets are not jammed', () => {
    for (const preset of PRESETS) {
      const analysis = solve(preset.world);
      if (preset.id === 'jam-triangle') {
        assert.equal(analysis.jammed, true, preset.id);
      } else {
        assert.equal(analysis.jammed, false, `${preset.id} ${JSON.stringify(analysis.conflicts)}`);
        assert.equal(analysis.collisions.length, 0, `${preset.id} collisions`);
      }
    }
  });
});
