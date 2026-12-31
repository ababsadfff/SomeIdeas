/**
 * 因果自注意力：未来位置被上三角遮罩，权重为 0。
 */

import { softmax } from "./math.js";

export function causalMask(length) {
  const mask = Array.from({ length }, () => Array(length).fill(false));
  for (let i = 0; i < length; i += 1) {
    for (let j = 0; j < length; j += 1) mask[i][j] = j > i;
  }
  return mask;
}

export function scaledDotAttention(queries, keys, values, length, dHead, causal = true) {
  const scale = 1 / Math.sqrt(dHead);
  const weights = Array.from({ length }, () => new Float64Array(length));
  const scores = Array.from({ length }, () => new Float64Array(length));
  const output = new Float64Array(length * dHead);

  for (let i = 0; i < length; i += 1) {
    const logits = new Float64Array(length);
    for (let j = 0; j < length; j += 1) {
      let dot = 0;
      for (let d = 0; d < dHead; d += 1) {
        dot += queries[i * dHead + d] * keys[j * dHead + d];
      }
      const score = causal && j > i ? -1e9 : dot * scale;
      scores[i][j] = score;
      logits[j] = score;
    }
    const row = softmax(logits);
    for (let j = 0; j < length; j += 1) {
      weights[i][j] = causal && j > i ? 0 : row[j];
    }
    if (causal) {
      let sum = 0;
      for (let j = 0; j <= i; j += 1) sum += weights[i][j];
      const inv = sum > 0 ? 1 / sum : 0;
      for (let j = 0; j <= i; j += 1) weights[i][j] *= inv;
      for (let j = i + 1; j < length; j += 1) weights[i][j] = 0;
    }
    for (let d = 0; d < dHead; d += 1) {
      let acc = 0;
      for (let j = 0; j < length; j += 1) acc += weights[i][j] * values[j * dHead + d];
      output[i * dHead + d] = acc;
    }
  }

  return { weights, scores, output };
}

export function attentionFromHidden(hidden, length, dModel, nHeads, Wq, Wk, Wv) {
  const dHead = dModel / nHeads;
  if (!Number.isInteger(dHead)) throw new Error("注意力头数必须整除模型维度");

  const Q = project(hidden, length, dModel, Wq);
  const K = project(hidden, length, dModel, Wk);
  const V = project(hidden, length, dModel, Wv);

  const headWeights = [];
  const concat = new Float64Array(length * dModel);

  for (let h = 0; h < nHeads; h += 1) {
    const qh = sliceHeads(Q, length, dModel, nHeads, h);
    const kh = sliceHeads(K, length, dModel, nHeads, h);
    const vh = sliceHeads(V, length, dModel, nHeads, h);
    const result = scaledDotAttention(qh, kh, vh, length, dHead, true);
    headWeights.push(result.weights);
    for (let t = 0; t < length; t += 1) {
      for (let d = 0; d < dHead; d += 1) {
        concat[t * dModel + h * dHead + d] = result.output[t * dHead + d];
      }
    }
  }

  const meanWeights = averageHeads(headWeights, length);
  return { Q, K, V, headWeights, meanWeights, concat, dHead };
}

export function assertCausalWeights(weights, length) {
  for (let i = 0; i < length; i += 1) {
    let sum = 0;
    for (let j = 0; j < length; j += 1) {
      const w = weights[i][j];
      if (j > i && Math.abs(w) > 1e-12) {
        throw new Error(`未来位置未被遮罩: (${i},${j})=${w}`);
      }
      if (w < -1e-12) throw new Error("注意力权重出现负数");
      sum += w;
    }
    if (Math.abs(sum - 1) > 1e-6) throw new Error(`第 ${i} 行权重和不为 1: ${sum}`);
  }
  return true;
}

function project(hidden, length, dModel, W) {
  const out = new Float64Array(length * dModel);
  for (let t = 0; t < length; t += 1) {
    for (let j = 0; j < dModel; j += 1) {
      let sum = 0;
      for (let i = 0; i < dModel; i += 1) sum += hidden[t * dModel + i] * W[i * dModel + j];
      out[t * dModel + j] = sum;
    }
  }
  return out;
}

function sliceHeads(src, length, dModel, nHeads, head) {
  const dHead = dModel / nHeads;
  const out = new Float64Array(length * dHead);
  for (let t = 0; t < length; t += 1) {
    for (let d = 0; d < dHead; d += 1) {
      out[t * dHead + d] = src[t * dModel + head * dHead + d];
    }
  }
  return out;
}

function averageHeads(headWeights, length) {
  const nHeads = headWeights.length;
  const mean = Array.from({ length }, () => new Float64Array(length));
  for (let i = 0; i < length; i += 1) {
    for (let j = 0; j < length; j += 1) {
      let sum = 0;
      for (let h = 0; h < nHeads; h += 1) sum += headWeights[h][i][j];
      mean[i][j] = sum / nHeads;
    }
  }
  return mean;
}
