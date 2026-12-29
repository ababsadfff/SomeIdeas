/**
 * End-to-end AcousticDrop pipeline helpers shared by the UI and tests.
 */

import { encryptMessage, decryptMessage, utf8Encode } from './crypto.js';
import { encodeFrame, decodeFrame, tryDecodeFrame } from './protocol.js';
import {
  modulate,
  demodulate,
  padSilence,
  addGaussianNoise,
  estimateDuration,
  DEFAULT_SAMPLE_RATE,
  DEFAULT_SYMBOL_DURATION,
} from './modem.js';

export async function encodeTransmission(message, passphrase, options = {}) {
  const plaintextFlag = Boolean(options.plaintextFlag);
  const { encrypted, payload } = await encryptMessage(message, passphrase, { plaintextFlag });
  const frame = encodeFrame(payload, { encrypted });
  return { encrypted, payload, frame };
}

export async function decodeTransmission(frameBytes, passphrase) {
  const frame = decodeFrame(frameBytes);
  const text = await decryptMessage(frame.payload, passphrase, { encrypted: frame.encrypted });
  return { frame, text };
}

export async function transmitToPcm(message, passphrase, options = {}) {
  const sampleRate = options.sampleRate ?? DEFAULT_SAMPLE_RATE;
  const band = options.band ?? 'audible';
  const volume = options.volume ?? 0.7;
  const symbolDuration = options.symbolDuration ?? DEFAULT_SYMBOL_DURATION;
  const encoded = await encodeTransmission(message, passphrase, options);
  const pcm = modulate(encoded.frame, { sampleRate, band, volume, symbolDuration });
  return {
    ...encoded,
    pcm,
    durationSec: estimateDuration(encoded.frame.length, { sampleRate, symbolDuration }),
  };
}

export async function receiveFromPcm(pcm, passphrase, options = {}) {
  const demod = demodulate(pcm, options);
  if (!demod) {
    return { ok: false, stage: 'demodulate', error: 'No acoustic frame locked' };
  }
  const parsed = tryDecodeFrame(demod.bytes);
  if (!parsed.ok) {
    return {
      ok: false,
      stage: 'crc',
      error: parsed.error,
      crcOk: parsed.crcOk === false ? false : false,
      demod,
    };
  }
  try {
    const text = await decryptMessage(parsed.frame.payload, passphrase, {
      encrypted: parsed.frame.encrypted,
    });
    return {
      ok: true,
      text,
      crcOk: true,
      encrypted: parsed.frame.encrypted,
      demod,
      frame: parsed.frame,
    };
  } catch (err) {
    return {
      ok: false,
      stage: 'decrypt',
      error: err instanceof Error ? err.message : String(err),
      crcOk: true,
      encrypted: parsed.frame.encrypted,
      demod,
      frame: parsed.frame,
    };
  }
}

/**
 * In-memory loopback: encrypt → frame → modulate → optional noise/silence → demodulate → CRC → decrypt.
 */
export async function loopbackSelfTest(options = {}) {
  const message = options.message ?? 'AcousticDrop 自检：你好，声波！';
  const passphrase = options.passphrase ?? 'loopback-secret';
  const plaintextFlag = Boolean(options.plaintextFlag);
  const band = options.band ?? 'audible';
  const sampleRate = options.sampleRate ?? DEFAULT_SAMPLE_RATE;
  const symbolDuration = options.symbolDuration ?? DEFAULT_SYMBOL_DURATION;
  const volume = options.volume ?? 0.7;
  const noiseSigma = options.noiseSigma ?? 0.03;
  const leadingSilence = options.leadingSilence ?? 0.2;
  const trailingSilence = options.trailingSilence ?? 0.2;

  const t0 = nowMs();
  const tx = await transmitToPcm(message, passphrase, {
    plaintextFlag,
    band,
    sampleRate,
    symbolDuration,
    volume,
  });
  const tMod = nowMs();

  let channel = padSilence(tx.pcm, sampleRate, leadingSilence, trailingSilence);
  if (noiseSigma > 0) {
    channel = addGaussianNoise(channel, noiseSigma);
  }

  const rx = await receiveFromPcm(channel, passphrase, { band, sampleRate, symbolDuration });
  const tDemod = nowMs();

  return {
    ok: Boolean(rx.ok && rx.text === message),
    message,
    decoded: rx.text ?? null,
    crcOk: Boolean(rx.crcOk),
    encrypted: tx.encrypted,
    band,
    sampleRate,
    snrDb: rx.demod?.snrDb ?? null,
    lockOffset: rx.demod?.lockOffset ?? null,
    preambleMatched: rx.demod?.preambleMatched ?? null,
    meanConfidence: rx.demod?.meanConfidence ?? null,
    pcmSamples: channel.length,
    modulateMs: tMod - t0,
    demodulateMs: tDemod - tMod,
    durationSec: tx.durationSec,
    error: rx.ok ? null : rx.error,
    stage: rx.ok ? 'done' : rx.stage,
    utf8Bytes: utf8Encode(message).length,
  };
}

function nowMs() {
  if (typeof performance !== 'undefined' && performance.now) return performance.now();
  return Date.now();
}
