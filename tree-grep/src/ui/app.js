import { jsonToTree, runQuery } from "../engine/index.js";
import { CHEATSHEET, PRESETS } from "../presets.js";
import { createGraphView } from "./graph-view.js";
import { loadLastState, loadSavedQueries, removeSavedQuery, saveLastState, saveQuery } from "./storage.js";
import { defaultCollapsed, expandAncestors, renderTreeView } from "./tree-view.js";

const els = {
  presetList: document.getElementById("preset-list"),
  presetHint: document.getElementById("preset-hint"),
  queryInput: document.getElementById("query-input"),
  queryStatus: document.getElementById("query-status"),
  cheatsheet: document.getElementById("cheatsheet"),
  treeView: document.getElementById("tree-view"),
  graphView: document.getElementById("graph-view"),
  matchCount: document.getElementById("match-count"),
  matchList: document.getElementById("match-list"),
  traceList: document.getElementById("trace-list"),
  savedList: document.getElementById("saved-list"),
  jsonModal: document.getElementById("json-modal"),
  jsonInput: document.getElementById("json-input"),
  jsonError: document.getElementById("json-error"),
  viewTabs: document.getElementById("view-tabs"),
};

const graph = createGraphView(els.graphView);

const state = {
  presetId: PRESETS[0].id,
  customData: null,
  customName: "自定义 JSON",
  tree: null,
  query: PRESETS[0].query,
  result: null,
  collapsed: new Set(),
  selectedId: null,
  matchedIds: [],
  pathIds: [],
  saved: loadSavedQueries(),
};

function currentSource() {
  if (state.customData) {
    return { data: state.customData, rootName: "根", title: state.customName, hint: "已载入自定义 JSON，可立即查询。" };
  }
  return PRESETS.find((item) => item.id === state.presetId) || PRESETS[0];
}

function persist() {
  saveLastState({
    presetId: state.presetId,
    query: state.query,
    customData: state.customData,
  });
}

function setStatus(text, isError = false) {
  els.queryStatus.textContent = text;
  els.queryStatus.classList.toggle("is-error", isError);
}

function rebuildTree() {
  const source = currentSource();
  state.tree = jsonToTree(source.data, { rootName: source.rootName });
  state.collapsed = defaultCollapsed(state.tree, 2);
  state.selectedId = state.tree.root.id;
  els.presetHint.textContent = source.hint;
}

function renderPresets() {
  els.presetList.replaceChildren();
  for (const preset of PRESETS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "preset-chip";
    button.textContent = preset.title;
    if (!state.customData && preset.id === state.presetId) button.classList.add("is-active");
    button.addEventListener("click", () => {
      state.customData = null;
      state.presetId = preset.id;
      state.query = preset.query;
      els.queryInput.value = preset.query;
      rebuildTree();
      runLiveQuery();
      renderPresets();
      persist();
    });
    els.presetList.append(button);
  }
  if (state.customData) {
    const custom = document.createElement("button");
    custom.type = "button";
    custom.className = "preset-chip is-active";
    custom.textContent = "自定义 JSON";
    els.presetList.append(custom);
  }
}

function renderCheatsheet() {
  els.cheatsheet.replaceChildren();
  for (const item of CHEATSHEET) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cheat-chip";
    const title = document.createElement("strong");
    title.textContent = `${item.label}  ${item.syntax}`;
    const detail = document.createElement("span");
    detail.textContent = item.detail;
    button.append(title, detail);
    button.addEventListener("click", () => {
      els.queryInput.value = item.insert;
      state.query = item.insert;
      els.queryInput.focus();
      runLiveQuery();
    });
    els.cheatsheet.append(button);
  }
}

function renderSaved() {
  els.savedList.replaceChildren();
  if (!state.saved.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "还没有保存的查询。写好路径后点「保存查询」。";
    els.savedList.append(empty);
    return;
  }
  for (const item of state.saved) {
    const li = document.createElement("li");
    li.className = "saved-item";
    const load = document.createElement("button");
    load.type = "button";
    load.className = "saved-load";
    load.textContent = item.query;
    load.addEventListener("click", () => {
      els.queryInput.value = item.query;
      state.query = item.query;
      runLiveQuery();
    });
    const del = document.createElement("button");
    del.type = "button";
    del.className = "btn tiny";
    del.textContent = "删除";
    del.addEventListener("click", () => {
      state.saved = removeSavedQuery(item.id);
      renderSaved();
    });
    li.append(load, del);
    els.savedList.append(li);
  }
}

function renderResults() {
  els.matchList.replaceChildren();
  els.traceList.replaceChildren();
  const result = state.result;
  if (!result) {
    els.matchCount.textContent = "尚未查询";
    return;
  }
  if (!result.ok) {
    els.matchCount.textContent = "查询失败";
    const error = document.createElement("li");
    error.className = "empty";
    error.textContent = result.error;
    els.matchList.append(error);
    return;
  }

  els.matchCount.textContent = `命中 ${result.matchCount} 项`;
  if (!result.matches.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "没有节点满足当前路径。";
    els.matchList.append(empty);
  }

  for (const match of result.matches) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "match-card";
    const path = document.createElement("div");
    path.className = "match-path";
    path.textContent = match.path;
    const meta = document.createElement("span");
    meta.className = "match-meta";
    const projected =
      match.projected === undefined ? "未投影" : `投影值：${formatValue(match.projected)}`;
    meta.textContent = `${match.name} · ${projected}`;
    card.append(path, meta);
    card.addEventListener("click", () => selectNode(match.id));
    els.matchList.append(card);
  }

  for (const step of result.trace) {
    const card = document.createElement("li");
    card.className = "trace-card";
    const source = document.createElement("div");
    source.className = "trace-source";
    source.textContent = `${step.index}. ${step.source}`;
    const note = document.createElement("span");
    note.className = "trace-note";
    note.textContent = `${step.note}  ·  候选 ${step.before} → ${step.after}`;
    const survivors = document.createElement("span");
    survivors.className = "trace-note";
    survivors.textContent = step.survivors.length ? `留下：${step.survivors.join("，")}` : "没有幸存节点";
    card.append(source, note, survivors);
    els.traceList.append(card);
  }
}

