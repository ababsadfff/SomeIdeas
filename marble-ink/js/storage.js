import { parseDocument, serializeDocument } from "./engine.js";

export const STORAGE_KEY = "marble-ink-studio-v1";

export function saveLocal(engine) {
  const payload = serializeDocument({
    bath: engine.bath,
    paletteId: engine.paletteId,
    operations: engine.operations,
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  return payload;
}

export function loadLocal() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  return parseDocument(raw);
}

export function clearLocal() {
  localStorage.removeItem(STORAGE_KEY);
}
