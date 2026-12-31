export function toBigIntStrict(value) {
  if (typeof value === "bigint") {
    if (value <= 0n) throw new Error("需要正整数");
    return value;
  }
  const text = String(value ?? "").trim();
  if (!/^[0-9]+$/.test(text)) throw new Error("请输入正整数");
  const n = BigInt(text);
  if (n <= 0n) throw new Error("需要正整数");
  return n;
}

export function clampInt(value, min, max, fallback) {
  const n = Number.parseInt(String(value), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function formatGrouped(value) {
  const sign = typeof value === "bigint" ? (value < 0n ? "-" : "") : value < 0 ? "-" : "";
  const digits = (typeof value === "bigint" ? (value < 0n ? -value : value) : Math.abs(value)).toString();
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function formatCompact(value) {
  const digits = (typeof value === "bigint" ? value : BigInt(value)).toString();
  if (digits.length <= 18) return formatGrouped(typeof value === "bigint" ? value : BigInt(digits));
  return `${digits.slice(0, 8)}…${digits.slice(-4)} · ${digits.length} 位`;
}

export function log10BigInt(value) {
  const n = typeof value === "bigint" ? value : BigInt(value);
  if (n <= 0n) return Number.NEGATIVE_INFINITY;
  const digits = n.toString();
  if (digits.length <= 15) return Math.log10(Number(n));
  const lead = Number(digits.slice(0, 15));
  return Math.log10(lead) + (digits.length - 15);
}

export function bitLength(value) {
  const n = typeof value === "bigint" ? value : BigInt(value);
  return n.toString(2).length;
}

export function factorize(input, { limit = 1_000_000 } = {}) {
  let n = typeof input === "bigint" ? input : BigInt(input);
  if (n < 0n) n = -n;
  if (n === 0n) return { factors: [], rest: 0n, complete: true };
  if (n === 1n) return { factors: [], rest: 1n, complete: true };

  const factors = [];
  const push = (p) => {
    const last = factors[factors.length - 1];
    if (last && last.p === p) last.e += 1;
    else factors.push({ p, e: 1 });
  };

  while (n % 2n === 0n) {
    push(2n);
    n /= 2n;
  }
  let p = 3n;
  const cap = BigInt(limit);
  while (p * p <= n && p <= cap) {
    while (n % p === 0n) {
      push(p);
      n /= p;
    }
    p += 2n;
  }
  if (n > 1n) {
    if (n <= cap * cap || isProbablePrime(n)) {
      push(n);
      n = 1n;
    }
  }
  return { factors, rest: n, complete: n === 1n };
}

export function formatFactors(input) {
  const { factors, rest, complete } = factorize(input);
  if ((typeof input === "bigint" ? input : BigInt(input)) === 1n) return "1";
  const parts = factors.map(({ p, e }) => {
    const base = p.toString();
    return e === 1 ? base : `${base}^${e}`;
  });
  if (!complete && rest > 1n) parts.push(formatCompact(rest));
  return parts.join(" × ") || String(input);
}

export function isProbablePrime(n) {
  const v = typeof n === "bigint" ? n : BigInt(n);
  if (v < 2n) return false;
  if (v === 2n || v === 3n) return true;
  if (v % 2n === 0n) return false;
  const witnesses = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n];
  let d = v - 1n;
  let s = 0;
  while (d % 2n === 0n) {
    d /= 2n;
    s += 1;
  }
  for (const a of witnesses) {
    if (a >= v) continue;
    if (!millerRabinWitness(v, a, d, s)) return false;
  }
  return true;
}

function modPow(base, exp, mod) {
  let result = 1n;
  let b = base % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod;
    b = (b * b) % mod;
    e >>= 1n;
  }
  return result;
}

function millerRabinWitness(n, a, d, s) {
  let x = modPow(a, d, n);
  if (x === 1n || x === n - 1n) return true;
  for (let i = 1; i < s; i += 1) {
    x = (x * x) % n;
    if (x === n - 1n) return true;
  }
  return false;
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function mulberry32(seed) {
  let t = seed >>> 0;
  return function rand() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
