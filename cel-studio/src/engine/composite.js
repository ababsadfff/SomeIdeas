import { PixelBuffer } from "./buffer.js";
import { mixColors, tintColor } from "./color.js";

export function compositeLayers(layers, width, height) {
  const out = new PixelBuffer(width, height);
  for (const layer of layers) {
    if (!layer || layer.visible === false) continue;
    const opacity = layer.opacity == null ? 1 : Math.max(0, Math.min(1, layer.opacity));
    if (opacity <= 0) continue;
    const pixels = layer.pixels;
    if (!pixels) continue;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const src = pixels.getPixel(x, y);
        if (src[3] === 0) continue;
        const dst = out.getPixel(x, y);
        out.setPixel(x, y, mixColors(src, dst, opacity));
      }
    }
  }
  return out;
}

export function mergeLayerDown(layers, index) {
  if (index <= 0 || index >= layers.length) {
    throw new Error("只能将图层合并到下一层");
  }
  const top = layers[index];
  const bottom = layers[index - 1];
  const merged = compositeLayers(
    [
      { ...bottom, visible: true, opacity: 1 },
      { ...top, visible: true },
    ],
    bottom.pixels.width,
    bottom.pixels.height,
  );
  bottom.pixels.copyFrom(merged);
  layers.splice(index, 1);
  return layers;
}

export function onionSkinComposite(prevBuffer, nextBuffer, dest, options = {}) {
  const {
    prevTint = [80, 160, 255],
    nextTint = [255, 96, 96],
    prevAmount = 0.55,
    nextAmount = 0.55,
    prevOpacity = 0.35,
    nextOpacity = 0.28,
  } = options;
  if (prevBuffer) paintTinted(prevBuffer, dest, prevTint, prevAmount, prevOpacity);
  if (nextBuffer) paintTinted(nextBuffer, dest, nextTint, nextAmount, nextOpacity);
  return dest;
}

function paintTinted(src, dest, tint, amount, opacity) {
  for (let y = 0; y < dest.height; y++) {
    for (let x = 0; x < dest.width; x++) {
      const c = src.getPixel(x, y);
      if (c[3] === 0) continue;
      const tinted = tintColor(c, tint, amount);
      dest.setPixel(x, y, mixColors(tinted, dest.getPixel(x, y), opacity));
    }
  }
}

export function scaleNearest(buffer, scale) {
  const s = Math.max(1, Math.floor(scale));
  const out = new PixelBuffer(buffer.width * s, buffer.height * s);
  for (let y = 0; y < buffer.height; y++) {
    for (let x = 0; x < buffer.width; x++) {
      const c = buffer.getPixel(x, y);
      for (let oy = 0; oy < s; oy++) {
        for (let ox = 0; ox < s; ox++) {
          out.setPixel(x * s + ox, y * s + oy, c);
        }
      }
    }
  }
  return out;
}
