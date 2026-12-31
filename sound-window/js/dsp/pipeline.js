import { detectHum } from "./hum.js";
import {
  applyHighpass,
  applyLowpass,
  applyNotchCascade,
  normalizePeak,
  processChannels,
  trimChannels,
} from "./filters.js";
import { learnNoiseProfile, spectralSubtract, spectralSubtractAsync, yieldToEventLoop } from "./stft.js";
import { cloneChannels, mixToMono } from "./wav.js";

export const DEFAULT_PIPELINE = {
  detectHum: true,
  notchEnabled: true,
  notchHz: 50,
  notchHarmonics: 8,
  notchQ: 28,
  spectralEnabled: false,
  spectralAlpha: 1.6,
  spectralFloor: 0.03,
  spectralFft: 2048,
  hpEnabled: false,
  hpHz: 80,
  lpEnabled: false,
  lpHz: 12000,
  normalizeEnabled: false,
  normalizeDb: -1,
};

export function analyzeHum(channels, sampleRate) {
  return detectHum(mixToMono(channels), sampleRate);
}

export function applyPipelineSync(channels, sampleRate, settings, noiseRegion) {
  let current = cloneChannels(channels);
  const log = [];

  if (settings.notchEnabled) {
    const hz = settings.notchHz === 60 ? 60 : 50;
    current = processChannels(current, (ch) =>
      applyNotchCascade(ch, sampleRate, hz, settings.notchHarmonics, settings.notchQ)
    );
    log.push(`陷波 ${hz} Hz × ${settings.notchHarmonics}`);
  }

  if (settings.spectralEnabled) {
    if (!noiseRegion) throw new Error("谱减法需要先选择纯噪声区域");
    const mono = mixToMono(channels);
    const profile = learnNoiseProfile(
      mono,
      noiseRegion.start,
      noiseRegion.end,
      settings.spectralFft,
      settings.spectralFft >> 2
    );
    current = processChannels(current, (ch) =>
      spectralSubtract(ch, profile, {
        fftSize: settings.spectralFft,
        hop: settings.spectralFft >> 2,
        alpha: settings.spectralAlpha,
        beta: settings.spectralFloor,
      })
    );
    log.push("谱减法");
  }

  if (settings.hpEnabled) {
    current = processChannels(current, (ch) => applyHighpass(ch, sampleRate, settings.hpHz, 4));
    log.push(`高通 ${settings.hpHz} Hz`);
  }
  if (settings.lpEnabled) {
    current = processChannels(current, (ch) => applyLowpass(ch, sampleRate, settings.lpHz, 4));
    log.push(`低通 ${settings.lpHz} Hz`);
  }
  if (settings.normalizeEnabled) {
    current = normalizePeak(current, settings.normalizeDb);
    log.push(`归一化 ${settings.normalizeDb} dBFS`);
  }
  return { channels: current, log };
}

export async function applyPipelineAsync(channels, sampleRate, settings, noiseRegion, onProgress) {
  let current = cloneChannels(channels);
  const log = [];
  const steps = [];
  if (settings.notchEnabled) steps.push("notch");
  if (settings.spectralEnabled) steps.push("spectral");
  if (settings.hpEnabled) steps.push("hp");
  if (settings.lpEnabled) steps.push("lp");
  if (settings.normalizeEnabled) steps.push("norm");
  const total = Math.max(1, steps.length);
  let done = 0;

  const tick = async (label) => {
    onProgress?.(done / total, label);
    await yieldToEventLoop();
  };

  if (settings.notchEnabled) {
    await tick("陷波滤波");
    const hz = settings.notchHz === 60 ? 60 : 50;
    current = processChannels(current, (ch) =>
      applyNotchCascade(ch, sampleRate, hz, settings.notchHarmonics, settings.notchQ)
    );
    log.push(`陷波 ${hz} Hz × ${settings.notchHarmonics}`);
    done++;
  }

  if (settings.spectralEnabled) {
    if (!noiseRegion) throw new Error("谱减法需要先选择纯噪声区域");
    await tick("学习噪声轮廓");
    const mono = mixToMono(channels);
    const profile = learnNoiseProfile(
      mono,
      noiseRegion.start,
      noiseRegion.end,
      settings.spectralFft,
      settings.spectralFft >> 2
    );
    const next = [];
    for (let c = 0; c < current.length; c++) {
      const cleaned = await spectralSubtractAsync(
        current[c],
        profile,
        {
          fftSize: settings.spectralFft,
          hop: settings.spectralFft >> 2,
          alpha: settings.spectralAlpha,
          beta: settings.spectralFloor,
        },
        (p) => onProgress?.((done + p) / total, `谱减法 声道 ${c + 1}`)
      );
      next.push(cleaned);
    }
    current = next;
    log.push("谱减法");
    done++;
  }

  if (settings.hpEnabled) {
    await tick("高通滤波");
    current = processChannels(current, (ch) => applyHighpass(ch, sampleRate, settings.hpHz, 4));
    log.push(`高通 ${settings.hpHz} Hz`);
    done++;
  }
  if (settings.lpEnabled) {
    await tick("低通滤波");
    current = processChannels(current, (ch) => applyLowpass(ch, sampleRate, settings.lpHz, 4));
    log.push(`低通 ${settings.lpHz} Hz`);
    done++;
  }
  if (settings.normalizeEnabled) {
    await tick("归一化");
    current = normalizePeak(current, settings.normalizeDb);
    log.push(`归一化 ${settings.normalizeDb} dBFS`);
    done++;
  }
  onProgress?.(1, "完成");
  return { channels: current, log };
}

export function trimAudio(channels, startSample, endSample) {
  return trimChannels(channels, startSample, endSample);
}
