import { parseDocument, serializeDocument } from "./serialize.js";

const KEY = "floral-atelier:document:v1";

export function saveLocal(doc) {
  try {
    localStorage.setItem(KEY, serializeDocument(doc));
    return true;
  } catch {
    return false;
  }
}

export function loadLocal() {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return null;
    const parsed = parseDocument(text);
    return parsed.ok ? parsed.data : null;
  } catch {
    return null;
  }
}

export function clearLocal() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore quota / privacy mode */
  }
}
