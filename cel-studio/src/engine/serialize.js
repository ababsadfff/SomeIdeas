import { PixelBuffer } from "./buffer.js";
import { clonePaletteColors } from "./palette.js";
import { cloneProject } from "./project.js";

function bytesToBase64(bytes) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  if (typeof Buffer !== "undefined") {
    return new Uint8ClampedArray(Buffer.from(b64, "base64"));
  }
  const binary = atob(b64);
  const out = new Uint8ClampedArray(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function serializeProject(project) {
  const snapshot = cloneProject(project);
  return {
    format: "cel-studio",
    version: 1,
    name: snapshot.name,
    width: snapshot.width,
    height: snapshot.height,
    fps: snapshot.fps,
    paletteId: snapshot.paletteId,
    paletteColors: snapshot.paletteColors,
    currentFrame: snapshot.currentFrame,
    currentLayer: snapshot.currentLayer,
    frames: snapshot.frames.map((frame) => ({
      id: frame.id,
      layers: frame.layers.map((layer) => ({
        id: layer.id,
        name: layer.name,
        visible: layer.visible,
        opacity: layer.opacity,
        pixels: bytesToBase64(layer.pixels.data),
      })),
    })),
  };
}

export function serializeProjectJson(project) {
  return JSON.stringify(serializeProject(project));
}

export function deserializeProject(input) {
  const data = typeof input === "string" ? JSON.parse(input) : input;
  if (!data || data.format !== "cel-studio") {
    throw new Error("不是有效的 Cel Studio 项目文件");
  }
  const width = data.width;
  const height = data.height;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error("项目尺寸无效");
  }
  if (!Array.isArray(data.frames) || data.frames.length === 0) {
    throw new Error("项目缺少帧数据");
  }
  const frames = data.frames.map((frame, fi) => {
    if (!Array.isArray(frame.layers) || frame.layers.length === 0) {
      throw new Error(`第 ${fi + 1} 帧缺少图层`);
    }
    return {
      id: frame.id || `frame-${fi}`,
      layers: frame.layers.map((layer, li) => {
        const bytes = base64ToBytes(layer.pixels);
        return {
          id: layer.id || `layer-${fi}-${li}`,
          name: layer.name || `图层 ${li + 1}`,
          visible: layer.visible !== false,
          opacity: typeof layer.opacity === "number" ? layer.opacity : 1,
          pixels: new PixelBuffer(width, height, bytes),
        };
      }),
    };
  });
  const currentFrame = Math.max(0, Math.min(frames.length - 1, data.currentFrame || 0));
  const currentLayer = Math.max(
    0,
    Math.min(frames[currentFrame].layers.length - 1, data.currentLayer || 0),
  );
  return {
    version: 1,
    name: data.name || "未命名作品",
    width,
    height,
    fps: Number.isFinite(data.fps) ? data.fps : 8,
    paletteId: data.paletteId || "cel-anime",
    paletteColors: clonePaletteColors(data.paletteColors || []),
    frames,
    currentFrame,
    currentLayer,
  };
}

export function projectsEqual(a, b) {
  if (a.width !== b.width || a.height !== b.height) return false;
  if (a.frames.length !== b.frames.length) return false;
  if (a.fps !== b.fps || a.name !== b.name) return false;
  for (let i = 0; i < a.frames.length; i++) {
    if (a.frames[i].layers.length !== b.frames[i].layers.length) return false;
    for (let j = 0; j < a.frames[i].layers.length; j++) {
      const la = a.frames[i].layers[j];
      const lb = b.frames[i].layers[j];
      if (la.name !== lb.name || la.visible !== lb.visible || la.opacity !== lb.opacity) return false;
      if (!la.pixels.equals(lb.pixels)) return false;
    }
  }
  return true;
}
