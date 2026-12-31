/**
 * Reed–Solomon codec over GF(256).
 * Polynomials are stored with the highest-degree coefficient first.
 * A block of nsym parity symbols corrects up to floor(nsym/2) unknown errors.
 */

import {
  gfDiv,
  gfInv,
  gfMul,
  gfPow,
  polyEval,
  polyMul,
  polyScale,
} from "./gf256.mjs";

const MAX_BLOCK = 255;

function polyAdd(p, q) {
  const out = new Array(Math.max(p.length, q.length)).fill(0);
  for (let i = 0; i < p.length; i++) out[i + out.length - p.length] = p[i];
  for (let i = 0; i < q.length; i++) out[i + out.length - q.length] ^= q[i];
  return out;
}

function polyDiv(dividend, divisor) {
  const out = dividend.slice();
  for (let i = 0; i < dividend.length - (divisor.length - 1); i++) {
    const coef = out[i];
    if (coef !== 0) {
      for (let j = 1; j < divisor.length; j++) {
        if (divisor[j] !== 0) out[i + j] ^= gfMul(divisor[j], coef);
      }
    }
  }
  const sep = divisor.length - 1;
  return { quot: out.slice(0, out.length - sep), rem: out.slice(out.length - sep) };
}

export function rsGeneratorPoly(nsym) {
  let g = [1];
  for (let i = 0; i < nsym; i++) {
    g = Array.from(polyMul(Uint8Array.from(g), new Uint8Array([1, gfPow(2, i)])));
  }
  return g;
}

export function rsEncodeBlock(data, nsym) {
  if (nsym <= 0) return new Uint8Array(data);
  if (data.length + nsym > MAX_BLOCK) {
    throw new Error("Reed–Solomon 分组超过 255 符号");
  }
  const gen = rsGeneratorPoly(nsym);
  const out = new Uint8Array(data.length + nsym);
  out.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = out[i];
    if (coef === 0) continue;
    for (let j = 1; j < gen.length; j++) {
      out[i + j] ^= gfMul(gen[j], coef);
    }
  }
  out.set(data);
  return out;
}

function calcSyndromes(msg, nsym) {
  const synd = [0];
  for (let i = 0; i < nsym; i++) synd.push(polyEval(msg, gfPow(2, i)));
  return synd;
}

function findErrorLocator(synd, nsym) {
  let errLoc = [1];
  let oldLoc = [1];
  const syndShift = synd.length - nsym;
  for (let i = 0; i < nsym; i++) {
    const K = i + syndShift;
    let delta = synd[K];
    for (let j = 1; j < errLoc.length; j++) {
      delta ^= gfMul(errLoc[errLoc.length - 1 - j], synd[K - j]);
    }
    oldLoc = oldLoc.concat([0]);
    if (delta !== 0) {
      if (oldLoc.length > errLoc.length) {
        const newLoc = Array.from(polyScale(Uint8Array.from(oldLoc), delta));
        oldLoc = Array.from(polyScale(Uint8Array.from(errLoc), gfInv(delta)));
        errLoc = newLoc;
      }
      errLoc = polyAdd(errLoc, Array.from(polyScale(Uint8Array.from(oldLoc), delta)));
    }
  }
  while (errLoc.length && errLoc[0] === 0) errLoc.shift();
  const errs = errLoc.length - 1;
  if (errs * 2 > nsym) throw new Error("错误过多，无法纠正");
  return errLoc;
}

function findErrors(errLoc, nmess) {
  const errs = errLoc.length - 1;
  const errPos = [];
  for (let i = 0; i < nmess; i++) {
    if (polyEval(Uint8Array.from(errLoc), gfPow(2, i)) === 0) {
      errPos.push(nmess - 1 - i);
    }
  }
  if (errPos.length !== errs) throw new Error("无法定位错误符号");
  return errPos;
}

function findErrataLocator(coefPos) {
  let eLoc = [1];
  for (const i of coefPos) {
    eLoc = Array.from(
      polyMul(Uint8Array.from(eLoc), Uint8Array.from(polyAdd([1], [gfPow(2, i), 0])))
    );
  }
  return eLoc;
}

function findErrorEvaluator(synd, errLoc, nsym) {
  const prod = Array.from(polyMul(Uint8Array.from(synd), Uint8Array.from(errLoc)));
  const divisor = [1].concat(new Array(nsym + 1).fill(0));
  return polyDiv(prod, divisor).rem;
}

