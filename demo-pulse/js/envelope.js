/** 确定性静音演示包络：同一时刻永远得到同一组频段能量。 */

import { clamp01, normalizeBands } from "./bands.js";

function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function expDecay(phase, sharpness) {
  return Math.exp(-Math.max(0, phase) * sharpness);
}

/**
 * @param {number} timeSeconds 演示时钟（秒）
 * @param {number} bpm 节拍速度
 * @returns {{ bass:number, mid:number, high:number, peak:number, energy:number, beat:boolean, phase:number, bar:number }}
 */
export function demoEnvelope(timeSeconds, bpm = 120) {
  const t = Number.isFinite(timeSeconds) ? timeSeconds : 0;
  const tempo = Math.max(40, Math.min(220, Number(bpm) || 120));
  const beats = (t * tempo) / 60;
  const step = Math.floor(beats * 4); // 16th notes
  const phase = beats - Math.floor(beats);
  const bar = Math.floor(beats) % 4;
  const sixteenth = (beats * 4) % 1;

  const kickOn = bar === 0 || bar === 2 || (bar === 3 && phase < 0.08);
  const kick = kickOn ? expDecay(phase, 7.4) : expDecay(phase, 11) * 0.22;
  const snareGate = bar === 1 || bar === 3;
  const snare = snareGate ? expDecay(phase, 9.2) * 0.85 : 0;
  const hat = expDecay(sixteenth, 14) * (step % 2 === 0 ? 0.72 : 0.38);

  const wobble = 0.5 + 0.5 * Math.sin(t * 1.7 + 0.4);
  const arp = 0.5 + 0.5 * Math.sin(t * 5.3 + hash01(step) * 2.2);
  const air = 0.5 + 0.5 * Math.sin(t * 9.1 + 1.3);

  const bass = clamp01(0.16 + kick * 0.78 + wobble * 0.08);
  const mid = clamp01(0.14 + snare * 0.55 + arp * 0.22 + kick * 0.08);
  const high = clamp01(0.1 + hat * 0.62 + air * 0.16);
  const peak = clamp01(Math.max(bass, mid, high, kick));
  const beat = phase < 0.07 && kickOn;

  return {
    ...normalizeBands({ bass, mid, high, peak }),
    beat,
    phase,
    bar,
    step,
  };
}

export function envelopeSeries(count, bpm = 120, dt = 1 / 60) {
  const frames = [];
  for (let i = 0; i < count; i += 1) {
    frames.push(demoEnvelope(i * dt, bpm));
  }
  return frames;
}
