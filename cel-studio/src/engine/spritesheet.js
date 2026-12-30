import { PixelBuffer } from "./buffer.js";

/**
 * Horizontal sprite-sheet layout: frames sit left-to-right.
 */
export function spriteSheetLayout(frameCount, frameWidth, frameHeight, scale = 1) {
  const count = Math.max(0, Math.floor(frameCount));
  const fw = Math.max(1, Math.floor(frameWidth));
  const fh = Math.max(1, Math.floor(frameHeight));
  const s = Math.max(1, Math.floor(scale));
  return {
    frameCount: count,
    frameWidth: fw * s,
    frameHeight: fh * s,
    scale: s,
    sheetWidth: count * fw * s,
    sheetHeight: fh * s,
    frames: Array.from({ length: count }, (_, i) => ({
      index: i,
      x: i * fw * s,
      y: 0,
      w: fw * s,
      h: fh * s,
    })),
  };
}

export function blitFramesToSheet(frameBuffers, scale = 1) {
  if (!frameBuffers.length) {
    return { layout: spriteSheetLayout(0, 1, 1, scale), sheet: new PixelBuffer(1, 1) };
  }
  const fw = frameBuffers[0].width;
  const fh = frameBuffers[0].height;
  const layout = spriteSheetLayout(frameBuffers.length, fw, fh, scale);
  const sheet = new PixelBuffer(Math.max(1, layout.sheetWidth), Math.max(1, layout.sheetHeight));
  frameBuffers.forEach((frame, i) => {
    if (frame.width !== fw || frame.height !== fh) {
      throw new Error("精灵表要求所有帧尺寸一致");
    }
    const dest = layout.frames[i];
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const c = frame.getPixel(x, y);
        for (let oy = 0; oy < layout.scale; oy++) {
          for (let ox = 0; ox < layout.scale; ox++) {
            sheet.setPixel(dest.x + x * layout.scale + ox, dest.y + y * layout.scale + oy, c);
          }
        }
      }
    }
  });
  return { layout, sheet };
}
