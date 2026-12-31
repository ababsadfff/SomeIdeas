/** 用 Goertzel 与谐波梳状评分自动判别 50/60 Hz 工频。 */

function goertzelPower(signal, sampleRate, freq, start, length) {
  const n = Math.min(length, signal.length - start);
  if (n <= 8) return 0;
  const w = (2 * Math.PI * freq) / sampleRate;
  const coeff = 2 * Math.cos(w);
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < n; i++) {
    const s0 = signal[start + i] + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  const power = s1 * s1 + s2 * s2 - coeff * s1 * s2;
  return power / (n * n);
}

function windowStarts(length, win, hop) {
  const starts = [];
  if (length <= win) {
    starts.push(0);
    return starts;
  }
  for (let s = 0; s + win <= length; s += hop) starts.push(s);
  if (starts[starts.length - 1] !== length - win) starts.push(length - win);
  return starts;
}

function rmsOf(signal, start, length) {
  const n = Math.min(length, signal.length - start);
  let s = 0;
  for (let i = 0; i < n; i++) s += signal[start + i] * signal[start + i];
  return Math.sqrt(s / Math.max(1, n));
}

function familyScore(signal, sampleRate, mainsHz, maxHarmonics, starts, win) {
  const nyquist = sampleRate * 0.48;
  const harmonics = [];
  let score = 0;
  let hits = 0;

  for (let h = 1; h <= maxHarmonics; h++) {
    const f = mainsHz * h;
    if (f >= nyquist) break;
    let tone = 0;
    let side = 0;
    for (const start of starts) {
      tone += goertzelPower(signal, sampleRate, f, start, win);
      side += goertzelPower(signal, sampleRate, f - 7.5, start, win);
      side += goertzelPower(signal, sampleRate, f + 7.5, start, win);
    }
    tone /= starts.length;
    side = side / (starts.length * 2) + 1e-18;
    const prominence = tone / side;
    const detected = prominence >= 4.5;
    if (detected) {
      hits++;
      score += Math.log10(prominence) * (1 / Math.sqrt(h));
    }
    harmonics.push({ harmonic: h, hz: f, prominence, power: tone });
  }

  const fund = harmonics[0];
  if (fund && fund.prominence >= 12) {
    score += Math.log10(fund.prominence);
  }
  return { score, hits, harmonics: harmonics.filter((h) => h.prominence >= 4.5), all: harmonics };
}

/**
 * 自动检测 50/60 Hz 工频及其谐波。
 * 优先分析能量较低的窗口，减少语音谐波对工频旁瓣的干扰。
 */
export function detectHum(signal, sampleRate, options = {}) {
  const maxHarmonics = options.maxHarmonics ?? 8;
  const win = Math.min(signal.length, options.window ?? Math.max(2048, Math.round(sampleRate * 0.35)));
  const hop = options.hop ?? Math.max(512, win >> 1);
  const allStarts = windowStarts(signal.length, win, hop);

  const ranked = allStarts
    .map((start) => ({ start, rms: rmsOf(signal, start, win) }))
    .sort((a, b) => a.rms - b.rms);
  const quietCount = Math.max(1, Math.ceil(ranked.length * 0.45));
  const quietStarts = ranked.slice(0, quietCount).map((x) => x.start);
  const useStarts = quietStarts.length ? quietStarts : allStarts;

  const s50 = familyScore(signal, sampleRate, 50, maxHarmonics, useStarts, win);
  const s60 = familyScore(signal, sampleRate, 60, maxHarmonics, useStarts, win);

  const pick50 = s50.score >= s60.score;
  const winner = pick50 ? { hz: 50, ...s50 } : { hz: 60, ...s60 };
  const loser = pick50 ? s60 : s50;
  const fund = winner.all[0];
  const strongFund = fund && fund.prominence >= 18;
  const harmonicEvidence = winner.hits >= 2 && winner.score >= 1.1;
  const detected =
    (harmonicEvidence || (strongFund && winner.hits >= 1 && winner.score >= 1.0)) &&
    winner.score > loser.score * 1.18 + 0.05;

  const confidence = detected
    ? Math.min(1, winner.score / (winner.score + loser.score + 0.4))
    : Math.min(0.49, winner.score / 6);

  return {
    detected,
    mainsHz: detected ? winner.hz : null,
    confidence,
    harmonics: winner.harmonics,
    scores: { 50: s50.score, 60: s60.score },
    hits: { 50: s50.hits, 60: s60.hits },
    window: win,
  };
}
