import {
  splitChars,
  trainBpe,
  tokenizeCharacters,
  tokenizeBpe,
  buildCharVocab,
  applyMerges,
} from "./tokenizer.js";
import { TOKEN_LAB_SAMPLES, getCorpus } from "./corpora.js";
import { sinusoidalTable, embedSequence } from "./embeddings.js";
import {
  createModel,
  createAdam,
  trainStep,
  makeWindows,
  encodeCorpus,
  evaluateLoss,
  inspectForward,
  nextLogits,
  DEFAULT_MODEL_CONFIG,
} from "./model.js";
import { applySamplingFilters, sampleNextToken, rankedCandidates } from "./sample.js";
import { createRng } from "./rng.js";
import { LESSONS, lessonById, gradeQuiz } from "./lessons.js";
import { exportGarden, importGarden } from "./serialize.js";
import { loadLocal, saveLocal } from "./storage.js";
import { BOS_ID } from "./tokenizer.js";

const TABS = ["home", "tokens", "repr", "train", "sample", "lessons"];

export function createApp() {
  const state = createInitialState();
  const rng = createRng(2026);
  bind(state, rng);
  restore(state);
  renderAll(state);
  persist(state);
}

function createInitialState() {
  const sample = TOKEN_LAB_SAMPLES.zh;
  const vocab = buildCharVocab([sample, getCorpus("zh").text, getCorpus("en").text, getCorpus("mix").text]);
  const model = createModel(vocab.size, DEFAULT_MODEL_CONFIG, 11);
  return {
    tab: "home",
    tokenText: sample,
    bpeMerges: 6,
    bpe: trainBpe(sample, 0),
    bpeCursor: 0,
    tokenizerVocab: vocab,
    reprText: "花园开花",
    model,
    modelVocab: vocab,
    corpusId: "zh",
    customText: "",
    losses: [],
    trainSteps: 0,
    training: false,
    adam: createAdam(model.params, 0.035),
    prompt: "春风",
    output: "春风",
    temperature: 0.9,
    topK: 8,
    topP: 0.9,
    generating: false,
    lessons: { current: "lesson-1", completed: [], quiz: {}, answers: {} },
    heatPick: null,
  };
}

function bind(state, rng) {
  document.getElementById("tabs").addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-tab]");
    if (!btn) return;
    state.tab = btn.dataset.tab;
    renderTabs(state);
    persist(state);
  });

  document.getElementById("btn-save").addEventListener("click", () => {
    persist(state);
    toast("花园已写入本地存储");
  });

  document.getElementById("btn-export").addEventListener("click", () => {
    const blob = new Blob([snapshot(state)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "token-garden-save.json";
    a.click();
    URL.revokeObjectURL(url);
    toast("已导出 JSON 存档");
  });

  document.getElementById("file-import").addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      applyImport(state, importGarden(text));
      renderAll(state);
      persist(state);
      toast("存档导入成功");
    } catch (err) {
      toast(err instanceof Error ? err.message : "导入失败");
    }
  });

  document.getElementById("token-input").addEventListener("input", (event) => {
    state.tokenText = event.target.value;
  });
  document.getElementById("bpe-merges").addEventListener("change", (event) => {
    state.bpeMerges = clampInt(event.target.value, 1, 24, 6);
  });
  document.querySelectorAll("[data-sample]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.tokenText = TOKEN_LAB_SAMPLES[btn.dataset.sample];
      document.getElementById("token-input").value = state.tokenText;
      runTokenLab(state, 0);
    });
  });
  document.getElementById("btn-tokenize").addEventListener("click", () => runTokenLab(state, state.bpeMerges));
  document.getElementById("btn-bpe-next").addEventListener("click", () => {
    if (state.bpe.source !== (state.tokenText || "") || state.bpe.steps.length <= 1) {
      runTokenLab(state, state.bpeMerges);
    }
    if (state.bpeCursor >= state.bpe.steps.length - 1) {
      toast(state.bpe.merges.length ? "已经到达最后一次合并" : "当前文本没有可合并的高频词元对");
      renderTokens(state);
      return;
    }
    state.bpeCursor += 1;
    renderTokens(state);
    persist(state);
  });
  document.getElementById("btn-bpe-reset").addEventListener("click", () => {
    state.bpeCursor = 0;
    renderTokens(state);
  });

  document.getElementById("repr-input").addEventListener("input", (event) => {
    state.reprText = event.target.value;
  });
  document.getElementById("btn-repr").addEventListener("click", () => {
    renderRepr(state);
    persist(state);
  });

  document.getElementById("corpus-select").addEventListener("change", (event) => {
    state.corpusId = event.target.value;
  });
  document.getElementById("custom-corpus").addEventListener("input", (event) => {
    state.customText = event.target.value;
  });
  document.getElementById("btn-train-reset").addEventListener("click", () => {
    rebuildModel(state);
    renderTrain(state);
    persist(state);
    toast("已按当前语料重建教学模型");
  });
  document.getElementById("btn-train").addEventListener("click", () => startTraining(state));
  document.getElementById("btn-train-stop").addEventListener("click", () => {
    state.training = false;
    document.getElementById("train-status").textContent = `已暂停，共 ${state.trainSteps} 步。`;
  });

  document.getElementById("gen-prompt").addEventListener("input", (event) => {
    state.prompt = event.target.value;
    state.output = state.prompt;
    renderGeneration(state, rng);
  });
  bindSlider(state, rng, "temp-slider", "temp-value", "temperature", 2);
  bindSlider(state, rng, "topk-slider", "topk-value", "topK", 0);
  bindSlider(state, rng, "topp-slider", "topp-value", "topP", 2);
  document.getElementById("btn-step").addEventListener("click", () => {
    generateOnce(state, rng);
    persist(state);
  });
  document.getElementById("btn-stream").addEventListener("click", () => startGenerate(state, rng));
  document.getElementById("btn-stop-gen").addEventListener("click", () => {
    state.generating = false;
  });
  document.getElementById("btn-clear-gen").addEventListener("click", () => {
    state.output = state.prompt;
    renderGeneration(state, rng);
  });
}

