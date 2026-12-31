import { emptyMarks, emptyValues, hydratePuzzle, WHITE } from "./board.js";
import { analyzeRun } from "./combinations.js";
import { detectConflicts, isComplete } from "./conflicts.js";
import { generateByDifficulty, generateDailyPuzzle, generatePuzzle } from "./generator.js";
import { findHint } from "./hints.js";
import { formatDateKey } from "./rng.js";
import { exportGame, importGame } from "./serialize.js";
import { formatDuration, loadStore, recordWin, saveStore } from "./storage.js";
import { isSolvedGrid } from "./solver.js";

const boardEl = document.getElementById("board");
const helperEl = document.getElementById("helper");
const helperLead = document.getElementById("helper-lead");
const hintText = document.getElementById("hint-text");
const statusLine = document.getElementById("status-line");
const timerEl = document.getElementById("timer");
const bestEl = document.getElementById("best-time");
const streakEl = document.getElementById("streak");
const seedInput = document.getElementById("seed-input");
const toastEl = document.getElementById("toast");
const winModal = document.getElementById("win-modal");
const winText = document.getElementById("win-text");
const fileInput = document.getElementById("file-input");

const store = loadStore();

const state = {
  puzzle: null,
  values: null,
  marks: null,
  selected: null,
  pencil: false,
  elapsedMs: 0,
  running: false,
  completed: false,
  hintsUsed: 0,
  hintCell: null,
  undo: [],
  redo: [],
  tick: null,
};

function toast(message) {
  toastEl.hidden = false;
  toastEl.textContent = message;
  clearTimeout(toast.tid);
  toast.tid = setTimeout(() => {
    toastEl.hidden = true;
  }, 2200);
}

function snapshot() {
  return {
    values: state.values.map((row) => row.slice()),
    marks: state.marks.map((row) => row.slice()),
  };
}

function restore(snap) {
  state.values = snap.values.map((row) => row.slice());
  state.marks = snap.marks.map((row) => row.slice());
}

function pushUndo() {
  state.undo.push(snapshot());
  if (state.undo.length > 200) state.undo.shift();
  state.redo = [];
}

function persist() {
  if (!state.puzzle) return;
  store.current = exportGame(state);
  saveStore(store);
}

function currentBestKey() {
  return state.puzzle?.dateKey ? "daily" : state.puzzle?.difficulty;
}

function refreshMeta() {
  timerEl.textContent = formatDuration(state.elapsedMs);
  const best = store.bestTimes[currentBestKey()];
  bestEl.textContent = best == null ? "--:--" : formatDuration(best);
  streakEl.textContent = String(store.daily.streak || 0);
  document.querySelectorAll("[data-diff]").forEach((btn) => {
    btn.classList.toggle("is-on", btn.dataset.diff === state.puzzle?.difficulty && !state.puzzle?.dateKey);
  });
  document.getElementById("btn-pencil").classList.toggle("is-on", state.pencil);
}

function startTimer() {
  if (state.tick) clearInterval(state.tick);
  state.running = !state.completed;
  let last = Date.now();
  state.tick = setInterval(() => {
    if (!state.running || state.completed) return;
    const now = Date.now();
    state.elapsedMs += now - last;
    last = now;
    timerEl.textContent = formatDuration(state.elapsedMs);
  }, 250);
}

function selectCell(r, c) {
  state.selected = { r, c };
  state.hintCell = null;
  render();
}

function relatedSet() {
  const set = new Set();
  if (!state.selected || !state.puzzle) return set;
  const { r, c } = state.selected;
  if (state.puzzle.kind[r][c] === WHITE) {
    for (const cell of state.puzzle.runs[state.puzzle.hIndex[r][c]].cells) set.add(`${cell.r},${cell.c}`);
    for (const cell of state.puzzle.runs[state.puzzle.vIndex[r][c]].cells) set.add(`${cell.r},${cell.c}`);
  } else {
    for (const run of state.puzzle.runs) {
      if (run.clue.r === r && run.clue.c === c) {
        set.add(`${r},${c}`);
        for (const cell of run.cells) set.add(`${cell.r},${cell.c}`);
      }
    }
  }
  return set;
}

