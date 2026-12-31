import {
  COLORS,
  COLOR_LABELS,
  DIR_LABELS,
  SIZE,
  applyMove,
  cloneRobots,
  cloneWalls,
  createEmptyWalls,
  findRobot,
  isOuterWall,
  isSolved,
  normalizePuzzle,
  parsePuzzleJSON,
  robotAt,
  serializePuzzle,
  toggleWall,
  validatePuzzleShape,
} from "./engine.js";
import { generatePuzzle } from "./generator.js";
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  resetHistory,
  undoHistory,
} from "./history.js";
import { CURATED_PUZZLES, getPuzzleById } from "./puzzles.js";
import { createRenderer } from "./render.js";
import { nextHint, solve } from "./solver.js";
import { getBest, loadProgress, puzzleKey, recordBest, saveProgress } from "./storage.js";

const canvas = document.getElementById("board");
const renderer = createRenderer(canvas);

const ui = {
  modeCampaign: document.getElementById("mode-campaign"),
  modeSeed: document.getElementById("mode-seed"),
  modeEditor: document.getElementById("mode-editor"),
  puzzleList: document.getElementById("puzzle-list"),
  puzzleTitle: document.getElementById("puzzle-title"),
  puzzleBlurb: document.getElementById("puzzle-blurb"),
  moveCount: document.getElementById("move-count"),
  parCount: document.getElementById("par-count"),
  bestCount: document.getElementById("best-count"),
  status: document.getElementById("status-line"),
  seedInput: document.getElementById("seed-input"),
  seedPanel: document.getElementById("seed-panel"),
  editorPanel: document.getElementById("editor-panel"),
  campaignPanel: document.getElementById("campaign-panel"),
  robotButtons: [...document.querySelectorAll("[data-robot]")],
  dirButtons: [...document.querySelectorAll("[data-dir]")],
  undoBtn: document.getElementById("btn-undo"),
  redoBtn: document.getElementById("btn-redo"),
  resetBtn: document.getElementById("btn-reset"),
  hintBtn: document.getElementById("btn-hint"),
  replayBtn: document.getElementById("btn-replay"),
  applyHintBtn: document.getElementById("btn-apply-hint"),
  exportBtn: document.getElementById("btn-export"),
  importBtn: document.getElementById("btn-import"),
  importFile: document.getElementById("import-file"),
  jsonBox: document.getElementById("json-box"),
  generateBtn: document.getElementById("btn-generate"),
  randomSeedBtn: document.getElementById("btn-random-seed"),
  editorToolButtons: [...document.querySelectorAll("[data-tool]")],
  editorPlayBtn: document.getElementById("btn-editor-play"),
  editorClearBtn: document.getElementById("btn-editor-clear"),
  targetColor: document.getElementById("target-color"),
  winBanner: document.getElementById("win-banner"),
  winText: document.getElementById("win-text"),
  nextBtn: document.getElementById("btn-next"),
  helpBtn: document.getElementById("btn-help"),
  helpDialog: document.getElementById("help-dialog"),
  closeHelp: document.getElementById("btn-close-help"),
};

const progress = loadProgress();

const game = {
  mode: "campaign",
  puzzle: null,
  robots: [],
  startRobots: [],
  selected: 0,
  moves: 0,
  history: null,
  trail: null,
  hint: null,
  anim: null,
  busy: false,
  pulse: 0,
  editorTool: "wall",
  editorHover: null,
  replaying: false,
};

function setStatus(text) {
  ui.status.textContent = text;
}

function currentPuzzleKey() {
  return puzzleKey(game.puzzle);
}

function refreshStats() {
  ui.moveCount.textContent = String(game.moves);
  ui.parCount.textContent = game.puzzle?.par != null ? String(game.puzzle.par) : "—";
  const best = getBest(progress, currentPuzzleKey());
  ui.bestCount.textContent = best == null ? "—" : String(best);
  ui.undoBtn.disabled = !canUndo(game.history) || game.busy;
  ui.redoBtn.disabled = !canRedo(game.history) || game.busy;
  ui.hintBtn.disabled = game.busy || game.replaying;
  ui.replayBtn.disabled = game.busy || game.replaying;
  ui.applyHintBtn.disabled = !game.hint || game.busy;
  ui.robotButtons.forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.robot) === game.selected);
  });
}

