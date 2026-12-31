import { decodeWav, mixToMono } from "../dsp/wav.js";

function isWavName(name = "") {
  return /\.wav$/i.test(name);
}

function looksLikeWav(buffer) {
  if (buffer.byteLength < 12) return false;
  const v = new Uint8Array(buffer);
  return v[0] === 0x52 && v[1] === 0x49 && v[2] === 0x46 && v[3] === 0x46 && v[8] === 0x57 && v[9] === 0x41 && v[10] === 0x56 && v[11] === 0x45;
}

export async function decodeWithWebAudio(arrayBuffer) {
  const ctx = new AudioContext();
  try {
    const audio = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const channels = [];
    for (let c = 0; c < audio.numberOfChannels; c++) {
      channels.push(Float32Array.from(audio.getChannelData(c)));
    }
    return {
      sampleRate: audio.sampleRate,
      channels,
      bitDepth: 32,
      format: "webaudio",
      numFrames: audio.length,
    };
  } finally {
    await ctx.close();
  }
}

export async function loadAudioFile(file) {
  const buffer = await file.arrayBuffer();
  if (isWavName(file.name) || looksLikeWav(buffer)) {
    try {
      const wav = decodeWav(buffer);
      return { ...wav, name: file.name, source: "wav-js" };
    } catch (err) {
      const decoded = await decodeWithWebAudio(buffer);
      return { ...decoded, name: file.name, source: "decodeAudioData", wavError: String(err.message || err) };
    }
  }
  const decoded = await decodeWithWebAudio(buffer);
  return { ...decoded, name: file.name, source: "decodeAudioData" };
}

export function describeAudio(audio) {
  const frames = audio.channels[0]?.length ?? 0;
  const duration = frames / audio.sampleRate;
  const mono = mixToMono(audio.channels);
  return {
    frames,
    duration,
    channels: audio.channels.length,
    sampleRate: audio.sampleRate,
    mono,
  };
}
