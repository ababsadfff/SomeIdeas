import {
  createPlayState,
  parseDisplay,
  playCard,
  previewDigits,
  clampMask,
} from "./engine.js";
import { generateDaily, generatePuzzle } from "./generator.js";
import { History } from "./history.js";
import { LEVELS, getLevel, nextLevelId } from "./levels.js";
import { paintAmbient, renderDigitRow, segmentSvg } from "./render.js";
import { todaySeed } from "./rng.js";
import { nextHint, solveLevel } from "./solver.js";
import {
  exportLevel,
  importLevel,
  loadProgress,
  saveProgress,
  validateLevel,
} from "./storage.js";

const app = document.querySelector("#app");
const ambient = document.querySelector("#ambient");
const helpDialog = document.querySelector("#help-dialog");

const ui = {
  screen: "home",
  progress: loadProgress(),
  level: null,
  play: null,
  history: null,
  hint: null,
  previewCard: null,
  message: "",
  editor: blankEditor(),
  dailySeed: todaySeed(),
  customSeed: todaySeed(),
};

function blankEditor() {
  return {
    name: "自制光年",
    blurb: "在工坊里点亮或熄灭每一段。",
    start: parseDisplay("2026"),
    target: parseDisplay("2028"),
    par: 3,
    allowMulti: false,
    cards: [
      { id: "c1", op: "OR", mask: 0x02, uses: 2, name: "OR 点亮 b" },
      { id: "c2", op: "XOR", mask: 0x40, uses: 2, name: "XOR 翻转 g" },
    ],
    jsonText: "",
    report: "",
  };
}

function persist() {
  ui.progress = saveProgress(ui.progress);
}

function applyTheme() {
  document.body.classList.toggle("theme-green", ui.progress.theme === "green");
  document.querySelector("#btn-theme").textContent =
    ui.progress.theme === "green" ? "琥珀金" : "磷光绿";
  resizeAmbient();
}

function resizeAmbient() {
  ambient.width = window.innerWidth;
  ambient.height = window.innerHeight;
  paintAmbient(ambient, ui.progress.theme);
}

function setScreen(screen) {
  ui.screen = screen;
  ui.hint = null;
  ui.previewCard = null;
  ui.message = "";
  render();
}

function startLevel(level, source = "campaign") {
  const checked = validateLevel(level);
  if (!checked.ok) {
    ui.message = checked.error;
    render();
    return;
  }
  ui.level = { ...checked.level, source };
  ui.play = createPlayState(ui.level);
  ui.history = new History(ui.play);
  ui.progress.lastLevel = ui.level.id;
  persist();
  setScreen("play");
}

function currentPreview() {
  if (!ui.previewCard || !ui.play) return null;
  return previewDigits(ui.play, ui.level, ui.previewCard);
}

function refreshPlayPreview() {
  const bank = document.querySelector("#current-bank");
  if (!bank || !ui.play) return;
  renderDigitRow(bank, ui.play.digits, {
    selected: ui.play.selected,
    preview: currentPreview(),
  });
  bank.querySelectorAll("[data-digit]").forEach((digitBtn) => {
    digitBtn.addEventListener("click", () => toggleDigit(Number(digitBtn.dataset.digit)));
  });
}

function commitPlay(next) {
  ui.play = next;
  ui.history.push(next);
  ui.hint = null;
  if (next.solved) onSolved();
  render();
}

function onSolved() {
  const key = String(ui.level.id);
  if (ui.level.source === "daily") {
    ui.progress.daily[ui.dailySeed] = {
      moves: ui.play.moves,
      solved: true,
    };
  } else if (ui.level.source === "campaign") {
    const prev = ui.progress.completed[key];
    if (!prev || ui.play.moves < prev.moves) {
      ui.progress.completed[key] = { moves: ui.play.moves };
    }
  }
  persist();
}

function toggleDigit(index) {
  if (!ui.play || ui.play.solved || ui.play.failed) return;
  const selected = new Set(ui.play.selected);
  if (ui.level.allowMulti) {
    if (selected.has(index)) selected.delete(index);
    else selected.add(index);
  } else {
    selected.clear();
    selected.add(index);
  }
  ui.play = { ...ui.play, selected: [...selected].sort((a, b) => a - b) };
  render();
}

