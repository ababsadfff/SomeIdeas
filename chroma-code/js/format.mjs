/** ChromaCode matrix geometry, reserved patterns, and capacity planning. */

import { bitsPerCell } from "./palettes.mjs";
import { eccByteCount, planBlocks } from "./reedsolomon.mjs";

export const MAGIC0 = 0xc4;
export const MAGIC1 = 0x4d;
export const HEADER_LEN = 10;
export const FORMAT_BITS = 16;
export const FORMAT_COPIES = 5;

export const ROLE = {
  DATA: 0,
  FINDER_DARK: 1,
  FINDER_LIGHT: 2,
  SEPARATOR: 3,
  TIMING_DARK: 4,
  TIMING_LIGHT: 5,
  ALIGN_DARK: 6,
  ALIGN_LIGHT: 7,
  CALIBRATION: 8,
  FORMAT: 9,
};

export const ECC_LEVELS = {
  low: { id: "low", name: "低 ~15%", ratio: 0.15, code: 0 },
  medium: { id: "medium", name: "中 ~30%", ratio: 0.3, code: 1 },
  high: { id: "high", name: "高 ~45%", ratio: 0.45, code: 2 },
};

export const VERSIONS = [];
for (let v = 1; v <= 12; v++) {
  VERSIONS.push({ version: v, size: 21 + 4 * (v - 1) });
}

/** Approximate QR Model 2 byte capacity at ECC M, keyed by module size. */
export const QR_BYTE_CAPACITY_M = {
  21: 14,
  25: 26,
  29: 42,
  33: 62,
  37: 84,
  41: 106,
  45: 122,
  49: 152,
  53: 180,
  57: 213,
  61: 251,
  65: 287,
};

export function sizeForVersion(version) {
  const row = VERSIONS.find((v) => v.version === version);
  if (!row) throw new Error("未知版本");
  return row.size;
}

export function versionForSize(size) {
  const row = VERSIONS.find((v) => v.size === size);
  return row ? row.version : null;
}

function idx(size, r, c) {
  return r * size + c;
}

function inFinderZone(size, r, c) {
  const inTL = r <= 7 && c <= 7;
  const inTR = r <= 7 && c >= size - 8;
  const inBL = r >= size - 8 && c <= 7;
  return inTL || inTR || inBL;
}

function paintFinder(roles, values, size, r0, c0) {
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 7; c++) {
      const rr = r0 + r;
      const cc = c0 + c;
      const edge = r === 0 || r === 6 || c === 0 || c === 6;
      const core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      const dark = edge || core;
      roles[idx(size, rr, cc)] = dark ? ROLE.FINDER_DARK : ROLE.FINDER_LIGHT;
      values[idx(size, rr, cc)] = dark ? 1 : 0;
    }
  }
}

function paintAlignment(roles, values, size, r0, c0) {
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const rr = r0 + r;
      const cc = c0 + c;
      if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
      if (roles[idx(size, rr, cc)] !== ROLE.DATA) continue;
      const edge = r === 0 || r === 4 || c === 0 || c === 4;
      const center = r === 2 && c === 2;
      const dark = edge || center;
      roles[idx(size, rr, cc)] = dark ? ROLE.ALIGN_DARK : ROLE.ALIGN_LIGHT;
      values[idx(size, rr, cc)] = dark ? 1 : 0;
    }
  }
}

