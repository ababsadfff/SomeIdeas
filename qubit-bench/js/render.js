import { formatComplex } from "./complex.js";
import { occupiedQubits } from "./circuit.js";
import { drawBlochSphere } from "./bloch.js";

export function fitCanvas(canvas) {
  const dpr = Math.max(1, Math.min(2, globalThis.devicePixelRatio || 1));
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.floor(rect.width));
  const height = Math.max(1, Math.floor(rect.height));
  if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width, height };
}

export function drawBackground(canvas, t) {
  const { ctx, width, height } = fitCanvas(canvas);
  ctx.clearRect(0, 0, width, height);
  const g = ctx.createLinearGradient(0, 0, width, height);
  g.addColorStop(0, "#070b16");
  g.addColorStop(0.5, "#0b1324");
  g.addColorStop(1, "#08111c");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.globalAlpha = 0.18;
  for (let i = 0; i < 7; i += 1) {
    ctx.beginPath();
    const amp = 18 + i * 7;
    const y0 = height * (0.12 + i * 0.12);
    for (let x = 0; x <= width; x += 6) {
      const y =
        y0 +
        Math.sin(x * 0.012 + t * 0.0007 + i) * amp +
        Math.sin(x * 0.027 - t * 0.0004 + i * 1.7) * (amp * 0.35);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = i % 2 ? "#5eead4" : "#818cf8";
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.strokeStyle = "#67e8f9";
  for (let x = 0; x < width; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPhaseWheel(canvas, amplitude) {
  const { ctx, width, height } = fitCanvas(canvas);
  ctx.clearRect(0, 0, width, height);
  const cx = width / 2;
  const cy = height / 2;
  const r = Math.min(width, height) * 0.42;
  const mag = Math.hypot(amplitude.re, amplitude.im);
  const phase = Math.atan2(amplitude.im, amplitude.re);
  const hue = ((phase + Math.PI) / (Math.PI * 2)) * 360;

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "#0f172a";
  ctx.fill();
  ctx.strokeStyle = "rgba(148,163,184,0.45)";
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r * Math.max(0.08, mag), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * mag);
  ctx.closePath();
  ctx.fillStyle = `hsla(${hue}, 80%, 62%, 0.85)`;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(phase) * r, cy + Math.sin(phase) * r);
  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

export function drawHistogram(canvas, probabilities, shots) {
  const { ctx, width, height } = fitCanvas(canvas);
  ctx.clearRect(0, 0, width, height);
  const padL = 36;
  const padB = 36;
  const padT = 16;
  const padR = 10;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const n = probabilities.length;
  const gap = 6;
  const barW = Math.max(8, (innerW - gap * (n + 1)) / n);

  ctx.fillStyle = "#0b1220";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(148,163,184,0.25)";
  ctx.beginPath();
  ctx.moveTo(padL, padT);
  ctx.lineTo(padL, padT + innerH);
  ctx.lineTo(padL + innerW, padT + innerH);
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "10px ui-monospace, Menlo, monospace";
  for (const tick of [0, 0.5, 1]) {
    const y = padT + innerH * (1 - tick);
    ctx.fillText(tick.toFixed(1), 6, y + 3);
    ctx.strokeStyle = "rgba(148,163,184,0.12)";
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + innerW, y);
    ctx.stroke();
  }

  probabilities.forEach((item, i) => {
    const x = padL + gap + i * (barW + gap);
    const h = innerH * item.probability;
    const y = padT + innerH - h;
    const grad = ctx.createLinearGradient(x, y, x, padT + innerH);
    grad.addColorStop(0, "#5eead4");
    grad.addColorStop(1, "#2563eb");
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, barW, h);

    if (shots) {
      const freq = shots.counts[i]?.frequency ?? 0;
      const fy = padT + innerH * (1 - freq);
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(x, fy - 1.5, barW, 3);
    }

    ctx.save();
    ctx.translate(x + barW / 2, padT + innerH + 8);
    ctx.rotate(-Math.PI / 5);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "10px ui-monospace, Menlo, monospace";
    ctx.fillText(item.ket, 0, 10);
    ctx.restore();
  });
}

export function drawBlochGrid(canvases, blochList, view) {
  canvases.forEach((canvas, index) => {
    const bloch = blochList[index];
    if (!bloch) {
      const { ctx, width, height } = fitCanvas(canvas);
      ctx.clearRect(0, 0, width, height);
      return;
    }
    const { ctx, width, height } = fitCanvas(canvas);
    drawBlochSphere(ctx, width, height, bloch, {
      yaw: view.yaw,
      pitch: view.pitch,
      label: `q${bloch.qubit}${bloch.mixed ? " · 混合" : " · 纯态"}`,
    });
  });
}

export function renderCircuitDom(root, circuit, ui) {
  root.innerHTML = "";
  const cols = circuit.columns.length;
  const table = document.createElement("div");
  table.className = "circuit-grid";
  table.style.setProperty("--cols", String(cols));
  table.style.setProperty("--qubits", String(circuit.nQubits));

  const corner = document.createElement("div");
  corner.className = "circuit-corner";
  corner.textContent = "初态";
  table.appendChild(corner);

  for (let col = 0; col <= cols; col += 1) {
    const slice = document.createElement("button");
    slice.type = "button";
    slice.className = "slice-btn" + (ui.slice === col ? " active" : "");
    slice.dataset.slice = String(col);
    slice.title = col === 0 ? "初态切片" : `第 ${col} 列之后`;
    slice.textContent = col === 0 ? "∣ψ₀⟩" : `∣ψ${col}⟩`;
    table.appendChild(slice);
    if (col < cols) {
      const head = document.createElement("div");
      head.className = "col-head" + (ui.playhead === col + 1 ? " current" : "");
      head.textContent = `t${col + 1}`;
      table.appendChild(head);
    }
  }

  for (let q = 0; q < circuit.nQubits; q += 1) {
    const init = document.createElement("button");
    init.type = "button";
    init.className = "init-bit";
    init.dataset.qubit = String(q);
    init.textContent = `q${q} |${circuit.initial[q]}⟩`;
    table.appendChild(init);

    for (let col = 0; col <= cols; col += 1) {
      const mark = document.createElement("div");
      mark.className = "slice-rail" + (ui.slice === col ? " active" : "");
      table.appendChild(mark);
      if (col < cols) {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "wire-cell";
        cell.dataset.col = String(col);
        cell.dataset.qubit = String(q);
        const gate = circuit.columns[col].find((item) => occupiedQubits(item).includes(q));
        const bridge = spanningGate(circuit.columns[col], q);
        if (gate) {
          cell.classList.add("filled");
          const qs = occupiedQubits(gate);
          if (qs.length > 1) {
            cell.classList.add("multi-end");
            const min = Math.min(...qs);
            const max = Math.max(...qs);
            if (q === min) cell.classList.add("multi-top");
            if (q === max) cell.classList.add("multi-bottom");
          }
          cell.appendChild(gateBadge(gate, q));
        } else if (bridge) {
          cell.classList.add("bridge");
          cell.innerHTML = `<span class="wire-line"></span>`;
        } else {
          cell.innerHTML = `<span class="wire-line"></span>`;
        }
        if (ui.pendingMulti && ui.pendingMulti.col === col && ui.pendingMulti.qubit === q) {
          cell.classList.add("pending");
        }
        if (ui.selectedCell && ui.selectedCell.col === col && ui.selectedCell.qubit === q) {
          cell.classList.add("selected");
        }
        table.appendChild(cell);
      }
    }
  }

  root.appendChild(table);
}

function spanningGate(column, qubit) {
  return (
    column.find((gate) => {
      const qs = occupiedQubits(gate);
      if (qs.length < 2) return false;
      const min = Math.min(...qs);
      const max = Math.max(...qs);
      return qubit > min && qubit < max;
    }) ?? null
  );
}

function gateBadge(gate, qubit) {
  const span = document.createElement("span");
  span.className = `gate-badge gate-${gate.type.toLowerCase()}`;
  if (gate.type === "CNOT" || gate.type === "CZ") {
    if (gate.control === qubit) span.textContent = "●";
    else span.textContent = gate.type === "CNOT" ? "⊕" : "Z";
    span.classList.add("multi");
  } else if (gate.type === "SWAP") {
    span.textContent = "×";
    span.classList.add("multi");
  } else if (gate.theta != null) {
    span.innerHTML = `${gate.type}<small>${formatTheta(gate.theta)}</small>`;
  } else {
    span.textContent = gate.type;
  }
  return span;
}

export function formatTheta(theta) {
  const ratio = theta / Math.PI;
  const known = [
    [1, "π"],
    [0.5, "π/2"],
    [0.25, "π/4"],
    [-0.5, "−π/2"],
    [1 / 3, "π/3"],
  ];
  for (const [value, label] of known) {
    if (Math.abs(ratio - value) < 1e-6) return label;
  }
  return `${(theta * 180) / Math.PI | 0}°`;
}

export function renderAmplitudeTable(root, inspection) {
  const rows = inspection.amplitudes
    .map((item) => {
      const p = (item.probability * 100).toFixed(2);
      return `<tr>
        <td>${item.ket}</td>
        <td>${formatComplex(item.amplitude)}</td>
        <td>${item.magnitude.toFixed(4)}</td>
        <td>${item.phase.toFixed(3)}</td>
        <td>${p}%</td>
        <td><canvas class="phase-wheel" data-index="${item.index}" width="36" height="36"></canvas></td>
      </tr>`;
    })
    .join("");
  root.innerHTML = `<table class="amp-table">
    <thead><tr><th>基矢</th><th>振幅</th><th>|a|</th><th>相位</th><th>概率</th><th>轮</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
  root.querySelectorAll(".phase-wheel").forEach((canvas) => {
    const item = inspection.amplitudes[Number(canvas.dataset.index)];
    drawPhaseWheel(canvas, item.amplitude);
  });
}

export function exportPng({ circuit, inspection, probabilities, shots, bloch, view }) {
  const canvas = document.createElement("canvas");
  canvas.width = 1400;
  canvas.height = 900;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#070b16";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "28px 'Noto Sans SC', sans-serif";
  ctx.fillText("Qubit Bench 量子电路实验台", 36, 48);
  ctx.font = "16px 'Noto Sans SC', sans-serif";
  ctx.fillStyle = "#94a3b8";
  ctx.fillText(`初态 |${circuit.initial}⟩  ·  ${circuit.nQubits} 量子比特  ·  切片 ${inspection.sliceIndex}`, 36, 76);

  ctx.strokeStyle = "#334155";
  ctx.strokeRect(36, 100, 820, 280);
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "14px ui-monospace, Menlo, monospace";
  circuit.columns.forEach((column, col) => {
    column.forEach((gate) => {
      const qs = occupiedQubits(gate).join(",");
      ctx.fillText(`t${col + 1} ${gate.type} @ q${qs}`, 52, 128 + col * 18);
    });
  });

  inspection.amplitudes.forEach((item, i) => {
    ctx.fillStyle = "#e2e8f0";
    ctx.fillText(
      `${item.ket}  ${formatComplex(item.amplitude)}  p=${item.probability.toFixed(4)}`,
      52,
      400 + i * 20,
    );
  });

  const hist = document.createElement("canvas");
  hist.width = 480;
  hist.height = 260;
  hist.style.width = "480px";
  hist.style.height = "260px";
  drawHistogram(hist, probabilities, shots);
  ctx.drawImage(hist, 880, 100, 480, 260);

  bloch.forEach((item, i) => {
    const sphere = document.createElement("canvas");
    sphere.width = 200;
    sphere.height = 200;
    sphere.style.width = "200px";
    sphere.style.height = "200px";
    const sctx = sphere.getContext("2d");
    drawBlochSphere(sctx, 200, 200, item, { yaw: view.yaw, pitch: view.pitch, label: `q${item.qubit}` });
    ctx.drawImage(sphere, 880 + (i % 2) * 210, 390 + Math.floor(i / 2) * 210, 200, 200);
  });

  return canvas;
}