function loadPuzzle(raw, { keepMode = false } = {}) {
  const puzzle = normalizePuzzle(raw);
  if (puzzle.par == null) {
    const result = solve(puzzle.walls, puzzle.robots, puzzle.target);
    puzzle.par = result.found ? result.par : null;
  }
  game.puzzle = puzzle;
  game.robots = cloneRobots(puzzle.robots);
  game.startRobots = cloneRobots(puzzle.robots);
  game.history = createHistory(game.robots);
  game.selected = findRobot(game.robots, puzzle.target.color);
  if (game.selected < 0) game.selected = 0;
  game.moves = 0;
  game.trail = null;
  game.hint = null;
  game.anim = null;
  game.busy = false;
  game.replaying = false;
  ui.winBanner.hidden = true;
  ui.puzzleTitle.textContent = puzzle.name;
  ui.puzzleBlurb.textContent = puzzle.blurb || "把目标颜色的机器人送到发光格，步数越少越好。";
  if (!keepMode) highlightPuzzleList();
  refreshStats();
  setStatus("点选机器人，再用方向键、滑动或方向盘移动。");
  draw();
}

function highlightPuzzleList() {
  [...ui.puzzleList.querySelectorAll("button")].forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.id) === game.puzzle.id);
  });
}

function draw() {
  renderer.draw({
    walls: game.puzzle.walls,
    robots: game.robots,
    target: game.puzzle.target,
    selected: game.selected,
    trail: game.trail,
    hint: game.hint,
    anim: game.anim,
    pulse: game.pulse,
    editorHover: game.mode === "editor" ? game.editorHover : null,
  });
}

function animateSlide(result) {
  return new Promise((resolve) => {
    const path = result.path;
    const duration = Math.max(180, path.length * 70);
    const start = performance.now();
    const from = renderer.cellCenter(path[0].x, path[0].y);
    game.busy = true;
    refreshStats();

    function frame(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      const dist = eased * (path.length - 1);
      const i = Math.min(path.length - 2, Math.floor(dist));
      const local = dist - i;
      const a = renderer.cellCenter(path[i].x, path[i].y);
      const b = renderer.cellCenter(path[i + 1].x, path[i + 1].y);
      game.anim = {
        robotIndex: result.robotIndex,
        x: a.x + (b.x - a.x) * local,
        y: a.y + (b.y - a.y) * local,
      };
      draw();
      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        game.anim = null;
        game.busy = false;
        resolve();
      }
    }
    game.anim = { robotIndex: result.robotIndex, x: from.x, y: from.y };
    requestAnimationFrame(frame);
  });
}

async function tryMove(dir, { record = true } = {}) {
  if (game.busy || game.mode === "editor" || game.replaying) return false;
  const result = applyMove(game.puzzle.walls, game.robots, {
    robot: game.selected,
    dir,
  });
  if (!result) {
    setStatus("这台机器人在该方向无法移动。");
    return false;
  }
  game.hint = null;
  await animateSlide(result);
  game.robots = result.robots;
  game.trail = { color: result.color, path: result.path };
  if (record) {
    pushHistory(game.history, game.robots);
    game.moves += 1;
  }
  refreshStats();
  draw();
  if (isSolved(game.robots, game.puzzle.target)) {
    onWin();
  } else {
    setStatus(`${COLOR_LABELS[result.color]}机向${DIR_LABELS[dir]}滑行了 ${result.path.length - 1} 格。`);
  }
  return true;
}

function onWin() {
  const improved = recordBest(progress, currentPuzzleKey(), game.moves);
  const par = game.puzzle.par;
  const optimal = par != null && game.moves <= par;
  ui.winBanner.hidden = false;
  ui.winText.textContent = optimal
    ? `完美！${game.moves} 步完成，达到最优解 ${par}。`
    : `完成！用了 ${game.moves} 步${par != null ? `，最优解是 ${par}` : ""}。`;
  if (improved) ui.winText.textContent += " 已刷新最佳成绩。";
  setStatus("目标机器人已停在发光格上。");
  refreshStats();
}

function undo() {
  if (game.busy || game.replaying) return;
  const robots = undoHistory(game.history);
  if (!robots) return;
  game.robots = robots;
  game.moves = Math.max(0, game.moves - 1);
  game.trail = null;
  game.hint = null;
  ui.winBanner.hidden = true;
  refreshStats();
  draw();
  setStatus("已撤销上一步。");
}

function redo() {
  if (game.busy || game.replaying) return;
  const robots = redoHistory(game.history);
  if (!robots) return;
  game.robots = robots;
  game.moves += 1;
  game.trail = null;
  game.hint = null;
  refreshStats();
  draw();
  if (isSolved(game.robots, game.puzzle.target)) onWin();
  else setStatus("已重做一步。");
}

function resetBoard() {
  if (game.busy) return;
  game.robots = resetHistory(game.history, game.startRobots);
  game.moves = 0;
  game.trail = null;
  game.hint = null;
  game.replaying = false;
  ui.winBanner.hidden = true;
  refreshStats();
  draw();
  setStatus("棋盘已重置。");
}