function bindSlider(state, rng, sliderId, valueId, key, digits) {
  const slider = document.getElementById(sliderId);
  slider.addEventListener("input", () => {
    const value = Number(slider.value);
    state[key] = value;
    document.getElementById(valueId).textContent = digits ? value.toFixed(digits) : String(value);
    renderGeneration(state, rng);
    persist(state);
  });
}

function restore(state) {
  const raw = loadLocal();
  if (!raw) {
    document.getElementById("token-input").value = state.tokenText;
    document.getElementById("repr-input").value = state.reprText;
    document.getElementById("gen-prompt").value = state.prompt;
    runTokenLab(state, 0);
    return;
  }
  try {
    applyImport(state, importGarden(raw));
  } catch {
    /* 损坏存档时回到初始花园 */
  }
  document.getElementById("token-input").value = state.tokenText;
  document.getElementById("repr-input").value = state.reprText;
  document.getElementById("gen-prompt").value = state.prompt;
  document.getElementById("custom-corpus").value = state.customText;
  document.getElementById("corpus-select").value = state.corpusId;
  runTokenLab(state, 0);
}

function applyImport(state, data) {
  state.temperature = data.settings.temperature;
  state.topK = data.settings.topK;
  state.topP = data.settings.topP;
  if (TABS.includes(data.settings.activeTab)) state.tab = data.settings.activeTab;
  state.tokenizerVocab = data.tokenizer.vocab;
  state.corpusId = data.training.corpusId;
  state.customText = data.training.customText;
  state.losses = data.training.losses.slice();
  state.trainSteps = data.training.steps;
  state.lessons.completed = data.lessons.completed.slice();
  state.lessons.quiz = { ...data.lessons.quiz };
  state.lessons.current = data.lessons.current;
  state.prompt = data.generation.prompt || state.prompt;
  state.output = data.generation.output || state.prompt;
  if (data.model) {
    const model = createModel(data.model.config.vocabSize, data.model.config, data.model.seed);
    model.params = data.model.params;
    state.model = model;
    state.modelVocab = data.tokenizer.vocab;
    state.adam = createAdam(model.params, 0.035);
  }
}

function snapshot(state) {
  return exportGarden({
    settings: {
      temperature: state.temperature,
      topK: state.topK,
      topP: state.topP,
      activeTab: state.tab,
    },
    tokenizer: {
      mode: state.bpeCursor > 0 ? "bpe" : "char",
      merges: state.bpe.merges,
      vocab: state.modelVocab,
    },
    model: state.model,
    training: {
      corpusId: state.corpusId,
      customText: state.customText,
      losses: state.losses,
      steps: state.trainSteps,
    },
    lessons: state.lessons,
    generation: { prompt: state.prompt, output: state.output },
  });
}

