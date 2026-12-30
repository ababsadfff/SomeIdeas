import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createImage, getPixel, imagesEqual, luminance, setPixel } from "../js/engine/image.js";
import {
  blendImages,
  blurFilter,
  celShade,
  colorAdjust,
  ditherFilter,
  floydSteinberg,
  halftone,
  levelsAdjust,
  lumaMask,
  orderedDither,
  radialMask,
  resizeFilter,
  sharpenFilter,
  sobelEdges,
} from "../js/engine/filters.js";
import { makeSample } from "../js/engine/samples.js";

function solid(w, h, rgba) {
  return createImage(w, h, rgba);
}

function gradient(w, h) {
  const img = createImage(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = Math.round((x / Math.max(1, w - 1)) * 255);
      setPixel(img, x, y, v, v, 80, 255);
    }
  }
  return img;
}

describe("色彩调整", () => {
  it("提高亮度会让像素变亮", () => {
    const img = solid(4, 4, [80, 80, 80, 255]);
    const out = colorAdjust(img, { brightness: 40, contrast: 1, saturation: 1, hue: 0 });
    assert.ok(out.data[0] > img.data[0] + 30);
  });

  it("饱和度为 0 时接近灰度", () => {
    const img = solid(2, 2, [200, 40, 40, 255]);
    const out = colorAdjust(img, { brightness: 0, contrast: 1, saturation: 0, hue: 0 });
    assert.ok(Math.abs(out.data[0] - out.data[1]) < 2);
    assert.ok(Math.abs(out.data[1] - out.data[2]) < 2);
  });
});

describe("色阶与反相", () => {
  it("反相两次回到原图", () => {
    const img = gradient(8, 4);
    const once = levelsAdjust(img, { invert: true });
    const twice = levelsAdjust(once, { invert: true });
    assert.equal(imagesEqual(img, twice, 1), true);
  });
});

describe("缩放", () => {
  it("输出尺寸正确，纯色保持不变", () => {
    const img = solid(10, 6, [12, 34, 56, 255]);
    const out = resizeFilter(img, { width: 20, height: 12, method: "bilinear" });
    assert.equal(out.width, 20);
    assert.equal(out.height, 12);
    assert.deepEqual(getPixel(out, 5, 5).slice(0, 3), [12, 34, 56]);
  });

  it("邻近采样放大棋盘仍保持硬边", () => {
    const img = createImage(2, 2, [0, 0, 0, 255]);
    setPixel(img, 1, 0, 255, 255, 255, 255);
    setPixel(img, 0, 1, 255, 255, 255, 255);
    const out = resizeFilter(img, { width: 4, height: 4, method: "nearest" });
    assert.equal(getPixel(out, 0, 0)[0], 0);
    assert.equal(getPixel(out, 3, 0)[0], 255);
  });
});

describe("模糊与锐化", () => {
  it("模糊纯色图保持不变", () => {
    const img = solid(9, 9, [90, 100, 110, 255]);
    const g = blurFilter(img, { mode: "gaussian", radius: 2 });
    const m = blurFilter(img, { mode: "mean", radius: 2 });
    assert.equal(imagesEqual(img, g, 1), true);
    assert.equal(imagesEqual(img, m, 1), true);
  });

  it("模糊会降低边缘对比", () => {
    const img = createImage(11, 11, [0, 0, 0, 255]);
    for (let y = 0; y < 11; y++) setPixel(img, 5, y, 255, 255, 255, 255);
    const out = blurFilter(img, { mode: "gaussian", radius: 2 });
    const mid = getPixel(out, 5, 5)[0];
    const side = getPixel(out, 4, 5)[0];
    assert.ok(mid < 255);
    assert.ok(side > 0);
  });

  it("锐化纯色图几乎不变", () => {
    const img = solid(8, 8, [70, 70, 70, 255]);
    const out = sharpenFilter(img, { amount: 1.5 });
    assert.equal(imagesEqual(img, out, 1), true);
  });
});

describe("Sobel 边缘", () => {
  it("纯色图边缘接近 0", () => {
    const img = solid(8, 8, [120, 120, 120, 255]);
    const out = sobelEdges(img, { strength: 1 });
    assert.ok(getPixel(out, 4, 4)[0] < 2);
  });

  it("竖直线会产生高响应", () => {
    const img = createImage(9, 9, [0, 0, 0, 255]);
    for (let y = 0; y < 9; y++) {
      setPixel(img, 4, y, 255, 255, 255, 255);
      setPixel(img, 5, y, 255, 255, 255, 255);
    }
    const out = sobelEdges(img, { strength: 1 });
    assert.ok(getPixel(out, 4, 4)[0] > 80);
  });
});