function showHint() {
  if (game.busy || game.mode === "editor") return;
  const hint = nextHint(game.puzzle.walls, game.robots, game.puzzle.target);
  if (!hint) {
    setStatus(isSolved(game.robots, game.puzzle.target) ? "已经完成了。" : "当前局面没有找到可行提示。");
    return;
  }
  game.hint = hint;
  game.selected = hint.robot;
  refreshStats();
  draw();
  setStatus(`提示：将${COLOR_LABELS[hint.color]}机向${DIR_LABELS[hint.dir]}滑动。`);
}

async function applyHint() {
  if (!game.hint) showHint();
  if (!game.hint) return;
  game.selected = game.hint.robot;
  await tryMove(game.hint.dir);
}

async function replaySolution() {
  if (game.busy || game.mode === "editor") return;
  const result = solve(game.puzzle.walls, game.robots, game.puzzle.target);
  if (!result.found) {
    setStatus("当前局面无解，无法演示。");
    return;
  }
  if (result.moves.length === 0) {
    setStatus("已经停在目标上。");
    return;
  }
  game.replaying = true;
  refreshStats();
  setStatus(`正在演示从当前局面出发的最优解，共 ${result.par} 步。`);
  for (const move of result.moves) {
    game.selected = move.robot;
    const slid = applyMove(game.puzzle.walls, game.robots, move);
    if (!slid) break;
    await animateSlide(slid);
    game.robots = slid.robots;
    game.trail = { color: slid.color, path: slid.path };
    pushHistory(game.history, game.robots);
    game.moves += 1;
    refreshStats();
    draw();
    await wait(160);
  }
  game.replaying = false;
  refreshStats();
  if (isSolved(game.robots, game.puzzle.target)) onWin();
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function setMode(mode) {
  game.mode = mode;
  ui.modeCampaign.classList.toggle("active", mode === "campaign");
  ui.modeSeed.classList.toggle("active", mode === "seed");
  ui.modeEditor.classList.toggle("active", mode === "editor");
  ui.campaignPanel.hidden = mode !== "campaign";
  ui.seedPanel.hidden = mode !== "seed";
  ui.editorPanel.hidden = mode !== "editor";
  if (mode === "campaign") {
    loadPuzzle(getPuzzleById(progress.lastPuzzleId || 1));
  } else if (mode === "seed") {
    ui.seedInput.value = progress.lastSeed || "ricochet";
    generateFromSeed(ui.seedInput.value);
  } else {
    startEditor();
  }
}

function generateFromSeed(seed) {
  try {
    setStatus("正在生成可解棋局…");
    const puzzle = generatePuzzle(seed);
    progress.lastSeed = String(seed);
    saveProgress(progress);
    loadPuzzle(puzzle, { keepMode: true });
    setStatus(`种子 ${seed} 已生成，最优步数 ${puzzle.par}。`);
  } catch (err) {
    setStatus(err.message || "生成失败，请换一个种子。");
  }
}

function startEditor() {
  const draft = progress.customDraft
    ? normalizePuzzle(progress.customDraft)
    : normalizePuzzle({
        name: "自编棋局",
        blurb: "在编辑器里布置墙壁、机器人与目标，然后开始试玩。",
        walls: createEmptyWalls(),
        robots: [
          { color: "red", x: 0, y: 0 },
          { color: "blue", x: 7, y: 3 },
          { color: "green", x: 0, y: 7 },
          { color: "yellow", x: 7, y: 7 },
        ],
        target: { color: "red", x: 7, y: 0 },
      });
  loadPuzzle(draft, { keepMode: true });
  setStatus("编辑模式：点格子边缘画墙，或选择工具后点格子放置。");
}

function persistDraft() {
  progress.customDraft = serializePuzzle(game.puzzle);
  saveProgress(progress);
}

function handleEditorPointer(hit) {
  const edge = renderer.nearestEdge(hit.gx, hit.gy);
  game.editorHover = edge;
  return edge;
}

function applyEditorClick(edge) {
  if (!edge) return;
  if (game.editorTool === "wall") {
    if (edge.type !== "wall") {
      setStatus("请点击格子边缘来切换墙壁。");
      return;
    }
    if (isOuterWall(edge.kind, edge.x, edge.y)) {
      setStatus("外墙不可拆除。");
      return;
    }
    toggleWall(game.puzzle.walls, edge.kind, edge.x, edge.y);
    persistDraft();
    draw();
    return;
  }
  const x = edge.type === "cell"
    ? edge.x
    : Math.min(SIZE - 1, Math.max(0, edge.kind === "v" ? edge.x - (edge.x === SIZE ? 1 : 0) : edge.x));
  const y = edge.type === "cell"
    ? edge.y
    : Math.min(SIZE - 1, Math.max(0, edge.kind === "h" ? edge.y - (edge.y === SIZE ? 1 : 0) : edge.y));
  if (game.editorTool === "goal") {
    game.puzzle.target.x = x;
    game.puzzle.target.y = y;
    persistDraft();
    draw();
    setStatus(`目标已放到 (${x + 1}, ${y + 1})。`);
    return;
  }
  if (COLORS.includes(game.editorTool)) {
    const occupant = robotAt(game.robots, x, y);
    const index = findRobot(game.robots, game.editorTool);
    if (occupant !== -1 && occupant !== index) {
      setStatus("该格已有其他机器人。");
      return;
    }
    game.robots[index] = { color: game.editorTool, x, y };
    game.puzzle.robots = cloneRobots(game.robots);
    persistDraft();
    draw();
    setStatus(`${COLOR_LABELS[game.editorTool]}机已放到 (${x + 1}, ${y + 1})。`);
  }
}

function playEditorBoard() {
  const puzzle = normalizePuzzle({
    ...game.puzzle,
    robots: cloneRobots(game.robots),
    walls: cloneWalls(game.puzzle.walls),
    name: "自编棋局",
  });
  const shape = validatePuzzleShape(puzzle);
  if (!shape.ok) {
    setStatus(shape.errors[0]);
    return;
  }
  const result = solve(puzzle.walls, puzzle.robots, puzzle.target);
  if (!result.found) {
    setStatus("这盘棋目前无解，请调整墙壁或目标后再试玩。");
    return;
  }
  puzzle.par = result.par;
  puzzle.blurb = `自编棋局，BFS 最优解为 ${result.par} 步。`;
  game.mode = "play-custom";
  ui.editorPanel.hidden = true;
  loadPuzzle(puzzle, { keepMode: true });
  setStatus(`开始试玩自编棋局，最优解 ${result.par} 步。`);
}

function exportJSON() {
  const payload = serializePuzzle({
    ...game.puzzle,
    robots: cloneRobots(game.mode === "editor" ? game.robots : game.startRobots),
  });
  const text = JSON.stringify(payload, null, 2);
  ui.jsonBox.value = text;
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "ricochet-grid-puzzle.json";
  a.click();
  URL.revokeObjectURL(url);
  setStatus("棋局 JSON 已导出。");
}

function importJSON(text) {
  const parsed = parsePuzzleJSON(text);
  if (!parsed.ok) {
    setStatus(parsed.errors[0] || "导入失败。");
    return;
  }
  const result = solve(parsed.puzzle.walls, parsed.puzzle.robots, parsed.puzzle.target);
  if (!result.found) {
    setStatus("导入的棋局无解，已拒绝载入。");
    return;
  }
  parsed.puzzle.par = result.par;
  parsed.puzzle.name = parsed.puzzle.name || "导入棋局";
  game.mode = "play-custom";
  loadPuzzle(parsed.puzzle, { keepMode: true });
  setStatus(`导入成功，最优解 ${result.par} 步。`);
}

function buildPuzzleList() {
  ui.puzzleList.innerHTML = "";
  CURATED_PUZZLES.forEach((puzzle) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.id = String(puzzle.id);
    btn.innerHTML = `<span>${puzzle.id}. ${puzzle.name}</span><small>最优 ${puzzle.par}</small>`;
    btn.addEventListener("click", () => {
      progress.lastPuzzleId = puzzle.id;
      saveProgress(progress);
      loadPuzzle(puzzle);
    });
    ui.puzzleList.appendChild(btn);
  });
}