function persist(state) {
  saveLocal(snapshot(state));
}

function renderAll(state) {
  document.getElementById("temp-slider").value = String(state.temperature);
  document.getElementById("topk-slider").value = String(state.topK);
  document.getElementById("topp-slider").value = String(state.topP);
  document.getElementById("temp-value").textContent = Number(state.temperature).toFixed(2);
  document.getElementById("topk-value").textContent = String(state.topK);
  document.getElementById("topp-value").textContent = Number(state.topP).toFixed(2);
  renderTabs(state);
  renderTokens(state);
  renderRepr(state);
  renderTrain(state);
  renderGeneration(state, createRng(7));
  renderLessons(state);
}

function renderTabs(state) {
  document.querySelectorAll("#tabs button").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === state.tab);
  });
  document.querySelectorAll("[data-panel]").forEach((panel) => {
    panel.classList.toggle("hidden", panel.dataset.panel !== state.tab);
  });
}

function runTokenLab(state, merges) {
  const text = state.tokenText || "";
  const count = merges == null ? state.bpeMerges : merges;
  state.bpe = trainBpe(text, count);
  state.bpeCursor = 0;
  state.tokenizerVocab = buildCharVocab([text || "花"]);
  renderTokens(state);
  persist(state);
}

function renderTokens(state) {
  const text = state.tokenText || "";
  const charVocab = buildCharVocab([text || "花"]);
  fillTokens(document.getElementById("char-tokens"), tokenizeCharacters(text, charVocab));

  const step = state.bpe.steps[state.bpeCursor] || state.bpe.steps[0];
  const merges = state.bpe.merges.slice(0, state.bpeCursor);
  const vocab = state.bpe.vocab;
  const tokens = step ? tokenizeBpe(text, merges, vocab) : [];
  fillTokens(document.getElementById("bpe-tokens"), tokens);

  const rules = document.getElementById("merge-rules");
  clear(rules);
  if (!state.bpe.merges.length) {
    rules.append(hint("还没有合并规则。先运行分词，再逐步合并。"));
  } else {
    state.bpe.merges.forEach((merge, index) => {
      const row = document.createElement("div");
      row.className = "chip";
      row.textContent = `规则 ${index + 1}：${visible(merge.left)} + ${visible(merge.right)} → ${visible(merge.merged)}（出现 ${merge.count} 次）`;
      if (index >= state.bpeCursor) row.style.opacity = "0.45";
      rules.append(row);
    });
  }

  const status = document.getElementById("bpe-status");
  if (!step || !step.merge) {
    status.textContent = `当前是字符序列，共 ${splitChars(text).length} 个词元。`;
  } else {
    status.textContent = `第 ${state.bpeCursor} 步合并 ${visible(step.merge.left)} + ${visible(step.merge.right)}，序列长度变为 ${step.tokens.length}。`;
  }
}

function fillTokens(root, items) {
  clear(root);
  if (!items.length) {
    root.append(hint("请输入文本。"));
    return;
  }
  for (const item of items) {
    const cell = document.createElement("div");
    cell.className = "token";
    const label = document.createElement("b");
    label.textContent = visible(item.token);
    const id = document.createElement("span");
    id.textContent = `#${item.id}`;
    cell.append(label, id);
    root.append(cell);
  }
}

function renderRepr(state) {
  ensureModelForText(state, state.reprText || "花园");
  const text = (state.reprText || "花园").slice(0, state.model.config.maxSeq);
  const ids = encodeChars(text, state.modelVocab).slice(0, state.model.config.maxSeq);
  if (!ids.length) return;
  const packed = embedSequence(ids, state.model.params.tokEmb, state.model.pe, state.model.config.vocabSize, state.model.config.dModel);
  const embedRoot = document.getElementById("embed-view");
  clear(embedRoot);
  ids.forEach((id, index) => {
    const wrap = document.createElement("div");
    const title = document.createElement("div");
    title.className = "hint";
    title.textContent = `位置 ${index} · ${visible(state.modelVocab.idToToken[id])} · 编号 ${id}`;
    const vec = document.createElement("div");
    vec.className = "vec";
    const values = packed.tokens.subarray(index * packed.dModel, (index + 1) * packed.dModel);
    let max = 0.0001;
    for (const v of values) max = Math.max(max, Math.abs(v));
    for (const v of values) {
      const bar = document.createElement("i");
      bar.style.height = `${Math.max(8, (Math.abs(v) / max) * 68)}px`;
      bar.title = v.toFixed(3);
      vec.append(bar);
    }
    wrap.append(title, vec);
    embedRoot.append(wrap);
  });

  drawPe(document.getElementById("pe-canvas"), sinusoidalTable(Math.max(ids.length, 8), state.model.config.dModel), Math.max(ids.length, 8), state.model.config.dModel);

  const forward = inspectForward(state.model, ids);
  drawHeatmap(state, text, ids, forward.attention);
}

