/**
 * Multi-tone FSK acoustic modem.
 *
 * 4-FSK (2 bits/symbol), Hann-windowed symbols, Goertzel tone detection,
 * acoustic preamble for synchronization and symbol-timing recovery.
 *
 * Bands:
 *   audible     ~1800–3400 Hz
 *   ultrasonic  ~17200–19200 Hz  (near-ultrasonic)
 */

export const DEFAULT_SAMPLE_RATE = 48000;
export const DEFAULT_SYMBOL_DURATION = 0.012; // 12 ms
export const BITS_PER_SYMBOL = 2;
export const TONES_PER_BAND = 4;

export const BANDS = Object.freeze({
  audible: Object.freeze({
    id: 'audible',
    label: 'Audible',
    tones: Object.freeze([1900, 2300, 2700, 3100]),
    minHz: 1800,
    maxHz: 3400,
  }),
  ultrasonic: Object.freeze({
    id: 'ultrasonic',
    label: 'Near-Ultrasonic',
    tones: Object.freeze([17400, 17800, 18200, 18600]),
    minHz: 17200,
    maxHz: 19200,
  }),
});

/**
 * Acoustic preamble (tone indices):
 *   4× highest tone  — energy lock
 *   8× alternating   — timing
 *   2× lowest tone   — start-of-data marker
 */
export const ACOUSTIC_PREAMBLE = Object.freeze([
  3, 3, 3, 3,
  0, 3, 0, 3, 0, 3, 0, 3,
  0, 0,
]);

export function resolveBand(band) {
  if (typeof band === 'string') {
    const key = band === 'near-ultrasonic' || band === 'nearUltrasonic' ? 'ultrasonic' : band;
    const resolved = BANDS[key];
    if (!resolved) throw new Error(`Unknown band: ${band}`);
    return resolved;
  }
  if (band && Array.isArray(band.tones)) return band;
  return BANDS.audible;
}

export function hannWindow(n, length) {
  if (length <= 1) return 1;
  return 0.5 * (1 - Math.cos((2 * Math.PI * n) / (length - 1)));
}

/**
 * Goertzel power at an arbitrary frequency.
 * @param {ArrayLike<number>} samples
 * @param {number} sampleRate
 * @param {number} freq
 * @returns {number}
 */
export function goertzelPower(samples, sampleRate, freq) {
  const n = samples.length;
  if (n === 0) return 0;
  const omega = (2 * Math.PI * freq) / sampleRate;
  const coeff = 2 * Math.cos(omega);
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < n; i++) {
    const s0 = samples[i] + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  const power = s1 * s1 + s2 * s2 - coeff * s1 * s2;
  return power > 0 ? power : 0;
}

function rms(samples, start, length) {
  const end = Math.min(samples.length, start + length);
  const n = end - start;
  if (n <= 0) return 0;
  let sum = 0;
  for (let i = start; i < end; i++) {
    const v = samples[i];
    sum += v * v;
  }
  return Math.sqrt(sum / n);
}

function bytesToSymbols(bytes) {
  const symbols = [];
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i] & 0xff;
    symbols.push((b >> 6) & 3, (b >> 4) & 3, (b >> 2) & 3, b & 3);
  }
  return symbols;
}

function symbolsToBytes(symbols) {
  const usable = symbols.length - (symbols.length % 4);
  const bytes = new Uint8Array(usable / 4);
  for (let i = 0, b = 0; i < usable; i += 4, b++) {
    bytes[b] =
      ((symbols[i] & 3) << 6) |
      ((symbols[i + 1] & 3) << 4) |
      ((symbols[i + 2] & 3) << 2) |
      (symbols[i + 3] & 3);
  }
  return bytes;
}

function tonePowersAt(pcm, start, window, sampleRate, tones) {
  const powers = new Array(tones.length);
  if (start < 0 || start + window > pcm.length) {
    for (let t = 0; t < tones.length; t++) powers[t] = 0;
    return powers;
  }
  // Copy a Hann-weighted analysis window to reduce leakage.
  const slice = new Float64Array(window);
  for (let i = 0; i < window; i++) {
    slice[i] = pcm[start + i] * hannWindow(i, window);
  }
  for (let t = 0; t < tones.length; t++) {
    powers[t] = goertzelPower(slice, sampleRate, tones[t]);
  }
  return powers;
}

