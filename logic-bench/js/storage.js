import { deserializeCircuit, serializeCircuit } from "./engine.js";

const KEY = "logic-bench.circuit.v1";
const HINT_KEY = "logic-bench.hint.dismissed";

export function saveLocal(circuit) {
  localStorage.setItem(KEY, JSON.stringify(serializeCircuit(circuit)));
}

export function loadLocal() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return null;
  try {
    return deserializeCircuit(raw);
  } catch {
    return null;
  }
}

export function downloadJson(circuit) {
  const blob = new Blob([JSON.stringify(serializeCircuit(circuit), null, 2)], {
    type: "application/json",
  });
  triggerDownload(blob, `${safeName(circuit.name)}.json`);
}

export function readJsonFile(file) {
  return file.text().then((text) => deserializeCircuit(text));
}

export function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function hintDismissed() {
  return localStorage.getItem(HINT_KEY) === "1";
}

export function dismissHint() {
  localStorage.setItem(HINT_KEY, "1");
}

function safeName(name) {
  return String(name || "circuit").replace(/[^\w\u4e00-\u9fff-]+/g, "_");
}