function drawHeatmap(state, text, ids, weights) {
  const wrap = document.getElementById("heat-wrap");
  clear(wrap);
  const n = ids.length;
  const grid = document.createElement("div");
  grid.className = "heatmap";
  grid.style.gridTemplateColumns = `42px repeat(${n}, 42px)`;
  grid.append(labelCell(""));
  for (let j = 0; j < n; j += 1) grid.append(labelCell(visible(state.modelVocab.idToToken[ids[j]])));
  for (let i = 0; i < n; i += 1) {
    grid.append(labelCell(visible(state.modelVocab.idToToken[ids[i]])));
    for (let j = 0; j < n; j += 1) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "heat-cell";
      const masked = j > i;
      if (masked) {
        cell.classList.add("masked");
        cell.textContent = "遮";
        cell.disabled = true;
      } else {
        const w = weights[i][j];
        cell.style.background = heatColor(w);
        cell.textContent = w.toFixed(2);
        cell.addEventListener("click", () => {
          state.heatPick = { i, j, w };
          document.querySelectorAll(".heat-cell").forEach((el) => el.classList.remove("active"));
          cell.classList.add("active");
          const detail = document.getElementById("heat-detail");
          detail.textContent = `查询「${visible(state.modelVocab.idToToken[ids[i]])}」看向「${visible(state.modelVocab.idToToken[ids[j]])}」，权重 ${w.toFixed(4)}。未来位置不会出现在这里。`;
        });
      }
      grid.append(cell);
    }
  }
  wrap.append(grid);
}

function renderTrain(state) {
  drawLoss(document.getElementById("loss-chart"), state.losses);
  const status = document.getElementById("train-status");
  if (!state.trainSteps) status.textContent = "尚未训练。建议先重建模型，再开始训练。";
  else status.textContent = `已训练 ${state.trainSteps} 步，最近损失 ${lastLoss(state).toFixed(4)}。`;
}

function rebuildModel(state) {
  const text = currentCorpus(state);
  const vocab = buildCharVocab([text]);
  state.modelVocab = vocab;
  state.model = createModel(vocab.size, DEFAULT_MODEL_CONFIG, 11 + state.trainSteps);
  state.adam = createAdam(state.model.params, 0.035);
  state.losses = [];
  state.trainSteps = 0;
  state.training = false;
}

