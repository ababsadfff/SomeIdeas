import { parseCircuit, serializeCircuit, validateCircuit } from "./circuit.js";

export const STORAGE_KEY = "qubit-bench.circuit.v1";

export function saveLocal(circuit, storage = globalThis.localStorage) {
  if (!storage) return false;
  storage.setItem(STORAGE_KEY, serializeCircuit(circuit));
  return true;
}

export function loadLocal(storage = globalThis.localStorage) {
  if (!storage) return null;
  const text = storage.getItem(STORAGE_KEY);
  if (!text) return null;
  return parseCircuit(text);
}

export function downloadText(filename, text, mime = "application/json") {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadCanvas(canvas, filename) {
  const url = canvas.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
}

export function readFileText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("读取文件失败"));
    reader.readAsText(file);
  });
}

export { parseCircuit, serializeCircuit, validateCircuit };