function formatValue(value) {
  if (value === null) return "null";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function viewState() {
  return {
    collapsed: state.collapsed,
    selectedId: state.selectedId,
    matchedIds: state.matchedIds,
    pathIds: state.pathIds,
    onToggle: toggleNode,
    onSelect: selectNode,
  };
}

function renderViews() {
  renderTreeView(els.treeView, state.tree, viewState());
  graph.render(state.tree, viewState());
  renderResults();
}

function runLiveQuery() {
  state.query = els.queryInput.value;
  const query = state.query.trim();
  if (!query) {
    state.result = null;
    state.matchedIds = [];
    state.pathIds = [];
    setStatus("输入路径后会即时高亮大纲与拓扑图。");
    renderViews();
    persist();
    return;
  }
  const result = runQuery(state.tree, query);
  state.result = result;
  if (!result.ok) {
    state.matchedIds = [];
    state.pathIds = [];
    setStatus(result.error, true);
    renderViews();
    persist();
    return;
  }
  state.matchedIds = result.matchedIds;
  state.pathIds = result.pathIds;
  state.collapsed = expandAncestors(state.tree, result.pathIds, state.collapsed);
  setStatus(`已匹配 ${result.matchCount} 个节点，追踪 ${result.trace.length} 步。`);
  renderViews();
  persist();
}

function toggleNode(id) {
  if (state.collapsed.has(id)) state.collapsed.delete(id);
  else state.collapsed.add(id);
  renderViews();
}

function selectNode(id) {
  state.selectedId = id;
  const node = state.tree.byId.get(id);
  if (node) {
    state.collapsed = expandAncestors(state.tree, [id], state.collapsed);
    setStatus(`已选中 ${node.path}`);
  }
  renderViews();
}

function downloadResults() {
  const payload = {
    query: state.query,
    source: currentSource().title,
    result: state.result,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "tree-grep-matches.json";
  link.click();
  URL.revokeObjectURL(url);
}

function applyCustomJson() {
  els.jsonError.textContent = "";
  try {
    const parsed = JSON.parse(els.jsonInput.value);
    state.customData = parsed;
    state.query = els.queryInput.value || "//*";
    rebuildTree();
    renderPresets();
    runLiveQuery();
    els.jsonModal.close();
  } catch (error) {
    els.jsonError.textContent = `JSON 无法解析：${error.message}`;
  }
}

function bindTabs() {
  const panels = {
    tree: document.getElementById("panel-tree"),
    graph: document.getElementById("panel-graph"),
    result: document.getElementById("panel-result"),
  };
  function activate(name) {
    for (const tab of els.viewTabs.querySelectorAll(".tab")) {
      tab.classList.toggle("is-active", tab.dataset.panel === name);
    }
    for (const [key, panel] of Object.entries(panels)) {
      panel.classList.toggle("is-active", key === name);
    }
    if (name === "graph") {
      requestAnimationFrame(() => {
        graph.fit();
        requestAnimationFrame(() => graph.fit());
      });
    }
  }
  els.viewTabs.addEventListener("click", (event) => {
    const tab = event.target.closest(".tab");
    if (tab) activate(tab.dataset.panel);
  });
  activate("tree");
}

function restore() {
  const last = loadLastState();
  if (last && typeof last.query === "string") state.query = last.query;
  if (last && last.customData) state.customData = last.customData;
  else if (last && last.presetId) state.presetId = last.presetId;
  const source = currentSource();
  if (!last || !last.query) state.query = source.query || PRESETS[0].query;
}

function init() {
  restore();
  els.queryInput.value = state.query;
  rebuildTree();
  renderPresets();
  renderCheatsheet();
  renderSaved();
  bindTabs();
  runLiveQuery();

  els.queryInput.addEventListener("input", runLiveQuery);
  document.getElementById("btn-run").addEventListener("click", runLiveQuery);
  document.getElementById("btn-save").addEventListener("click", () => {
    state.saved = saveQuery(els.queryInput.value, currentSource().title);
    renderSaved();
    setStatus("查询已保存到本地。");
  });
  document.getElementById("btn-export").addEventListener("click", downloadResults);
  document.getElementById("btn-paste").addEventListener("click", () => {
    els.jsonError.textContent = "";
    els.jsonModal.showModal();
    els.jsonInput.focus();
  });
  document.getElementById("btn-apply-json").addEventListener("click", applyCustomJson);
  document.getElementById("btn-expand").addEventListener("click", () => {
    state.collapsed = new Set();
    renderViews();
  });
  document.getElementById("btn-collapse").addEventListener("click", () => {
    state.collapsed = defaultCollapsed(state.tree, 2);
    renderViews();
  });
  document.getElementById("btn-zoom-in").addEventListener("click", () => graph.zoom(0.12));
  document.getElementById("btn-zoom-out").addEventListener("click", () => graph.zoom(-0.12));
  document.getElementById("btn-zoom-reset").addEventListener("click", () => graph.reset());
}

init();
