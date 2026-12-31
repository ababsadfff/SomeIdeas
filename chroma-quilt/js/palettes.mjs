/**
 * Twelve curated artistic palettes plus custom palette helpers.
 */

import { isValidHex, normalizeHex } from "./color.mjs";

export const CURATED_PALETTES = [
  {
    id: "monet-lilies",
    name: "莫奈睡莲",
    caption: "池面薄雾与睡莲倒影",
    corners: { tl: "#1f4f5a", tr: "#7eae7a", bl: "#3d6f8c", br: "#e6d3a3" },
  },
  {
    id: "kyoto-maple",
    name: "京都秋枫",
    caption: "石阶、朱漆与晚枫",
    corners: { tl: "#6b1d1d", tr: "#d4652f", bl: "#3b2418", br: "#e8c36a" },
  },
  {
    id: "qinghua-porcelain",
    name: "青花瓷韵",
    caption: "钴蓝釉下与瓷胎月白",
    corners: { tl: "#123a6b", tr: "#d9e4ef", bl: "#4f7eae", br: "#f4f7fb" },
  },
  {
    id: "aurora-ice",
    name: "极光冰原",
    caption: "寒夜磁暴掠过雪原",
    corners: { tl: "#071428", tr: "#3dcfb0", bl: "#5b3d8f", br: "#b9e7f2" },
  },
  {
    id: "dunhuang-apsara",
    name: "敦煌飞天",
    caption: "土红、石青与泥金",
    corners: { tl: "#8c3b1e", tr: "#d4a017", bl: "#1f6f78", br: "#f0d7a8" },
  },
  {
    id: "dusk-bay",
    name: "暮色海湾",
    caption: "潮线退去后的紫霞",
    corners: { tl: "#2a1f4d", tr: "#e07a5f", bl: "#16324f", br: "#f2c6a0" },
  },
  {
    id: "pine-ink",
    name: "松烟墨翠",
    caption: "松烟入纸，翠色未干",
    corners: { tl: "#121614", tr: "#2f5d45", bl: "#1c2a24", br: "#a8b5a0" },
  },
  {
    id: "sakura-snow",
    name: "樱花落雪",
    caption: "薄粉落在未融的雪上",
    corners: { tl: "#f7d6de", tr: "#fff8f4", bl: "#e39aaa", br: "#c5d0dc" },
  },
  {
    id: "amber-sun",
    name: "琥珀暖阳",
    caption: "蜜色光线穿过旧玻璃",
    corners: { tl: "#f3d7a1", tr: "#e09a3e", bl: "#fff4dc", br: "#c45c26" },
  },
  {
    id: "tropical-coral",
    name: "热带珊瑚",
    caption: "浅海珊瑚与暖沙",
    corners: { tl: "#ef6f61", tr: "#2ec4b6", bl: "#f2d0a4", br: "#0f5c6b" },
  },
  {
    id: "starry-iris",
    name: "星夜鸢尾",
    caption: "夜蓝深处开出金蕊",
    corners: { tl: "#0d1b3e", tr: "#5b4b8a", bl: "#1b3a6b", br: "#e0b84c" },
  },
  {
    id: "mist-tea",
    name: "晨雾茶山",
    caption: "茶垄上未散的晨雾",
    corners: { tl: "#c5d5c0", tr: "#6d8b74", bl: "#efe8d8", br: "#8a5a3b" },
  },
];

export function getPaletteById(id) {
  return CURATED_PALETTES.find((palette) => palette.id === id) ?? null;
}

export function cloneCorners(corners) {
  return {
    tl: normalizeHex(corners.tl),
    tr: normalizeHex(corners.tr),
    bl: normalizeHex(corners.bl),
    br: normalizeHex(corners.br),
  };
}

export function validatePalette(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "调色板必须是 JSON 对象" };
  }
  const name =
    typeof input.name === "string" && input.name.trim()
      ? input.name.trim().slice(0, 32)
      : "自定义色谱";
  const source = input.corners && typeof input.corners === "object" ? input.corners : input;
  const corners = {};
  for (const key of ["tl", "tr", "bl", "br"]) {
    const hex = normalizeHex(source[key]);
    if (!hex || !isValidHex(hex)) {
      return { ok: false, error: `角点 ${key} 不是有效的十六进制颜色` };
    }
    corners[key] = hex;
  }
  const id =
    typeof input.id === "string" && /^[a-z0-9-]{1,48}$/.test(input.id)
      ? input.id
      : `custom-${corners.tl.slice(1)}-${corners.br.slice(1)}`;
  return {
    ok: true,
    palette: {
      id,
      name,
      caption: typeof input.caption === "string" ? input.caption.slice(0, 48) : "自定义四角色谱",
      corners,
      custom: true,
    },
  };
}

export function serializePalette(palette) {
  const checked = validatePalette(palette);
  if (!checked.ok) {
    throw new Error(checked.error);
  }
  return {
    version: 1,
    kind: "chroma-quilt-palette",
    id: checked.palette.id,
    name: checked.palette.name,
    caption: checked.palette.caption,
    corners: checked.palette.corners,
  };
}

export function parsePaletteJson(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "JSON 无法解析" };
  }
  if (data && data.kind && data.kind !== "chroma-quilt-palette") {
    return { ok: false, error: "不是色块拼图的调色板文件" };
  }
  return validatePalette(data);
}
