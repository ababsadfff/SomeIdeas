/** UTF-8 ChromaCode encoder / symbol-grid decoder. */

import { crc32 } from "./crc32.mjs";
import {
  HEADER_LEN,
  MAGIC0,
  MAGIC1,
  ROLE,
  buildLayout,
  capacityFor,
  chooseVersion,
  packFormatBits,
  scrambleSymbol,
  unpackFormatBits,
  versionForSize,
} from "./format.mjs";
import { bitsPerCell, getPalette } from "./palettes.mjs";
import { rsDecode, rsEncode } from "./reedsolomon.mjs";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: false });

function writeHeader(payload, version, colorCount, eccLevel) {
  const header = new Uint8Array(HEADER_LEN);
  header[0] = MAGIC0;
  header[1] = MAGIC1;
  header[2] = version;
  header[3] =
    ((colorCount === 4 ? 0 : colorCount === 8 ? 1 : 2) & 0x3) |
    (((eccLevel === "low" ? 0 : eccLevel === "high" ? 2 : 1) & 0x3) << 2);
  header[4] = (payload.length >> 8) & 0xff;
  header[5] = payload.length & 0xff;
  const crc = crc32(payload);
  header[6] = (crc >>> 24) & 0xff;
  header[7] = (crc >>> 16) & 0xff;
  header[8] = (crc >>> 8) & 0xff;
  header[9] = crc & 0xff;
  return header;
}

function readHeader(data) {
  if (data.length < HEADER_LEN) throw new Error("报文头不完整");
  if (data[0] !== MAGIC0 || data[1] !== MAGIC1) throw new Error("魔数不匹配");
  const version = data[2];
  const palCode = data[3] & 0x3;
  const eccCode = (data[3] >> 2) & 0x3;
  const colorCount = palCode === 0 ? 4 : palCode === 1 ? 8 : 16;
  const eccLevel = eccCode === 0 ? "low" : eccCode === 2 ? "high" : "medium";
  const length = (data[4] << 8) | data[5];
  const crc = ((data[6] << 24) | (data[7] << 16) | (data[8] << 8) | data[9]) >>> 0;
  if (HEADER_LEN + length > data.length) throw new Error("载荷长度超出数据区");
  const payload = data.slice(HEADER_LEN, HEADER_LEN + length);
  return { version, colorCount, eccLevel, length, crc, payload };
}

function bytesToSymbols(bytes, bits, symbolCount) {
  const symbols = new Uint8Array(symbolCount);
  let bitBuf = 0;
  let bitLen = 0;
  let bi = 0;
  for (let i = 0; i < symbolCount; i++) {
    while (bitLen < bits) {
      const next = bi < bytes.length ? bytes[bi++] : 0;
      bitBuf = (bitBuf << 8) | next;
      bitLen += 8;
    }
    bitLen -= bits;
    symbols[i] = (bitBuf >> bitLen) & ((1 << bits) - 1);
  }
  return symbols;
}

function symbolsToBytes(symbols, bits, byteCount) {
  const bytes = new Uint8Array(byteCount);
  let bitBuf = 0;
  let bitLen = 0;
  let si = 0;
  for (let i = 0; i < byteCount; i++) {
    while (bitLen < 8) {
      const next = si < symbols.length ? symbols[si++] : 0;
      bitBuf = (bitBuf << bits) | next;
      bitLen += bits;
    }
    bitLen -= 8;
    bytes[i] = (bitBuf >> bitLen) & 0xff;
  }
  return bytes;
}

function applyFormat(layout, version, colorCount, eccLevel) {
  const bits = packFormatBits(version, colorCount, eccLevel);
  for (let i = 0; i < layout.formatCells.length; i++) {
    const bitIndex = i % 16;
    const bit = (bits >> (15 - bitIndex)) & 1;
    const { r, c } = layout.formatCells[i];
    layout.values[r * layout.size + c] = bit;
  }
}

function readFormat(layout) {
  const votes = new Array(16).fill(0);
  for (let i = 0; i < layout.formatCells.length; i++) {
    const bitIndex = i % 16;
    const { r, c } = layout.formatCells[i];
    votes[bitIndex] += layout.values[r * layout.size + c] ? 1 : -1;
  }
  let bits = 0;
  for (let i = 0; i < 16; i++) {
    bits = (bits << 1) | (votes[i] >= 0 ? 1 : 0);
  }
  return unpackFormatBits(bits);
}

