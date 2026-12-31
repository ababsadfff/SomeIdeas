# 彩码工坊 ChromaCode

彩码工坊是一套**零依赖、本地优先**的彩色二维矩阵码工作室。它把任意 UTF-8 文本（中文、英文、链接、JSON、短代码片段）编码成高对比度的彩色格子，并在同一页面里提供畸变压力测试与实时解码。

灵感来自 Hacker News 上的 Show HN：[A colorful QR-like code w/ 10x text capacity and high distortion resist](https://news.ycombinator.com/item?id=51126393)。本仓库实现的是独立的 ChromaCode 格式与实验室，不是对原项目的逐行移植。

## 核心能力

- **高容量彩色编码**：可选 4 / 8 / 16 色（每格 2 / 3 / 4 bit），以及鲜艳光谱、包豪斯、霓虹暗夜、印刷安全四套调色板。
- **结构化外观**：三角定位寻像图案、第四角对齐块、围绕边框的颜色校准条、格式信息、报文头（版本、色深、纠错等级、字节长度）和 CRC-32。
- **真正的纠错**：GF(256) Reed–Solomon，低 / 中 / 高三档大约 15% / 30% / 45% 校验开销。
- **畸变实验室**：高斯模糊、旋转、透视倾斜、亮度与色温、椒盐 / 高斯噪声，以及可拖拽的墨渍、划痕、挖空笔刷。
- **校准解码器**：先读校准边框以抵消光照漂移，再采样符号、做 RS 纠错并核对 CRC-32。界面会显示是否 100% 匹配、纠正格 overlay、原始误差率、纠正符号数和解码耗时。
- **导出与上传**：导出 PNG / SVG，也可把任意图片拖进浏览器本地解码。全部计算留在本机。

容量面板会给出载荷字节、总符号数、有效比特/格、校验字节，以及相对同尺寸经典黑白 QR（ECC M 字节容量）的密度倍率。彩色格子提高的是原始比特密度；经典 QR 阅读器不能读取 ChromaCode。

## 本地运行

本项目没有运行时依赖，用任意静态服务器即可：

```bash
cd chroma-code
python3 -m http.server 8080
```

或：

```bash
cd chroma-code
npx serve .
```

浏览器打开 `http://localhost:8080`。因为页面使用 ES modules，请不要直接用 `file://` 打开。

## 测试

需要 Node.js 18+：

```bash
cd chroma-code
node --test tests/codec.test.mjs
```

测试覆盖：

- 4 / 8 / 16 色与多套调色板的 UTF-8 往返
- 随机符号污染与矩形遮挡下的 Reed–Solomon 恢复
- 超出纠错能力时的 CRC 失败检测
- 渲染像素 + 畸变管线后的图像解码往返

## 格式摘要

1. 矩阵边长为 `21 + 4×(version-1)`，version 取 1…12。
2. 左上、右上、左下放置 7×7 寻像图案；右下放置对齐图案。
3. 外边框与第四侧内环写入循环校准色，解码时按实测均值重建调色板。
4. 载荷前加 10 字节头：魔数、版本、标志、长度、CRC-32。
5. 数据区按所选纠错等级附加 Reed–Solomon 校验，再按色深打包进格子。

## 目录

```
chroma-code/
  index.html          工作室界面
  css/studio.css      浅色 / 深色编辑风样式
  js/                 编码器、解码器、畸变与界面逻辑
  tests/codec.test.mjs
  README.md
```