function useCard(cardId) {
  const result = playCard(ui.play, ui.level, cardId, ui.play.selected);
  if (!result.ok) {
    ui.message = result.reason;
    render();
    return;
  }
  ui.message = "";
  commitPlay(result.state);
}

function undo() {
  if (!ui.history?.canUndo()) return;
  ui.play = ui.history.undo();
  ui.hint = null;
  render();
}

function redo() {
  if (!ui.history?.canRedo()) return;
  ui.play = ui.history.redo();
  ui.hint = null;
  render();
}

function resetPlay() {
  ui.play = createPlayState(ui.level);
  ui.history.reset(ui.play);
  ui.hint = null;
  ui.message = "";
  render();
}

function showHint() {
  const result = nextHint(ui.level, ui.play);
  if (!result.hint) {
    ui.message = result.truncated ? "搜索空间过大，暂时给不出提示。" : "当前局面在剩余步数内无解。";
    ui.hint = null;
  } else {
    ui.hint = result.hint;
    const names = result.hint.targets.map((i) => i + 1).join("、");
    const card = ui.play.cards.find((item) => item.id === result.hint.cardId);
    ui.message = `最优提示：对第 ${names} 位使用「${card?.name || result.hint.cardId}」，此后最短还需 ${result.optimal} 步。`;
    ui.play = { ...ui.play, selected: [...result.hint.targets] };
  }
  render();
}

function starsFor(levelId) {
  return ui.progress.completed[String(levelId)] ? "★" : "☆";
}

function renderHome() {
  const done = Object.keys(ui.progress.completed).length;
  app.innerHTML = `
    <section class="hero">
      <h1>把发光的年份，一笔一笔改写回去</h1>
      <p>每一位数码管都是 7 位掩码。你要用逻辑运算卡点亮、遮罩、翻转或移位，在步数耗尽前抵达目标年份或密码。</p>
      <div class="home-leds" id="home-leds"></div>
      <div class="home-grid">
        <button class="home-card" data-go="levels"><strong>战役关卡</strong><span class="muted">15 关递进，已点亮 ${done} / 15</span></button>
        <button class="home-card" data-go="daily"><strong>每日种子挑战</strong><span class="muted">今日种子 ${ui.dailySeed}</span></button>
        <button class="home-card" data-go="editor"><strong>关卡工坊</strong><span class="muted">自制、校验、导入导出 JSON</span></button>
        <button class="home-card" data-go="continue"><strong>继续上次</strong><span class="muted">从第 ${ui.progress.lastLevel || 1} 关接着改写</span></button>
      </div>
    </section>
  `;
  renderDigitRow(document.querySelector("#home-leds"), parseDisplay("2026"));
}

function renderLevels() {
  app.innerHTML = `
    <section class="panel">
      <div class="toolbar">
        <button class="ghost" data-go="home">返回</button>
        <h2>战役关卡</h2>
      </div>
      <div class="level-grid">
        ${LEVELS.map(
          (level) => `
          <button class="level-tile ${ui.progress.completed[String(level.id)] ? "done" : ""}" data-level="${level.id}">
            <small>第 ${level.id} 关 · ${starsFor(level.id)}</small>
            <strong>${level.name}</strong>
            <div class="muted">${level.start} → ${typeof level.target === "string" ? level.target : "光纹"}</div>
          </button>`,
        ).join("")}
      </div>
    </section>
  `;
}