function renderBoard() {
  const puzzle = state.puzzle;
  const size = puzzle.size;
  const conflicts = detectConflicts(puzzle, state.values);
  const related = relatedSet();
  boardEl.style.gridTemplateColumns = `repeat(${size}, var(--cell))`;
  boardEl.innerHTML = "";
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "cell";
      cell.dataset.r = String(r);
      cell.dataset.c = String(c);
      const selected = state.selected && state.selected.r === r && state.selected.c === c;
      if (selected) cell.classList.add("selected");
      if (related.has(`${r},${c}`)) cell.classList.add("related");
      if (state.hintCell && state.hintCell.r === r && state.hintCell.c === c) cell.classList.add("hint");
      if (puzzle.kind[r][c] !== WHITE) {
        cell.classList.add("black");
        const clue = puzzle.clues[r][c];
        if (clue.down) {
          const span = document.createElement("span");
          span.className = "down";
          span.textContent = String(clue.down);
          cell.appendChild(span);
        }
        if (clue.right) {
          const span = document.createElement("span");
          span.className = "right";
          span.textContent = String(clue.right);
          cell.appendChild(span);
        }
      } else {
        cell.classList.add("white");
        if (conflicts.cells[r][c]) cell.classList.add("conflict");
        const value = state.values[r][c];
        if (value) {
          const digit = document.createElement("span");
          digit.className = "digit";
          digit.textContent = String(value);
          cell.appendChild(digit);
        } else if (state.marks[r][c]) {
          const marks = document.createElement("div");
          marks.className = "marks";
          for (let d = 1; d <= 9; d += 1) {
            const bit = document.createElement("span");
            bit.textContent = state.marks[r][c] & (1 << d) ? String(d) : "";
            marks.appendChild(bit);
          }
          cell.appendChild(marks);
        }
      }
      cell.addEventListener("click", () => selectCell(r, c));
      boardEl.appendChild(cell);
    }
  }
  const n = conflicts.conflictCount;
  statusLine.textContent = state.completed
    ? "此局已解，墨迹已干。"
    : n
      ? `发现 ${n} 处冲突：段内重复或和值越界已用朱砂标出。`
      : "点选白格，填入 1–9。同一段内数字不可重复。";
}

function renderCombo(analysis) {
  const wrap = document.createElement("div");
  wrap.className = "combo-block";
  const title = document.createElement("h3");
  const dir = analysis.dir === "h" ? "横向" : "纵向";
  title.textContent = `${dir} ${analysis.length} 格 · 和 ${analysis.sum} · 剩余 ${analysis.remainingCount} 组`;
  wrap.appendChild(title);
  const list = document.createElement("div");
  list.className = "combo-list";
  for (const item of analysis.combinations) {
    const chip = document.createElement("span");
    chip.className = `combo${item.ruledOut ? " ruled" : ""}`;
    chip.textContent = item.label;
    list.appendChild(chip);
  }
  wrap.appendChild(list);
  return wrap;
}

function renderHelper() {
  helperEl.innerHTML = "";
  if (!state.selected || !state.puzzle) {
    helperLead.textContent = "点选线索或白格，查看横纵两向的合法组合。";
    return;
  }
  const { r, c } = state.selected;
  const runs = [];
  if (state.puzzle.kind[r][c] === WHITE) {
    runs.push(state.puzzle.runs[state.puzzle.hIndex[r][c]]);
    runs.push(state.puzzle.runs[state.puzzle.vIndex[r][c]]);
    helperLead.textContent = `第 ${r + 1} 行第 ${c + 1} 列，交叉的两段组合如下。已排除的组合被划去。`;
  } else {
    for (const run of state.puzzle.runs) {
      if (run.clue.r === r && run.clue.c === c) runs.push(run);
    }
    helperLead.textContent = runs.length
      ? "此线索对应的段落组合如下。已排除的组合被划去。"
      : "这是空白墨格，没有对应段落。";
  }
  for (const run of runs) helperEl.appendChild(renderCombo(analyzeRun(run, state.values)));
}

