# Cloudburst Relief · 云爆地形水文沙盘

**Cloudburst Relief** 是一个零依赖的交互式浏览器地形与降雨水文沙盘。你可以生成或雕刻起伏地形，按住鼠标在地图上“养云降雨”，观察水流沿坡向下、汇入湖泊、漫过山口，并可选开启实时水力侵蚀。

灵感来自 Hacker News 上的互动作品：[Show HN: A relief map you can pour water on](https://news.ycombinator.com/item?id=50924255)（tactile.earth / Cloudburst）。原作把真实地图做成可倒水的浮雕；本项目则做成可程序生成、可雕刻的本地沙盘，强调浅水流动与地形反馈。

## 功能

- 五种程序地形：高山脊线、火山口湖、河谷盆地、群岛地形、阶梯峡谷
- 种子随机：同一 seed 可复现同一地形
- 工具：降雨、抬高、挖低、平滑
- 实时浅水模拟： downhill 流动、积水成湖、可选全球降雨与蒸发
- 可选等高线、水力侵蚀、暂停
- HUD：FPS、总水量、最大湖深、悬停格子的高程与水深
- 零 npm 运行时依赖，现代浏览器与 Node.js ≥ 18 均可使用核心模块

## 水文模型概览

模拟采用二维浅水 **virtual pipes（虚拟管道）** 模型，在规则网格上维护：

- `h`：地形高度
- `w`：水深
- `fL, fR, fT, fB`：向左 / 右 / 上 / 下的出流通量
- `vx, vy`：由净通量估计的流速

每一子步大致为：

1. 用相邻格子的水面高差（`h + w`）更新管道通量，重力驱动水流向低处。
2. 按当前格子可用水量缩放通量，避免水深变负。
3. 根据进出通量更新水深，并估算流速。
4. 使用 CFL 条件限制时间步长，保持数值稳定。
5. 可选蒸发、全局降雨；边界可为封闭（水量守恒）或开放（水可流出地图）。
6. 可选简单水力侵蚀：流速与坡度决定挟沙能力，冲刷或沉积会缓慢改写 `h`。

这是艺术向、可交互的近似模型，不包含管网、下渗或真实气象过程。

## 运行

需要 Node.js 18 或更高版本。

```bash
cd cloudburst-relief
npm start
```

或：

```bash
cd cloudburst-relief
node server.mjs
```

默认地址：[http://127.0.0.1:8081/](http://127.0.0.1:8081/)

也可把 `cloudburst-relief/` 当作静态目录，用任意静态服务器打开 `index.html`（需支持 ES Modules）。

## 测试

```bash
cd cloudburst-relief
npm test
```

测试使用 Node 内置的 `node:test` 与 `node:assert/strict`，覆盖：

- 各预设地形的种子确定性与高程范围
- 封闭边界、零蒸发时的水量守恒
- 斜坡 / 洼地中的 downhill 汇流
- 抬高 / 挖低雕刻，以及堤坝阻断水流

## 目录

```
cloudburst-relief/
  index.html
  styles.css
  server.mjs
  package.json
  README.md
  src/terrain.js
  src/simulation.js
  src/renderer.js
  src/app.js
  test/simulation.test.js
```
