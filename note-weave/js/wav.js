/**
 * 16-bit PCM WAV encoding and a deterministic offline synthesizer.
 * Works in Node.js and the browser. No Web Audio required.
 */

import { midiToFreq, parsePitch, quantizeMidi } from './scales.js';
import { isTrackAudible } from './project.js';

export function encodeWav(channelData, sampleRate = 44100) {
  const channels = Array.isArray(channelData) ? channelData : [channelData];
  const numChannels = Math.max(1, channels.length);
  const length = channels[0].length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < length; i += 1) {
    for (let c = 0; c < numChannels; c += 1) {
      const sample = channels[c][i] ?? 0;
      view.setInt16(offset, floatTo16(sample), true);
      offset += 2;
    }
  }
  return new Uint8Array(buffer);
}

export function decodeWavHeader(bytes) {
  const view = bytes instanceof DataView ? bytes : new DataView(toArrayBuffer(bytes));
  const riff = readAscii(view, 0, 4);
  const wave = readAscii(view, 8, 4);
  const fmt = readAscii(view, 12, 4);
  const dataTag = readAscii(view, 36, 4);
  return {
    riff,
    wave,
    fmt,
    audioFormat: view.getUint16(20, true),
    channels: view.getUint16(22, true),
    sampleRate: view.getUint32(24, true),
    byteRate: view.getUint32(28, true),
    blockAlign: view.getUint16(32, true),
    bitsPerSample: view.getUint16(34, true),
    dataTag,
    dataSize: view.getUint32(40, true),
    fileSize: view.byteLength,
  };
}

export function isValidPcmWav(bytes) {
  if (!bytes || bytes.byteLength < 44) return false;
  const h = decodeWavHeader(bytes);
  if (h.riff !== 'RIFF' || h.wave !== 'WAVE' || h.fmt !== 'fmt ') return false;
  if (h.audioFormat !== 1 || h.bitsPerSample !== 16) return false;
  if (h.dataTag !== 'data') return false;
  if (h.channels < 1 || h.channels > 2) return false;
  if (h.blockAlign !== h.channels * 2) return false;
  if (h.byteRate !== h.sampleRate * h.blockAlign) return false;
  if (44 + h.dataSize !== h.fileSize) return false;
  return true;
}

export function renderProjectToPcm(project, options = {}) {
  const sampleRate = options.sampleRate || 44100;
  const bars = options.bars || 2;
  const steps = project.steps || 16;
  const bpm = project.bpm || 100;
  const swing = project.swing || 0;
  const stepDur = 60 / bpm / 4;
  const totalSteps = steps * bars;
  const duration = stepTime(totalSteps, stepDur, swing) + 0.6;
  const length = Math.ceil(duration * sampleRate);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const rng = mulberry32(0x9e3779b9);

  for (let bar = 0; bar < bars; bar += 1) {
    for (let s = 0; s < steps; s += 1) {
      const stepIndex = bar * steps + s;
      const t = stepTime(stepIndex, stepDur, swing);
      for (const track of project.tracks) {
        if (!isTrackAudible(track, project)) continue;
        const cell = track.steps[s];
        if (!cell || cell.type === 'rest') continue;
        const gain = (track.volume ?? 0.7) * (project.master?.volume ?? 0.85);
        if (track.kind === 'drum') {
          renderDrum(track.voice, cell, t, gain, left, right, sampleRate, rng);
        } else {
          renderSynth(track, cell, t, stepDur, gain, project, left, right, sampleRate);
        }
      }
    }
  }

  applyMasterFx(left, right, sampleRate, project.master || {});
  normalizePeak(left, right, 0.89);
  return { left, right, sampleRate, duration };
}

export function renderProjectToWav(project, options = {}) {
  const pcm = renderProjectToPcm(project, options);
  return encodeWav([pcm.left, pcm.right], pcm.sampleRate);
}

function renderDrum(voice, cell, time, gain, left, right, sampleRate, rng) {
  const accent = cell.accent ? 1.25 : 1;
  const g = gain * accent;
  if (voice === 'snare') renderSnare(time, g, left, right, sampleRate, rng);
  else if (voice === 'hat') renderHat(time, g, left, right, sampleRate, rng);
  else renderKick(time, g, left, right, sampleRate);
}

function renderKick(time, gain, left, right, sampleRate) {
  const dur = 0.32;
  const start = Math.floor(time * sampleRate);
  const n = Math.floor(dur * sampleRate);
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    const freq = 148 * Math.exp(-t * 18) + 38;
    const env = Math.exp(-t * 9) * (1 - Math.exp(-t * 400));
    const sample = Math.sin(2 * Math.PI * freq * t) * env * gain * 0.95;
    mix(left, right, start + i, sample, sample);
  }
}

function renderSnare(time, gain, left, right, sampleRate, rng) {
  const dur = 0.22;
  const start = Math.floor(time * sampleRate);
  const n = Math.floor(dur * sampleRate);
  let lp = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    const noise = rng() * 2 - 1;
    lp += 0.35 * (noise - lp);
    const tone = Math.sin(2 * Math.PI * 186 * t) * Math.exp(-t * 18);
    const env = Math.exp(-t * 14);
    const sample = (lp * 0.72 + tone * 0.45) * env * gain * 0.7;
    mix(left, right, start + i, sample * 0.96, sample);
  }
}