export function encodeText(text, options = {}) {
  const colorCount = options.colorCount || 8;
  const eccLevel = options.eccLevel || "medium";
  const familyId = options.palette || "spectral";
  const payload = textEncoder.encode(text ?? "");
  const chosen = chooseVersion(payload.length, colorCount, eccLevel);
  if (!chosen) {
    throw new Error("内容过长，超出当前色深与纠错等级的最大容量");
  }
  const { version, size, capacity } = chosen;
  const layout = buildLayout(size, colorCount);
  applyFormat(layout, version, colorCount, eccLevel);

  const header = writeHeader(payload, version, colorCount, eccLevel);
  const data = new Uint8Array(capacity.dataBytes);
  data.set(header, 0);
  data.set(payload, HEADER_LEN);

  const packed = rsEncode(data, capacity.parityBytes);
  // The interleaved stream length may differ slightly from totalBytes if plan rounding
  // changed nsym; trim or pad to channel capacity.
  const channel = new Uint8Array(capacity.totalBytes);
  channel.set(packed.bytes.slice(0, capacity.totalBytes));

  const bits = bitsPerCell(colorCount);
  const symbols = bytesToSymbols(channel, bits, layout.dataCells.length);
  for (let i = 0; i < layout.dataCells.length; i++) {
    const { r, c } = layout.dataCells[i];
    const scrambled = scrambleSymbol(symbols[i], i, colorCount);
    layout.values[r * size + c] = scrambled;
  }

  const palette = getPalette(familyId, colorCount);
  const stats = {
    payloadBytes: payload.length,
    totalSymbols: size * size,
    dataSymbols: layout.dataCells.length,
    bitsPerCell: bits,
    effectiveBitsPerCell: capacity.effectiveBitsPerCell,
    parityBytes: capacity.parityBytes,
    dataBytes: capacity.dataBytes,
    totalBytes: capacity.totalBytes,
    payloadCapacity: capacity.payloadBytes,
    densityVsQr: capacity.densityVsQr,
    qrBytes: capacity.qrBytes,
    version,
    size,
  };

  return {
    text,
    payload,
    version,
    size,
    colorCount,
    eccLevel,
    familyId,
    palette,
    layout,
    channel,
    data,
    plan: packed.plan,
    stats,
  };
}

export function decodeLayout(layout, hint = {}) {
  const t0 = nowMs();
  const size = layout.size;
  const versionGuess = versionForSize(size);
  const format = readFormat(layout) || hint.format || null;
  const colorCount = format?.colorCount || hint.colorCount;
  const eccLevel = format?.eccLevel || hint.eccLevel;
  const version = format?.version || versionGuess;
  if (!colorCount || !eccLevel || !version) {
    return fail("无法读取格式信息", t0);
  }

  const expected = buildLayout(size, colorCount);
  // Copy sampled data/format/calibration values onto a fresh layout skeleton
  const work = {
    size,
    roles: expected.roles,
    values: layout.values,
    calibrationCells: expected.calibrationCells,
    formatCells: expected.formatCells,
    dataCells: expected.dataCells,
  };

  const capacity = capacityFor(size, colorCount, eccLevel);
  const bits = bitsPerCell(colorCount);
  const rawSymbols = new Uint8Array(work.dataCells.length);
  for (let i = 0; i < work.dataCells.length; i++) {
    const { r, c } = work.dataCells[i];
    const scrambled = work.values[r * size + c] & (colorCount - 1);
    rawSymbols[i] = scrambleSymbol(scrambled, i, colorCount);
  }

  const channel = symbolsToBytes(rawSymbols, bits, capacity.totalBytes);
  let rs;
  try {
    rs = rsDecode(channel, capacity.plan);
  } catch (err) {
    return {
      ok: false,
      text: "",
      crcOk: false,
      rsCorrected: 0,
      rawErrorRate: hint.rawErrorRate ?? null,
      decodeTimeMs: nowMs() - t0,
      error: err.message || "纠错失败",
      correctedCells: [],
      format: { version, colorCount, eccLevel },
    };
  }

  let header;
  try {
    header = readHeader(rs.data);
  } catch (err) {
    return {
      ok: false,
      text: "",
      crcOk: false,
      rsCorrected: rs.corrected,
      rawErrorRate: hint.rawErrorRate ?? null,
      decodeTimeMs: nowMs() - t0,
      error: err.message,
      correctedCells: mapCorrectedCells(rs, capacity, work, bits, colorCount, rawSymbols, channel),
      format: { version, colorCount, eccLevel },
    };
  }

  const crcOk = crc32(header.payload) === header.crc;
  const text = textDecoder.decode(header.payload);
  const correctedCells = mapCorrectedCells(
    rs,
    capacity,
    work,
    bits,
    colorCount,
    rawSymbols,
    channel
  );

  return {
    ok: crcOk,
    text: crcOk ? text : text,
    payload: header.payload,
    crcOk,
    rsCorrected: rs.corrected,
    rawErrorRate: hint.rawErrorRate ?? null,
    decodeTimeMs: nowMs() - t0,
    error: crcOk ? null : "CRC-32 校验失败",
    correctedCells,
    format: {
      version: header.version,
      colorCount: header.colorCount,
      eccLevel: header.eccLevel,
    },
    header,
  };
}

