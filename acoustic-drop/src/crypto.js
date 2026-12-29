/**
 * AES-256-GCM encryption using the Web Crypto API.
 * Works in modern browsers and Node.js >= 18 via globalThis.crypto.subtle.
 *
 * Encrypted payload layout:
 *   [salt: 8 bytes][iv: 12 bytes][ciphertext || GCM tag]
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export const SALT_LENGTH = 8;
export const IV_LENGTH = 12;
export const GCM_TAG_LENGTH = 16;
export const PBKDF2_ITERATIONS = 100000;
export const KEY_BITS = 256;

function getCrypto() {
  const c = globalThis.crypto;
  if (!c || !c.subtle) {
    throw new Error('Web Crypto API (globalThis.crypto.subtle) is not available');
  }
  return c;
}

function randomBytes(length) {
  const bytes = new Uint8Array(length);
  getCrypto().getRandomValues(bytes);
  return bytes;
}

function toBytes(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  if (typeof input === 'string') return textEncoder.encode(input);
  throw new TypeError('Expected string or byte array');
}

export function isPlaintextMode(passphrase, plaintextFlag = false) {
  return Boolean(plaintextFlag) || passphrase == null || String(passphrase).length === 0;
}

async function deriveAesKey(passphrase, salt) {
  const cryptoApi = getCrypto();
  const material = await cryptoApi.subtle.importKey(
    'raw',
    textEncoder.encode(String(passphrase)),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return cryptoApi.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    material,
    { name: 'AES-GCM', length: KEY_BITS },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypt a UTF-8 message (or raw bytes).
 * Empty passphrase or plaintextFlag=true skips encryption.
 *
 * @returns {Promise<{ encrypted: boolean, payload: Uint8Array }>}
 */
export async function encryptMessage(message, passphrase, { plaintextFlag = false } = {}) {
  const plainBytes = toBytes(message);
  if (isPlaintextMode(passphrase, plaintextFlag)) {
    return { encrypted: false, payload: new Uint8Array(plainBytes) };
  }

  const salt = randomBytes(SALT_LENGTH);
  const iv = randomBytes(IV_LENGTH);
  const key = await deriveAesKey(passphrase, salt);
  const cipherBuf = await getCrypto().subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plainBytes
  );
  const cipherBytes = new Uint8Array(cipherBuf);
  const payload = new Uint8Array(SALT_LENGTH + IV_LENGTH + cipherBytes.length);
  payload.set(salt, 0);
  payload.set(iv, SALT_LENGTH);
  payload.set(cipherBytes, SALT_LENGTH + IV_LENGTH);
  return { encrypted: true, payload };
}

/**
 * Decrypt a payload produced by encryptMessage.
 * Throws if the passphrase is wrong or the ciphertext was tampered with.
 *
 * @returns {Promise<string>} UTF-8 plaintext
 */
export async function decryptMessage(payload, passphrase, { encrypted = true } = {}) {
  const bytes = toBytes(payload);
  if (!encrypted) {
    return textDecoder.decode(bytes);
  }
  if (isPlaintextMode(passphrase, false)) {
    throw new Error('Passphrase required to decrypt');
  }
  const minLen = SALT_LENGTH + IV_LENGTH + GCM_TAG_LENGTH;
  if (bytes.length < minLen) {
    throw new Error('Ciphertext is too short');
  }

  const salt = bytes.subarray(0, SALT_LENGTH);
  const iv = bytes.subarray(SALT_LENGTH, SALT_LENGTH + IV_LENGTH);
  const cipherBytes = bytes.subarray(SALT_LENGTH + IV_LENGTH);
  const key = await deriveAesKey(passphrase, salt);

  try {
    const plainBuf = await getCrypto().subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      cipherBytes
    );
    return textDecoder.decode(plainBuf);
  } catch {
    throw new Error('Decryption failed: wrong passphrase or tampered ciphertext');
  }
}

export function utf8Encode(text) {
  return textEncoder.encode(String(text));
}

export function utf8Decode(bytes) {
  return textDecoder.decode(toBytes(bytes));
}
