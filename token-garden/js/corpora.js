/** 内置中英迷你语料，供微型语言模型过拟合演示。 */

export const CORPORA = {
  zh: {
    id: "zh",
    name: "中文花园短句",
    text: [
      "春风吹过花园。",
      "花瓣轻轻落下。",
      "月亮升起来了。",
      "星星眨着眼睛。",
      "小猫坐在窗边。",
      "词元在土里发芽。",
      "花园需要浇水。",
      "夜里灯笼亮了。",
      "春风吹过花园。",
      "花瓣轻轻落下。",
      "月亮升起来了。",
      "星星眨着眼睛。",
      "小猫坐在窗边。",
      "词元在土里发芽。",
      "花园需要浇水。",
      "夜里灯笼亮了。",
    ].join(""),
  },
  en: {
    id: "en",
    name: "English garden lines",
    text: [
      "the cat sat on the mat. ",
      "the moon is bright tonight. ",
      "tokens grow in the garden. ",
      "the cat sat on the mat. ",
      "the moon is bright tonight. ",
      "tokens grow in the garden. ",
      "the cat sat on the mat. ",
      "the moon is bright tonight. ",
      "tokens grow in the garden. ",
    ].join(""),
  },
  mix: {
    id: "mix",
    name: "中英混合花圃",
    text: [
      "花园 garden 开花。",
      "token 词元发芽。",
      "moon 月亮升起。",
      "花园 garden 开花。",
      "token 词元发芽。",
      "moon 月亮升起。",
      "花园 garden 开花。",
      "token 词元发芽。",
      "moon 月亮升起。",
    ].join(""),
  },
};

export const TOKEN_LAB_SAMPLES = {
  zh: "花园花园开花，词元词元发芽。",
  en: "token token garden garden",
  mix: "花园 garden 花园 garden",
};

export function listCorpora() {
  return Object.values(CORPORA);
}

export function getCorpus(id) {
  return CORPORA[id] || CORPORA.zh;
}
