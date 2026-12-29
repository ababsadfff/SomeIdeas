import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  RULES,
  VillageWorld,
  classifyCell,
  maturationStage,
  parseNotation,
} from '../js/engine.mjs';

function place(world, cells, age = 1) {
  for (const [x, y] of cells) world.setCell(x, y, true, age);
}

function liveSet(world) {
  const out = [];
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      if (world.isAlive(x, y)) out.push(`${x},${y}`);
    }
  }
  return out.sort();
}

describe('规则解析', () => {
  it('解析经典记号', () => {
    assert.deepEqual(parseNotation('B3/S23'), { birth: [3], survive: [2, 3], notation: 'B3/S23' });
    assert.deepEqual(RULES.highlife.birth, [3, 6]);
    assert.deepEqual(RULES.daynight.survive, [3, 4, 6, 7, 8]);
    assert.deepEqual(RULES.cozy.survive, [2, 3, 4]);
  });
});

describe('康威生命游戏：静物', () => {
  it('方块保持不变', () => {
    const world = new VillageWorld({ width: 8, height: 8, wrap: false, rule: 'conway' });
    place(world, [
      [2, 2],
      [3, 2],
      [2, 3],
      [3, 3],
    ]);
    const before = liveSet(world);
    world.step();
    world.step();
    assert.deepEqual(liveSet(world), before);
    assert.equal(world.population(), 4);
    assert.equal(world.generation, 2);
  });

  it('蜂巢保持不变', () => {
    const world = new VillageWorld({ width: 10, height: 10, wrap: false, rule: 'conway' });
    place(world, [
      [3, 2],
      [4, 2],
      [2, 3],
      [5, 3],
      [3, 4],
      [4, 4],
    ]);
    const before = liveSet(world);
    world.step();
    assert.deepEqual(liveSet(world), before);
  });

  it('面包保持不变', () => {
    const world = new VillageWorld({ width: 10, height: 10, wrap: false, rule: 'conway' });
    place(world, [
      [3, 2],
      [4, 2],
      [2, 3],
      [5, 3],
      [3, 4],
      [5, 4],
      [4, 5],
    ]);
    const before = liveSet(world);
    world.step();
    assert.deepEqual(liveSet(world), before);
  });
});

describe('康威生命游戏：振荡器', () => {
  it('闪灯周期为 2', () => {
    const world = new VillageWorld({ width: 9, height: 9, wrap: false, rule: 'conway' });
    place(world, [
      [3, 4],
      [4, 4],
      [5, 4],
    ]);
    world.step();
    assert.deepEqual(liveSet(world), ['4,3', '4,4', '4,5']);
    world.step();
    assert.deepEqual(liveSet(world), ['3,4', '4,4', '5,4']);
  });

  it('蟾蜍周期为 2', () => {
    const world = new VillageWorld({ width: 10, height: 10, wrap: false, rule: 'conway' });
    place(world, [
      [3, 4],
      [4, 4],
      [5, 4],
      [2, 5],
      [3, 5],
      [4, 5],
    ]);
    const start = liveSet(world);
    world.step();
    assert.notDeepEqual(liveSet(world), start);
    world.step();
    assert.deepEqual(liveSet(world), start);
  });
});

describe('康威生命游戏：滑翔机', () => {
  it('四代后向右下平移一格', () => {
    const world = new VillageWorld({ width: 12, height: 12, wrap: false, rule: 'conway' });
    place(world, [
      [2, 1],
      [3, 2],
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
    for (let i = 0; i < 4; i++) world.step();
    assert.deepEqual(liveSet(world), ['2,4', '3,2', '3,4', '4,3', '4,4']);
    assert.equal(world.population(), 5);
  });
});

describe('规则切换', () => {
  it('切换到高生活后仍可继续演化', () => {
    const world = new VillageWorld({ width: 10, height: 10, wrap: false, rule: 'conway' });
    place(world, [
      [2, 2],
      [3, 2],
      [2, 3],
      [3, 3],
    ]);
    world.setRule('highlife');
    assert.equal(world.rule.notation, 'B36/S23');
    world.step();
    assert.equal(world.population(), 4);
  });

  it('温馨生长让四邻居细胞存活，康威则死亡', () => {
    const pattern = [
      [3, 2],
      [2, 3],
      [3, 3],
      [4, 3],
      [3, 4],
    ];
    const conway = new VillageWorld({ width: 8, height: 8, wrap: false, rule: 'conway' });
    const cozy = new VillageWorld({ width: 8, height: 8, wrap: false, rule: 'cozy' });
    place(conway, pattern);
    place(cozy, pattern);
    conway.step();
    cozy.step();
    assert.equal(conway.isAlive(3, 3), false);
    assert.equal(cozy.isAlive(3, 3), true);
  });

  it('昼夜规则下满三邻居的死细胞可以按规则处理', () => {
    const world = new VillageWorld({ width: 8, height: 8, wrap: false, rule: 'daynight' });
    place(world, [
      [2, 2],
      [3, 2],
      [2, 3],
    ]);
    world.step();
    assert.equal(world.isAlive(3, 3), true);
    assert.equal(world.rule.id, 'daynight');
  });
});

describe('细胞年龄与成熟', () => {
  it('新生细胞年龄为 1，存活后递增', () => {
    const world = new VillageWorld({ width: 8, height: 8, wrap: false, rule: 'conway' });
    place(
      world,
      [
        [2, 2],
        [3, 2],
        [2, 3],
        [3, 3],
      ],
      1,
    );
    assert.equal(world.getAge(2, 2), 1);
    world.step();
    assert.equal(world.getAge(2, 2), 2);
    world.step();
    assert.equal(world.getAge(2, 2), 3);
    assert.equal(maturationStage(1), 'sprout');
    assert.equal(maturationStage(3), 'young');
    assert.equal(maturationStage(6), 'mature');
    assert.equal(maturationStage(12), 'elder');
  });

  it('死亡细胞留下短暂足迹，随后消退', () => {
    const world = new VillageWorld({ width: 6, height: 6, wrap: false, rule: 'conway' });
    world.setCell(2, 2, true, 4);
    world.step();
    assert.equal(world.isAlive(2, 2), false);
    assert.ok(world.getTrail(2, 2) > 0);
    const first = world.getTrail(2, 2);
    world.step();
    assert.ok(world.getTrail(2, 2) < first);
  });

  it('分类会随年龄从幼苗走向房屋或灯笼', () => {
    const world = new VillageWorld({ width: 10, height: 10, wrap: false, rule: 'conway' });
    world.setCell(5, 5, true, 1);
    assert.equal(classifyCell(world, 5, 5), 'sapling');
    world.setCell(5, 5, true, 12);
    assert.equal(classifyCell(world, 5, 5), 'lantern');
    place(
      world,
      [
        [2, 2],
        [3, 2],
        [2, 3],
        [3, 3],
      ],
      6,
    );
    assert.equal(classifyCell(world, 2, 2), 'cottage');
  });
});

describe('边界模式', () => {
  it('环形边界会计入对侧邻居', () => {
    const world = new VillageWorld({ width: 5, height: 5, wrap: true, rule: 'conway' });
    world.setCell(0, 0, true);
    world.setCell(4, 0, true);
    world.setCell(0, 4, true);
    assert.equal(world.countNeighbors(0, 0), 2);
  });

  it('有界边界不会绕回', () => {
    const world = new VillageWorld({ width: 5, height: 5, wrap: false, rule: 'conway' });
    world.setCell(0, 0, true);
    world.setCell(4, 0, true);
    assert.equal(world.countNeighbors(0, 0), 0);
  });
});