function mapCorrectedCells(rs, capacity, work, bits, colorCount, rawSymbols, channel) {
  // Re-encode recovered data and compare channel bytes, then map dirty bytes back to cells.
  let repaired;
  try {
    repaired = rsEncode(rs.data, capacity.parityBytes).bytes;
  } catch {
    return [];
  }
  const dirtyBytes = new Set();
  const n = Math.min(channel.length, repaired.length, capacity.totalBytes);
  for (let i = 0; i < n; i++) {
    if (channel[i] !== repaired[i]) dirtyBytes.add(i);
  }
  if (!dirtyBytes.size) return [];

  const repairedSymbols = bytesToSymbols(
    repaired.length >= capacity.totalBytes ? repaired.slice(0, capacity.totalBytes) : padBytes(repaired, capacity.totalBytes),
    bits,
    work.dataCells.length
  );
  const cells = [];
  for (let i = 0; i < work.dataCells.length; i++) {
    if (rawSymbols[i] !== repairedSymbols[i]) {
      cells.push(work.dataCells[i]);
    }
  }
  return cells;
}

function padBytes(bytes, n) {
  const out = new Uint8Array(n);
  out.set(bytes.slice(0, n));
  return out;
}

function fail(error, t0) {
  return {
    ok: false,
    text: "",
    crcOk: false,
    rsCorrected: 0,
    rawErrorRate: null,
    decodeTimeMs: nowMs() - t0,
    error,
    correctedCells: [],
  };
}

function nowMs() {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

export function cloneLayout(layout) {
  return {
    size: layout.size,
    roles: new Uint8Array(layout.roles),
    values: new Uint8Array(layout.values),
    calibrationCells: layout.calibrationCells.map((p) => ({ ...p })),
    formatCells: layout.formatCells.map((p) => ({ ...p })),
    dataCells: layout.dataCells.map((p) => ({ ...p })),
  };
}

export function corruptDataSymbols(layout, colorCount, count, rng = Math.random) {
  const copy = cloneLayout(layout);
  const n = copy.dataCells.length;
  const chosen = new Set();
  while (chosen.size < Math.min(count, n)) {
    chosen.add((rng() * n) | 0);
  }
  for (const i of chosen) {
    const { r, c } = copy.dataCells[i];
    const idx = r * copy.size + c;
    const cur = copy.values[idx];
    let next = (rng() * colorCount) | 0;
    if (next === cur) next = (cur + 1) % colorCount;
    copy.values[idx] = next;
  }
  return { layout: copy, flipped: chosen.size };
}

export function occludeRect(layout, r0, c0, h, w, fill = 0) {
  const copy = cloneLayout(layout);
  for (let r = r0; r < r0 + h; r++) {
    for (let c = c0; c < c0 + w; c++) {
      if (r < 0 || c < 0 || r >= copy.size || c >= copy.size) continue;
      copy.values[r * copy.size + c] = fill;
    }
  }
  return copy;
}

export { ROLE };
