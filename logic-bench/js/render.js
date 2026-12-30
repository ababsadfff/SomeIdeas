import { pinLayout, readOutputValue } from "./engine.js";
import {
  gatePath,
  orthogonalPath,
  pinOffset,
  segmentRects,
  sizeOf,
} from "./geometry.js";

const NS = "http://www.w3.org/2000/svg";

function el(name, attrs = {}, text) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (text != null) node.textContent = text;
  return node;
}

function levelClass(value) {
  return value ? "high" : "low";
}

export function renderCircuit(world, circuit, view) {
  world.replaceChildren();
  const wiresG = el("g", { id: "wires" });
  const compsG = el("g", { id: "comps" });
  world.append(wiresG, compsG);

  for (const wire of circuit.wires) {
    const from = circuit.components.find((c) => c.id === wire.from);
    const to = circuit.components.find((c) => c.id === wire.to);
    if (!from || !to) continue;
    const a = pinOffset(from, "out", wire.fromPin);
    const b = pinOffset(to, "in", wire.toPin);
    const value = from.outputs[wire.fromPin] ? 1 : 0;
    const selected = view.selectedWire === wire.id;
    const path = el("path", {
      d: orthogonalPath(a.x, a.y, b.x, b.y),
      class: `wire ${levelClass(value)}${selected ? " selected" : ""}`,
      fill: "none",
      stroke: selected ? "#3ec6e0" : value ? "#f0c14a" : "#4d6780",
      "stroke-width": selected ? 3.4 : value ? 2.8 : 2.2,
      "stroke-linecap": "square",
      "stroke-linejoin": "miter",
      "data-wire": wire.id,
    });
    wiresG.append(path);
  }

  if (view.preview) {
    wiresG.append(
      el("path", {
        d: orthogonalPath(view.preview.x1, view.preview.y1, view.preview.x2, view.preview.y2),
        class: "wire-preview",
        fill: "none",
        stroke: "#3ec6e0",
        "stroke-width": 2,
        "stroke-dasharray": "6 4",
      })
    );
  }

  for (const component of circuit.components) {
    compsG.append(renderComponent(component, view.selectedId === component.id));
  }
}

function bodyAttrs(selected) {
  return {
    class: "body",
    fill: "#143044",
    stroke: selected ? "#3ec6e0" : "#7fb0c8",
    "stroke-width": selected ? 2.4 : 1.6,
  };
}

