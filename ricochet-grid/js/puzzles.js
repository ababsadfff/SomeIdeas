import { SIZE, normalizePuzzle, wallsFromSegments } from "./engine.js";

const RAW_PUZZLES = [
  {
    "id": 1,
    "name": "初识弹射",
    "blurb": "选中红机，向右滑动。它会一直冲到东侧外墙才停下。",
    "segments": [],
    "robots": [
      {
        "color": "red",
        "x": 0,
        "y": 0
      },
      {
        "color": "blue",
        "x": 7,
        "y": 3
      },
      {
        "color": "green",
        "x": 0,
        "y": 7
      },
      {
        "color": "yellow",
        "x": 7,
        "y": 7
      }
    ],
    "target": {
      "color": "red",
      "x": 7,
      "y": 0
    },
    "par": 1
  },
  {
    "id": 2,
    "name": "借力刹车",
    "blurb": "红机向右会被蓝机挡住，正好停在发光目标格上。",
    "segments": [],
    "robots": [
      {
        "color": "red",
        "x": 0,
        "y": 0
      },
      {
        "color": "blue",
        "x": 4,
        "y": 0
      },
      {
        "color": "green",
        "x": 0,
        "y": 7
      },
      {
        "color": "yellow",
        "x": 7,
        "y": 7
      }
    ],
    "target": {
      "color": "red",
      "x": 3,
      "y": 0
    },
    "par": 1
  },
  {
    "id": 3,
    "name": "两步停靠",
    "blurb": "先让红机借黄机停在第三列，再向下滑到蓝机上方的目标格。",
    "segments": [],
    "robots": [
      {
        "color": "red",
        "x": 0,
        "y": 0
      },
      {
        "color": "blue",
        "x": 3,
        "y": 4
      },
      {
        "color": "green",
        "x": 7,
        "y": 7
      },
      {
        "color": "yellow",
        "x": 4,
        "y": 0
      }
    ],
    "target": {
      "color": "red",
      "x": 3,
      "y": 3
    },
    "par": 2
  },
  {
    "id": 4,
    "name": "隔墙换位",
    "blurb": "墙体切断直路。先调动辅助机，再让目标机借墙或借伴停靠。",
    "segments": [
      {
        "kind": "h",
        "x": 3,
        "y": 2
      },
      {
        "kind": "h",
        "x": 5,
        "y": 2
      },
      {
        "kind": "h",
        "x": 1,
        "y": 3
      },
      {
        "kind": "h",
        "x": 3,
        "y": 3
      },
      {
        "kind": "h",
        "x": 6,
        "y": 3
      },
      {
        "kind": "h",
        "x": 0,
        "y": 4
      },
      {
        "kind": "h",
        "x": 5,
        "y": 4
      },
      {
        "kind": "h",
        "x": 0,
        "y": 6
      },
      {
        "kind": "h",
        "x": 1,
        "y": 6
      },
      {
        "kind": "h",
        "x": 6,
        "y": 6
      },
      {
        "kind": "h",
        "x": 7,
        "y": 6
      },
      {
        "kind": "h",
        "x": 3,
        "y": 7
      },
      {
        "kind": "v",
        "x": 3,
        "y": 1
      },
      {
        "kind": "v",
        "x": 1,
        "y": 3
      },
      {
        "kind": "v",
        "x": 2,
        "y": 3
      },
      {
        "kind": "v",
        "x": 3,
        "y": 3
      },
      {
        "kind": "v",
        "x": 7,
        "y": 4
      },
      {
        "kind": "v",
        "x": 1,
        "y": 5
      },
      {
        "kind": "v",
        "x": 2,
        "y": 7
      },
      {
        "kind": "v",
        "x": 5,
        "y": 7
      }
    ],
    "robots": [
      {
        "color": "red",
        "x": 3,
        "y": 4
      },
      {
        "color": "blue",
        "x": 5,
        "y": 5
      },
      {
        "color": "green",
        "x": 4,
        "y": 4
      },
      {
        "color": "yellow",
        "x": 7,
        "y": 5
      }
    ],
    "target": {
      "color": "red",
      "x": 6,
      "y": 5
    },
    "par": 3
  },
  {
    "id": 5,
    "name": "十字借位",
    "blurb": "两台辅助机要先后就位，形成临时刹车点。",
    "segments": [
      {
        "kind": "h",
        "x": 4,
        "y": 1
      },
      {
        "kind": "h",
        "x": 1,
        "y": 2
      },
      {
        "kind": "h",
        "x": 0,
        "y": 3
      },
      {
        "kind": "h",
        "x": 0,
        "y": 4
      },
      {
        "kind": "h",
        "x": 2,
        "y": 4
      },
      {
        "kind": "h",
        "x": 4,
        "y": 4
      },
      {
        "kind": "h",
        "x": 7,
        "y": 4
      },
      {
        "kind": "v",
        "x": 1,
        "y": 0
      },
      {
        "kind": "v",
        "x": 3,
        "y": 4
      },
      {
        "kind": "v",
        "x": 7,
        "y": 4
      }
    ],
    "robots": [
      {
        "color": "red",
        "x": 4,
        "y": 1
      },
      {
        "color": "blue",
        "x": 3,
        "y": 4
      },
      {
        "color": "green",
        "x": 2,
        "y": 7
      },
      {
        "color": "yellow",
        "x": 3,
        "y": 1
      }
    ],
    "target": {
      "color": "yellow",
      "x": 5,
      "y": 3
    },
    "par": 4
  },
  {
    "id": 6,
    "name": "窄巷回旋",
    "blurb": "墙体把棋盘切成窄巷，先打开通道再冲刺。",
    "segments": [
      {
        "kind": "h",
        "x": 1,
        "y": 1
      },
      {
        "kind": "h",
        "x": 6,
        "y": 1
      },
      {
        "kind": "h",
        "x": 4,
        "y": 2
      },
      {
        "kind": "h",
        "x": 0,
        "y": 3
      },
      {
        "kind": "h",
        "x": 2,
        "y": 3
      },
      {
        "kind": "h",
        "x": 2,
        "y": 4
      },
      {
        "kind": "h",
        "x": 5,
        "y": 4
      },
      {
        "kind": "h",
        "x": 7,
        "y": 4
      },
      {
        "kind": "h",
        "x": 5,
        "y": 5
      },
      {
        "kind": "h",
        "x": 7,
        "y": 5
      },
      {
        "kind": "v",
        "x": 6,
        "y": 2
      },
      {
        "kind": "v",
        "x": 1,
        "y": 4
      },
      {
        "kind": "v",
        "x": 5,
        "y": 4
      },
      {
        "kind": "v",
        "x": 7,
        "y": 5
      },
      {
        "kind": "v",
        "x": 2,
        "y": 7
      }
    ],
    "robots": [
      {
        "color": "red",
        "x": 0,
        "y": 4
      },
      {
        "color": "blue",
        "x": 2,
        "y": 2
      },
      {
        "color": "green",
        "x": 4,
        "y": 0
      },
      {
        "color": "yellow",
        "x": 7,
        "y": 5
      }
    ],
    "target": {
      "color": "yellow",
      "x": 4,
      "y": 4
    },
    "par": 4
  },
  {
    "id": 7,
    "name": "双色接力",
    "blurb": "目标机无法独自停靠，必须让另一台机器人当挡板。",
    "segments": [
      {
        "kind": "h",
        "x": 4,
        "y": 1
      },
      {
        "kind": "h",
        "x": 5,
        "y": 6
      },
      {
        "kind": "v",
        "x": 1,
        "y": 0
      },
      {
        "kind": "v",
        "x": 4,
        "y": 0
      },
      {
        "kind": "v",
        "x": 1,
        "y": 1
      },
      {
        "kind": "v",
        "x": 4,
        "y": 1
      },
      {
        "kind": "v",
        "x": 7,
        "y": 1
      },
      {
        "kind": "v",
        "x": 4,
        "y": 2
      },
      {
        "kind": "v",
        "x": 2,
        "y": 3
      },
      {
        "kind": "v",
        "x": 5,
        "y": 3
      },
      {
        "kind": "v",
        "x": 6,
        "y": 4
      },
      {
        "kind": "v",
        "x": 1,
        "y": 5
      },
      {
        "kind": "v",
        "x": 4,
        "y": 6
      }
    ],
    "robots": [
      {
        "color": "red",
        "x": 3,
        "y": 5
      },
      {
        "color": "blue",
        "x": 3,
        "y": 6
      },
      {
        "color": "green",
        "x": 0,
        "y": 3
      },
      {
        "color": "yellow",
        "x": 7,
        "y": 0
      }
    ],
    "target": {
      "color": "red",
      "x": 3,
      "y": 2
    },
    "par": 5
  },
  {
    "id": 8,
    "name": "回廊折返",
    "blurb": "看似绕远的折返，其实是最短路径的一部分。",
    "segments": [
      {
        "kind": "h",
        "x": 1,
        "y": 4
      },
      {
        "kind": "h",
        "x": 3,
        "y": 5
      },
      {
        "kind": "h",
        "x": 1,
        "y": 6
      },
      {
        "kind": "h",
        "x": 0,
        "y": 7
      },
      {
        "kind": "h",
        "x": 1,
        "y": 7
      },
      {
        "kind": "v",
        "x": 4,
        "y": 1
      },
      {
        "kind": "v",
        "x": 7,
        "y": 3
      },
      {
        "kind": "v",
        "x": 4,
        "y": 5
      },
      {
        "kind": "v",
        "x": 1,
        "y": 6
      },
      {
        "kind": "v",
        "x": 6,
        "y": 6
      },
      {
        "kind": "v",
        "x": 6,
        "y": 7
      }
    ],
    "robots": [
      {
        "color": "red",
        "x": 7,
        "y": 7
      },
      {
        "color": "blue",
        "x": 3,
        "y": 6
      },
      {
        "color": "green",
        "x": 3,
        "y": 3
      },
      {
        "color": "yellow",
        "x": 3,
        "y": 2
      }
    ],
    "target": {
      "color": "green",
      "x": 6,
      "y": 4
    },
    "par": 5
  },
  {
    "id": 9,
    "name": "层层设障",
    "blurb": "多次借助墙壁与同伴，逐步逼近目标。",
    "segments": [
      {
        "kind": "h",
        "x": 4,
        "y": 1
      },
      {
        "kind": "h",
        "x": 5,
        "y": 1
      },
      {
        "kind": "h",
        "x": 3,
        "y": 2
      },
      {
        "kind": "h",
        "x": 2,
        "y": 3
      },
      {
        "kind": "h",
        "x": 5,
        "y": 3
      },
      {
        "kind": "h",
        "x": 6,
        "y": 3
      },
      {
        "kind": "h",
        "x": 3,
        "y": 4
      },
      {
        "kind": "h",
        "x": 7,
        "y": 5
      },
      {
        "kind": "h",
        "x": 4,
        "y": 6
      },
      {
        "kind": "h",
        "x": 5,
        "y": 6
      },
      {
        "kind": "h",
        "x": 7,
        "y": 6
      },
      {
        "kind": "v",
        "x": 6,
        "y": 0
      },
      {
        "kind": "v",
        "x": 7,
        "y": 0
      },
      {
        "kind": "v",
        "x": 2,
        "y": 3
      },
      {
        "kind": "v",
        "x": 5,
        "y": 4
      },
      {
        "kind": "v",
        "x": 1,
        "y": 5
      },
      {
        "kind": "v",
        "x": 6,
        "y": 6
      },
      {
        "kind": "v",
        "x": 5,
        "y": 7
      }
    ],
    "robots": [
      {
        "color": "red",
        "x": 0,
        "y": 3
      },
      {
        "color": "blue",
        "x": 3,
        "y": 6
      },
      {
        "color": "green",
        "x": 7,
        "y": 4
      },
      {
        "color": "yellow",
        "x": 0,
        "y": 1
      }
    ],
    "target": {
      "color": "green",
      "x": 3,
      "y": 3
    },
    "par": 6
  },
  {
    "id": 10,
    "name": "迷阵穿行",
    "blurb": "在密集墙阵中规划停靠顺序。",
    "segments": [
      {
        "kind": "h",
        "x": 3,
        "y": 1
      },
      {
        "kind": "h",
        "x": 4,
        "y": 1
      },
      {
        "kind": "h",
        "x": 0,
        "y": 3
      },
      {
        "kind": "h",
        "x": 3,
        "y": 3
      },
      {
        "kind": "h",
        "x": 2,
        "y": 4
      },
      {
        "kind": "h",
        "x": 1,
        "y": 5
      },
      {
        "kind": "v",
        "x": 1,
        "y": 0
      },
      {
        "kind": "v",
        "x": 3,
        "y": 3
      },
      {
        "kind": "v",
        "x": 1,
        "y": 4
      },
      {
        "kind": "v",
        "x": 2,
        "y": 4
      },
      {
        "kind": "v",
        "x": 1,
        "y": 5
      },
      {
        "kind": "v",
        "x": 2,
        "y": 6
      },
      {
        "kind": "v",
        "x": 5,
        "y": 6
      }
    ],
    "robots": [
      {
        "color": "red",
        "x": 6,
        "y": 0
      },
      {
        "color": "blue",
        "x": 3,
        "y": 1
      },
      {
        "color": "green",
        "x": 5,
        "y": 7
      },
      {
        "color": "yellow",
        "x": 5,
        "y": 1
      }
    ],
    "target": {
      "color": "blue",
      "x": 1,
      "y": 6
    },
    "par": 7
  },
  {
    "id": 11,
    "name": "远端召唤",
    "blurb": "目标机起步远离光格，需要较长的调度链。",
    "segments": [
      {
        "kind": "h",
        "x": 1,
        "y": 1
      },
      {
        "kind": "h",
        "x": 4,
        "y": 2
      },
      {
        "kind": "h",
        "x": 2,
        "y": 4
      },
      {
        "kind": "h",
        "x": 4,
        "y": 4
      },
      {
        "kind": "h",
        "x": 7,
        "y": 4
      },
      {
        "kind": "h",
        "x": 6,
        "y": 5
      },
      {
        "kind": "h",
        "x": 7,
        "y": 5
      },
      {
        "kind": "h",
        "x": 2,
        "y": 7
      },
      {
        "kind": "h",
        "x": 4,
        "y": 7
      },
      {
        "kind": "v",
        "x": 1,
        "y": 2
      },
      {
        "kind": "v",
        "x": 4,
        "y": 2
      },
      {
        "kind": "v",
        "x": 3,
        "y": 3
      },
      {
        "kind": "v",
        "x": 5,
        "y": 3
      },
      {
        "kind": "v",
        "x": 6,
        "y": 4
      },
      {
        "kind": "v",
        "x": 2,
        "y": 6
      },
      {
        "kind": "v",
        "x": 4,
        "y": 6
      },
      {
        "kind": "v",
        "x": 7,
        "y": 6
      },
      {
        "kind": "v",
        "x": 4,
        "y": 7
      }
    ],
    "robots": [
      {
        "color": "red",
        "x": 6,
        "y": 5
      },
      {
        "color": "blue",
        "x": 3,
        "y": 1
      },
      {
        "color": "green",
        "x": 6,
        "y": 1
      },
      {
        "color": "yellow",
        "x": 0,
        "y": 7
      }
    ],
    "target": {
      "color": "red",
      "x": 4,
      "y": 6
    },
    "par": 8
  },
  {
    "id": 12,
    "name": "终局弹射",
    "blurb": "综合运用四台机器人，以最优步数完成最后一击。",
    "segments": [
      {
        "kind": "h",
        "x": 4,
        "y": 1
      },
      {
        "kind": "h",
        "x": 0,
        "y": 2
      },
      {
        "kind": "h",
        "x": 3,
        "y": 2
      },
      {
        "kind": "h",
        "x": 0,
        "y": 3
      },
      {
        "kind": "h",
        "x": 2,
        "y": 5
      },
      {
        "kind": "h",
        "x": 4,
        "y": 5
      },
      {
        "kind": "h",
        "x": 5,
        "y": 5
      },
      {
        "kind": "h",
        "x": 4,
        "y": 6
      },
      {
        "kind": "h",
        "x": 0,
        "y": 7
      },
      {
        "kind": "h",
        "x": 3,
        "y": 7
      },
      {
        "kind": "v",
        "x": 4,
        "y": 0
      },
      {
        "kind": "v",
        "x": 3,
        "y": 1
      },
      {
        "kind": "v",
        "x": 5,
        "y": 2
      },
      {
        "kind": "v",
        "x": 6,
        "y": 3
      },
      {
        "kind": "v",
        "x": 6,
        "y": 4
      },
      {
        "kind": "v",
        "x": 5,
        "y": 5
      },
      {
        "kind": "v",
        "x": 4,
        "y": 6
      }
    ],
    "robots": [
      {
        "color": "red",
        "x": 6,
        "y": 6
      },
      {
        "color": "blue",
        "x": 0,
        "y": 0
      },
      {
        "color": "green",
        "x": 5,
        "y": 4
      },
      {
        "color": "yellow",
        "x": 3,
        "y": 3
      }
    ],
    "target": {
      "color": "yellow",
      "x": 6,
      "y": 4
    },
    "par": 9
  }
];

export const CURATED_PUZZLES = RAW_PUZZLES.map((raw) =>
  normalizePuzzle({
    ...raw,
    walls: wallsFromSegments(raw.segments),
    size: SIZE,
  })
);

export function getPuzzleById(id) {
  return CURATED_PUZZLES.find((p) => p.id === Number(id)) || CURATED_PUZZLES[0];
}