function render() {
  if (!state.puzzle) return;
  renderBoard();
  renderHelper();
  refreshMeta();
}

function maybeWin() {
  if (state.completed) return;
  if (!isComplete(state.puzzle, state.values)) return;
  if (!isSolvedGrid(state.puzzle, state.values)) return;
  state.completed = true;
  state.running = false;
  recordWin(store, {
    difficulty: state.puzzle.difficulty,
    dateKey: state.puzzle.dateKey,
    elapsedMs: state.elapsedMs,
  });
  persist();
  winText.textContent = `用时 ${formatDuration(state.elapsedMs)}。最佳 ${formatDuration(store.bestTimes[currentBestKey()])}。`;
  winModal.hidden = false;
  render();
}

function applyDigit(digit) {
  if (!state.selected || !state.puzzle || state.completed) return;
  const { r, c } = state.selected;
  if (state.puzzle.kind[r][c] !== WHITE) return;
  pushUndo();
  if (digit === 0) {
    state.values[r][c] = 0;
    state.marks[r][c] = 0;
  } else if (state.pencil) {
    state.marks[r][c] ^= 1 << digit;
    state.values[r][c] = 0;
  } else {
    state.values[r][c] = state.values[r][c] === digit ? 0 : digit;
    state.marks[r][c] = 0;
  }
  persist();
  render();
  maybeWin();
}

function moveSelection(dr, dc) {
  if (!state.puzzle) return;
  const size = state.puzzle.size;
  let r = state.selected?.r ?? 1;
  let c = state.selected?.c ?? 1;
  for (let i = 0; i < size * size; i += 1) {
    r = (r + dr + size) % size;
    c = (c + dc + size) % size;
    if (state.puzzle.kind[r][c] === WHITE) {
      selectCell(r, c);
      return;
    }
  }
}

function loadPuzzle(puzzle, restored = null) {
  state.puzzle = puzzle.runs ? puzzle : hydratePuzzle(puzzle);
  state.values = restored?.values ?? emptyValues(state.puzzle.size);
  state.marks = restored?.marks ?? emptyMarks(state.puzzle.size);
  state.elapsedMs = restored?.elapsedMs ?? 0;
  state.pencil = restored?.pencil ?? false;
  state.completed = restored?.completed ?? false;
  state.hintsUsed = restored?.hintsUsed ?? 0;
  state.undo = [];
  state.redo = [];
  state.selected = state.puzzle.whites[0] ?? { r: 1, c: 1 };
  state.hintCell = null;
  seedInput.value = state.puzzle.seed;
  hintText.textContent = "需要时再取一条推理，不会直接填完整盘。";
  winModal.hidden = true;
  store.stats.started += 1;
  persist();
  startTimer();
  render();
}

function newGame(difficulty, seed) {
  statusLine.textContent = "正在锻出唯一解的棋盘…";
  try {
    const puzzle = seed
      ? generatePuzzle({ difficulty, seed })
      : generateByDifficulty(difficulty);
    loadPuzzle(puzzle);
  } catch (err) {
    toast(err.message || "出题失败");
    if (state.puzzle) render();
  }
}

function undo() {
  if (!state.undo.length) return;
  state.redo.push(snapshot());
  restore(state.undo.pop());
  persist();
  render();
}

function redo() {
  if (!state.redo.length) return;
  state.undo.push(snapshot());
  restore(state.redo.pop());
  persist();
  render();
}

function download(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function exportPng() {
  const puzzle = state.puzzle;
  const size = puzzle.size;
  const cell = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size * cell;
  canvas.height = size * cell;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#1c1914";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const x = c * cell;
      const y = r * cell;
      if (puzzle.kind[r][c] !== WHITE) {
        ctx.fillStyle = "#1c1914";
        ctx.fillRect(x, y, cell, cell);
        ctx.strokeStyle = "#c4b59a";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + cell, y + cell);
        ctx.stroke();
        ctx.fillStyle = "#f4ead6";
        ctx.font = "16px serif";
        if (puzzle.clues[r][c].right) ctx.fillText(String(puzzle.clues[r][c].right), x + 36, y + 20);
        if (puzzle.clues[r][c].down) ctx.fillText(String(puzzle.clues[r][c].down), x + 6, y + 56);
      } else {
        ctx.fillStyle = "#f7f0e0";
        ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        if (state.values[r][c]) {
          ctx.fillStyle = "#1c1914";
          ctx.font = "32px serif";
          ctx.fillText(String(state.values[r][c]), x + 22, y + 42);
        }
      }
    }
  }
  canvas.toBlob((blob) => download(`kakuro-forge-${puzzle.seed}.png`, blob));
}

