import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { crc32 } from "../js/crc32.mjs";
import {
  corruptDataSymbols,
  decodeLayout,
  encodeText,
  occludeRect,
} from "../js/codec.mjs";
import { applyDistortionPipeline } from "../js/distort.mjs";
import { capacityFor } from "../js/format.mjs";
import { renderMatrix } from "../js/raster.mjs";
import { rsDecodeBlock, rsEncodeBlock } from "../js/reedsolomon.mjs";
import { decodeImage } from "../js/vision.mjs";

const SAMPLES = [
  "Hello, ChromaCode!",
  "春眠不觉晓，处处闻啼鸟。夜来风雨声，花落知多少。",
  "https://example.com/path?q=彩码&n=42",
  JSON.stringify({ ok: true, lang: "zh-CN", n: 16 }),
  "emoji 🌈🧪 + multilingual こんにちは café",
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("CRC-32", () => {
  it("matches the IEEE check value for 123456789", () => {
    const bytes = new TextEncoder().encode("123456789");
    assert.equal(crc32(bytes), 0xcbf43926);
  });
});

describe("Reed-Solomon GF(256)", () => {
  it("recovers a block with floor(nsym/2) symbol errors", () => {
    const data = Uint8Array.from({ length: 48 }, (_, i) => (i * 17 + 3) & 255);
    const nsym = 16;
    const encoded = rsEncodeBlock(data, nsym);
    const noisy = new Uint8Array(encoded);
    for (let i = 0; i < 8; i++) noisy[i * 5] ^= 0xa5;
    const decoded = rsDecodeBlock(noisy, nsym);
    assert.deepEqual(Array.from(decoded.data), Array.from(data));
    assert.equal(decoded.corrected, 8);
  });

  it("throws when errors exceed correction capacity", () => {
    const data = Uint8Array.from({ length: 32 }, (_, i) => i + 9);
    const encoded = rsEncodeBlock(data, 10);
    const noisy = new Uint8Array(encoded);
    for (let i = 0; i < 8; i++) noisy[i] ^= 0x3c;
    assert.throws(() => rsDecodeBlock(noisy, 10));
  });
});

describe("UTF-8 round-trip across palettes", () => {
  for (const colorCount of [4, 8, 16]) {
    for (const palette of ["spectral", "bauhaus", "neon", "print"]) {
      it(`${colorCount}-color / ${palette}`, () => {
        for (const text of SAMPLES) {
          const encoded = encodeText(text, { colorCount, palette, eccLevel: "medium" });
          const decoded = decodeLayout(encoded.layout, { colorCount, eccLevel: "medium" });
          assert.equal(decoded.ok, true, decoded.error);
          assert.equal(decoded.text, text);
          assert.equal(decoded.crcOk, true);
        }
      });
    }
  }
});

describe("Reed-Solomon recovery under corruption and occlusion", () => {
  it("recovers after heavy random data-symbol flips within ECC budget", () => {
    const text = "压力测试：随机符号污染后仍应完整恢复。" + "ABCDEFG1234567".repeat(4);
    const encoded = encodeText(text, { colorCount: 8, palette: "spectral", eccLevel: "high" });
    const cap = capacityFor(encoded.size, 8, "high");
    // Each flipped 3-bit cell can dirty about one channel byte; stay within ~nsym/2.
    const budget = Math.max(8, Math.floor(cap.parityBytes / 3));
    const rng = mulberry32(20261231);
    const { layout, flipped } = corruptDataSymbols(encoded.layout, 8, budget, rng);
    assert.ok(flipped >= 8);
    const decoded = decodeLayout(layout, { colorCount: 8, eccLevel: "high" });
    assert.equal(decoded.ok, true, decoded.error);
    assert.equal(decoded.text, text);
    assert.ok(decoded.rsCorrected > 0);
  });

  it("recovers after a rectangular occlusion blot", () => {
    const text = "遮挡实验：墨渍盖住一块矩阵后仍可读出原文。";
    const encoded = encodeText(text, { colorCount: 16, palette: "print", eccLevel: "high" });
    const blot = occludeRect(encoded.layout, 9, 9, 5, 5, 0);
    const decoded = decodeLayout(blot, { colorCount: 16, eccLevel: "high" });
    assert.equal(decoded.ok, true, decoded.error);
    assert.equal(decoded.text, text);
  });
});

describe("CRC failure beyond capacity", () => {
  it("detects failure when corruption exceeds Reed-Solomon capacity", () => {
    const text = "超出纠错能力时必须失败，而不能 silently 给出错误文本。";
    const encoded = encodeText(text, { colorCount: 4, palette: "bauhaus", eccLevel: "low" });
    const cap = capacityFor(encoded.size, 4, "low");
    const tooMany = cap.parityBytes + 24;
    const rng = mulberry32(7);
    const { layout } = corruptDataSymbols(encoded.layout, 4, tooMany, rng);
    const decoded = decodeLayout(layout, { colorCount: 4, eccLevel: "low" });
    assert.equal(decoded.ok, false);
    assert.equal(decoded.crcOk, false);
    assert.notEqual(decoded.text, text);
  });
});

describe("distortion-pipeline round-trip", () => {
  it("decodes a clean rendered matrix from pixels", () => {
    const text = "像素解码：干净渲染应当完整还原。";
    const encoded = encodeText(text, { colorCount: 8, palette: "spectral", eccLevel: "medium" });
    const rendered = renderMatrix(encoded, { cellSize: 10, quiet: 4 });
    const decoded = decodeImage(rendered.image, {
      palette: "spectral",
      colorCount: 8,
      eccLevel: "medium",
    });
    assert.equal(decoded.ok, true, decoded.error);
    assert.equal(decoded.text, text);
  });

  it("survives blur, rotation, tilt, lighting shift and mild noise", () => {
    const text = "畸变管线：模糊、旋转、透视、色温与噪声之后仍应还原。";
    const encoded = encodeText(text, { colorCount: 8, palette: "neon", eccLevel: "high" });
    const rendered = renderMatrix(encoded, { cellSize: 10, quiet: 4 });
    const rng = mulberry32(99);
    const distorted = applyDistortionPipeline(rendered.image, {
      brightness: 1.12,
      temperature: 14,
      blur: 0.55,
      angle: 7,
      tilt: 9,
      saltPepper: 0.0015,
      gaussianNoise: 3.5,
      rng,
    });
    const decoded = decodeImage(distorted, { palette: "neon", colorCount: 8, eccLevel: "high" });
    assert.equal(decoded.ok, true, decoded.error);
    assert.equal(decoded.text, text);
    assert.equal(decoded.crcOk, true);
  });
});