function startTraining(state) {
  if (state.training) return;
  if (!state.model || state.corpusId) {
    const text = currentCorpus(state);
    if (state.modelVocab.size < 5 || !corpusFits(state, text)) rebuildModel(state);
  }
  const text = currentCorpus(state);
  if (splitChars(text).length < 8) {
    toast("语料太短，请至少写 8 个字符");
    return;
  }
  const ids = encodeCorpus(text, state.modelVocab, true);
  const windows = makeWindows(ids, Math.min(16, state.model.config.maxSeq));
  if (!windows.length) {
    toast("无法从语料切出训练窗口");
    return;
  }
  state.training = true;
  const tick = () => {
    if (!state.training) {
      persist(state);
      return;
    }
    const batch = [];
    for (let i = 0; i < 5; i += 1) batch.push(windows[(state.trainSteps * 5 + i) % windows.length]);
    const loss = trainStep(state.model, batch, state.adam);
    state.trainSteps += 1;
    state.losses.push(loss);
    if (state.losses.length > 240) state.losses.shift();
    renderTrain(state);
    if (state.trainSteps % 8 === 0) {
      const evalLoss = evaluateLoss(state.model, windows.slice(0, 12));
      document.getElementById("train-status").textContent =
        `训练中 · 第 ${state.trainSteps} 步 · 窗口损失 ${loss.toFixed(4)} · 评估损失 ${evalLoss.toFixed(4)}`;
    }
    if (state.trainSteps >= 180) {
      state.training = false;
      persist(state);
      toast("本轮训练完成，可以去采样生成看看");
      return;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function renderGeneration(state, rng) {
  const out = document.getElementById("gen-output");
  out.textContent = state.output || "（还没有生成）";
  updateBars(state);
}

function updateBars(state) {
  const root = document.getElementById("prob-bars");
  clear(root);
  const ids = generationIds(state);
  if (!ids.length) {
    root.append(hint("请先输入开头，或先训练模型。"));
    return;
  }
  const logits = nextLogits(state.model, ids);
  const dist = applySamplingFilters(logits, {
    temperature: state.temperature,
    topK: state.topK,
    topP: state.topP,
  });
  const ranked = rankedCandidates(dist.filtered, state.modelVocab.idToToken, 10);
  for (const item of ranked) {
    const row = document.createElement("div");
    row.className = "bar-row";
    const name = document.createElement("span");
    name.textContent = visible(item.token);
    const track = document.createElement("div");
    track.className = "bar-track";
    const fill = document.createElement("div");
    fill.className = "bar-fill";
    fill.style.width = `${Math.max(2, item.p * 100)}%`;
    track.append(fill);
    const pct = document.createElement("span");
    pct.textContent = `${(item.p * 100).toFixed(1)}%`;
    row.append(name, track, pct);
    root.append(row);
  }
}

function generateOnce(state, rng) {
  const ids = generationIds(state);
  if (!ids.length) {
    toast("请先输入开头");
    return;
  }
  if (ids.length >= state.model.config.maxSeq + 8) {
    state.generating = false;
    toast("已达到教学模型的演示长度");
    return;
  }
  const logits = nextLogits(state.model, ids);
  const sample = sampleNextToken(
    logits,
    { temperature: state.temperature, topK: state.topK, topP: state.topP },
    rng,
  );
  const token = state.modelVocab.idToToken[sample.id] || "";
  if (token === "<eos>" || token === "<pad>" || token === "<bos>") {
    state.generating = false;
    toast("模型走到了结束符");
    renderGeneration(state, rng);
    return;
  }
  const piece = token === "<unk>" ? "" : token;
  state.output += piece;
  renderGeneration(state, rng);
}

function startGenerate(state, rng) {
  if (state.generating) return;
  state.generating = true;
  const tick = () => {
    if (!state.generating) return;
    generateOnce(state, rng);
    if (state.generating) setTimeout(tick, 180);
  };
  tick();
}

function renderLessons(state) {
  const nav = document.getElementById("lesson-nav");
  clear(nav);
  for (const lesson of LESSONS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = lesson.id === state.lessons.current ? "" : "secondary";
    btn.textContent = state.lessons.completed.includes(lesson.id) ? `${lesson.title} ✓` : lesson.title;
    btn.addEventListener("click", () => {
      state.lessons.current = lesson.id;
      renderLessons(state);
      persist(state);
    });
    nav.append(btn);
  }

  const lesson = lessonById(state.lessons.current);
  const body = document.getElementById("lesson-body");
  clear(body);
  const title = document.createElement("h3");
  title.textContent = lesson.title;
  const summary = document.createElement("p");
  summary.textContent = lesson.summary;
  body.append(title, summary);
  for (const para of lesson.body) {
    const p = document.createElement("p");
    p.textContent = para;
    body.append(p);
  }
  const practice = document.createElement("p");
  practice.className = "hint";
  practice.textContent = `动手：${lesson.practice}`;
  body.append(practice);

  lesson.quiz.forEach((question) => {
    const box = document.createElement("div");
    box.className = "quiz";
    const prompt = document.createElement("p");
    prompt.textContent = question.prompt;
    const row = document.createElement("div");
    row.className = "choice-row";
    question.choices.forEach((choice, index) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice";
      btn.textContent = choice;
      if (state.lessons.answers[question.id] === index) btn.classList.add("picked");
      btn.addEventListener("click", () => {
        state.lessons.answers[question.id] = index;
        renderLessons(state);
      });
      row.append(btn);
    });
    box.append(prompt, row);
    if (state.lessons.quiz[question.id] === true || state.lessons.quiz[question.id] === false) {
      const note = document.createElement("p");
      note.className = state.lessons.quiz[question.id] ? "ok" : "bad";
      note.textContent = question.explain;
      box.append(note);
    }
    body.append(box);
  });

  const submit = document.createElement("button");
  submit.type = "button";
  submit.textContent = "提交本课小测";
  submit.addEventListener("click", () => {
    const graded = gradeQuiz(lesson, state.lessons.answers);
    for (const item of graded.results) state.lessons.quiz[item.id] = item.correct;
    if (graded.passed && !state.lessons.completed.includes(lesson.id)) {
      state.lessons.completed.push(lesson.id);
      toast("本课通过，花圃又亮了一盏灯");
    } else if (!graded.passed) {
      toast("还有题目需要再想想");
    }
    renderLessons(state);
    persist(state);
  });
  body.append(submit);
}

function generationIds(state) {
  const text = state.output || state.prompt || "";
  const ids = encodeChars(text, state.modelVocab);
  return [BOS_ID, ...ids].slice(-state.model.config.maxSeq);
}

function encodeChars(text, vocab) {
  return splitChars(text).map((ch) => (vocab.tokenToId.has(ch) ? vocab.tokenToId.get(ch) : 3));
}

function ensureModelForText(state, text) {
  for (const ch of splitChars(text)) {
    if (!state.modelVocab.tokenToId.has(ch)) {
      const merged = uniqueText([text, currentCorpus(state), ...state.modelVocab.idToToken]);
      const vocab = buildCharVocab([merged]);
      const old = state.model;
      const model = createModel(vocab.size, old.config, old.seed);
      copyOverlappingEmbeddings(old, model, state.modelVocab, vocab);
      state.model = model;
      state.modelVocab = vocab;
      state.adam = createAdam(model.params, 0.035);
      break;
    }
  }
}

function copyOverlappingEmbeddings(oldModel, newModel, oldVocab, newVocab) {
  const D = newModel.config.dModel;
  for (const [token, newId] of newVocab.tokenToId.entries()) {
    if (!oldVocab.tokenToId.has(token)) continue;
    const oldId = oldVocab.tokenToId.get(token);
    for (let i = 0; i < D; i += 1) {
      newModel.params.tokEmb[newId * D + i] = oldModel.params.tokEmb[oldId * D + i];
    }
  }
}

function currentCorpus(state) {
  if (state.corpusId === "custom") return state.customText || "";
  return getCorpus(state.corpusId).text;
}

function corpusFits(state, text) {
  for (const ch of splitChars(text)) {
    if (!state.modelVocab.tokenToId.has(ch)) return false;
  }
  return true;
}

function uniqueText(parts) {
  return parts.join("");
}

function drawPe(canvas, table, rows, cols) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const cw = w / cols;
  const ch = h / rows;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const v = table[r * cols + c];
      ctx.fillStyle = heatColor((v + 1) / 2);
      ctx.fillRect(c * cw, r * ch, cw - 1, ch - 1);
    }
  }
}