describe("赛璐珞 / 网点 / 抖动", () => {
  it("赛璐珞减少独特颜色并保留尺寸", () => {
    const img = makeSample("landscape", 64, 40);
    const out = celShade(img, { levels: 3, edge: 0.4, ink: 16 });
    assert.equal(out.width, 64);
    const uniq = (im) => {
      const s = new Set();
      for (let i = 0; i < im.data.length; i += 4) s.add(`${im.data[i]},${im.data[i + 1]},${im.data[i + 2]}`);
      return s.size;
    };
    assert.ok(uniq(out) < uniq(img));
  });

  it("网点半调输出以纸色与深色为主", () => {
    const img = gradient(32, 24);
    const out = halftone(img, { cell: 4 });
    let dark = 0;
    let light = 0;
    for (let i = 0; i < out.data.length; i += 4) {
      const y = luminance(out.data[i], out.data[i + 1], out.data[i + 2]);
      if (y < 80) dark++;
      if (y > 200) light++;
    }
    assert.ok(dark > 10);
    assert.ok(light > 10);
  });

  it("有序抖动把通道限制在给定量化级", () => {
    const img = gradient(16, 8);
    const out = orderedDither(img, { levels: 2 });
    for (let i = 0; i < out.data.length; i += 4) {
      assert.ok(out.data[i] === 0 || out.data[i] === 255);
    }
  });

  it("Floyd-Steinberg 同样输出量化色", () => {
    const img = gradient(16, 8);
    const out = floydSteinberg(img, { levels: 2 });
    for (let i = 0; i < out.data.length; i += 4) {
      assert.ok(out.data[i] === 0 || out.data[i] === 255);
    }
    const via = ditherFilter(img, { mode: "floyd", levels: 2 });
    assert.equal(imagesEqual(out, via), true);
  });
});

describe("遮罩与混合", () => {
  it("径向遮罩中心亮、角落暗", () => {
    const img = solid(41, 41, [128, 128, 128, 255]);
    const mask = radialMask(img, { cx: 0.5, cy: 0.5, radius: 0.25, softness: 0.15, invert: false });
    assert.ok(getPixel(mask, 20, 20)[0] > 240);
    assert.ok(getPixel(mask, 0, 0)[0] < 20);
  });

  it("亮度遮罩可按阈值切开", () => {
    const img = createImage(4, 1, [0, 0, 0, 255]);
    setPixel(img, 0, 0, 10, 10, 10, 255);
    setPixel(img, 1, 0, 40, 40, 40, 255);
    setPixel(img, 2, 0, 200, 200, 200, 255);
    setPixel(img, 3, 0, 250, 250, 250, 255);
    const mask = lumaMask(img, { threshold: 128, softness: 0, invert: false });
    assert.equal(getPixel(mask, 0, 0)[0], 0);
    assert.equal(getPixel(mask, 3, 0)[0], 255);
  });

  it("Multiply 与白色混合保持底图", () => {
    const base = solid(3, 3, [40, 80, 120, 255]);
    const white = solid(3, 3, [255, 255, 255, 255]);
    const out = blendImages(base, white, { mode: "multiply", opacity: 1 });
    assert.equal(imagesEqual(base, out, 1), true);
  });

  it("opacity 为 0 时返回底图", () => {
    const base = solid(3, 3, [10, 20, 30, 255]);
    const over = solid(3, 3, [200, 10, 10, 255]);
    const out = blendImages(base, over, { mode: "normal", opacity: 0 });
    assert.equal(imagesEqual(base, out, 0), true);
  });

  it("遮罩为黑时不应用叠图", () => {
    const base = solid(3, 3, [10, 20, 30, 255]);
    const over = solid(3, 3, [200, 10, 10, 255]);
    const mask = solid(3, 3, [0, 0, 0, 255]);
    const out = blendImages(base, over, { mode: "normal", opacity: 1 }, mask);
    assert.equal(imagesEqual(base, out, 0), true);
  });

  it("Screen / Overlay / Add 会改变像素", () => {
    const base = solid(2, 2, [80, 80, 80, 255]);
    const over = solid(2, 2, [80, 80, 80, 255]);
    for (const mode of ["screen", "overlay", "add"]) {
      const out = blendImages(base, over, { mode, opacity: 1 });
      assert.notEqual(out.data[0], base.data[0]);
    }
  });
});
