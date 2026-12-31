# 色块拼图壁纸 · Chroma Quilt

一间安静的色彩修复馆。四角给定色谱后，程序在 **OKLab / CIE Lab** 感知空间里生成平滑的二维双线性色块 quilt；玩家交换被打乱的可移动色块，把画面重新拼回均匀过渡。修复完成（或打开完成稿预览）后，可导出干净的高清 PNG 壁纸。

灵感来自 [Show HN: Color Patch – browser visual puzzles game](https://news.ycombinator.com/item?id=49419245)。Color Patch 以「补上缺失色块、解锁壁纸」为核心；本作把它延伸成可游玩的感知色彩拼图与壁纸工坊，并非原作复刻。

本项目为零依赖原生 ES Module 应用，可在现代浏览器与 Node.js 18+ 中运行。界面为简体中文，支持桌面指针与触控操作。

## 功能

- 纯 JavaScript 实现的 sRGB ↔ OKLab / CIE Lab 转换，以及感知均匀的二维双线性插值
- 12 组馆藏色谱：莫奈睡莲、京都秋枫、青花瓷韵、极光冰原、敦煌飞天、暮色海湾、松烟墨翠、樱花落雪、琥珀暖阳、热带珊瑚、星夜鸢尾、晨雾茶山
- 网格尺寸：`4×4`、`5×5`、`6×6`、`8×8`
- 锚定图案：四角、画框、十字；打乱时锚定块保持不动
- 保证非平凡的可解打乱；点选交换与拖拽交换
- 撤销 / 重做、一步提示、步数与正确率统计
- 色觉辅助模式：明度数值与坐标提示
- 自定义四角色谱，校验后的 JSON 保存 / 载入
- `localStorage` 最佳步数纪录
- 高清壁纸导出：桌面 `1920×1080`、手机 `1080×1920`

## 运行

需要 Node.js 18 或更高版本。在本目录执行：

```bash
npm start
```

默认端口为 **8114**。浏览器打开：

```text
http://127.0.0.1:8114
```

也可指定端口：

```bash
PORT=8114 npm start
```

## 测试

```bash
npm test
```

自动化测试覆盖：

- OKLab 与 CIE Lab 的 sRGB 往返转换
- 二维双线性渐变生成与四角吻合
- 锚定块在打乱后保持不变
- 打乱可解性与胜利判定
- 撤销 / 重做
- 调色板 JSON 往返与校验

## 目录

```text
chroma-quilt/
  index.html          博物馆式界面
  css/gallery.css     展陈样式
  js/color.mjs        感知色彩转换
  js/quilt.mjs        二维色块 quilt
  js/puzzle.mjs       拼图引擎
  js/palettes.mjs     馆藏与自定义色谱
  js/storage.mjs      本地纪录与 JSON
  js/wallpaper.mjs    画布壁纸导出
  js/app.mjs          交互
  server.mjs          静态服务器（端口 8114）
  test/               node:test 用例
```

## 玩法摘要

1. 选择一组色谱与网格尺寸。
2. 带金钉的色块为锚定块，不可移动。
3. 点选两块可移动色块，或把一块拖到另一块上，完成交换。
4. 当所有色块回到平滑过渡的位置时，即可预览并导出壁纸。