function drawLoss(canvas, losses) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "rgba(8,6,20,0.2)";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.beginPath();
  ctx.moveTo(36, 12);
  ctx.lineTo(36, h - 24);
  ctx.lineTo(w - 10, h - 24);
  ctx.stroke();
  if (losses.length < 2) return;
  const max = Math.max(...losses, 0.1);
  const min = Math.min(...losses, 0);
  ctx.strokeStyle = "#f4a8c4";
  ctx.lineWidth = 2;
  ctx.beginPath();
  losses.forEach((loss, i) => {
    const x = 36 + (i / (losses.length - 1)) * (w - 52);
    const y = 16 + (1 - (loss - min) / (max - min + 1e-6)) * (h - 48);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function heatColor(value) {
  const t = Math.max(0, Math.min(1, value));
  const r = Math.round(80 + 160 * t);
  const g = Math.round(180 - 40 * t);
  const b = Math.round(150 + 40 * (1 - t));
  return `rgb(${r},${g},${b})`;
}

function labelCell(text) {
  const cell = document.createElement("div");
  cell.className = "heat-label";
  cell.textContent = text;
  return cell;
}

function visible(token) {
  if (token === " ") return "␣";
  if (token === "\n") return "↵";
  return token;
}

function hint(text) {
  const p = document.createElement("p");
  p.className = "hint";
  p.textContent = text;
  return p;
}

function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function lastLoss(state) {
  return state.losses.length ? state.losses[state.losses.length - 1] : 0;
}

function clampInt(value, lo, hi, fallback) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
}

function toast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 2200);
}