function bestTone(powers) {
  let best = 0;
  let bestPower = powers[0];
  let total = powers[0];
  for (let i = 1; i < powers.length; i++) {
    total += powers[i];
    if (powers[i] > bestPower) {
      bestPower = powers[i];
      best = i;
    }
  }
  const confidence = bestPower / (total + 1e-18);
  return { tone: best, power: bestPower, total, confidence };
}

function analysisWindow(symbolSamples) {
  // Analyze the center of the Hann-windowed symbol where amplitude is highest.
  const window = Math.max(64, Math.round(symbolSamples * 0.7));
  const inset = Math.floor((symbolSamples - window) / 2);
  return { window, inset };
}

/**
 * Modulate framed bytes into Float32 PCM.
 *
 * @param {Uint8Array|number[]} bytes
 * @param {object} [options]
 * @returns {Float32Array}
 */
export function modulate(bytes, options = {}) {
  const sampleRate = options.sampleRate ?? DEFAULT_SAMPLE_RATE;
  const symbolDuration = options.symbolDuration ?? DEFAULT_SYMBOL_DURATION;
  const volume = Math.max(0, Math.min(1, options.volume ?? 0.7));
  const band = resolveBand(options.band ?? 'audible');
  const tones = band.tones;
  const symbolSamples = Math.max(32, Math.round(sampleRate * symbolDuration));

  const data = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
  const symbols = ACOUSTIC_PREAMBLE.concat(bytesToSymbols(data));
  // Trailing marker symbols help the demodulator see a clean end of energy.
  symbols.push(3, 3);

  const pcm = new Float32Array(symbols.length * symbolSamples);
  for (let s = 0; s < symbols.length; s++) {
    const freq = tones[symbols[s]];
    const offset = s * symbolSamples;
    for (let i = 0; i < symbolSamples; i++) {
      const w = hannWindow(i, symbolSamples);
      pcm[offset + i] = volume * w * Math.sin((2 * Math.PI * freq * i) / sampleRate);
    }
  }
  return pcm;
}

function bandEnergy(pcm, start, window, sampleRate, tones) {
  const powers = tonePowersAt(pcm, start, window, sampleRate, tones);
  let sum = 0;
  for (let i = 0; i < powers.length; i++) sum += powers[i];
  return sum;
}

function findActiveRegion(pcm, sampleRate, tones, symbolSamples) {
  const hop = Math.max(16, Math.floor(symbolSamples / 2));
  const window = Math.max(64, Math.round(symbolSamples * 0.7));
  const energies = [];
  for (let start = 0; start + window <= pcm.length; start += hop) {
    energies.push({ start, energy: bandEnergy(pcm, start, window, sampleRate, tones) });
  }
  if (energies.length === 0) return { start: 0, end: pcm.length, noiseFloor: 0, peak: 0 };

  const sorted = energies.map((e) => e.energy).sort((a, b) => a - b);
  // Use a low percentile so a clip dominated by the tone burst still has a noise estimate.
  const noiseFloor = sorted[Math.max(0, Math.floor(sorted.length * 0.05))] || 0;
  const peak = sorted[sorted.length - 1] || 0;
  const threshold = Math.max(noiseFloor * 6, peak * 0.12, 1e-8);

  let first = -1;
  let last = -1;
  for (let i = 0; i < energies.length; i++) {
    if (energies[i].energy >= threshold) {
      if (first < 0) first = i;
      last = i;
    }
  }
  if (first < 0) {
    return { start: 0, end: pcm.length, noiseFloor, peak };
  }
  const start = Math.max(0, energies[first].start - symbolSamples);
  const end = Math.min(pcm.length, energies[last].start + window + symbolSamples);
  return { start, end, noiseFloor, peak };
}