function correctErrata(msg, synd, errPos) {
  const coefPos = errPos.map((p) => msg.length - 1 - p);
  const errLoc = findErrataLocator(coefPos);
  const syndRev = synd.slice().reverse();
  const errEval = findErrorEvaluator(syndRev, errLoc, errLoc.length - 1).reverse();

  const X = [];
  for (let i = 0; i < coefPos.length; i++) {
    const l = 255 - coefPos[i];
    X.push(gfPow(2, -l));
  }

  const E = new Uint8Array(msg.length);
  for (let i = 0; i < X.length; i++) {
    const Xi = X[i];
    const XiInv = gfInv(Xi);
    let errLocPrime = 1;
    for (let j = 0; j < X.length; j++) {
      if (j !== i) {
        errLocPrime = gfMul(errLocPrime, 1 ^ gfMul(XiInv, X[j]));
      }
    }
    let y = polyEval(Uint8Array.from(errEval.slice().reverse()), XiInv);
    y = gfMul(Xi, y);
    if (errLocPrime === 0) throw new Error("Forney 分母为零");
    E[errPos[i]] = gfDiv(y, errLocPrime);
  }

  const corrected = new Uint8Array(msg);
  for (let i = 0; i < msg.length; i++) corrected[i] ^= E[i];
  return { corrected, magnitudes: E };
}

export function rsDecodeBlock(msg, nsym) {
  if (nsym <= 0) {
    return { data: new Uint8Array(msg), corrected: 0, positions: [] };
  }
  const received = new Uint8Array(msg);
  let synd = calcSyndromes(received, nsym);
  if (synd.every((s) => s === 0)) {
    return {
      data: received.slice(0, received.length - nsym),
      corrected: 0,
      positions: [],
    };
  }

  const errLoc = findErrorLocator(synd, nsym).reverse();
  const errPos = findErrors(errLoc, received.length);
  const { corrected, magnitudes } = correctErrata(received, synd, errPos);

  synd = calcSyndromes(corrected, nsym);
  if (synd.some((s) => s !== 0)) throw new Error("里德–所罗门纠错失败");

  const positions = [];
  for (let i = 0; i < magnitudes.length; i++) {
    if (magnitudes[i] !== 0) positions.push(i);
  }
  return {
    data: corrected.slice(0, corrected.length - nsym),
    corrected: positions.length,
    positions,
  };
}

export function planBlocks(dataLen, nsymTotal) {
  const total = dataLen + nsymTotal;
  let blocks = 1;
  while (Math.ceil(total / blocks) > MAX_BLOCK) blocks++;
  const plan = [];
  let remainingData = dataLen;
  let remainingNsym = nsymTotal;
  for (let i = 0; i < blocks; i++) {
    const left = blocks - i;
    const k = Math.ceil(remainingData / left);
    const nsym = Math.max(2, Math.ceil(remainingNsym / left));
    if (k + nsym > MAX_BLOCK) throw new Error("无法规划里德–所罗门分组");
    plan.push({ k, nsym, len: k + nsym });
    remainingData -= k;
    remainingNsym -= nsym;
  }
  return plan;
}

export function rsEncode(data, nsymTotal) {
  const plan = planBlocks(data.length, nsymTotal);
  const encodedBlocks = [];
  let offset = 0;
  for (const b of plan) {
    const slice = data.slice(offset, offset + b.k);
    if (slice.length !== b.k) throw new Error("RS 编码长度不匹配");
    encodedBlocks.push(rsEncodeBlock(slice, b.nsym));
    offset += b.k;
  }
  const maxLen = Math.max(...encodedBlocks.map((b) => b.length));
  const out = [];
  for (let i = 0; i < maxLen; i++) {
    for (const block of encodedBlocks) {
      if (i < block.length) out.push(block[i]);
    }
  }
  return { bytes: Uint8Array.from(out), plan };
}

export function rsDecode(encoded, plan) {
  const blocks = plan.map((b) => new Uint8Array(b.len));
  let idx = 0;
  const maxLen = Math.max(...plan.map((b) => b.len));
  for (let i = 0; i < maxLen; i++) {
    for (let b = 0; b < plan.length; b++) {
      if (i < plan[b].len) {
        if (idx >= encoded.length) throw new Error("里德–所罗门码流被截断");
        blocks[b][i] = encoded[idx++];
      }
    }
  }
  const dataParts = [];
  let corrected = 0;
  const allPositions = [];
  for (let b = 0; b < plan.length; b++) {
    const result = rsDecodeBlock(blocks[b], plan[b].nsym);
    dataParts.push(result.data);
    corrected += result.corrected;
    allPositions.push(result.positions);
  }
  const data = new Uint8Array(plan.reduce((s, b) => s + b.k, 0));
  let o = 0;
  for (const part of dataParts) {
    data.set(part, o);
    o += part.length;
  }
  return { data, corrected, blockPositions: allPositions, plan };
}

export function eccByteCount(totalBytes, level) {
  const ratio = level === "low" ? 0.15 : level === "high" ? 0.45 : 0.3;
  let nsym = Math.max(4, Math.round(totalBytes * ratio));
  if (nsym >= totalBytes - 9) nsym = Math.max(4, Math.floor((totalBytes - 9) * 0.5));
  if (nsym >= totalBytes) nsym = Math.max(2, totalBytes - 1);
  return nsym;
}

export { MAX_BLOCK };