function renderComponent(component, selected) {
  const { w, h } = sizeOf(component.type);
  const g = el("g", {
    class: `comp${selected ? " selected" : ""}`,
    transform: `translate(${component.x} ${component.y})`,
    "data-id": component.id,
  });

  if (component.type === "INPUT" || component.type === "CLOCK") {
    g.append(el("rect", { ...bodyAttrs(selected), x: 0, y: 0, width: w, height: h, rx: 8 }));
    const on = component.type === "INPUT" ? component.state : component.clockValue;
    g.append(el("rect", {
      x: 10, y: 12, width: 28, height: 24, rx: 12,
      fill: "#0b1a26", stroke: "#7fb0c8",
    }));
    g.append(el("circle", {
      class: `switch-knob ${levelClass(on)}`,
      cx: on ? 28 : 20, cy: 24, r: 8,
      fill: on ? "#f0c14a" : "#4d6780",
    }));
    g.append(el("text", { class: "label", x: 46, y: 22, fill: "#d7e6f2", "font-size": 11 }, component.label));
    g.append(el("text", { class: "tiny", x: 46, y: 36, fill: "#8aa4b8", "font-size": 9 }, component.type === "CLOCK" ? `${component.hz} Hz` : on ? "HIGH" : "LOW"));
  } else if (component.type === "OUTPUT") {
    g.append(el("rect", { ...bodyAttrs(selected), x: 0, y: 0, width: w, height: h, rx: 8 }));
    const on = component.inputs[0] ? 1 : 0;
    g.append(el("circle", {
      class: `led ${levelClass(on)}`,
      cx: 24, cy: 24, r: 12,
      fill: on ? "#f0c14a" : "#243848",
      stroke: "#d7e6f2",
      "stroke-width": 1.2,
    }));
    g.append(el("text", { class: "label", x: 42, y: 28, fill: "#d7e6f2", "font-size": 11 }, component.label));
  } else if (component.type === "SEG7") {
    g.append(el("rect", { ...bodyAttrs(selected), x: 0, y: 0, width: w, height: h, rx: 8 }));
    const value = readOutputValue(component);
    for (const seg of segmentRects(value)) {
      g.append(el("rect", {
        class: seg.on ? "seg-on" : "seg-off",
        x: seg.x, y: seg.y, width: seg.w, height: seg.h, rx: 1,
        fill: seg.on ? "#f0c14a" : "#243848",
      }));
    }
    g.append(el("text", { class: "label", x: 8, y: 104, fill: "#d7e6f2", "font-size": 11 }, `${component.label} ${value.toString(16).toUpperCase()}`));
  } else {
    g.append(el("path", { ...bodyAttrs(selected), d: gatePath(component.type, w, h) }));
    if (["NAND", "NOR", "NOT", "XNOR"].includes(component.type)) {
      g.append(el("circle", { ...bodyAttrs(selected), cx: w - 8, cy: h / 2, r: 5 }));
    }
    if (component.type === "XOR" || component.type === "XNOR") {
      g.append(el("path", {
        d: `M 4 8 Q ${w * 0.28} ${h / 2} 4 ${h - 8}`,
        fill: "none",
        stroke: "#7fb0c8",
        "stroke-width": 1.6,
      }));
    }
    g.append(el("text", {
      class: "label",
      x: w / 2 - 4,
      y: h / 2 + 4,
      "text-anchor": "middle",
      fill: "#d7e6f2",
      "font-size": 11,
    }, component.type));
    g.append(el("text", { class: "tiny", x: 8, y: h - 4, fill: "#8aa4b8", "font-size": 9 }, component.label));
  }

  const layout = pinLayout(component.type);
  layout.inputs.forEach((name, i) => {
    const p = pinOffset({ ...component, x: 0, y: 0 }, "in", i);
    const value = component.inputs[i] ? 1 : 0;
    g.append(el("circle", {
      class: `pin ${levelClass(value)}`,
      cx: p.x, cy: p.y, r: 5.5,
      fill: value ? "#f0c14a" : "#4d6780",
      stroke: "#0b1a26",
      "stroke-width": 1.4,
      "data-pin": "in",
      "data-index": i,
      "data-id": component.id,
    }));
    g.append(el("text", { class: "tiny", x: 8, y: p.y + 3, fill: "#8aa4b8", "font-size": 9 }, name));
  });
  layout.outputs.forEach((name, i) => {
    const p = pinOffset({ ...component, x: 0, y: 0 }, "out", i);
    const value = component.outputs[i] ? 1 : 0;
    g.append(el("circle", {
      class: `pin ${levelClass(value)}`,
      cx: p.x, cy: p.y, r: 5.5,
      fill: value ? "#f0c14a" : "#4d6780",
      stroke: "#0b1a26",
      "stroke-width": 1.4,
      "data-pin": "out",
      "data-index": i,
      "data-id": component.id,
    }));
  });

  return g;
}

export function renderTruthTable(container, table, currentBits, onPick) {
  container.replaceChildren();
  if (!table.ok) {
    const p = document.createElement("p");
    p.className = "empty";
    p.textContent = table.reason;
    container.append(p);
    return;
  }

  const tableEl = document.createElement("table");
  tableEl.className = "truth";
  const thead = document.createElement("thead");
  const hr = document.createElement("tr");
  for (const input of table.inputs) {
    const th = document.createElement("th");
    th.textContent = input.label;
    hr.append(th);
  }
  for (const output of table.outputs) {
    const th = document.createElement("th");
    th.textContent = output.label;
    hr.append(th);
  }
  thead.append(hr);
  tableEl.append(thead);

  const tbody = document.createElement("tbody");
  table.rows.forEach((row) => {
    const tr = document.createElement("tr");
    const active = row.bits.every((bit, i) => bit === currentBits[i]);
    if (active) tr.classList.add("active");
    row.bits.forEach((bit) => {
      const td = document.createElement("td");
      td.textContent = String(bit);
      td.className = bit ? "high" : "low";
      tr.append(td);
    });
    table.outputs.forEach((output) => {
      const td = document.createElement("td");
      const value = row.values[output.id];
      td.textContent = output.type === "SEG7" ? Number(value).toString(16).toUpperCase() : String(value);
      td.className = value ? "high" : "low";
      tr.append(td);
    });
    tr.addEventListener("click", () => onPick(row));
    tbody.append(tr);
  });
  tableEl.append(tbody);
  container.append(tableEl);
}

