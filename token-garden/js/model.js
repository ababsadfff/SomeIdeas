/**
 * 简化教学模型：单层因果 Transformer 语言模型。
 * 含词元嵌入、正弦位置编码、多头自注意力、前馈网络与真实反向传播。
 */

import {
  zeros,
  fillNormal,
  matmul,
  matmulBackward,
  addBias,
  addBiasBackward,
  reluForward,
  reluBackward,
  addInPlace,
  softmax,
} from "./math.js";
import { sinusoidalTable } from "./embeddings.js";
import { attentionFromHidden } from "./attention.js";
import { createRng } from "./rng.js";
import { BOS_ID, EOS_ID } from "./tokenizer.js";

export const DEFAULT_MODEL_CONFIG = {
  dModel: 16,
  nHeads: 2,
  dFF: 32,
  maxSeq: 24,
};

export function createModel(vocabSize, config = {}, seed = 7) {
  const cfg = { ...DEFAULT_MODEL_CONFIG, ...config, vocabSize };
  if (cfg.dModel % cfg.nHeads !== 0) throw new Error("注意力头数必须整除模型维度");
  const rng = createRng(seed);
  const D = cfg.dModel;
  const F = cfg.dFF;
  const V = vocabSize;
  const scaleEmb = 0.08;
  const scaleAttn = Math.sqrt(2 / (D + D));
  const scaleFF1 = Math.sqrt(2 / (D + F));
  const scaleFF2 = Math.sqrt(2 / (F + D));
  const scaleUn = Math.sqrt(2 / (D + V));

  const params = {
    tokEmb: fillNormal(zeros(V * D), rng, scaleEmb),
    Wq: fillNormal(zeros(D * D), rng, scaleAttn),
    Wk: fillNormal(zeros(D * D), rng, scaleAttn),
    Wv: fillNormal(zeros(D * D), rng, scaleAttn),
    Wo: fillNormal(zeros(D * D), rng, scaleAttn),
    W1: fillNormal(zeros(D * F), rng, scaleFF1),
    b1: zeros(F),
    W2: fillNormal(zeros(F * D), rng, scaleFF2),
    b2: zeros(D),
    Wu: fillNormal(zeros(D * V), rng, scaleUn),
    bu: zeros(V),
  };

  return {
    config: cfg,
    params,
    pe: sinusoidalTable(cfg.maxSeq, D),
    seed,
  };
}

export function cloneParams(params) {
  const out = {};
  for (const [key, value] of Object.entries(params)) out[key] = new Float64Array(value);
  return out;
}

export function zeroGrads(params) {
  const grads = {};
  for (const [key, value] of Object.entries(params)) grads[key] = zeros(value.length);
  return grads;
}

export function forward(model, tokenIds, options = {}) {
  const { params, config, pe } = model;
  const D = config.dModel;
  const F = config.dFF;
  const V = config.vocabSize;
  const T = tokenIds.length;
  if (T < 1) throw new Error("序列不能为空");
  if (T > config.maxSeq) throw new Error("序列超过最大长度");

  const x0 = zeros(T * D);
  for (let t = 0; t < T; t += 1) {
    const id = tokenIds[t];
    if (id < 0 || id >= V) throw new Error("词元编号超出词表范围");
    for (let i = 0; i < D; i += 1) {
      x0[t * D + i] = params.tokEmb[id * D + i] + pe[t * D + i];
    }
  }

  const attn = attentionFromHidden(x0, T, D, config.nHeads, params.Wq, params.Wk, params.Wv);
  const attnProj = zeros(T * D);
  matmul(attn.concat, T, D, params.Wo, D, attnProj);

  const x1 = zeros(T * D);
  for (let i = 0; i < x1.length; i += 1) x1[i] = x0[i] + attnProj[i];

  const ffPre = zeros(T * F);
  matmul(x1, T, D, params.W1, F, ffPre);
  addBias(ffPre, T, F, params.b1);
  const ffHid = reluForward(ffPre);

  const ffOut = zeros(T * D);
  matmul(ffHid, T, F, params.W2, D, ffOut);
  addBias(ffOut, T, D, params.b2);

  const x2 = zeros(T * D);
  for (let i = 0; i < x2.length; i += 1) x2[i] = x1[i] + ffOut[i];

  const logits = zeros(T * V);
  matmul(x2, T, D, params.Wu, V, logits);
  addBias(logits, T, V, params.bu);

  const probs = [];
  for (let t = 0; t < T; t += 1) {
    probs.push(softmax(logits.subarray(t * V, (t + 1) * V)));
  }

  const cache = options.cache
    ? { tokenIds: tokenIds.slice(), x0, attn, attnProj, x1, ffPre, ffHid, ffOut, x2, logits }
    : null;

  return {
    logits,
    probs,
    hidden: x2,
    attention: attn.meanWeights,
    headAttention: attn.headWeights,
    cache,
    length: T,
  };
}

