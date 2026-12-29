import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  encryptMessage,
  decryptMessage,
  utf8Encode,
} from '../src/crypto.js';
import {
  encodeFrame,
  decodeFrame,
  crc16Ccitt,
  SYNC_PREAMBLE,
} from '../src/protocol.js';
import {
  modulate,
  demodulate,
  padSilence,
  addGaussianNoise,
  BANDS,
} from '../src/modem.js';
import {
  transmitToPcm,
  receiveFromPcm,
  loopbackSelfTest,
} from '../src/pipeline.js';

const SAMPLE_RATE = 48000;

test('AES-256-GCM encrypt/decrypt roundtrip with UTF-8 Chinese text', async () => {
  const message = '你好，AcousticDrop！离线声波加密测试 🎵';
  const passphrase = '正确的口令-passphrase';
  const { encrypted, payload } = await encryptMessage(message, passphrase);

  assert.equal(encrypted, true);
  assert.ok(payload.length > utf8Encode(message).length);
  // salt(8) + iv(12) + ciphertext + tag(16)
  assert.ok(payload.length >= 8 + 12 + 16);

  const decoded = await decryptMessage(payload, passphrase, { encrypted: true });
  assert.equal(decoded, message);
});

test('empty passphrase uses plaintext mode', async () => {
  const message = '明文消息 hello';
  const { encrypted, payload } = await encryptMessage(message, '');
  assert.equal(encrypted, false);
  assert.equal(await decryptMessage(payload, '', { encrypted: false }), message);
});

test('wrong passphrase fails decryption', async () => {
  const { payload } = await encryptMessage('secret 秘密', 'right-password');
  await assert.rejects(
    () => decryptMessage(payload, 'wrong-password', { encrypted: true }),
    /Decryption failed/
  );
});

test('ciphertext tamper is detected', async () => {
  const { payload } = await encryptMessage('tamper-me 请勿篡改', 'passphrase');
  const tampered = new Uint8Array(payload);
  tampered[tampered.length - 3] ^= 0xff;
  await assert.rejects(
    () => decryptMessage(tampered, 'passphrase', { encrypted: true }),
    /Decryption failed/
  );
});

test('protocol frame encode/decode roundtrip', () => {
  const payload = utf8Encode('frame payload 帧');
  const frame = encodeFrame(payload, { encrypted: true });

  assert.deepEqual(Array.from(frame.subarray(0, 4)), SYNC_PREAMBLE);
  assert.equal(frame[4], 0x01);
  assert.equal(frame[5] & 0x01, 0x01);

  const decoded = decodeFrame(frame);
  assert.equal(decoded.encrypted, true);
  assert.equal(decoded.crcOk, true);
  assert.deepEqual(Array.from(decoded.payload), Array.from(payload));
});

test('CRC-16/CCITT mismatch is rejected', () => {
  const payload = utf8Encode('crc check');
  const frame = encodeFrame(payload, { encrypted: false });
  const known = crc16Ccitt(frame.subarray(4, frame.length - 2));
  const stored = (frame[frame.length - 2] << 8) | frame[frame.length - 1];
  assert.equal(known, stored);

  const broken = new Uint8Array(frame);
  broken[10] ^= 0x01;
  assert.throws(() => decodeFrame(broken), /CRC-16 mismatch/);
});

async function acousticRoundtrip({
  band,
  message,
  passphrase,
  noiseSigma = 0,
  leadingSilence = 0,
  trailingSilence = 0,
}) {
  const tx = await transmitToPcm(message, passphrase, {
    band,
    sampleRate: SAMPLE_RATE,
    volume: 0.7,
  });
  let pcm = tx.pcm;
  if (leadingSilence > 0 || trailingSilence > 0) {
    pcm = padSilence(pcm, SAMPLE_RATE, leadingSilence, trailingSilence);
  }
  if (noiseSigma > 0) {
    pcm = addGaussianNoise(pcm, noiseSigma);
  }
  const rx = await receiveFromPcm(pcm, passphrase, { band, sampleRate: SAMPLE_RATE });
  return { tx, rx, pcm };
}

test('full acoustic roundtrip in Audible mode', async () => {
  const message = 'Audible 可听频段：你好 AcousticDrop';
  const { rx } = await acousticRoundtrip({
    band: 'audible',
    message,
    passphrase: 'audible-key',
  });
  assert.equal(rx.ok, true, rx.error);
  assert.equal(rx.crcOk, true);
  assert.equal(rx.text, message);
  assert.equal(rx.demod.band, 'audible');
  assert.ok(BANDS.audible.tones.length >= 4);
});

test('full acoustic roundtrip in Near-Ultrasonic mode', async () => {
  const message = '近超声 Near-Ultrasonic 传输测试';
  const { rx } = await acousticRoundtrip({
    band: 'ultrasonic',
    message,
    passphrase: 'ultra-key',
  });
  assert.equal(rx.ok, true, rx.error);
  assert.equal(rx.crcOk, true);
  assert.equal(rx.text, message);
  assert.equal(rx.demod.band, 'ultrasonic');
});

test('audible roundtrip with Gaussian noise and leading/trailing silence', async () => {
  const message = '噪声与静音：Audible SNR test 123';
  const { rx } = await acousticRoundtrip({
    band: 'audible',
    message,
    passphrase: 'noise-key',
    noiseSigma: 0.04,
    leadingSilence: 0.3,
    trailingSilence: 0.25,
  });
  assert.equal(rx.ok, true, rx.error);
  assert.equal(rx.text, message);
  assert.ok(rx.demod.locked);
  assert.ok(rx.demod.snrDb > 8, `expected usable SNR, got ${rx.demod.snrDb}`);
});

test('ultrasonic roundtrip with Gaussian noise and leading/trailing silence', async () => {
  const message = '噪声与静音：Ultrasonic SNR test 456';
  const { rx } = await acousticRoundtrip({
    band: 'ultrasonic',
    message,
    passphrase: 'noise-ultra',
    noiseSigma: 0.04,
    leadingSilence: 0.28,
    trailingSilence: 0.22,
  });
  assert.equal(rx.ok, true, rx.error);
  assert.equal(rx.text, message);
});

test('loopback self-test helper succeeds', async () => {
  const result = await loopbackSelfTest({
    message: '自检 loopback 成功',
    passphrase: 'loopback-secret',
    band: 'audible',
    noiseSigma: 0.03,
  });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.decoded, '自检 loopback 成功');
  assert.equal(result.crcOk, true);
});

test('demodulate returns null on silence', () => {
  const silence = new Float32Array(SAMPLE_RATE);
  const result = demodulate(silence, { band: 'audible', sampleRate: SAMPLE_RATE });
  assert.equal(result, null);
});

test('modulate produces finite PCM samples', () => {
  const frame = encodeFrame(utf8Encode('pcm'), { encrypted: false });
  const pcm = modulate(frame, { band: 'audible', sampleRate: SAMPLE_RATE, volume: 0.5 });
  assert.ok(pcm.length > 1000);
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) {
    assert.equal(Number.isFinite(pcm[i]), true);
    peak = Math.max(peak, Math.abs(pcm[i]));
  }
  assert.ok(peak > 0.1);
  assert.ok(peak <= 0.5 + 1e-6);
});
