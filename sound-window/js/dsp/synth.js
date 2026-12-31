/** 内置合成示例：确定性伪随机，便于复现测试。 */

export function mulberry32(seed) {
  let t = seed >>> 0;
  return function rand() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function fadeEnvelope(i, n, sampleRate, attack = 0.02, release = 0.04) {
  const a = Math.max(1, Math.floor(attack * sampleRate));
  const r = Math.max(1, Math.floor(release * sampleRate));
  if (i < a) return i / a;
  if (i > n - r) return Math.max(0, (n - i) / r);
  return 1;
}

export function synthSine({ sampleRate = 48000, duration = 1.5, freq = 440, amp = 0.5 } = {}) {
  const n = Math.floor(sampleRate * duration);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = amp * fadeEnvelope(i, n, sampleRate) * Math.sin((2 * Math.PI * freq * i) / sampleRate);
  }
  return out;
}

export function synthSweep({ sampleRate = 48000, duration = 2.2, f0 = 80, f1 = 8000, amp = 0.4 } = {}) {
  const n = Math.floor(sampleRate * duration);
  const out = new Float32Array(n);
  const k = Math.log(f1 / f0);
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const phase = (2 * Math.PI * f0 * duration) / k * (Math.exp((k * t) / duration) - 1);
    out[i] = amp * fadeEnvelope(i, n, sampleRate) * Math.sin(phase);
  }
  return out;
}

export function synthWhiteNoise({ sampleRate = 48000, duration = 1.2, amp = 0.2, seed = 7 } = {}) {
  const n = Math.floor(sampleRate * duration);
  const out = new Float32Array(n);
  const rand = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    out[i] = amp * fadeEnvelope(i, n, sampleRate, 0.01, 0.01) * (rand() * 2 - 1);
  }
  return out;
}

export function synthTwoTone({ sampleRate = 48000, duration = 1.6, fA = 50, fB = 1000, ampA = 0.28, ampB = 0.35 } = {}) {
  const n = Math.floor(sampleRate * duration);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const env = fadeEnvelope(i, n, sampleRate);
    out[i] = env * (ampA * Math.sin(2 * Math.PI * fA * t) + ampB * Math.sin(2 * Math.PI * fB * t));
  }
  return out;
}

/**
 * 类人声谐波音 + 工频哼声 + 宽带嘶声。
 * 开头 noiseLead 秒为纯噪声，便于谱减法学习噪声轮廓。
 */
export function synthVoiceHumHiss({
  sampleRate = 48000,
  duration = 4.2,
  f0 = 146.8,
  mainsHz = 50,
  humAmp = 0.11,
  hissAmp = 0.045,
  noiseLead = 0.65,
  seed = 42,
} = {}) {
  const n = Math.floor(sampleRate * duration);
  const out = new Float32Array(n);
  const rand = mulberry32(seed);
  const harmonics = [1, 0.62, 0.41, 0.28, 0.2, 0.14, 0.1, 0.07, 0.05, 0.035];
  const lead = Math.floor(noiseLead * sampleRate);

  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    let hum = 0;
    for (let h = 1; h <= 8; h++) {
      hum += (humAmp / h) * Math.sin(2 * Math.PI * mainsHz * h * t + h * 0.3);
    }
    const hiss = hissAmp * (rand() * 2 - 1);
    let voice = 0;
    if (i >= lead) {
      const tv = t - noiseLead;
      const vibrato = 1 + 0.014 * Math.sin(2 * Math.PI * 5.1 * tv);
      const attack = Math.min(1, tv / 0.08);
      const release = Math.min(1, (duration - t) / 0.12);
      const syllable = 0.42 + 0.58 * Math.pow(Math.sin(Math.PI * ((tv * 2.15) % 1)), 1.4);
      let s = 0;
      for (let h = 0; h < harmonics.length; h++) {
        const freq = f0 * (h + 1) * vibrato;
        s += harmonics[h] * Math.sin(2 * Math.PI * freq * tv);
      }
      s += 0.09 * Math.sin(2 * Math.PI * 720 * tv);
      s += 0.055 * Math.sin(2 * Math.PI * 1180 * tv);
      s += 0.03 * Math.sin(2 * Math.PI * 2450 * tv);
      voice = 0.34 * attack * release * syllable * s;
    }
    out[i] = voice + hum + hiss;
  }
  return out;
}

export const EXAMPLES = [
  {
    id: "voice-50",
    name: "类人声 + 50 Hz 工频 + 嘶声",
    hint: "开头约 0.65 秒为纯噪声，可选中后学习谱减轮廓。",
    build: (sr) => synthVoiceHumHiss({ sampleRate: sr, mainsHz: 50, seed: 42 }),
  },
  {
    id: "voice-60",
    name: "类人声 + 60 Hz 工频 + 嘶声",
    hint: "北美电网常见 60 Hz 哼声示例。",
    build: (sr) => synthVoiceHumHiss({ sampleRate: sr, mainsHz: 60, seed: 99, f0: 155.6 }),
  },
  {
    id: "two-tone-50",
    name: "50 Hz + 1 kHz 双音",
    hint: "用于观察陷波滤波对工频的抑制。",
    build: (sr) => synthTwoTone({ sampleRate: sr, fA: 50, fB: 1000 }),
  },
  {
    id: "sine-440",
    name: "440 Hz 纯音",
    hint: "校准波形与频谱刻度。",
    build: (sr) => synthSine({ sampleRate: sr, freq: 440 }),
  },
  {
    id: "sweep",
    name: "对数扫频",
    hint: "检查语谱图时间-频率轨迹。",
    build: (sr) => synthSweep({ sampleRate: sr }),
  },
  {
    id: "noise",
    name: "白噪声",
    hint: "宽带噪声底，适合观察谱减法。",
    build: (sr) => synthWhiteNoise({ sampleRate: sr, duration: 2 }),
  },
];

export function buildExample(id, sampleRate = 48000) {
  const ex = EXAMPLES.find((e) => e.id === id);
  if (!ex) throw new Error("未知示例");
  const mono = ex.build(sampleRate);
  return {
    id: ex.id,
    name: ex.name,
    hint: ex.hint,
    sampleRate,
    channels: [mono],
  };
}