function preambleScore(pcm, symbolStart, symbolSamples, sampleRate, tones) {
  const { window, inset } = analysisWindow(symbolSamples);
  let score = 0;
  let matched = 0;
  for (let i = 0; i < ACOUSTIC_PREAMBLE.length; i++) {
    const start = symbolStart + i * symbolSamples + inset;
    if (start + window > pcm.length) return { score: -Infinity, matched: 0 };
    const powers = tonePowersAt(pcm, start, window, sampleRate, tones);
    const decision = bestTone(powers);
    const expected = ACOUSTIC_PREAMBLE[i];
    const expectedPower = powers[expected];
    let other = 0;
    for (let t = 0; t < powers.length; t++) {
      if (t !== expected) other += powers[t];
    }
    score += expectedPower - other / (powers.length - 1);
    if (decision.tone === expected) matched += 1;
  }
  return { score, matched };
}

function searchPreamble(pcm, region, sampleRate, tones, symbolSamples) {
  const hop = Math.max(4, Math.floor(symbolSamples / 8));
  const preambleSamples = ACOUSTIC_PREAMBLE.length * symbolSamples;
  const searchStart = Math.max(0, region.start - symbolSamples);
  const searchEnd = Math.min(pcm.length - preambleSamples, region.end);
  let best = { score: -Infinity, matched: 0, offset: searchStart };

  for (let offset = searchStart; offset <= searchEnd; offset += hop) {
    const result = preambleScore(pcm, offset, symbolSamples, sampleRate, tones);
    if (result.score > best.score) {
      best = { ...result, offset };
    }
  }

  // Fine search around the coarse peak, sample-accurate-ish.
  const fineHop = Math.max(1, Math.floor(symbolSamples / 48));
  const fineStart = Math.max(0, best.offset - hop);
  const fineEnd = Math.min(pcm.length - preambleSamples, best.offset + hop);
  for (let offset = fineStart; offset <= fineEnd; offset += fineHop) {
    const result = preambleScore(pcm, offset, symbolSamples, sampleRate, tones);
    if (result.score > best.score) {
      best = { ...result, offset };
    }
  }

  return best;
}

function decodeSymbols(pcm, dataStart, symbolSamples, sampleRate, tones, maxSymbols) {
  const { window, inset } = analysisWindow(symbolSamples);
  const symbols = [];
  const confidences = [];
  let cursor = dataStart;
  let lowEnergyRun = 0;

  // Estimate a per-symbol energy floor from the first few data windows after lock.
  let energyPeak = 0;

  for (let s = 0; s < maxSymbols; s++) {
    const start = Math.round(cursor) + inset;
    if (start + window > pcm.length) break;

    const powers = tonePowersAt(pcm, start, window, sampleRate, tones);
    const decision = bestTone(powers);
    energyPeak = Math.max(energyPeak, decision.total);

    if (decision.total < energyPeak * 0.04 && s > 4) {
      lowEnergyRun += 1;
      if (lowEnergyRun >= 3) break;
    } else {
      lowEnergyRun = 0;
    }

    symbols.push(decision.tone);
    confidences.push(decision.confidence);

    // Mild timing recovery: nudge toward the offset with higher expected-tone power.
    const nudge = Math.max(1, Math.floor(symbolSamples / 24));
    let bestLocal = { total: decision.total, delta: 0 };
    for (const delta of [-nudge, nudge]) {
      const altStart = start + delta;
      if (altStart < 0 || altStart + window > pcm.length) continue;
      const altPowers = tonePowersAt(pcm, altStart, window, sampleRate, tones);
      const alt = bestTone(altPowers);
      if (alt.total > bestLocal.total * 1.05) {
        bestLocal = { total: alt.total, delta };
      }
    }
    cursor += symbolSamples + bestLocal.delta * 0.35;
  }

  // Drop trailing low-confidence / trailing-marker symbols if energy collapsed.
  while (symbols.length > 0 && confidences[confidences.length - 1] < 0.4) {
    symbols.pop();
    confidences.pop();
  }

  const meanConfidence =
    confidences.length === 0
      ? 0
      : confidences.reduce((a, b) => a + b, 0) / confidences.length;

  return { symbols, meanConfidence };
}

function quietestBandEnergy(pcm, sampleRate, tones, window) {
  const hop = Math.max(16, Math.floor(window / 2));
  let minEnergy = Infinity;
  for (let start = 0; start + window <= pcm.length; start += hop) {
    minEnergy = Math.min(minEnergy, bandEnergy(pcm, start, window, sampleRate, tones));
  }
  return Number.isFinite(minEnergy) ? minEnergy : 1e-18;
}

