/** GF(256) arithmetic for Reed–Solomon, primitive polynomial 0x11d. */

const PRIM = 0x11d;
const SIZE = 256;

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(SIZE);

(function initTables() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= PRIM;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

export function gfAdd(a, b) {
  return a ^ b;
}

export function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

export function gfDiv(a, b) {
  if (b === 0) throw new Error("GF(256) division by zero");
  if (a === 0) return 0;
  return EXP[(LOG[a] + 255 - LOG[b]) % 255];
}

export function gfPow(a, n) {
  if (n === 0) return 1;
  if (a === 0) return 0;
  let expn = n;
  let base = a;
  if (expn < 0) {
    base = gfInv(a);
    expn = -expn;
  }
  let r = 1;
  while (expn > 0) {
    if (expn & 1) r = gfMul(r, base);
    base = gfMul(base, base);
    expn >>= 1;
  }
  return r;
}

export function gfInv(a) {
  if (a === 0) throw new Error("GF(256) inverse of zero");
  return EXP[255 - LOG[a]];
}

export function gfExp(n) {
  return EXP[((n % 255) + 255) % 255];
}

export function gfLog(a) {
  if (a === 0) throw new Error("GF(256) log of zero");
  return LOG[a];
}

export function polyScale(p, x) {
  const out = new Uint8Array(p.length);
  for (let i = 0; i < p.length; i++) out[i] = gfMul(p[i], x);
  return out;
}

export function polyAdd(p, q) {
  const out = new Uint8Array(Math.max(p.length, q.length));
  for (let i = 0; i < p.length; i++) out[i + out.length - p.length] = p[i];
  for (let i = 0; i < q.length; i++) out[i + out.length - q.length] ^= q[i];
  return out;
}

export function polyMul(p, q) {
  const out = new Uint8Array(p.length + q.length - 1);
  for (let j = 0; j < q.length; j++) {
    for (let i = 0; i < p.length; i++) {
      out[i + j] ^= gfMul(p[i], q[j]);
    }
  }
  return out;
}

export function polyEval(p, x) {
  let y = p[0];
  for (let i = 1; i < p.length; i++) y = gfMul(y, x) ^ p[i];
  return y;
}

export function polyDiv(dividend, divisor) {
  const out = new Uint8Array(dividend);
  for (let i = 0; i < dividend.length - (divisor.length - 1); i++) {
    const coef = out[i];
    if (coef !== 0) {
      for (let j = 1; j < divisor.length; j++) {
        if (divisor[j] !== 0) out[i + j] ^= gfMul(divisor[j], coef);
      }
    }
  }
  const sep = divisor.length - 1;
  return {
    quot: out.slice(0, out.length - sep),
    rem: out.slice(out.length - sep),
  };
}