function bindPointer() {
  let start = null;
  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    const hit = renderer.hitTest(ev.clientX, ev.clientY);
    start = { ...hit, t: Date.now() };
    if (game.mode === "editor") {
      handleEditorPointer(hit);
      draw();
      return;
    }
    const cx = Math.floor(hit.gx);
    const cy = Math.floor(hit.gy);
    const index = robotAt(game.robots, cx, cy);
    if (index !== -1) {
      game.selected = index;
      refreshStats();
      draw();
    }
  });
  canvas.addEventListener("pointermove", (ev) => {
    if (game.mode !== "editor") return;
    const hit = renderer.hitTest(ev.clientX, ev.clientY);
    handleEditorPointer(hit);
    draw();
  });
  canvas.addEventListener("pointerup", (ev) => {
    const hit = renderer.hitTest(ev.clientX, ev.clientY);
    if (game.mode === "editor") {
      applyEditorClick(renderer.nearestEdge(hit.gx, hit.gy));
      start = null;
      return;
    }
    if (!start) return;
    const dx = hit.x - start.x;
    const dy = hit.y - start.y;
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);
    if (Math.max(adx, ady) > 28) {
      const dir = adx > ady ? (dx > 0 ? "E" : "W") : dy > 0 ? "S" : "N";
      tryMove(dir);
    }
    start = null;
  });
}

