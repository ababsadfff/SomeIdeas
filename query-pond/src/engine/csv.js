function inferValue(raw) {
  if (raw == null) return null;
  const text = String(raw).trim();
  if (text === "") return null;
  if (/^(true|false)$/i.test(text)) return text.toLowerCase() === "true";
  if (/^-?\d+$/.test(text)) {
    const n = Number(text);
    if (Number.isSafeInteger(n)) return n;
  }
  if (/^-?\d+\.\d+$/.test(text)) return Number(text);
  return text;
}

export function parseCsv(text) {
  const src = String(text ?? "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let i = 0;
  let inQuotes = false;

  const pushField = () => {
    row.push(field);
    field = "";
  };
  const pushRow = () => {
    if (row.length === 1 && row[0] === "" && rows.length === 0) {
      row = [];
      return;
    }
    rows.push(row);
    row = [];
  };

  while (i < src.length) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += ch;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (ch === ",") {
      pushField();
      i += 1;
      continue;
    }
    if (ch === "\n") {
      pushField();
      pushRow();
      i += 1;
      continue;
    }
    if (ch === "\r") {
      i += 1;
      continue;
    }
    field += ch;
    i += 1;
  }
  if (inQuotes) {
    throw new Error("CSV 解析失败：存在未闭合的引号");
  }
  if (field !== "" || row.length > 0) {
    pushField();
    pushRow();
  }

  if (rows.length === 0) {
    return { columns: [], rows: [] };
  }

  const columns = rows[0].map((name, idx) => {
    const label = String(name ?? "").trim();
    return label || `column_${idx + 1}`;
  });
  const data = rows.slice(1).filter((r) => r.some((cell) => String(cell).trim() !== "")).map((r) => {
    const obj = {};
    columns.forEach((col, idx) => {
      obj[col] = inferValue(r[idx] ?? "");
    });
    return obj;
  });
  return { columns, rows: data };
}

export function parseJsonTable(text) {
  let data;
  try {
    data = JSON.parse(String(text ?? ""));
  } catch {
    throw new Error("JSON 解析失败：文件内容不是合法 JSON");
  }

  if (Array.isArray(data)) {
    return tableFromObjects(data);
  }
  if (data && typeof data === "object") {
    if (Array.isArray(data.rows)) {
      const columns = Array.isArray(data.columns)
        ? data.columns.map(String)
        : collectColumns(data.rows);
      return {
        columns,
        rows: data.rows.map((row) => normalizeRow(row, columns)),
      };
    }
    const keys = Object.keys(data);
    if (keys.length === 1 && Array.isArray(data[keys[0]])) {
      return { name: keys[0], ...tableFromObjects(data[keys[0]]) };
    }
  }
  throw new Error("JSON 表格式无效：需要对象数组，或 { columns, rows }");
}

function collectColumns(rows) {
  const set = new Set();
  for (const row of rows) {
    if (row && typeof row === "object" && !Array.isArray(row)) {
      Object.keys(row).forEach((k) => set.add(k));
    }
  }
  return [...set];
}

function normalizeRow(row, columns) {
  const obj = {};
  if (Array.isArray(row)) {
    columns.forEach((col, idx) => {
      obj[col] = row[idx] ?? null;
    });
    return obj;
  }
  columns.forEach((col) => {
    obj[col] = row?.[col] ?? null;
  });
  return obj;
}

function tableFromObjects(list) {
  if (list.length === 0) return { columns: [], rows: [] };
  if (list.every((item) => item && typeof item === "object" && !Array.isArray(item))) {
    const columns = collectColumns(list);
    return {
      columns,
      rows: list.map((row) => normalizeRow(row, columns)),
    };
  }
  throw new Error("JSON 表格式无效：数组元素必须是对象");
}

export function toCsv(columns, rows) {
  const escape = (value) => {
    if (value == null) return "";
    const text = String(value);
    if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
    return text;
  };
  const lines = [columns.map(escape).join(",")];
  for (const row of rows) {
    lines.push(columns.map((col) => escape(row[col])).join(","));
  }
  return lines.join("\n");
}

export function toJson(columns, rows) {
  return JSON.stringify(
    rows.map((row) => {
      const obj = {};
      columns.forEach((col) => {
        obj[col] = row[col] ?? null;
      });
      return obj;
    }),
    null,
    2,
  );
}