function renderDaily() {
  const daily = generateDaily(ui.dailySeed);
  const custom = generatePuzzle(ui.customSeed);
  const dailyDone = ui.progress.daily[ui.dailySeed];
  app.innerHTML = `
    <section class="panel">
      <div class="toolbar">
        <button class="ghost" data-go="home">返回</button>
        <h2>每日种子挑战</h2>
      </div>
      <p class="blurb">同一日期会生成同一题。生成器先正向走子，再用 BFS 确认最优步数。</p>
      <div class="stats">
        <div class="stat">今日 <b>${ui.dailySeed}</b></div>
        <div class="stat">最优 <b>${daily.optimal ?? "?"}</b></div>
        <div class="stat">上限 <b>${daily.par}</b></div>
        <div class="stat">${dailyDone?.solved ? "今日已完成" : "尚未完成"}</div>
      </div>
      <div class="toolbar" style="margin-top:12px">
        <button class="primary" id="play-daily">开始今日挑战</button>
      </div>
      <div class="field" style="margin-top:16px">
        <label>自定义种子</label>
        <input id="seed-input" value="${ui.customSeed}" />
      </div>
      <button class="ghost" id="play-seed">用该种子开局（最优 ${custom.optimal ?? "?"} 步）</button>
    </section>
  `;
}

function cardMask(card) {
  if (card.op === "NOT") return 0x7f;
  if (card.op === "SHIFT") return card.dir === "left" ? 0x2a : 0x54;
  return card.mask ?? 0;
}

function renderPlay() {
  const preview = currentPreview();
  const target = parseDisplay(ui.level.target);
  const budget = ui.level.par - ui.play.moves;
  app.innerHTML = `
    <section class="panel">
      <div class="toolbar">
        <button class="ghost" data-go="${ui.level.source === "daily" ? "daily" : ui.level.source === "custom" ? "editor" : "levels"}">返回</button>
        <h2>${ui.level.name}</h2>
        <span class="chip">${ui.level.allowMulti ? "可多选" : "单选一位"}</span>
      </div>
      <p class="blurb">${ui.level.blurb || ""}</p>
      <div class="play-layout">
        <div class="stage">
          <div class="panel" style="margin:0">
            <div class="muted">当前显示</div>
            <div class="led-bank" id="current-bank"></div>
          </div>
          <div class="panel" style="margin:0">
            <div class="muted">目标光年 / 密码</div>
            <div class="target-bank" id="target-bank"></div>
          </div>
          <div class="stats">
            <div class="stat">已走 <b>${ui.play.moves}</b></div>
            <div class="stat">剩余 <b>${budget}</b></div>
            <div class="stat">上限 <b>${ui.level.par}</b></div>
          </div>
          ${ui.play.solved ? `<div class="banner ok">改写成功。用了 ${ui.play.moves} 步。</div>` : ""}
          ${ui.play.failed ? `<div class="banner bad">步数用尽，光年没有对齐。</div>` : ""}
          ${ui.message ? `<div class="banner">${ui.message}</div>` : ""}
        </div>
        <div class="side">
          <div class="toolbar">
            <button class="ghost" id="btn-undo">撤销</button>
            <button class="ghost" id="btn-redo">重做</button>
            <button class="ghost" id="btn-reset">重开</button>
            <button class="primary" id="btn-hint">最优提示</button>
          </div>
          <div class="card-grid" id="card-grid">
            ${ui.play.cards
              .map(
                (card) => `
              <button class="op-card ${ui.hint?.cardId === card.id ? "hint" : ""}" data-card="${card.id}" ${card.remaining <= 0 || ui.play.solved || ui.play.failed ? "disabled" : ""}>
                <div class="meta"><span>${card.op}</span><span>剩 ${card.remaining === Infinity ? "∞" : card.remaining}</span></div>
                <strong>${card.name}</strong>
                ${segmentSvg(cardMask(card), { size: "sm" })}
              </button>`,
              )
              .join("")}
          </div>
          ${
            ui.play.solved && ui.level.source === "campaign" && nextLevelId(ui.level.id)
              ? `<button class="primary" id="btn-next">下一关</button>`
              : ""
          }
        </div>
      </div>
    </section>
  `;
  renderDigitRow(document.querySelector("#current-bank"), ui.play.digits, {
    selected: ui.play.selected,
    preview,
  });
  renderDigitRow(document.querySelector("#target-bank"), target, { size: "md" });
}

