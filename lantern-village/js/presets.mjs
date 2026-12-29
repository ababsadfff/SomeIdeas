/**
 * 村落预设图案。坐标相对于图案原点。
 */

export const STAMPS = {
  block: {
    name: '方块屋',
    cells: [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ],
  },
  blinker: {
    name: '闪灯',
    cells: [
      [0, 0],
      [1, 0],
      [2, 0],
    ],
  },
  glider: {
    name: '滑翔机',
    cells: [
      [1, 0],
      [2, 1],
      [0, 2],
      [1, 2],
      [2, 2],
    ],
  },
  beehive: {
    name: '蜂巢屋',
    cells: [
      [1, 0],
      [2, 0],
      [0, 1],
      [3, 1],
      [1, 2],
      [2, 2],
    ],
  },
  lantern: {
    name: '灯笼座',
    cells: [
      [1, 0],
      [0, 1],
      [1, 1],
      [2, 1],
      [1, 2],
    ],
  },
};

function put(world, x, y, age = 4) {
  if (world.wrap) {
    const pos = world.normalize(x, y);
    world.setCell(pos[0], pos[1], true, age);
  } else if (world.inBounds(x, y)) {
    world.setCell(x, y, true, age);
  }
}

function stampAt(world, ox, oy, cells, age = 4) {
  for (const [dx, dy] of cells) put(world, ox + dx, oy + dy, age);
}

function fillPattern(world, rows, ox, oy, age = 5) {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      if (row[x] === '#' || row[x] === 'O') {
        put(world, ox + x, oy + y, row[x] === 'O' ? Math.max(age, 10) : age);
      }
    }
  }
}

export const PRESETS = {
  town: {
    id: 'town',
    name: '初始小镇',
    apply(world) {
      world.clear();
      const cx = Math.floor(world.width / 2);
      const cy = Math.floor(world.height / 2);

      fillPattern(
        world,
        [
          '....##......##....',
          '....##......##....',
          '..................',
          '..##....OO....##..',
          '..##...O..O...##..',
          '........OO........',
          '..................',
          '.###..........###.',
          '..................',
          '..##....##....##..',
          '..##....##....##..',
          '..................',
          '......##..##......',
          '.....#......#.....',
          '......##..##......',
        ],
        cx - 9,
        cy - 7,
        6,
      );

      stampAt(world, 3, 3, STAMPS.block.cells, 12);
      stampAt(world, world.width - 6, 4, STAMPS.beehive.cells, 9);
      stampAt(world, 4, world.height - 6, STAMPS.blinker.cells, 3);
      stampAt(world, world.width - 8, world.height - 5, STAMPS.block.cells, 8);
    },
  },

  caravan: {
    id: 'caravan',
    name: '滑翔机商队',
    apply(world) {
      world.clear();
      const g = STAMPS.glider.cells;
      stampAt(world, 2, 2, g, 2);
      stampAt(world, 8, 4, g, 2);
      stampAt(world, 14, 6, g, 2);
      stampAt(world, 4, 12, g, 3);
      stampAt(world, 18, 10, g, 2);
      stampAt(world, Math.floor(world.width / 2) - 2, Math.floor(world.height / 2), STAMPS.block.cells, 14);
      stampAt(world, Math.floor(world.width / 2) + 4, Math.floor(world.height / 2) + 2, STAMPS.beehive.cells, 11);
      stampAt(world, Math.floor(world.width / 2) - 8, Math.floor(world.height / 2) + 4, STAMPS.blinker.cells, 4);
    },
  },

  plaza: {
    id: 'plaza',
    name: '灯笼广场',
    apply(world) {
      world.clear();
      const cx = Math.floor(world.width / 2);
      const cy = Math.floor(world.height / 2);

      fillPattern(
        world,
        [
          '##..............##',
          '##..............##',
          '..................',
          '....O........O....',
          '...O.O......O.O...',
          '....O........O....',
          '..................',
          '......######......',
          '......#....#......',
          '......#....#......',
          '......######......',
          '..................',
          '....O........O....',
          '...O.O......O.O...',
          '....O........O....',
          '..................',
          '##..............##',
          '##..............##',
        ],
        cx - 9,
        cy - 9,
        8,
      );

      stampAt(world, cx - 1, cy - 1, STAMPS.blinker.cells, 5);
    },
  },

  random: {
    id: 'random',
    name: '随机村落',
    apply(world, rng = Math.random) {
      world.randomize(0.26, rng);
      world.generation = 0;
    },
  },
};

export const PRESET_IDS = Object.keys(PRESETS);

export function applyPreset(world, id, rng) {
  const preset = PRESETS[id];
  if (!preset) throw new Error(`未知预设: ${id}`);
  preset.apply(world, rng);
  return world;
}