function renderHat(time, gain, left, right, sampleRate, rng) {
  const dur = 0.07;
  const start = Math.floor(time * sampleRate);
  const n = Math.floor(dur * sampleRate);
  let hp = 0;
  let prev = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    const noise = rng() * 2 - 1;
    hp = 0.86 * (hp + noise - prev);
    prev = noise;
    const env = Math.exp(-t * 55);
    const sample = hp * env * gain * 0.28;
    mix(left, right, start + i, sample, sample * 0.92);
  }
}

function renderSynth(track, cell, time, stepDur, gain, project, left, right, sampleRate) {
  const notes = cell.notes || [];
  const wave = track.waveform || 'sawtooth';
  const voice = track.voice || 'lead';
  const dur = voice === 'pad' ? stepDur * 3.2 : voice === 'bass' ? stepDur * 1.6 : stepDur * 1.15;
  const start = Math.floor(time * sampleRate);
  const n = Math.floor(dur * sampleRate);
  const lock = Boolean(project.scaleLock);
  for (const name of notes) {
    const pitch = parsePitch(name);
    if (!pitch) continue;
    const midi = lock ? quantizeMidi(pitch.midi, project.scale) : pitch.midi;
    const freq = midiToFreq(midi);
    const amp = (voice === 'pad' ? 0.16 : voice === 'bass' ? 0.28 : 0.22) * gain / Math.max(1, notes.length * 0.7);
    for (let i = 0; i < n; i += 1) {
      const t = i / sampleRate;
      const env = adsr(t, dur, voice);
      const sample = oscillator(wave, freq, t) * env * amp;
      const pan = voice === 'pad' ? 0.12 : 0;
      mix(left, right, start + i, sample * (1 - pan), sample * (1 + pan));
    }
  }
}

function oscillator(wave, freq, t) {
  const phase = (freq * t) % 1;
  if (wave === 'square') return phase < 0.5 ? 1 : -1;
  if (wave === 'sawtooth') return 2 * phase - 1;
  if (wave === 'triangle') return 1 - 4 * Math.abs(phase - 0.5);
  return Math.sin(2 * Math.PI * freq * t);
}

function adsr(t, dur, voice) {
  const attack = voice === 'pad' ? 0.08 : 0.008;
  const release = voice === 'pad' ? 0.28 : 0.08;
  if (t < attack) return t / attack;
  if (t > dur - release) return Math.max(0, (dur - t) / release);
  const decay = voice === 'bass' ? 0.55 : 0.82;
  return decay + (1 - decay) * Math.exp(-(t - attack) * 3);
}

function applyMasterFx(left, right, sampleRate, master) {
  const cutoff = master.filter ?? 12000;
  onePoleLowpass(left, sampleRate, cutoff);
  onePoleLowpass(right, sampleRate, cutoff);
  const delayWet = master.delay ?? 0;
  if (delayWet > 0.001) {
    applyDelay(left, sampleRate, 0.27, 0.32, delayWet);
    applyDelay(right, sampleRate, 0.33, 0.28, delayWet);
  }
  const reverbWet = master.reverb ?? 0;
  if (reverbWet > 0.001) {
    applyDelay(left, sampleRate, 0.071, 0.55, reverbWet * 0.7);
    applyDelay(right, sampleRate, 0.089, 0.52, reverbWet * 0.7);
    applyDelay(left, sampleRate, 0.113, 0.42, reverbWet * 0.45);
    applyDelay(right, sampleRate, 0.127, 0.4, reverbWet * 0.45);
  }
}

function onePoleLowpass(buf, sampleRate, cutoff) {
  const x = Math.exp(-2 * Math.PI * Math.min(cutoff, sampleRate * 0.45) / sampleRate);
  const a = 1 - x;
  let y = 0;
  for (let i = 0; i < buf.length; i += 1) {
    y += a * (buf[i] - y);
    buf[i] = y;
  }
}

function applyDelay(buf, sampleRate, time, feedback, wet) {
  const delay = Math.max(1, Math.floor(time * sampleRate));
  const out = new Float32Array(buf.length);
  for (let i = 0; i < buf.length; i += 1) {
    const delayed = i >= delay ? out[i - delay] : 0;
    out[i] = buf[i] + delayed * feedback;
    buf[i] = buf[i] * (1 - wet * 0.35) + delayed * wet;
  }
}

function normalizePeak(left, right, target) {
  let peak = 0.0001;
  for (let i = 0; i < left.length; i += 1) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  if (peak <= target) return;
  const g = target / peak;
  for (let i = 0; i < left.length; i += 1) {
    left[i] *= g;
    right[i] *= g;
  }
}

function mix(left, right, index, l, r) {
  if (index < 0 || index >= left.length) return;
  left[index] += l;
  right[index] += r;
}

function stepTime(stepIndex, stepDur, swing) {
  const pair = Math.floor(stepIndex / 2);
  const odd = stepIndex % 2 === 1;
  return pair * 2 * stepDur + (odd ? stepDur * (1 + swing) : 0);
}

function floatTo16(sample) {
  const s = Math.max(-1, Math.min(1, sample));
  return s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
}

function writeAscii(view, offset, text) {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

function readAscii(view, offset, length) {
  let s = '';
  for (let i = 0; i < length; i += 1) s += String.fromCharCode(view.getUint8(offset + i));
  return s;
}

function toArrayBuffer(bytes) {
  if (bytes instanceof ArrayBuffer) return bytes;
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