function renderEditor() {
  const ed = ui.editor;
  app.innerHTML = `
    <section class="panel">
      <div class="toolbar">
        <button class="ghost" data-go="home">返回</button>
        <h2>关卡工坊</h2>
      </div>
      <div class="editor-grid">
        <div>
          <div class="field"><label>名称</label><input id="ed-name" value="${ed.name}" /></div>
          <div class="field"><label>简介</label><input id="ed-blurb" value="${ed.blurb}" /></div>
          <div class="field"><label>步数上限</label><input id="ed-par" type="number" min="1" max="20" value="${ed.par}" /></div>
          <label class="checkline"><input id="ed-multi" type="checkbox" ${ed.allowMulti ? "checked" : ""} /> 允许多选</label>
          <p class="muted">点击段位即可点亮或熄灭。</p>
          <div class="muted">起始显示</div>
          <div class="led-bank" id="ed-start"></div>
          <div class="muted" style="margin-top:10px">目标显示</div>
          <div class="target-bank" id="ed-target"></div>
        </div>
        <div>
          <div class="toolbar">
            <button class="ghost" id="ed-add-card">添加操作卡</button>
            <button class="ghost" id="ed-solve">BFS 校验</button>
            <button class="primary" id="ed-play">试玩</button>
          </div>
          <div id="ed-cards"></div>
          <div class="toolbar">
            <button class="ghost" id="ed-export">导出 JSON</button>
            <button class="ghost" id="ed-import">导入 JSON</button>
            <button class="ghost" id="ed-save">保存到本地</button>
          </div>
          <textarea id="ed-json">${ed.jsonText}</textarea>
          ${ed.report ? `<div class="banner">${ed.report}</div>` : ""}
          <div class="muted" style="margin-top:10px">已保存 ${ui.progress.customLevels.length} 个自制关卡</div>
          <div class="level-grid" style="margin-top:8px">
            ${ui.progress.customLevels
              .map(
                (level, i) =>
                  `<button class="level-tile" data-custom="${i}"><strong>${level.name}</strong><small>上限 ${level.par}</small></button>`,
              )
              .join("")}
          </div>
        </div>
      </div>
    </section>
  `;
  renderEditableBank("#ed-start", ed.start, "start");
  renderEditableBank("#ed-target", ed.target, "target");
  renderEditorCards();
}

function renderEditableBank(selector, masks, which) {
  const root = document.querySelector(selector);
  renderDigitRow(root, masks, { editable: true });
  root.querySelectorAll(".digit-btn").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      const seg = event.target.closest("[data-seg]");
      const index = Number(btn.dataset.digit);
      if (!seg) return;
      event.preventDefault();
      const bit = 1 << Number(seg.dataset.seg);
      ui.editor[which][index] = clampMask(ui.editor[which][index] ^ bit);
      render();
    });
  });
}

function renderEditorCards() {
  const root = document.querySelector("#ed-cards");
  root.innerHTML = ui.editor.cards
    .map(
      (card, i) => `
      <div class="editor-card">
        <div class="row">
          <select data-card-op="${i}">
            ${["OR", "AND", "XOR", "NOT", "SHIFT"].map((op) => `<option ${card.op === op ? "selected" : ""}>${op}</option>`).join("")}
          </select>
          <input data-card-uses="${i}" type="number" min="1" max="20" value="${card.uses}" />
          <button class="danger" data-card-del="${i}">删除</button>
        </div>
        ${
          card.op === "SHIFT"
            ? `<select data-card-dir="${i}"><option value="left" ${card.dir === "left" ? "selected" : ""}>左移</option><option value="right" ${card.dir === "right" ? "selected" : ""}>右移</option></select>`
            : card.op === "NOT"
              ? `<div class="muted">取反无需掩码</div>`
              : `<div class="mask-picks">${["a", "b", "c", "d", "e", "f", "g"]
                  .map(
                    (name, bit) =>
                      `<label><input type="checkbox" data-card-mask="${i}" data-bit="${bit}" ${card.mask & (1 << bit) ? "checked" : ""}/> ${name}</label>`,
                  )
                  .join("")}</div>`
        }
      </div>`,
    )
    .join("");
}

