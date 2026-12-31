/** Minimal complex arithmetic for the statevector engine. */

export function c(re = 0, im = 0) {
  return { re, im };
}

export function cAdd(a, b) {
  return { re: a.re + b.re, im: a.im + b.im };
}

export function cSub(a, b) {
  return { re: a.re - b.re, im: a.im - b.im };
}

export function cMul(a, b) {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}

export function cScale(a, s) {
  return { re: a.re * s, im: a.im * s };
}

export function cConj(a) {
  return { re: a.re, im: -a.im };
}

export function cAbs2(a) {
  return a.re * a.re + a.im * a.im;
}

export function cAbs(a) {
  return Math.hypot(a.re, a.im);
}

export function cArg(a) {
  return Math.atan2(a.im, a.re);
}

export function cExpI(theta) {
  return { re: Math.cos(theta), im: Math.sin(theta) };
}

export function cNearlyEqual(a, b, eps = 1e-10) {
  return Math.abs(a.re - b.re) <= eps && Math.abs(a.im - b.im) <= eps;
}

export function formatComplex(a, digits = 4) {
  const re = Number(a.re.toFixed(digits));
  const im = Number(a.im.toFixed(digits));
  if (Math.abs(im) < 10 ** -digits) return `${re}`;
  if (Math.abs(re) < 10 ** -digits) return `${im}i`;
  const sign = im < 0 ? "−" : "+";
  return `${re} ${sign} ${Math.abs(im)}i`;
}

export const ZERO = c(0, 0);
export const ONE = c(1, 0);
export const I = c(0, 1);
export const NEG_I = c(0, -1);
export const NEG_ONE = c(-1, 0);
export const SQRT1_2 = Math.SQRT1_2;