export function sequenceLoss(model, inputs, targets) {
  const out = forward(model, inputs, { cache: true });
  const V = model.config.vocabSize;
  const T = inputs.length;
  let loss = 0;
  const dLogits = zeros(T * V);
  for (let t = 0; t < T; t += 1) {
    const target = targets[t];
    const p = Math.max(out.probs[t][target], 1e-12);
    loss += -Math.log(p);
    for (let v = 0; v < V; v += 1) {
      dLogits[t * V + v] = out.probs[t][v];
    }
    dLogits[t * V + target] -= 1;
  }
  loss /= T;
  for (let i = 0; i < dLogits.length; i += 1) dLogits[i] /= T;
  return { loss, dLogits, cache: out.cache, probs: out.probs, attention: out.attention };
}

export function backward(model, cache, dLogits, grads) {
  const { params, config } = model;
  const D = config.dModel;
  const F = config.dFF;
  const V = config.vocabSize;
  const T = cache.tokenIds.length;

  const dX2 = zeros(T * D);
  matmulBackward(cache.x2, T, D, params.Wu, V, dLogits, dX2, grads.Wu);
  addBiasBackward(dLogits, T, V, grads.bu);

  const dX1 = new Float64Array(dX2);
  const dFFOut = new Float64Array(dX2);
  const dFFHid = zeros(T * F);
  matmulBackward(cache.ffHid, T, F, params.W2, D, dFFOut, dFFHid, grads.W2);
  addBiasBackward(dFFOut, T, D, grads.b2);

  const dFFPre = zeros(T * F);
  reluBackward(cache.ffPre, dFFHid, dFFPre);
  matmulBackward(cache.x1, T, D, params.W1, F, dFFPre, dX1, grads.W1);
  addBiasBackward(dFFPre, T, F, grads.b1);

  const dX0 = new Float64Array(dX1);
  const dAttnProj = new Float64Array(dX1);
  const dConcat = zeros(T * D);
  matmulBackward(cache.attn.concat, T, D, params.Wo, D, dAttnProj, dConcat, grads.Wo);

  attentionBackward(model, cache, dConcat, dX0, grads);
  embeddingBackward(cache.tokenIds, dX0, D, grads.tokEmb);
}

export function createAdam(params, lr = 0.03) {
  const m = {};
  const v = {};
  for (const [key, value] of Object.entries(params)) {
    m[key] = zeros(value.length);
    v[key] = zeros(value.length);
  }
  return { m, v, t: 0, lr, beta1: 0.9, beta2: 0.999, eps: 1e-8 };
}

export function adamStep(params, grads, opt, clipNorm = 1) {
  opt.t += 1;
  const gnorm = gradNorm(grads);
  const scale = gnorm > clipNorm ? clipNorm / gnorm : 1;
  const b1t = 1 - opt.beta1 ** opt.t;
  const b2t = 1 - opt.beta2 ** opt.t;
  for (const key of Object.keys(params)) {
    const p = params[key];
    const g = grads[key];
    const m = opt.m[key];
    const v = opt.v[key];
    for (let i = 0; i < p.length; i += 1) {
      const gi = g[i] * scale;
      m[i] = opt.beta1 * m[i] + (1 - opt.beta1) * gi;
      v[i] = opt.beta2 * v[i] + (1 - opt.beta2) * gi * gi;
      const mhat = m[i] / b1t;
      const vhat = v[i] / b2t;
      p[i] -= (opt.lr * mhat) / (Math.sqrt(vhat) + opt.eps);
    }
  }
}

export function trainStep(model, batch, opt) {
  const grads = zeroGrads(model.params);
  let totalLoss = 0;
  for (const example of batch) {
    const { loss, dLogits, cache } = sequenceLoss(model, example.inputs, example.targets);
    totalLoss += loss;
    backward(model, cache, dLogits, grads);
  }
  const n = Math.max(batch.length, 1);
  for (const key of Object.keys(grads)) {
    const g = grads[key];
    for (let i = 0; i < g.length; i += 1) g[i] /= n;
  }
  adamStep(model.params, grads, opt);
  return totalLoss / n;
}

export function makeWindows(tokenIds, seqLen) {
  const windows = [];
  if (tokenIds.length < 2) return windows;
  const width = Math.max(2, Math.min(seqLen, tokenIds.length));
  for (let start = 0; start + 1 < tokenIds.length; start += 1) {
    const end = Math.min(tokenIds.length, start + width);
    const slice = tokenIds.slice(start, end);
    if (slice.length < 2) continue;
    windows.push({
      inputs: slice.slice(0, -1),
      targets: slice.slice(1),
    });
    if (end === tokenIds.length) break;
  }
  return windows;
}