export function renderInspector(container, component, handlers) {
  container.replaceChildren();
  if (!component) {
    const p = document.createElement("p");
    p.className = "empty";
    p.textContent = "选中一个元件后，可在此编辑标签、时钟频率或查看当前引脚电平。";
    container.append(p);
    return;
  }

  const form = document.createElement("div");
  form.className = "inspect-form";

  const title = document.createElement("h2");
  title.textContent = `${component.type} · ${component.id}`;
  form.append(title);

  const labelWrap = document.createElement("label");
  labelWrap.textContent = "标签";
  const labelInput = document.createElement("input");
  labelInput.type = "text";
  labelInput.value = component.label;
  labelInput.maxLength = 12;
  labelInput.addEventListener("change", () => handlers.onLabel(labelInput.value.trim() || component.label));
  labelWrap.append(labelInput);
  form.append(labelWrap);

  if (component.type === "CLOCK") {
    const hzWrap = document.createElement("label");
    hzWrap.textContent = "频率 (Hz)";
    const hzInput = document.createElement("input");
    hzInput.type = "number";
    hzInput.min = "0.1";
    hzInput.max = "20";
    hzInput.step = "0.1";
    hzInput.value = String(component.hz);
    hzInput.addEventListener("change", () => handlers.onHz(Number(hzInput.value)));
    hzWrap.append(hzInput);
    form.append(hzWrap);
  }

  if (component.type === "INPUT") {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = component.state ? "当前为 1，点击置 0" : "当前为 0，点击置 1";
    btn.addEventListener("click", handlers.onToggle);
    form.append(btn);
  }

  const info = document.createElement("p");
  info.className = "empty";
  const ins = component.inputs.map((v, i) => `IN${i}=${v}`).join("  ");
  const outs = component.outputs.map((v, i) => `OUT${i}=${v}`).join("  ");
  info.textContent = [ins, outs].filter(Boolean).join("   ") || "无引脚数据";
  form.append(info);
  container.append(form);
}

export function drawWaveform(canvas, traces) {
  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth || 320;
  const cssH = canvas.clientHeight || 420;
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#08141e";
  ctx.fillRect(0, 0, cssW, cssH);

  if (!traces.length) {
    ctx.fillStyle = "#8aa4b8";
    ctx.font = "13px sans-serif";
    ctx.fillText("放置 INPUT / CLOCK / OUTPUT 后显示波形", 16, 28);
    return;
  }

  const left = 54;
  const rowH = Math.max(28, Math.min(46, (cssH - 16) / traces.length));
  traces.forEach((trace, i) => {
    const top = 10 + i * rowH;
    ctx.fillStyle = "#8aa4b8";
    ctx.font = "11px sans-serif";
    ctx.fillText(trace.label, 8, top + 16);
    ctx.strokeStyle = "#1b3348";
    ctx.beginPath();
    ctx.moveTo(left, top + rowH - 6);
    ctx.lineTo(cssW - 8, top + rowH - 6);
    ctx.stroke();

    const samples = trace.samples;
    if (!samples.length) return;
    const span = Math.max(1, samples.length - 1);
    ctx.strokeStyle = "#f0c14a";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    samples.forEach((value, idx) => {
      const x = left + ((cssW - left - 10) * idx) / Math.max(span, 1);
      const highY = top + 8;
      const lowY = top + rowH - 10;
      const y = value ? highY : lowY;
      if (idx === 0) ctx.moveTo(x, y);
      else {
        const prev = samples[idx - 1] ? highY : lowY;
        ctx.lineTo(x, prev);
        ctx.lineTo(x, y);
      }
    });
    ctx.stroke();
  });
}