function estimateSnrDb(pcm, lockOffset, sampleRate, tones, symbolSamples, symbolsDecoded) {
  const window = Math.max(64, Math.round(symbolSamples * 0.7));
  const signalStart = Math.min(
    pcm.length - window,
    Math.max(0, lockOffset + Math.floor(ACOUSTIC_PREAMBLE.length / 2) * symbolSamples)
  );
  const signal = bandEnergy(pcm, signalStart, window, sampleRate, tones);

  let noise = quietestBandEnergy(pcm, sampleRate, tones, window);
  if (lockOffset > window + 16) {
    noise = Math.min(noise, bandEnergy(pcm, Math.max(0, lockOffset - window - 16), window, sampleRate, tones));
  }
  const after =
    lockOffset + (ACOUSTIC_PREAMBLE.length + Math.max(symbolsDecoded, 1) + 2) * symbolSamples;
  if (after + window < pcm.length) {
    noise = Math.min(noise, bandEnergy(pcm, after, window, sampleRate, tones));
  }

  const ratio = Math.max(signal, 1e-18) / Math.max(noise, 1e-18);
  return 10 * Math.log10(ratio);
}

/**
 * Demodulate PCM back into framed bytes.
 *
 * @param {Float32Array|number[]} pcm
 * @param {object} [options]
 * @returns {{
 *   bytes: Uint8Array,
 *   locked: boolean,
 *   lockOffset: number,
 *   preambleMatched: number,
 *   meanConfidence: number,
 *   snrDb: number,
 *   symbolSamples: number,
 *   sampleRate: number,
 *   band: string
 * } | null}
 */
export function demodulate(pcm, options = {}) {
  const sampleRate = options.sampleRate ?? DEFAULT_SAMPLE_RATE;
  const symbolDuration = options.symbolDuration ?? DEFAULT_SYMBOL_DURATION;
  const band = resolveBand(options.band ?? 'audible');
  const tones = band.tones;
  const symbolSamples = Math.max(32, Math.round(sampleRate * symbolDuration));
  const samples = pcm instanceof Float32Array ? pcm : Float32Array.from(pcm);

  if (samples.length < symbolSamples * (ACOUSTIC_PREAMBLE.length + 4)) {
    return null;
  }

  const region = findActiveRegion(samples, sampleRate, tones, symbolSamples);
  const lock = searchPreamble(samples, region, sampleRate, tones, symbolSamples);
  const minMatched = options.minPreambleMatched ?? 10;
  if (lock.matched < minMatched || !Number.isFinite(lock.score)) {
    return null;
  }

  const dataStart = lock.offset + ACOUSTIC_PREAMBLE.length * symbolSamples;
  const maxSymbols = options.maxSymbols ?? 4096;
  const decoded = decodeSymbols(
    samples,
    dataStart,
    symbolSamples,
    sampleRate,
    tones,
    maxSymbols
  );
  if (decoded.symbols.length < 8) return null;

  const bytes = symbolsToBytes(decoded.symbols);
  const snrDb = estimateSnrDb(
    samples,
    lock.offset,
    sampleRate,
    tones,
    symbolSamples,
    decoded.symbols.length
  );

  return {
    bytes,
    locked: true,
    lockOffset: lock.offset,
    preambleMatched: lock.matched,
    meanConfidence: decoded.meanConfidence,
    snrDb,
    symbolSamples,
    sampleRate,
    band: band.id,
    symbolsDecoded: decoded.symbols.length,
  };
}

/**
 * Concatenate leading/trailing silence around a PCM buffer.
 */
export function padSilence(pcm, sampleRate, leadingSec = 0.25, trailingSec = 0.25) {
  const lead = Math.max(0, Math.round(sampleRate * leadingSec));
  const trail = Math.max(0, Math.round(sampleRate * trailingSec));
  const out = new Float32Array(lead + pcm.length + trail);
  out.set(pcm, lead);
  return out;
}

/**
 * Add zero-mean Gaussian noise (Box–Muller).
 */