function bindUI() {
  ui.modeCampaign.addEventListener("click", () => setMode("campaign"));
  ui.modeSeed.addEventListener("click", () => setMode("seed"));
  ui.modeEditor.addEventListener("click", () => setMode("editor"));
  ui.undoBtn.addEventListener("click", undo);
  ui.redoBtn.addEventListener("click", redo);
  ui.resetBtn.addEventListener("click", resetBoard);
  ui.hintBtn.addEventListener("click", showHint);
  ui.applyHintBtn.addEventListener("click", applyHint);
  ui.replayBtn.addEventListener("click", replaySolution);
  ui.exportBtn.addEventListener("click", exportJSON);
  ui.importBtn.addEventListener("click", () => {
    if (ui.jsonBox.value.trim()) importJSON(ui.jsonBox.value);
    else ui.importFile.click();
  });
  ui.importFile.addEventListener("change", async () => {
    const file = ui.importFile.files?.[0];
    if (!file) return;
    importJSON(await file.text());
    ui.importFile.value = "";
  });
  ui.generateBtn.addEventListener("click", () => generateFromSeed(ui.seedInput.value.trim() || "ricochet"));
  ui.randomSeedBtn.addEventListener("click", () => {
    const seed = `rg-${Math.floor(Math.random() * 1e9).toString(36)}`;
    ui.seedInput.value = seed;
    generateFromSeed(seed);
  });
  ui.editorPlayBtn.addEventListener("click", playEditorBoard);
  ui.editorClearBtn.addEventListener("click", () => {
    progress.customDraft = null;
    saveProgress(progress);
    startEditor();
  });
  ui.targetColor.addEventListener("change", () => {
    game.puzzle.target.color = ui.targetColor.value;
    persistDraft();
    draw();
  });
  ui.nextBtn.addEventListener("click", () => {
    if (game.mode === "campaign" && game.puzzle.id && game.puzzle.id < CURATED_PUZZLES.length) {
      const next = getPuzzleById(game.puzzle.id + 1);
      progress.lastPuzzleId = next.id;
      saveProgress(progress);
      loadPuzzle(next);
    } else if (game.mode === "seed") {
      ui.randomSeedBtn.click();
    } else {
      ui.winBanner.hidden = true;
    }
  });
  ui.helpBtn.addEventListener("click", () => ui.helpDialog.showModal());
  ui.closeHelp.addEventListener("click", () => ui.helpDialog.close());
  ui.robotButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      game.selected = Number(btn.dataset.robot);
      refreshStats();
      draw();
    });
  });
  ui.dirButtons.forEach((btn) => {
    btn.addEventListener("click", () => tryMove(btn.dataset.dir));
  });
  ui.editorToolButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      game.editorTool = btn.dataset.tool;
      ui.editorToolButtons.forEach((b) => b.classList.toggle("active", b === btn));
    });
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement || ev.target instanceof HTMLSelectElement) {
      return;
    }
    const dirMap = { ArrowUp: "N", ArrowRight: "E", ArrowDown: "S", ArrowLeft: "W" };
    if (dirMap[ev.key]) {
      ev.preventDefault();
      tryMove(dirMap[ev.key]);
    } else if (ev.key === "z" && (ev.metaKey || ev.ctrlKey)) {
      ev.preventDefault();
      if (ev.shiftKey) redo();
      else undo();
    } else if (ev.key === "y" && (ev.metaKey || ev.ctrlKey)) {
      ev.preventDefault();
      redo();
    } else if (["1", "2", "3", "4"].includes(ev.key)) {
      game.selected = Number(ev.key) - 1;
      refreshStats();
      draw();
    }
  });

  window.addEventListener("resize", () => {
    renderer.resize();
    draw();
  });
  window.addEventListener("load", () => {
    renderer.resize();
    draw();
  });
  if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(() => {
      renderer.resize();
      draw();
    });
    observer.observe(canvas);
  }
}

function loop(now) {
  game.pulse = now / 280;
  if (!game.anim) draw();
  requestAnimationFrame(loop);
}

buildPuzzleList();
bindPointer();
bindUI();
setMode("campaign");
requestAnimationFrame(loop);
