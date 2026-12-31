import { SAMPLE_DATABASES, cloneSampleDatabase } from "../data/samples.js";
import { addTable, createDatabase, executeSql } from "../engine/executor.js";
import { SqlError } from "../engine/errors.js";
import { parseCsv, parseJsonTable, toCsv, toJson } from "../engine/csv.js";

const SNIPPET_KEY = "query-pond-snippets";

const state = {
  dbId: "campus",
  catalog: cloneSampleDatabase("campus"),
  snippets: loadSnippets(),
  lastResult: null,
};

const els = {
  dbSelect: document.getElementById("db-select"),
  dbBlurb: document.getElementById("db-blurb"),
  schema: document.getElementById("schema-browser"),
  examples: document.getElementById("example-list"),
  examplesStudio: document.getElementById("example-list-studio"),
  snippets: document.getElementById("snippet-list"),
  editor: document.getElementById("editor"),
  gutter: document.getElementById("gutter"),
  error: document.getElementById("error-box"),
  pipeline: document.getElementById("pipeline"),
  pipelineMeta: document.getElementById("pipeline-meta"),
  resultMeta: document.getElementById("result-meta"),
  table: document.getElementById("result-table"),
  drop: document.getElementById("drop-overlay"),
  exportCsv: document.getElementById("btn-export-csv"),
  exportJson: document.getElementById("btn-export-json"),
};

