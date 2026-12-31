/** 纯 JavaScript WAV 编解码（PCM / IEEE float）。 */

function readFourCC(view, offset) {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  );
}

function writeFourCC(view, offset, text) {
  for (let i = 0; i < 4; i++) view.setUint8(offset + i, text.charCodeAt(i));
}

export function encodeWavPcm16(channels, sampleRate) {
  if (!channels || channels.length === 0) {
    throw new Error("没有可编码的声道");
  }
  const numChannels = channels.length;
  const numFrames = channels[0].length;
  for (const ch of channels) {
    if (ch.length !== numFrames) throw new Error("各声道长度必须一致");
  }
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeFourCC(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeFourCC(view, 8, "WAVE");
  writeFourCC(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeFourCC(view, 36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      let s = channels[c][i];
      if (s > 1) s = 1;
      else if (s < -1) s = -1;
      const v = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
      view.setInt16(offset, v, true);
      offset += 2;
    }
  }
  return buffer;
}

function decodePcmSample(view, offset, bits, format) {
  if (format === 3 && bits === 32) return view.getFloat32(offset, true);
  if (format === 3 && bits === 64) return view.getFloat64(offset, true);
  if (bits === 8) return (view.getUint8(offset) - 128) / 128;
  if (bits === 16) return view.getInt16(offset, true) / 32768;
  if (bits === 24) {
    const b0 = view.getUint8(offset);
    const b1 = view.getUint8(offset + 1);
    const b2 = view.getUint8(offset + 2);
    let v = b0 | (b1 << 8) | (b2 << 16);
    if (v & 0x800000) v |= ~0xffffff;
    return v / 8388608;
  }
  if (bits === 32 && format === 1) return view.getInt32(offset, true) / 2147483648;
  throw new Error(`不支持的 WAV 采样格式: format=${format}, bits=${bits}`);
}

export function decodeWav(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  if (view.byteLength < 12) throw new Error("文件过短，不是有效 WAV");
  if (readFourCC(view, 0) !== "RIFF" || readFourCC(view, 8) !== "WAVE") {
    throw new Error("不是 RIFF/WAVE 文件");
  }

  let offset = 12;
  let fmt = null;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= view.byteLength) {
    const id = readFourCC(view, offset);
    const size = view.getUint32(offset + 4, true);
    const chunkStart = offset + 8;
    if (id === "fmt ") {
      if (size < 16) throw new Error("fmt 块无效");
      fmt = {
        audioFormat: view.getUint16(chunkStart, true),
        numChannels: view.getUint16(chunkStart + 2, true),
        sampleRate: view.getUint32(chunkStart + 4, true),
        byteRate: view.getUint32(chunkStart + 8, true),
        blockAlign: view.getUint16(chunkStart + 12, true),
        bitsPerSample: view.getUint16(chunkStart + 14, true),
      };
      if (fmt.audioFormat === 0xfffe && size >= 40) {
        fmt.audioFormat = view.getUint16(chunkStart + 24, true);
      }
    } else if (id === "data") {
      dataOffset = chunkStart;
      dataSize = size;
    }
    offset = chunkStart + size + (size & 1);
  }

  if (!fmt) throw new Error("缺少 fmt 块");
  if (dataOffset < 0) throw new Error("缺少 data 块");
  if (fmt.numChannels < 1 || fmt.numChannels > 8) throw new Error("声道数不受支持");
  if (fmt.sampleRate < 8000 || fmt.sampleRate > 192000) throw new Error("采样率不受支持");

  const bytesPerSample = fmt.bitsPerSample >> 3;
  if (bytesPerSample < 1) throw new Error("位深无效");
  const blockAlign = fmt.blockAlign || fmt.numChannels * bytesPerSample;
  const available = Math.min(dataSize, view.byteLength - dataOffset);
  const numFrames = Math.floor(available / blockAlign);
  const channels = Array.from({ length: fmt.numChannels }, () => new Float32Array(numFrames));

  for (let i = 0; i < numFrames; i++) {
    const frameOff = dataOffset + i * blockAlign;
    for (let c = 0; c < fmt.numChannels; c++) {
      channels[c][i] = decodePcmSample(
        view,
        frameOff + c * bytesPerSample,
        fmt.bitsPerSample,
        fmt.audioFormat
      );
    }
  }

  return {
    sampleRate: fmt.sampleRate,
    channels,
    bitDepth: fmt.bitsPerSample,
    format: fmt.audioFormat,
    numFrames,
  };
}

export function mixToMono(channels) {
  if (!channels.length) return new Float32Array(0);
  if (channels.length === 1) return channels[0];
  const n = channels[0].length;
  const out = new Float32Array(n);
  const inv = 1 / channels.length;
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let c = 0; c < channels.length; c++) s += channels[c][i];
    out[i] = s * inv;
  }
  return out;
}

export function cloneChannels(channels) {
  return channels.map((ch) => Float32Array.from(ch));
}

export function peakAbs(channels) {
  let p = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i]);
      if (a > p) p = a;
    }
  }
  return p;
}

export function rms(signal) {
  if (!signal.length) return 0;
  let s = 0;
  for (let i = 0; i < signal.length; i++) s += signal[i] * signal[i];
  return Math.sqrt(s / signal.length);
}