export function addGaussianNoise(pcm, sigma, rng = Math.random) {
  const out = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) {
    let u = 0;
    let v = 0;
    while (u === 0) u = rng();
    while (v === 0) v = rng();
    const n = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    out[i] = pcm[i] + sigma * n;
  }
  return out;
}

export function measureRms(pcm) {
  return rms(pcm, 0, pcm.length);
}

/**
 * Streaming helper for live microphone capture.
 * Accumulates samples while band energy is present, then demodulates the clip.
 */
export function createStreamDemodulator(options = {}) {
  const sampleRate = options.sampleRate ?? DEFAULT_SAMPLE_RATE;
  const symbolDuration = options.symbolDuration ?? DEFAULT_SYMBOL_DURATION;
  const band = resolveBand(options.band ?? 'audible');
  const symbolSamples = Math.max(32, Math.round(sampleRate * symbolDuration));
  const window = Math.max(64, Math.round(symbolSamples * 0.7));
  const maxClipSamples = Math.round(sampleRate * (options.maxClipSeconds ?? 45));

  let collecting = false;
  let silenceHops = 0;
  let noiseFloor = 1e-6;
  let locked = false;
  const chunks = [];
  let collected = 0;
  const pending = [];
  let pendingLength = 0;

  function currentClip() {
    const clip = new Float32Array(collected);
    let offset = 0;
    for (const c of chunks) {
      clip.set(c, offset);
      offset += c.length;
    }
    return clip;
  }

  function resetClip() {
    chunks.length = 0;
    collected = 0;
    collecting = false;
    silenceHops = 0;
    locked = false;
  }

  function hopEnergy(hop) {
    if (hop.length < window) return 0;
    return bandEnergy(hop, 0, Math.min(window, hop.length), sampleRate, band.tones);
  }

  return {
    get locked() {
      return locked;
    },
    get collecting() {
      return collecting;
    },
    /**
     * Push a PCM chunk. Returns a demodulation result when a clip completes.
     */
    push(chunk) {
      const input = chunk instanceof Float32Array ? chunk : Float32Array.from(chunk);
      pending.push(input);
      pendingLength += input.length;

      let result = null;
      const hopSize = symbolSamples;
      while (pendingLength >= hopSize) {
        const hop = new Float32Array(hopSize);
        let filled = 0;
        while (filled < hopSize) {
          const head = pending[0];
          const need = hopSize - filled;
          if (head.length <= need) {
            hop.set(head, filled);
            filled += head.length;
            pending.shift();
          } else {
            hop.set(head.subarray(0, need), filled);
            pending[0] = head.subarray(need);
            filled += need;
          }
        }
        pendingLength -= hopSize;

        const energy = hopEnergy(hop);
        if (!collecting) {
          noiseFloor = noiseFloor * 0.95 + energy * 0.05;
          if (energy > Math.max(noiseFloor * 10, 1e-5)) {
            collecting = true;
            locked = true;
            silenceHops = 0;
            chunks.push(hop);
            collected += hop.length;
          }
        } else {
          chunks.push(hop);
          collected += hop.length;
          if (energy < Math.max(noiseFloor * 6, 1e-6)) {
            silenceHops += 1;
          } else {
            silenceHops = 0;
            locked = true;
          }

          const ended = silenceHops >= 8;
          const overflow = collected >= maxClipSamples;
          if (ended || overflow) {
            const clip = currentClip();
            result = demodulate(clip, { sampleRate, symbolDuration, band: band.id });
            resetClip();
          }
        }
      }
      return result;
    },
    reset() {
      pending.length = 0;
      pendingLength = 0;
      resetClip();
    },
  };
}

/**
 * Duration in seconds of a modulated payload.
 */
export function estimateDuration(byteLength, options = {}) {
  const sampleRate = options.sampleRate ?? DEFAULT_SAMPLE_RATE;
  const symbolDuration = options.symbolDuration ?? DEFAULT_SYMBOL_DURATION;
  const symbolSamples = Math.max(32, Math.round(sampleRate * symbolDuration));
  const symbols = ACOUSTIC_PREAMBLE.length + byteLength * 4 + 2;
  return (symbols * symbolSamples) / sampleRate;
}
