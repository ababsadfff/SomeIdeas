import { parseMachineJson, serializeMachine, validateMachine } from "./engine.js";

export const STORAGE_KEY = "state-craft:machine";

export function saveLocal(machine, storage = globalThis.localStorage) {
  if (!storage) return false;
  storage.setItem(STORAGE_KEY, serializeMachine(machine));
  return true;
}

export function loadLocal(storage = globalThis.localStorage) {
  if (!storage) return null;
  const text = storage.getItem(STORAGE_KEY);
  if (!text) return null;
  const parsed = parseMachineJson(text);
  return parsed.ok ? parsed.machine : null;
}

export function downloadText(filename, text, mime = "application/json") {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function readFileText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("读取文件失败"));
    reader.readAsText(file);
  });
}

export { parseMachineJson, serializeMachine, validateMachine };
