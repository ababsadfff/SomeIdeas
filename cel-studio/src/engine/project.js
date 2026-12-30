import { PixelBuffer } from "./buffer.js";
import { compositeLayers } from "./composite.js";
import { clonePaletteColors, getPalette } from "./palette.js";

let seq = 1;
export function uid(prefix = "id") {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq.toString(36)}`;
}

export function createLayer(width, height, name = "图层") {
  return {
    id: uid("layer"),
    name,
    visible: true,
    opacity: 1,
    pixels: new PixelBuffer(width, height),
  };
}

export function createFrame(width, height, layerName = "图层 1") {
  return {
    id: uid("frame"),
    layers: [createLayer(width, height, layerName)],
  };
}

export function createProject({
  name = "未命名作品",
  width = 32,
  height = 32,
  fps = 8,
  paletteId = "cel-anime",
} = {}) {
  const palette = getPalette(paletteId);
  return {
    version: 1,
    name,
    width,
    height,
    fps,
    paletteId: palette.id,
    paletteColors: clonePaletteColors(palette.colors),
    frames: [createFrame(width, height)],
    currentFrame: 0,
    currentLayer: 0,
  };
}

export function cloneLayer(layer) {
  return {
    id: layer.id,
    name: layer.name,
    visible: layer.visible,
    opacity: layer.opacity,
    pixels: layer.pixels.clone(),
  };
}

export function cloneFrame(frame) {
  return {
    id: frame.id,
    layers: frame.layers.map(cloneLayer),
  };
}

export function cloneProject(project) {
  return {
    version: project.version,
    name: project.name,
    width: project.width,
    height: project.height,
    fps: project.fps,
    paletteId: project.paletteId,
    paletteColors: clonePaletteColors(project.paletteColors),
    frames: project.frames.map(cloneFrame),
    currentFrame: project.currentFrame,
    currentLayer: project.currentLayer,
  };
}

export function currentFrame(project) {
  return project.frames[project.currentFrame];
}

export function currentLayer(project) {
  const frame = currentFrame(project);
  return frame.layers[project.currentLayer];
}

export function compositeFrame(project, frameIndex = project.currentFrame) {
  const frame = project.frames[frameIndex];
  return compositeLayers(frame.layers, project.width, project.height);
}

export function addLayer(project, name) {
  const frame = currentFrame(project);
  const layer = createLayer(project.width, project.height, name || `图层 ${frame.layers.length + 1}`);
  frame.layers.push(layer);
  project.currentLayer = frame.layers.length - 1;
  return layer;
}

export function deleteLayer(project) {
  const frame = currentFrame(project);
  if (frame.layers.length <= 1) return false;
  frame.layers.splice(project.currentLayer, 1);
  project.currentLayer = Math.min(project.currentLayer, frame.layers.length - 1);
  return true;
}

export function reorderLayer(project, from, to) {
  const frame = currentFrame(project);
  if (from < 0 || to < 0 || from >= frame.layers.length || to >= frame.layers.length) return false;
  const [layer] = frame.layers.splice(from, 1);
  frame.layers.splice(to, 0, layer);
  project.currentLayer = to;
  return true;
}

export function addFrame(project, { duplicate = false } = {}) {
  const src = currentFrame(project);
  const frame = duplicate
    ? {
        id: uid("frame"),
        layers: src.layers.map((layer) => ({
          ...cloneLayer(layer),
          id: uid("layer"),
        })),
      }
    : {
        id: uid("frame"),
        layers: src.layers.map((layer) => createLayer(project.width, project.height, layer.name)),
      };
  const insertAt = project.currentFrame + 1;
  project.frames.splice(insertAt, 0, frame);
  project.currentFrame = insertAt;
  project.currentLayer = Math.min(project.currentLayer, frame.layers.length - 1);
  return frame;
}

export function deleteFrame(project) {
  if (project.frames.length <= 1) return false;
  project.frames.splice(project.currentFrame, 1);
  project.currentFrame = Math.min(project.currentFrame, project.frames.length - 1);
  const frame = currentFrame(project);
  project.currentLayer = Math.min(project.currentLayer, frame.layers.length - 1);
  return true;
}

export function reorderFrame(project, from, to) {
  if (from < 0 || to < 0 || from >= project.frames.length || to >= project.frames.length) return false;
  const [frame] = project.frames.splice(from, 1);
  project.frames.splice(to, 0, frame);
  project.currentFrame = to;
  return true;
}

export function ensureLayerCount(project) {
  // Keep every frame on the same layer structure names when adding frames from UI.
  const maxLayers = Math.max(...project.frames.map((f) => f.layers.length));
  for (const frame of project.frames) {
    while (frame.layers.length < maxLayers) {
      frame.layers.push(createLayer(project.width, project.height, `图层 ${frame.layers.length + 1}`));
    }
  }
}