document.querySelectorAll("[data-diff]").forEach((btn) => {
  btn.addEventListener("click", () => newGame(btn.dataset.diff, seedInput.value.trim() || undefined));
});

document.getElementById("btn-new").addEventListener("click", () => {
  const difficulty = state.puzzle?.difficulty || "standard";
  newGame(difficulty, seedInput.value.trim() || undefined);
});

document.getElementById("btn-daily").addEventListener("click", () => {
  const key = formatDateKey();
  loadPuzzle(generateDailyPuzzle(key));
  toast(`每日一题 ${key}`);
});

document.getElementById("btn-pencil").addEventListener("click", () => {
  state.pencil = !state.pencil;
  persist();
  refreshMeta();
});

document.getElementById("btn-undo").addEventListener("click", undo);
document.getElementById("btn-redo").addEventListener("click", redo);
document.getElementById("btn-erase").addEventListener("click", () => applyDigit(0));
document.getElementById("btn-hint").addEventListener("click", () => {
  const hint = findHint(state.puzzle, state.values);
  hintText.textContent = `${hint.title}：${hint.reason}`;
  if (hint.r != null) {
    state.selected = { r: hint.r, c: hint.c };
    state.hintCell = { r: hint.r, c: hint.c };
    state.hintsUsed += 1;
    persist();
    render();
  }
});
document.getElementById("btn-save").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(exportGame(state), null, 2)], { type: "application/json" });
  download(`kakuro-forge-${state.puzzle.seed}.json`, blob);
});
document.getElementById("btn-load").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", async () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  try {
    const restored = importGame(await file.text());
    loadPuzzle(restored.puzzle, restored);
    toast("存档已展开");
  } catch (err) {
    toast(err.message || "无法读取存档");
  }
  fileInput.value = "";
});
document.getElementById("btn-png").addEventListener("click", exportPng);
document.getElementById("btn-print").addEventListener("click", () => window.print());
document.getElementById("btn-win-close").addEventListener("click", () => {
  winModal.hidden = true;
});

document.querySelectorAll(".numpad [data-digit]").forEach((btn) => {
  btn.addEventListener("click", () => applyDigit(Number(btn.dataset.digit)));
});

window.addEventListener("keydown", (event) => {
  if (event.target instanceof HTMLInputElement) return;
  if (event.key >= "1" && event.key <= "9") applyDigit(Number(event.key));
  else if (event.key === "0" || event.key === "Backspace" || event.key === "Delete") applyDigit(0);
  else if (event.key === "ArrowUp") { event.preventDefault(); moveSelection(-1, 0); }
  else if (event.key === "ArrowDown") { event.preventDefault(); moveSelection(1, 0); }
  else if (event.key === "ArrowLeft") { event.preventDefault(); moveSelection(0, -1); }
  else if (event.key === "ArrowRight") { event.preventDefault(); moveSelection(0, 1); }
  else if (event.key === "n" || event.key === "N" || event.key === "p" || event.key === "P") {
    state.pencil = !state.pencil;
    refreshMeta();
  } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
  } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
    event.preventDefault();
    redo();
  } else if (event.key === "h" || event.key === "H") {
    document.getElementById("btn-hint").click();
  }
});

function boot() {
  refreshMeta();
  if (store.current) {
    try {
      const restored = importGame(store.current);
      loadPuzzle(restored.puzzle, restored);
      toast("已回到上次的纸页");
      return;
    } catch {
      // 旧档损坏则重新开局
    }
  }
  newGame("standard");
}

boot();
