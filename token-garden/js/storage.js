/** 本地花园存档。 */

const KEY = "token-garden-save-v1";

export function loadLocal() {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function saveLocal(text) {
  try {
    if (typeof localStorage === "undefined") return false;
    localStorage.setItem(KEY, String(text));
    return true;
  } catch {
    return false;
  }
}

export function clearLocal() {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.removeItem(KEY);
  } catch {
    /* 忽略隐私模式写入失败 */
  }
}
