/** 花园存档的 JSON 导入导出与校验。 */

import { vocabFromJSON, vocabToJSON, mergesFromJSON, mergesToJSON } from "./tokenizer.js";
import { paramsFromJSON, paramsToJSON, DEFAULT_MODEL_CONFIG } from "./model.js";
import { isFiniteNumber } from "./math.js";

export const SAVE_FORMAT = "token-garden-v1";

export function exportGarden(state) {
  const payload = {
    format: SAVE_FORMAT,
    savedAt: new Date().toISOString(),
    teachingModel: true,
    settings: sanitizeSettings(state.settings),
    tokenizer: {
      mode: state.tokenizer?.mode === "bpe" ? "bpe" : "char",
      merges: mergesToJSON(state.tokenizer?.merges || []),
      vocab: vocabToJSON(state.tokenizer.vocab),
    },
    model: state.model
      ? {
          config: sanitizeConfig(state.model.config),
          seed: state.model.seed ?? 7,
          params: paramsToJSON(state.model.params),
        }
      : null,
    training: {
      corpusId: String(state.training?.corpusId || "zh"),
      customText: String(state.training?.customText || ""),
      losses: sanitizeLosses(state.training?.losses || []),
      steps: Number(state.training?.steps || 0),
    },
    lessons: sanitizeLessons(state.lessons),
    generation: {
      prompt: String(state.generation?.prompt || ""),
      output: String(state.generation?.output || ""),
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function importGarden(text) {
  let data;
  try {
    data = JSON.parse(String(text));
  } catch {
    throw new Error("JSON 无法解析");
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("存档必须是对象");
  }
  if (data.format !== SAVE_FORMAT) throw new Error("存档格式不受支持");
  if (data.teachingModel !== true) throw new Error("存档缺少教学模型标记");

  const vocab = vocabFromJSON(data.tokenizer?.vocab);
  const merges = mergesFromJSON(data.tokenizer?.merges || []);
  const settings = sanitizeSettings(data.settings);
  const lessons = sanitizeLessons(data.lessons);
  const training = {
    corpusId: ["zh", "en", "mix", "custom"].includes(data.training?.corpusId)
      ? data.training.corpusId
      : "zh",
    customText: typeof data.training?.customText === "string" ? data.training.customText : "",
    losses: sanitizeLosses(data.training?.losses || []),
    steps: Number.isInteger(data.training?.steps) && data.training.steps >= 0 ? data.training.steps : 0,
  };

  let model = null;
  if (data.model) {
    const config = sanitizeConfig(data.model.config);
    if (config.vocabSize !== vocab.size) throw new Error("模型词表大小与分词器不一致");
    const dummy = expectedParamShapes(config);
    const params = paramsFromJSON(data.model.params, dummy);
    model = {
      config,
      seed: Number.isInteger(data.model.seed) ? data.model.seed : 7,
      params,
    };
  }

  return {
    format: SAVE_FORMAT,
    settings,
    tokenizer: {
      mode: data.tokenizer?.mode === "bpe" ? "bpe" : "char",
      merges,
      vocab,
    },
    model,
    training,
    lessons,
    generation: {
      prompt: typeof data.generation?.prompt === "string" ? data.generation.prompt : "",
      output: typeof data.generation?.output === "string" ? data.generation.output : "",
    },
  };
}

export function sanitizeSettings(raw = {}) {
  const temperature = clampNumber(raw.temperature, 0.05, 2.5, 0.9);
  const topK = clampInt(raw.topK, 1, 64, 8);
  const topP = clampNumber(raw.topP, 0.05, 1, 0.9);
  const lessonTab = typeof raw.activeTab === "string" ? raw.activeTab : "home";
  return { temperature, topK, topP, activeTab: lessonTab };
}

function sanitizeConfig(raw = {}) {
  const vocabSize = clampInt(raw.vocabSize, 5, 512, 0);
  if (!vocabSize) throw new Error("模型词表大小无效");
  const dModel = clampInt(raw.dModel, 4, 64, DEFAULT_MODEL_CONFIG.dModel);
  const nHeads = clampInt(raw.nHeads, 1, 8, DEFAULT_MODEL_CONFIG.nHeads);
  if (dModel % nHeads !== 0) throw new Error("注意力头数必须整除模型维度");
  const dFF = clampInt(raw.dFF, 4, 128, DEFAULT_MODEL_CONFIG.dFF);
  const maxSeq = clampInt(raw.maxSeq, 4, 64, DEFAULT_MODEL_CONFIG.maxSeq);
  return { vocabSize, dModel, nHeads, dFF, maxSeq };
}

function expectedParamShapes(config) {
  const D = config.dModel;
  const F = config.dFF;
  const V = config.vocabSize;
  return {
    tokEmb: { length: V * D },
    Wq: { length: D * D },
    Wk: { length: D * D },
    Wv: { length: D * D },
    Wo: { length: D * D },
    W1: { length: D * F },
    b1: { length: F },
    W2: { length: F * D },
    b2: { length: D },
    Wu: { length: D * V },
    bu: { length: V },
  };
}

function sanitizeLosses(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(isFiniteNumber).slice(-400);
}

function sanitizeLessons(raw = {}) {
  const completed = Array.isArray(raw.completed)
    ? raw.completed.filter((id) => typeof id === "string").slice(0, 20)
    : [];
  const quiz = {};
  if (raw.quiz && typeof raw.quiz === "object") {
    for (const [key, value] of Object.entries(raw.quiz)) {
      if (typeof key === "string" && (value === true || value === false)) quiz[key] = value;
    }
  }
  const current = typeof raw.current === "string" ? raw.current : "lesson-1";
  return { completed, quiz, current };
}

function clampNumber(value, lo, hi, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
}

function clampInt(value, lo, hi, fallback) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
}