export function encodeCorpus(text, vocab, addSpecial = true) {
  const ids = [];
  if (addSpecial) ids.push(BOS_ID);
  for (const ch of Array.from(text)) {
    ids.push(vocab.tokenToId.has(ch) ? vocab.tokenToId.get(ch) : 3);
  }
  if (addSpecial) ids.push(EOS_ID);
  return ids;
}

export function evaluateLoss(model, windows) {
  if (!windows.length) return 0;
  let sum = 0;
  for (const example of windows) {
    sum += sequenceLoss(model, example.inputs, example.targets).loss;
  }
  return sum / windows.length;
}

export function nextLogits(model, tokenIds) {
  const maxSeq = model.config.maxSeq;
  const ctx = tokenIds.slice(-maxSeq);
  const out = forward(model, ctx);
  const V = model.config.vocabSize;
  const last = ctx.length - 1;
  return out.logits.subarray(last * V, (last + 1) * V);
}

export function inspectForward(model, tokenIds) {
  return forward(model, tokenIds, { cache: true });
}

export function paramsToJSON(params) {
  const out = {};
  for (const [key, value] of Object.entries(params)) out[key] = Array.from(value);
  return out;
}

export function paramsFromJSON(data, expected) {
  if (!data || typeof data !== "object") throw new Error("模型参数缺失");
  const params = {};
  for (const key of Object.keys(expected)) {
    const arr = data[key];
    if (!Array.isArray(arr) || arr.length !== expected[key].length) {
      throw new Error(`参数 ${key} 形状不匹配`);
    }
    const typed = new Float64Array(arr.length);
    for (let i = 0; i < arr.length; i += 1) {
      const n = Number(arr[i]);
      if (!Number.isFinite(n)) throw new Error(`参数 ${key} 含有非有限数值`);
      typed[i] = n;
    }
    params[key] = typed;
  }
  return params;
}

function attentionBackward(model, cache, dConcat, dX0, grads) {
  const { params, config } = model;
  const D = config.dModel;
  const H = config.nHeads;
  const Dh = D / H;
  const T = cache.tokenIds.length;
  const { Q, K, V, headWeights } = cache.attn;
  const scale = 1 / Math.sqrt(Dh);

  const dQ = zeros(T * D);
  const dK = zeros(T * D);
  const dV = zeros(T * D);

  for (let h = 0; h < H; h += 1) {
    const weights = headWeights[h];
    for (let i = 0; i < T; i += 1) {
      const dOut = zeros(Dh);
      for (let d = 0; d < Dh; d += 1) dOut[d] = dConcat[i * D + h * Dh + d];

      const dW = zeros(T);
      for (let j = 0; j <= i; j += 1) {
        let dot = 0;
        for (let d = 0; d < Dh; d += 1) {
          const v = V[j * D + h * Dh + d];
          dot += dOut[d] * v;
          dV[j * D + h * Dh + d] += weights[i][j] * dOut[d];
        }
        dW[j] = dot;
      }

      let weighted = 0;
      for (let j = 0; j <= i; j += 1) weighted += weights[i][j] * dW[j];
      const dScore = zeros(T);
      for (let j = 0; j <= i; j += 1) dScore[j] = weights[i][j] * (dW[j] - weighted);

      for (let j = 0; j <= i; j += 1) {
        const ds = dScore[j] * scale;
        for (let d = 0; d < Dh; d += 1) {
          dQ[i * D + h * Dh + d] += ds * K[j * D + h * Dh + d];
          dK[j * D + h * Dh + d] += ds * Q[i * D + h * Dh + d];
        }
      }
    }
  }

  const X = cache.x0;
  matmulBackward(X, T, D, params.Wq, D, dQ, dX0, grads.Wq);
  matmulBackward(X, T, D, params.Wk, D, dK, dX0, grads.Wk);
  matmulBackward(X, T, D, params.Wv, D, dV, dX0, grads.Wv);
}

function embeddingBackward(tokenIds, dX0, dModel, dEmb) {
  for (let t = 0; t < tokenIds.length; t += 1) {
    const id = tokenIds[t];
    for (let i = 0; i < dModel; i += 1) dEmb[id * dModel + i] += dX0[t * dModel + i];
  }
}

function gradNorm(grads) {
  let sum = 0;
  for (const g of Object.values(grads)) {
    for (let i = 0; i < g.length; i += 1) sum += g[i] * g[i];
  }
  return Math.sqrt(sum);
}
