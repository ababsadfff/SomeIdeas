/**
 * Binary framing for AcousticDrop.
 *
 * Frame layout:
 *   [0..3]  sync preamble  0xAD 0xD0 0xAC 0x01
 *   [4]     version        0x01
 *   [5]     flags          bit0 = encrypted (1) / plaintext (0)
 *   [6..7]  payload length big-endian uint16
 *   [8..]   payload bytes
 *   [last2] CRC-16/CCITT-FALSE over version+flags+length+payload
 */

export const SYNC_PREAMBLE = Object.freeze([0xad, 0xd0, 0xac, 0x01]);
export const PROTOCOL_VERSION = 0x01;
export const FLAG_ENCRYPTED = 0x01;
export const HEADER_LENGTH = 8;
export const CRC_LENGTH = 2;
export const MAX_PAYLOAD_LENGTH = 1024;

export const CRC16_POLY = 0x1021;
export const CRC16_INIT = 0xffff;

/**
 * CRC-16/CCITT-FALSE: poly 0x1021, init 0xFFFF, no reflect, xorout 0x0000.
 * @param {Uint8Array|number[]} bytes
 * @param {number} [init]
 * @returns {number} 16-bit CRC
 */
export function crc16Ccitt(bytes, init = CRC16_INIT) {
  let crc = init & 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= (bytes[i] & 0xff) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if (crc & 0x8000) {
        crc = ((crc << 1) ^ CRC16_POLY) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc & 0xffff;
}

function concatBytes(...parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function asBytes(input) {
  if (input instanceof Uint8Array) return input;
  if (Array.isArray(input)) return Uint8Array.from(input);
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  throw new TypeError('Expected byte array');
}

/**
 * Encode a payload into a framed packet.
 * @param {Uint8Array|number[]} payload
 * @param {{ encrypted?: boolean }} [options]
 * @returns {Uint8Array}
 */
export function encodeFrame(payload, { encrypted = false } = {}) {
  const body = asBytes(payload);
  if (body.length > MAX_PAYLOAD_LENGTH) {
    throw new Error(`Payload too large: ${body.length} > ${MAX_PAYLOAD_LENGTH}`);
  }

  const header = new Uint8Array(HEADER_LENGTH);
  header[0] = SYNC_PREAMBLE[0];
  header[1] = SYNC_PREAMBLE[1];
  header[2] = SYNC_PREAMBLE[2];
  header[3] = SYNC_PREAMBLE[3];
  header[4] = PROTOCOL_VERSION;
  header[5] = encrypted ? FLAG_ENCRYPTED : 0;
  header[6] = (body.length >> 8) & 0xff;
  header[7] = body.length & 0xff;

  const crcInput = concatBytes(header.subarray(4), body);
  const crc = crc16Ccitt(crcInput);
  const crcBytes = new Uint8Array([(crc >> 8) & 0xff, crc & 0xff]);
  return concatBytes(header, body, crcBytes);
}

function matchSync(bytes, offset) {
  return (
    offset + SYNC_PREAMBLE.length <= bytes.length &&
    bytes[offset] === SYNC_PREAMBLE[0] &&
    bytes[offset + 1] === SYNC_PREAMBLE[1] &&
    bytes[offset + 2] === SYNC_PREAMBLE[2] &&
    bytes[offset + 3] === SYNC_PREAMBLE[3]
  );
}

/**
 * Decode a frame. If `bytes` contains leading/trailing junk, scans for sync.
 *
 * @param {Uint8Array|number[]} input
 * @returns {{
 *   version: number,
 *   flags: number,
 *   encrypted: boolean,
 *   payload: Uint8Array,
 *   crc: number,
 *   crcOk: boolean,
 *   frameOffset: number,
 *   frameLength: number
 * }}
 */
export function decodeFrame(input) {
  const bytes = asBytes(input);
  let offset = -1;
  for (let i = 0; i <= bytes.length - HEADER_LENGTH - CRC_LENGTH; i++) {
    if (matchSync(bytes, i)) {
      offset = i;
      break;
    }
  }
  if (offset < 0) {
    throw new Error('Sync preamble not found');
  }

  const version = bytes[offset + 4];
  if (version !== PROTOCOL_VERSION) {
    throw new Error(`Unsupported protocol version: ${version}`);
  }

  const flags = bytes[offset + 5];
  const payloadLength = (bytes[offset + 6] << 8) | bytes[offset + 7];
  if (payloadLength > MAX_PAYLOAD_LENGTH) {
    throw new Error(`Declared payload length too large: ${payloadLength}`);
  }

  const frameLength = HEADER_LENGTH + payloadLength + CRC_LENGTH;
  if (offset + frameLength > bytes.length) {
    throw new Error('Truncated frame');
  }

  const payload = bytes.subarray(offset + HEADER_LENGTH, offset + HEADER_LENGTH + payloadLength);
  const crcHi = bytes[offset + HEADER_LENGTH + payloadLength];
  const crcLo = bytes[offset + HEADER_LENGTH + payloadLength + 1];
  const receivedCrc = (crcHi << 8) | crcLo;
  const crcInput = bytes.subarray(offset + 4, offset + HEADER_LENGTH + payloadLength);
  const computedCrc = crc16Ccitt(crcInput);
  const crcOk = receivedCrc === computedCrc;

  if (!crcOk) {
    const err = new Error(
      `CRC-16 mismatch: received 0x${receivedCrc.toString(16).padStart(4, '0')}, ` +
        `computed 0x${computedCrc.toString(16).padStart(4, '0')}`
    );
    err.crcOk = false;
    err.receivedCrc = receivedCrc;
    err.computedCrc = computedCrc;
    throw err;
  }

  return {
    version,
    flags,
    encrypted: (flags & FLAG_ENCRYPTED) !== 0,
    payload: new Uint8Array(payload),
    crc: receivedCrc,
    crcOk: true,
    frameOffset: offset,
    frameLength,
  };
}

/**
 * Try to decode a frame without throwing on CRC failure.
 * @returns {{ ok: true, frame: object } | { ok: false, error: string, crcOk?: boolean }}
 */
export function tryDecodeFrame(input) {
  try {
    return { ok: true, frame: decodeFrame(input) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      crcOk: err && err.crcOk === false ? false : undefined,
    };
  }
}
