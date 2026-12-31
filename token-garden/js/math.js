/** 教学用数值工具：全部为真实浮点运算。 */

export function zeros(n) {
  return new Float64Array(n);
}

export function fillNormal(out, rng, scale) {
  for (let i = 0; i < out.length; i += 1) out[i] = rng.normal() * scale;
  return out;
}

export function copyArray(src) {
  return new Float64Array(src);
}

export function softmax(logits) {
  const n = logits.length;
  let max = -Infinity;
  for (let i = 0; i < n; i += 1) if (logits[i] > max) max = logits[i];
  const out = new Float64Array(n);
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    const e = Math.exp(logits[i] - max);
    out[i] = e;
    sum += e;
  }
  const inv = sum > 0 ? 1 / sum : 0;
  for (let i = 0; i < n; i += 1) out[i] *= inv;
  return out;
}

export function argmax(values) {
  let best = 0;
  for (let i = 1; i < values.length; i += 1) {
    if (values[i] > values[best]) best = i;
  }
  return best;
}

export function entropy(probs) {
  let h = 0;
  for (let i = 0; i < probs.length; i += 1) {
    const p = probs[i];
    if (p > 0) h -= p * Math.log(p);
  }
  return h;
}

export function clip(value, lo, hi) {
  return Math.min(hi, Math.max(lo, value));
}

export function isFiniteNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

/** C[m,n] = A[m,k] @ B[k,n] */
export function matmul(A, m, k, B, n, C) {
  for (let i = 0; i < m; i += 1) {
    const aOff = i * k;
    const cOff = i * n;
    for (let j = 0; j < n; j += 1) {
      let sum = 0;
      for (let t = 0; t < k; t += 1) sum += A[aOff + t] * B[t * n + j];
      C[cOff + j] = sum;
    }
  }
  return C;
}

/** dA += dC @ B^T ; dB += A^T @ dC */
export function matmulBackward(A, m, k, B, n, dC, dA, dB) {
  if (dA) {
    for (let i = 0; i < m; i += 1) {
      const aOff = i * k;
      const cOff = i * n;
      for (let t = 0; t < k; t += 1) {
        let sum = 0;
        for (let j = 0; j < n; j += 1) sum += dC[cOff + j] * B[t * n + j];
        dA[aOff + t] += sum;
      }
    }
  }
  if (dB) {
    for (let t = 0; t < k; t += 1) {
      for (let j = 0; j < n; j += 1) {
        let sum = 0;
        for (let i = 0; i < m; i += 1) sum += A[i * k + t] * dC[i * n + j];
        dB[t * n + j] += sum;
      }
    }
  }
}

export function addBias(X, rows, cols, bias) {
  for (let i = 0; i < rows; i += 1) {
    const off = i * cols;
    for (let j = 0; j < cols; j += 1) X[off + j] += bias[j];
  }
}

export function addBiasBackward(dX, rows, cols, dBias) {
  for (let i = 0; i < rows; i += 1) {
    const off = i * cols;
    for (let j = 0; j < cols; j += 1) dBias[j] += dX[off + j];
  }
}

export function reluForward(X) {
  const out = new Float64Array(X.length);
  for (let i = 0; i < X.length; i += 1) out[i] = X[i] > 0 ? X[i] : 0;
  return out;
}

export function reluBackward(pre, dOut, dPre) {
  for (let i = 0; i < pre.length; i += 1) dPre[i] += pre[i] > 0 ? dOut[i] : 0;
}

export function addInPlace(target, src) {
  for (let i = 0; i < target.length; i += 1) target[i] += src[i];
}

export function scaleInPlace(target, scale) {
  for (let i = 0; i < target.length; i += 1) target[i] *= scale;
}

export function l2Norm(values) {
  let sum = 0;
  for (let i = 0; i < values.length; i += 1) sum += values[i] * values[i];
  return Math.sqrt(sum);
}

export function cosineSimilarity(a, b) {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom > 0 ? dot / denom : 0;
}