function loadSnippets() {
  try {
    const raw = localStorage.getItem(SNIPPET_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSnippets() {
  localStorage.setItem(SNIPPET_KEY, JSON.stringify(state.snippets));
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function currentDb() {
  return createDatabase(state.catalog.tables);
}

function fillDbSelect() {
  els.dbSelect.innerHTML = Object.values(SAMPLE_DATABASES)
    .map((db) => `<option value="${escapeHtml(db.id)}">${escapeHtml(db.name)}</option>`)
    .join("");
  els.dbSelect.value = state.dbId;
}

function renderSchema() {
  els.dbBlurb.textContent = state.catalog.blurb;
  const names = Object.keys(state.catalog.tables);
  if (!names.length) {
    els.schema.innerHTML = "<p class='hint'>当前没有数据表，请导入 CSV 或 JSON。</p>";
    return;
  }
  els.schema.innerHTML = names
    .map((name) => {
      const table = state.catalog.tables[name];
      const cols = table.columns
        .map((col) => `<button type="button" data-insert="${escapeHtml(col)}">${escapeHtml(col)}</button>`)
        .join("");
      return `<details open>
        <summary data-table="${escapeHtml(name)}">${escapeHtml(name)} <span>${table.rows.length} 行</span></summary>
        <div class="col-list">${cols}</div>
      </details>`;
    })
    .join("");
}

function renderExamples() {
  const html = state.catalog.examples
    .map(
      (ex, idx) =>
        `<button type="button" data-example="${idx}">${escapeHtml(ex.title)}</button>`,
    )
    .join("");
  els.examples.innerHTML = html;
  if (els.examplesStudio) els.examplesStudio.innerHTML = html;
}

function renderSnippets() {
  if (!state.snippets.length) {
    els.snippets.innerHTML = "<p class='hint'>还没有保存的片段。写好 SQL 后点“保存当前 SQL”。</p>";
    return;
  }
  els.snippets.innerHTML = state.snippets
    .map(
      (item, idx) => `<div class="snippet-item">
        <button type="button" class="load" data-snippet="${idx}">${escapeHtml(item.title)}</button>
        <button type="button" class="btn tiny del" data-del="${idx}" aria-label="删除片段">删</button>
      </div>`,
    )
    .join("");
}

function updateGutter() {
  const lines = els.editor.value.split("\n").length;
  els.gutter.innerHTML = Array.from({ length: lines }, (_, i) => `<span>${i + 1}</span>`).join("");
}

function insertAtCursor(text) {
  const el = els.editor;
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  el.value = `${el.value.slice(0, start)}${text}${el.value.slice(end)}`;
  const pos = start + text.length;
  el.focus();
  el.setSelectionRange(pos, pos);
  updateGutter();
}

function showError(message) {
  els.error.hidden = false;
  els.error.textContent = message;
}

function clearError() {
  els.error.hidden = true;
  els.error.textContent = "";
}

function renderPipeline(result) {
  if (!result?.pipeline?.length) {
    els.pipeline.innerHTML = "";
    els.pipelineMeta.textContent = "运行查询后，这里会显示各阶段的行数变化。";
    return;
  }
  els.pipeline.innerHTML = result.pipeline
    .map(
      (stage) => `<li>
        <span class="kind">${escapeHtml(stage.title)}</span>
        <strong>${stage.rowCount}</strong>
        <span class="detail">${escapeHtml(stage.detail || "")} · 输入 ${stage.inputRows} 行</span>
      </li>`,
    )
    .join("");
  els.pipelineMeta.textContent = `共 ${result.pipeline.length} 个阶段，最终 ${result.rows.length} 行，耗时 ${result.elapsedMs} ms。`;
}

function renderResult(result) {
  const thead = els.table.querySelector("thead");
  const tbody = els.table.querySelector("tbody");
  if (!result) {
    thead.innerHTML = "";
    tbody.innerHTML = "";
    els.resultMeta.textContent = "尚未运行查询。";
    els.exportCsv.disabled = true;
    els.exportJson.disabled = true;
    return;
  }
  thead.innerHTML = `<tr>${result.columns.map((col) => `<th>${escapeHtml(col)}</th>`).join("")}</tr>`;
  if (!result.rows.length) {
    tbody.innerHTML = `<tr><td colspan="${Math.max(result.columns.length, 1)}">没有符合条件的行。</td></tr>`;
  } else {
    tbody.innerHTML = result.rows
      .map((row) => {
        const cells = result.columns
          .map((col) => {
            const value = row[col];
            if (value == null) return `<td class="null">NULL</td>`;
            return `<td>${escapeHtml(value)}</td>`;
          })
          .join("");
        return `<tr>${cells}</tr>`;
      })
      .join("");
  }
  els.resultMeta.textContent = `返回 ${result.rows.length} 行，${result.columns.length} 列。`;
  els.exportCsv.disabled = false;
  els.exportJson.disabled = false;
}

function runCurrentQuery() {
  clearError();
  const sql = els.editor.value.trim();
  if (!sql) {
    showError("请先输入 SQL 语句。");
    return;
  }
  try {
    const result = executeSql(sql, currentDb());
    state.lastResult = result;
    renderPipeline(result);
    renderResult(result);
    if (window.matchMedia("(max-width: 1100px)").matches) {
      showPane("result");
    }
  } catch (err) {
    state.lastResult = null;
    renderPipeline(null);
    renderResult(null);
    if (err instanceof SqlError) showError(err.format());
    else showError(err.message || String(err));
  }
}

function download(filename, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function tableNameFromFile(filename) {
  return filename.replace(/\.[^.]+$/, "").replace(/[^\w\u4e00-\u9fff]+/g, "_") || "imported";
}

async function importFiles(fileList) {
  const files = [...fileList];
  for (const file of files) {
    const text = await file.text();
    const lower = file.name.toLowerCase();
    try {
      if (lower.endsWith(".csv")) {
        const table = parseCsv(text);
        addImportedTable(tableNameFromFile(file.name), table);
      } else if (lower.endsWith(".json")) {
        const table = parseJsonTable(text);
        addImportedTable(table.name || tableNameFromFile(file.name), table);
      } else {
        throw new Error("仅支持 CSV 或 JSON 文件");
      }
    } catch (err) {
      showError(`导入 ${file.name} 失败：${err.message}`);
      return;
    }
  }
  renderSchema();
  clearError();
}

function addImportedTable(name, table) {
  const db = { tables: state.catalog.tables };
  addTable(db, name, table);
  state.catalog.tables = db.tables;
}

function showPane(name) {
  document.querySelectorAll(".pane").forEach((pane) => {
    pane.classList.toggle("show", pane.id === `pane-${name}`);
  });
  document.querySelectorAll(".mobile-tabs button").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.pane === name);
  });
}

function switchDatabase(id) {
  state.dbId = id;
  state.catalog = cloneSampleDatabase(id);
  state.lastResult = null;
  renderSchema();
  renderExamples();
  renderPipeline(null);
  renderResult(null);
  const first = state.catalog.examples[0];
  if (first) {
    els.editor.value = first.sql;
    updateGutter();
    runCurrentQuery();
  }
}

function bindEvents() {
  els.dbSelect.addEventListener("change", () => switchDatabase(els.dbSelect.value));
  document.getElementById("btn-reset").addEventListener("click", () => switchDatabase(state.dbId));
  document.getElementById("btn-run").addEventListener("click", runCurrentQuery);
  document.getElementById("btn-clear").addEventListener("click", () => {
    els.editor.value = "";
    updateGutter();
    clearError();
  });
  document.getElementById("btn-save").addEventListener("click", () => {
    const sql = els.editor.value.trim();
    if (!sql) {
      showError("没有可保存的 SQL。");
      return;
    }
    const title = window.prompt("给这段查询起个名字", `片段 ${state.snippets.length + 1}`);
    if (!title) return;
    state.snippets.unshift({ title: title.trim(), sql, savedAt: Date.now() });
    saveSnippets();
    renderSnippets();
  });
  document.getElementById("file-input").addEventListener("change", (event) => {
    importFiles(event.target.files);
    event.target.value = "";
  });
  els.exportCsv.addEventListener("click", () => {
    if (!state.lastResult) return;
    download("query-pond-result.csv", toCsv(state.lastResult.columns, state.lastResult.rows), "text/csv;charset=utf-8");
  });
  els.exportJson.addEventListener("click", () => {
    if (!state.lastResult) return;
    download("query-pond-result.json", toJson(state.lastResult.columns, state.lastResult.rows), "application/json");
  });

  els.editor.addEventListener("input", updateGutter);
  els.editor.addEventListener("scroll", () => {
    els.gutter.scrollTop = els.editor.scrollTop;
  });
  els.editor.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      runCurrentQuery();
    }
  });

  els.schema.addEventListener("click", (event) => {
    const colBtn = event.target.closest("[data-insert]");
    if (colBtn) {
      insertAtCursor(colBtn.dataset.insert);
      return;
    }
    const summary = event.target.closest("summary[data-table]");
    if (summary) {
      event.preventDefault();
      const table = summary.dataset.table;
      els.editor.value = `SELECT *\nFROM ${table}\nLIMIT 20;`;
      updateGutter();
      runCurrentQuery();
    }
  });

  const onExampleClick = (event) => {
    const btn = event.target.closest("[data-example]");
    if (!btn) return;
    const example = state.catalog.examples[Number(btn.dataset.example)];
    els.editor.value = example.sql;
    updateGutter();
    runCurrentQuery();
  };
  els.examples.addEventListener("click", onExampleClick);
  els.examplesStudio?.addEventListener("click", onExampleClick);

  els.snippets.addEventListener("click", (event) => {
    const load = event.target.closest("[data-snippet]");
    if (load) {
      els.editor.value = state.snippets[Number(load.dataset.snippet)].sql;
      updateGutter();
      return;
    }
    const del = event.target.closest("[data-del]");
    if (del) {
      state.snippets.splice(Number(del.dataset.del), 1);
      saveSnippets();
      renderSnippets();
    }
  });

  document.querySelectorAll(".mobile-tabs button").forEach((btn) => {
    btn.addEventListener("click", () => showPane(btn.dataset.pane));
  });

  let dragDepth = 0;
  window.addEventListener("dragenter", (event) => {
    event.preventDefault();
    dragDepth += 1;
    els.drop.hidden = false;
  });
  window.addEventListener("dragover", (event) => event.preventDefault());
  window.addEventListener("dragleave", (event) => {
    event.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) els.drop.hidden = true;
  });
  window.addEventListener("drop", (event) => {
    event.preventDefault();
    dragDepth = 0;
    els.drop.hidden = true;
    if (event.dataTransfer?.files?.length) importFiles(event.dataTransfer.files);
  });
}

function init() {
  fillDbSelect();
  renderSnippets();
  bindEvents();
  showPane("studio");
  switchDatabase("campus");
}

init();