function collectEditorLevel() {
  return {
    id: `custom-${Date.now()}`,
    name: ui.editor.name,
    blurb: ui.editor.blurb,
    start: [...ui.editor.start],
    target: [...ui.editor.target],
    par: Number(ui.editor.par),
    allowMulti: ui.editor.allowMulti,
    cards: ui.editor.cards.map((card, i) => ({ ...card, id: card.id || `c${i + 1}` })),
  };
}

function render() {
  applyTheme();
  if (ui.screen === "home") renderHome();
  else if (ui.screen === "levels") renderLevels();
  else if (ui.screen === "daily") renderDaily();
  else if (ui.screen === "play") renderPlay();
  else if (ui.screen === "editor") renderEditor();
  bindScreen();
}

function bindScreen() {
  app.querySelectorAll("[data-go]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const go = btn.dataset.go;
      if (go === "continue") {
        const level = getLevel(ui.progress.lastLevel) || LEVELS[0];
        startLevel(level, "campaign");
        return;
      }
      setScreen(go);
    });
  });
  app.querySelectorAll("[data-level]").forEach((btn) => {
    btn.addEventListener("click", () => startLevel(getLevel(btn.dataset.level), "campaign"));
  });
  app.querySelectorAll("[data-custom]").forEach((btn) => {
    btn.addEventListener("click", () => startLevel(ui.progress.customLevels[Number(btn.dataset.custom)], "custom"));
  });

  if (ui.screen === "daily") {
    document.querySelector("#play-daily")?.addEventListener("click", () => {
      startLevel(generateDaily(ui.dailySeed), "daily");
    });
    document.querySelector("#play-seed")?.addEventListener("click", () => {
      ui.customSeed = document.querySelector("#seed-input").value.trim() || todaySeed();
      startLevel(generatePuzzle(ui.customSeed), "seed");
    });
  }

  if (ui.screen === "play") {
    document.querySelectorAll("#current-bank [data-digit]").forEach((btn) => {
      btn.addEventListener("click", () => toggleDigit(Number(btn.dataset.digit)));
    });
    document.querySelectorAll("[data-card]").forEach((btn) => {
      const cardId = btn.dataset.card;
      btn.addEventListener("click", () => useCard(cardId));
      const showPreview = () => {
        ui.previewCard = cardId;
        refreshPlayPreview();
      };
      const hidePreview = () => {
        ui.previewCard = null;
        refreshPlayPreview();
      };
      btn.addEventListener("mouseenter", showPreview);
      btn.addEventListener("mouseleave", hidePreview);
      btn.addEventListener("focus", showPreview);
      btn.addEventListener("blur", hidePreview);
      btn.addEventListener("pointerdown", showPreview);
    });
    document.querySelector("#btn-undo")?.addEventListener("click", undo);
    document.querySelector("#btn-redo")?.addEventListener("click", redo);
    document.querySelector("#btn-reset")?.addEventListener("click", resetPlay);
    document.querySelector("#btn-hint")?.addEventListener("click", showHint);
    document.querySelector("#btn-next")?.addEventListener("click", () => {
      const next = getLevel(nextLevelId(ui.level.id));
      if (next) startLevel(next, "campaign");
    });
  }

  if (ui.screen === "editor") bindEditor();
}