export function buildLayout(size, colorCount) {
  const roles = new Uint8Array(size * size);
  const values = new Uint8Array(size * size);
  roles.fill(ROLE.DATA);

  paintFinder(roles, values, size, 0, 0);
  paintFinder(roles, values, size, 0, size - 7);
  paintFinder(roles, values, size, size - 7, 0);

  // Separators
  for (let i = 0; i < 8; i++) {
    const sep = [
      [7, i],
      [i, 7],
      [7, size - 8 + i],
      [i, size - 8],
      [size - 8, i],
      [size - 8 + i, 7],
    ];
    for (const [r, c] of sep) {
      if (r < 0 || c < 0 || r >= size || c >= size) continue;
      if (roles[idx(size, r, c)] === ROLE.DATA) {
        roles[idx(size, r, c)] = ROLE.SEPARATOR;
        values[idx(size, r, c)] = 0;
      }
    }
  }

  // Timing
  for (let i = 8; i < size - 8; i++) {
    if (roles[idx(size, 6, i)] === ROLE.DATA) {
      const dark = i % 2 === 0;
      roles[idx(size, 6, i)] = dark ? ROLE.TIMING_DARK : ROLE.TIMING_LIGHT;
      values[idx(size, 6, i)] = dark ? 1 : 0;
    }
    if (roles[idx(size, i, 6)] === ROLE.DATA) {
      const dark = i % 2 === 0;
      roles[idx(size, i, 6)] = dark ? ROLE.TIMING_DARK : ROLE.TIMING_LIGHT;
      values[idx(size, i, 6)] = dark ? 1 : 0;
    }
  }

  // Alignment near the empty 4th corner
  const align0 = size >= 25 ? size - 9 : size - 8;
  paintAlignment(roles, values, size, align0, align0);

  const calibrationCells = [];
  const markCal = (r, c) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    if (roles[idx(size, r, c)] !== ROLE.DATA) return;
    roles[idx(size, r, c)] = ROLE.CALIBRATION;
    calibrationCells.push({ r, c });
  };

  // Outer border calibration, skipping finder/separator zones
  for (let c = 0; c < size; c++) {
    if (!inFinderZone(size, 0, c)) markCal(0, c);
    if (!inFinderZone(size, size - 1, c)) markCal(size - 1, c);
  }
  for (let r = 1; r < size - 1; r++) {
    if (!inFinderZone(size, r, 0)) markCal(r, 0);
    if (!inFinderZone(size, r, size - 1)) markCal(r, size - 1);
  }
  // Extra 4th-side strip (right + bottom inner ring)
  for (let c = 8; c < size - 8; c++) markCal(size - 2, c);
  for (let r = 8; r < size - 8; r++) markCal(r, size - 2);

  for (let i = 0; i < calibrationCells.length; i++) {
    const { r, c } = calibrationCells[i];
    values[idx(size, r, c)] = i % colorCount;
  }

  // Format cells: first free cells in row-major order
  const formatCells = [];
  const dataCells = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (roles[idx(size, r, c)] !== ROLE.DATA) continue;
      if (formatCells.length < FORMAT_BITS * FORMAT_COPIES) {
        roles[idx(size, r, c)] = ROLE.FORMAT;
        formatCells.push({ r, c });
      } else {
        dataCells.push({ r, c });
      }
    }
  }

  return { size, roles, values, calibrationCells, formatCells, dataCells };
}

export function packFormatBits(version, colorCount, eccLevel) {
  const palCode = colorCount === 4 ? 0 : colorCount === 8 ? 1 : 2;
  const eccCode = ECC_LEVELS[eccLevel]?.code ?? 1;
  let bits = 0;
  bits |= (version & 0xf) << 12;
  bits |= (palCode & 0x3) << 10;
  bits |= (eccCode & 0x3) << 8;
  const check = ((version * 13) ^ (palCode * 7) ^ (eccCode * 3) ^ 0xa5) & 0xff;
  bits |= check;
  return bits & 0xffff;
}

export function unpackFormatBits(bits) {
  const version = (bits >> 12) & 0xf;
  const palCode = (bits >> 10) & 0x3;
  const eccCode = (bits >> 8) & 0x3;
  const check = bits & 0xff;
  const expect = ((version * 13) ^ (palCode * 7) ^ (eccCode * 3) ^ 0xa5) & 0xff;
  if (check !== expect) return null;
  if (version < 1 || version > 12) return null;
  const colorCount = palCode === 0 ? 4 : palCode === 1 ? 8 : palCode === 2 ? 16 : null;
  const eccLevel = eccCode === 0 ? "low" : eccCode === 1 ? "medium" : eccCode === 2 ? "high" : null;
  if (!colorCount || !eccLevel) return null;
  return { version, colorCount, eccLevel };
}

export function capacityFor(size, colorCount, eccLevel) {
  const layout = buildLayout(size, colorCount);
  const bpc = bitsPerCell(colorCount);
  const totalBits = layout.dataCells.length * bpc;
  const totalBytes = Math.floor(totalBits / 8);
  const nsym = eccByteCount(totalBytes, eccLevel);
  const dataBytes = totalBytes - nsym;
  const payloadBytes = Math.max(0, dataBytes - HEADER_LEN);
  const plan = dataBytes > 0 ? planBlocks(dataBytes, nsym) : [];
  const qr = QR_BYTE_CAPACITY_M[size] || Math.round(size * size * 0.07);
  return {
    size,
    colorCount,
    eccLevel,
    dataCells: layout.dataCells.length,
    bitsPerCell: bpc,
    totalBits,
    totalBytes,
    parityBytes: nsym,
    dataBytes,
    payloadBytes,
    headerBytes: HEADER_LEN,
    plan,
    qrBytes: qr,
    densityVsQr: qr > 0 ? payloadBytes / qr : 0,
    effectiveBitsPerCell: layout.dataCells.length
      ? (payloadBytes * 8) / (size * size)
      : 0,
  };
}

export function chooseVersion(payloadLen, colorCount, eccLevel) {
  for (const v of VERSIONS) {
    const cap = capacityFor(v.size, colorCount, eccLevel);
    if (cap.payloadBytes >= payloadLen) return { ...v, capacity: cap };
  }
  return null;
}

export function scrambleSymbol(symbol, cellIndex, colorCount) {
  const mask = colorCount - 1;
  const mix = ((cellIndex * 0x9e + 0x3d) ^ (cellIndex >>> 3)) & mask;
  return symbol ^ mix;
}