function bindEditor() {
  const syncMeta = () => {
    ui.editor.name = document.querySelector("#ed-name").value;
    ui.editor.blurb = document.querySelector("#ed-blurb").value;
    ui.editor.par = Number(document.querySelector("#ed-par").value);
    ui.editor.allowMulti = document.querySelector("#ed-multi").checked;
    ui.editor.jsonText = document.querySelector("#ed-json").value;
  };
  ["#ed-name", "#ed-blurb", "#ed-par", "#ed-multi", "#ed-json"].forEach((sel) => {
    document.querySelector(sel)?.addEventListener("change", syncMeta);
  });
  document.querySelector("#ed-add-card")?.addEventListener("click", () => {
    syncMeta();
    ui.editor.cards.push({ id: `c${ui.editor.cards.length + 1}`, op: "XOR", mask: 0x40, uses: 2, name: "XOR 翻转 g" });
    render();
  });
  document.querySelectorAll("[data-card-op]").forEach((el) => {
    el.addEventListener("change", () => {
      syncMeta();
      const card = ui.editor.cards[Number(el.dataset.cardOp)];
      card.op = el.value;
      if (card.op === "SHIFT") card.dir = card.dir || "left";
      if (["OR", "AND", "XOR"].includes(card.op) && card.mask == null) card.mask = 0x40;
      render();
    });
  });
  document.querySelectorAll("[data-card-uses]").forEach((el) => {
    el.addEventListener("change", () => {
      ui.editor.cards[Number(el.dataset.cardUses)].uses = Number(el.value);
    });
  });
  document.querySelectorAll("[data-card-dir]").forEach((el) => {
    el.addEventListener("change", () => {
      ui.editor.cards[Number(el.dataset.cardDir)].dir = el.value;
    });
  });
  document.querySelectorAll("[data-card-mask]").forEach((el) => {
    el.addEventListener("change", () => {
      const card = ui.editor.cards[Number(el.dataset.cardMask)];
      const bit = 1 << Number(el.dataset.bit);
      card.mask = el.checked ? card.mask | bit : card.mask & ~bit;
    });
  });
  document.querySelectorAll("[data-card-del]").forEach((el) => {
    el.addEventListener("click", () => {
      syncMeta();
      ui.editor.cards.splice(Number(el.dataset.cardDel), 1);
      render();
    });
  });
  document.querySelector("#ed-solve")?.addEventListener("click", () => {
    syncMeta();
    const checked = validateLevel(collectEditorLevel());
    if (!checked.ok) {
      ui.editor.report = checked.error;
      render();
      return;
    }
    const solved = solveLevel(checked.level);
    ui.editor.report = solved.solvable
      ? `可解，最优 ${solved.optimal} 步，上限 ${checked.level.par}。`
      : "在当前上限内无解。";
    render();
  });
  document.querySelector("#ed-play")?.addEventListener("click", () => {
    syncMeta();
    startLevel(collectEditorLevel(), "custom");
  });
  document.querySelector("#ed-export")?.addEventListener("click", () => {
    syncMeta();
    try {
      ui.editor.jsonText = exportLevel(collectEditorLevel());
      ui.editor.report = "已导出到下方文本框。";
    } catch (error) {
      ui.editor.report = error.message;
    }
    render();
  });
  document.querySelector("#ed-import")?.addEventListener("click", () => {
    syncMeta();
    const imported = importLevel(ui.editor.jsonText);
    if (!imported.ok) {
      ui.editor.report = imported.error;
      render();
      return;
    }
    ui.editor = {
      ...ui.editor,
      ...imported.level,
      start: parseDisplay(imported.level.start),
      target: parseDisplay(imported.level.target),
      jsonText: ui.editor.jsonText,
      report: "导入成功。",
    };
    render();
  });
  document.querySelector("#ed-save")?.addEventListener("click", () => {
    syncMeta();
    const checked = validateLevel(collectEditorLevel());
    if (!checked.ok) {
      ui.editor.report = checked.error;
      render();
      return;
    }
    ui.progress.customLevels.push(checked.level);
    persist();
    ui.editor.report = "已保存到本地。";
    render();
  });
}

document.querySelector("#btn-home").addEventListener("click", () => setScreen("home"));
document.querySelector("#btn-help").addEventListener("click", () => helpDialog.showModal());
document.querySelector("#btn-theme").addEventListener("click", () => {
  ui.progress.theme = ui.progress.theme === "green" ? "amber" : "green";
  persist();
  render();
});

window.addEventListener("resize", resizeAmbient);
window.addEventListener("keydown", (event) => {
  if (ui.screen !== "play") return;
  if (event.key >= "1" && event.key <= "4") toggleDigit(Number(event.key) - 1);
  if (event.key === "z" || event.key === "Z") undo();
  if (event.key === "y" || event.key === "Y") redo();
  if (event.key === "h" || event.key === "H") showHint();
  if (event.key === "r" || event.key === "R") resetPlay();
});

applyTheme();
render();
