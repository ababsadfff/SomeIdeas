import { utf8Encode, decryptMessage } from './crypto.js';
import { BANDS, createStreamDemodulator, resolveBand } from './modem.js';
import { decodeFrame } from './protocol.js';
import { loopbackSelfTest, transmitToPcm } from './pipeline.js';

const I18N = {
  zh: {
    tagline: '离线加密 · 扬声器到麦克风 · 无需网络',
    sendTitle: '发送',
    recvTitle: '接收',
    idle: '待命',
    messageLabel: '消息（UTF-8，支持中文）',
    messagePlaceholder: '输入要发送的短消息…',
    passLabel: '口令（留空则明文）',
    passPlaceholder: 'AES-256-GCM 口令',
    plaintextToggle: '明文模式（不加密）',
    bandLabel: '频段',
    bandAudible: '可听频段 1.8–3.4 kHz',
    bandUltra: '近超声 17.2–19.2 kHz',
    volumeLabel: '音量',
    transmit: '发送声波',
    loopback: '内存自检',
    sendHint: '近超声更安静，但部分设备扬声器/麦克风在 18 kHz 附近会衰减。演示请先用可听频段。',
    unlocked: '未锁定',
    locked: '信号锁定',
    listening: '监听中',
    activeBand: '当前频段',
    spectrum: '实时频谱',
    startListen: '开始监听麦克风',
    stopListen: '停止监听',
    recvHint: '请允许麦克风权限，并关闭回声消除/降噪（应用会自动请求）。两台设备靠近后发送。',
    logTitle: '接收记录',
    clearLog: '清空',
    loopTitle: '回环自检',
    loopHint: '无需第二台设备或麦克风：在内存中完成加密 → FSK 调制 → 加噪 → 解调 → CRC → 解密。',
    loopIdle: '点击「内存自检」开始。',
    inspired: '灵感来源',
    transmitting: '发送中',
    emptyMessage: '请先输入消息。',
    txDone: '发送完成',
    micDenied: '无法打开麦克风：',
    crcOk: 'CRC 通过',
    crcFail: 'CRC 失败',
    decryptOk: '解密成功',
    decryptFail: '解密失败',
    plaintext: '明文',
    encrypted: '加密',
    loopRunning: '自检中',
    loopPass: '自检通过',
    loopFail: '自检失败',
    langButton: 'English',
  },
  en: {
    tagline: 'Offline encryption · speaker to microphone · no network',
    sendTitle: 'Send',
    recvTitle: 'Receive',
    idle: 'Idle',
    messageLabel: 'Message (UTF-8, Chinese supported)',
    messagePlaceholder: 'Type a short message…',
    passLabel: 'Passphrase (empty = plaintext)',
    passPlaceholder: 'AES-256-GCM passphrase',
    plaintextToggle: 'Plaintext mode (no encryption)',
    bandLabel: 'Band',
    bandAudible: 'Audible 1.8–3.4 kHz',
    bandUltra: 'Near-ultrasonic 17.2–19.2 kHz',
    volumeLabel: 'Volume',
    transmit: 'Transmit',
    loopback: 'Loopback self-test',
    sendHint: 'Near-ultrasonic is quieter, but some speakers/mics roll off near 18 kHz. Use audible mode for demos.',
    unlocked: 'Unlocked',
    locked: 'Signal lock',
    listening: 'Listening',
    activeBand: 'Active band',
    spectrum: 'Live spectrum',
    startListen: 'Start microphone',
    stopListen: 'Stop listening',
    recvHint: 'Allow microphone access. Echo cancellation and noise suppression are requested off. Bring devices close, then transmit.',
    logTitle: 'Received messages',
    clearLog: 'Clear',
    loopTitle: 'Loopback self-test',
    loopHint: 'No second device or microphone needed: encrypt → FSK modulate → noise → demodulate → CRC → decrypt in memory.',
    loopIdle: 'Click “Loopback self-test” to begin.',
    inspired: 'Inspired by',
    transmitting: 'Transmitting',
    emptyMessage: 'Please enter a message first.',
    txDone: 'Transmit complete',
    micDenied: 'Could not open microphone: ',
    crcOk: 'CRC OK',
    crcFail: 'CRC failed',
    decryptOk: 'Decrypted',
    decryptFail: 'Decrypt failed',
    plaintext: 'plaintext',
    encrypted: 'encrypted',
    loopRunning: 'Running',
    loopPass: 'Passed',
    loopFail: 'Failed',
    langButton: '中文',
  },
};

const state = {
  lang: 'zh',
  listening: false,
  transmitting: false,
  lastLoop: null,
  loopBusy: false,
  audioCtx: null,
  micStream: null,
  analyser: null,
  workletNode: null,
  sourceNode: null,
  demod: null,
  raf: 0,
};

const els = {
  langToggle: document.getElementById('langToggle'),
  messageInput: document.getElementById('messageInput'),
  passInput: document.getElementById('passInput'),
  plaintextToggle: document.getElementById('plaintextToggle'),
  bandSelect: document.getElementById('bandSelect'),
  volumeSlider: document.getElementById('volumeSlider'),
  volumeValue: document.getElementById('volumeValue'),
  byteCount: document.getElementById('byteCount'),
  txButton: document.getElementById('txButton'),
  loopbackButton: document.getElementById('loopbackButton'),
  listenButton: document.getElementById('listenButton'),
  txStatus: document.getElementById('txStatus'),
  lockPill: document.getElementById('lockPill'),
  progressWrap: document.getElementById('progressWrap'),
  progressFill: document.getElementById('progressFill'),
  progressText: document.getElementById('progressText'),
  spectrum: document.getElementById('spectrum'),
  messageLog: document.getElementById('messageLog'),
  clearLog: document.getElementById('clearLog'),
  loopResult: document.getElementById('loopResult'),
  loopStatus: document.getElementById('loopStatus'),
};

function t(key) {
  return I18N[state.lang][key] ?? key;
}

function applyI18n() {
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const key = node.getAttribute('data-i18n');
    if (I18N[state.lang][key]) node.textContent = I18N[state.lang][key];
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
    const key = node.getAttribute('data-i18n-placeholder');
    if (I18N[state.lang][key]) node.setAttribute('placeholder', I18N[state.lang][key]);
  });
  els.langToggle.textContent = t('langButton');
  els.listenButton.textContent = state.listening ? t('stopListen') : t('startListen');
  if (!state.transmitting) setPill(els.txStatus, t('idle'));
  if (state.listening) setPill(els.lockPill, t('listening'));
  else setPill(els.lockPill, t('unlocked'));
  if (state.lastLoop) {
    renderLoopResult(state.lastLoop);
    setPill(els.loopStatus, state.lastLoop.ok ? t('loopPass') : t('loopFail'), state.lastLoop.ok ? 'ok' : 'err');
  } else if (!state.loopBusy) {
    els.loopResult.textContent = t('loopIdle');
    setPill(els.loopStatus, t('idle'));
  }
}

function setPill(el, text, kind) {
  el.textContent = text;
  el.className = 'pill' + (kind ? ` ${kind}` : '');
}

function updateByteCount() {
  const bytes = utf8Encode(els.messageInput.value).length;
  els.byteCount.textContent = `${bytes} / 240 bytes`;
}

function currentBand() {
  return els.bandSelect.value;
}

function currentVolume() {
  return Number(els.volumeSlider.value);
}

function appendLog({ text, crcOk, decryptOk, encrypted, error }) {
  const li = document.createElement('li');
  const time = new Date().toLocaleTimeString();
  const mode = encrypted ? t('encrypted') : t('plaintext');
  const crc = crcOk ? t('crcOk') : t('crcFail');
  const dec = decryptOk ? t('decryptOk') : t('decryptFail');
  li.innerHTML = `
    <div class="meta">
      <span>${time} · ${mode}</span>
      <span class="${crcOk && decryptOk ? 'ok' : 'bad'}">${crc} · ${dec}</span>
    </div>
    <div class="body"></div>
  `;
  li.querySelector('.body').textContent = text || error || '';
  els.messageLog.prepend(li);
}

async function playPcm(pcm, sampleRate) {
  const ctx = state.audioCtx || new AudioContext({ sampleRate });
  state.audioCtx = ctx;
  if (ctx.state === 'suspended') await ctx.resume();

  const buffer = ctx.createBuffer(1, pcm.length, sampleRate);
  buffer.getChannelData(0).set(pcm);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(ctx.destination);

  const duration = pcm.length / sampleRate;
  els.progressWrap.hidden = false;
  const started = performance.now();

  await new Promise((resolve) => {
    src.onended = resolve;
    src.start();
    const tick = () => {
      const p = Math.min(1, (performance.now() - started) / (duration * 1000));
      els.progressFill.style.width = `${Math.round(p * 100)}%`;
      els.progressText.textContent = `${Math.round(p * 100)}%`;
      if (p < 1 && state.transmitting) requestAnimationFrame(tick);
    };
    tick();
  });
}

async function transmit() {
  const message = els.messageInput.value;
  if (!message.trim()) {
    setPill(els.txStatus, t('emptyMessage'), 'err');
    return;
  }
  state.transmitting = true;
  els.txButton.disabled = true;
  setPill(els.txStatus, t('transmitting'), 'busy');

  try {
    const sampleRate = 48000;
    const tx = await transmitToPcm(message, els.passInput.value, {
      plaintextFlag: els.plaintextToggle.checked,
      band: currentBand(),
      volume: currentVolume(),
      sampleRate,
    });
    await playPcm(tx.pcm, sampleRate);
    setPill(els.txStatus, t('txDone'), 'ok');
  } catch (err) {
    setPill(els.txStatus, err instanceof Error ? err.message : String(err), 'err');
  } finally {
    state.transmitting = false;
    els.txButton.disabled = false;
    setTimeout(() => {
      if (!state.transmitting) setPill(els.txStatus, t('idle'));
    }, 1600);
  }
}

function drawSpectrum() {
  const canvas = els.spectrum;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth || 720;
  const cssH = canvas.clientHeight || 220;
  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.fillStyle = '#08101b';
  ctx.fillRect(0, 0, cssW, cssH);

  const analyser = state.analyser;
  const band = resolveBand(currentBand());
  const nyquist = (state.audioCtx?.sampleRate || 48000) / 2;
  const xOf = (hz) => (hz / nyquist) * cssW;

  ctx.fillStyle = 'rgba(62, 224, 197, 0.12)';
  ctx.fillRect(xOf(band.minHz), 0, Math.max(2, xOf(band.maxHz) - xOf(band.minHz)), cssH);

  ctx.strokeStyle = 'rgba(62, 224, 197, 0.7)';
  ctx.lineWidth = 1;
  for (const tone of band.tones) {
    const x = xOf(tone);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, cssH);
    ctx.stroke();
  }

  if (analyser) {
    const bins = analyser.frequencyBinCount;
    const data = new Uint8Array(bins);
    analyser.getByteFrequencyData(data);
    ctx.beginPath();
    ctx.strokeStyle = '#6aa8ff';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < bins; i++) {
      const x = (i / (bins - 1)) * cssW;
      const y = cssH - (data[i] / 255) * (cssH - 8) - 4;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else {
    ctx.fillStyle = '#93a0b8';
    ctx.font = '13px sans-serif';
    const hint = state.lang === 'zh' ? '启动麦克风后显示频谱' : 'Start the microphone to view spectrum';
    ctx.font = '13px sans-serif';
    const hintWidth = ctx.measureText(hint).width;
    const hintX = band.id === 'ultrasonic' ? 12 : Math.max(12, cssW - hintWidth - 12);
    ctx.fillText(hint, hintX, 24);
  }

  ctx.fillStyle = '#93a0b8';
  ctx.font = '11px sans-serif';
  ctx.fillText('0 Hz', 8, cssH - 8);
  ctx.fillText(`${Math.round(nyquist)} Hz`, cssW - 64, cssH - 8);

  state.raf = requestAnimationFrame(drawSpectrum);
}

async function handleDemodResult(result) {
  if (!result) return;
  try {
    const frame = decodeFrame(result.bytes);
    try {
      const text = await decryptMessage(frame.payload, els.passInput.value, {
        encrypted: frame.encrypted,
      });
      appendLog({
        text,
        crcOk: true,
        decryptOk: true,
        encrypted: frame.encrypted,
      });
    } catch (err) {
      appendLog({
        text: '',
        crcOk: true,
        decryptOk: false,
        encrypted: frame.encrypted,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  } catch (err) {
    appendLog({
      text: '',
      crcOk: false,
      decryptOk: false,
      encrypted: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

async function startListening() {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 1,
    },
    video: false,
  });
  const ctx = state.audioCtx || new AudioContext();
  state.audioCtx = ctx;
  if (ctx.state === 'suspended') await ctx.resume();

  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.65;
  source.connect(analyser);

  state.demod = createStreamDemodulator({
    sampleRate: ctx.sampleRate,
    band: currentBand(),
  });

  try {
    await ctx.audioWorklet.addModule('src/pcm-worklet.js');
    const node = new AudioWorkletNode(ctx, 'pcm-capture');
    node.port.onmessage = (ev) => {
      if (!state.demod) return;
      const result = state.demod.push(ev.data);
      if (state.demod.locked) setPill(els.lockPill, t('locked'), 'lock');
      else if (state.listening) setPill(els.lockPill, t('listening'));
      if (result) handleDemodResult(result);
    };
    source.connect(node);
    const mute = ctx.createGain();
    mute.gain.value = 0;
    node.connect(mute);
    mute.connect(ctx.destination);
    state.workletNode = node;
  } catch {
    const processor = ctx.createScriptProcessor(2048, 1, 1);
    processor.onaudioprocess = (ev) => {
      if (!state.demod) return;
      const input = ev.inputBuffer.getChannelData(0);
      const result = state.demod.push(input);
      if (state.demod.locked) setPill(els.lockPill, t('locked'), 'lock');
      else if (state.listening) setPill(els.lockPill, t('listening'));
      if (result) handleDemodResult(result);
    };
    source.connect(processor);
    processor.connect(ctx.destination);
    state.workletNode = processor;
  }

  state.micStream = stream;
  state.sourceNode = source;
  state.analyser = analyser;
  state.listening = true;
  els.listenButton.textContent = t('stopListen');
  setPill(els.lockPill, t('listening'));
}

function stopListening() {
  state.listening = false;
  if (state.workletNode) {
    try { state.workletNode.disconnect(); } catch { /* ignore */ }
    state.workletNode = null;
  }
  if (state.sourceNode) {
    try { state.sourceNode.disconnect(); } catch { /* ignore */ }
    state.sourceNode = null;
  }
  if (state.micStream) {
    for (const track of state.micStream.getTracks()) track.stop();
    state.micStream = null;
  }
  state.analyser = null;
  state.demod = null;
  els.listenButton.textContent = t('startListen');
  setPill(els.lockPill, t('unlocked'));
}

async function toggleListen() {
  if (state.listening) {
    stopListening();
    return;
  }
  try {
    await startListening();
  } catch (err) {
    setPill(els.lockPill, t('micDenied') + (err instanceof Error ? err.message : String(err)), 'err');
  }
}

function renderLoopResult(result) {
  const lines = [
    `${result.ok ? 'PASS' : 'FAIL'}  band=${result.band}  encrypted=${result.encrypted}`,
    `message : ${result.message}`,
    `decoded : ${result.decoded ?? '(none)'}`,
    `CRC     : ${result.crcOk ? 'OK' : 'FAIL'}`,
    `SNR     : ${result.snrDb == null ? 'n/a' : result.snrDb.toFixed(2) + ' dB'}`,
    `lock    : offset=${result.lockOffset ?? 'n/a'}  preamble=${result.preambleMatched ?? 'n/a'}/14`,
    `timing  : modulate ${result.modulateMs.toFixed(1)} ms · demodulate ${result.demodulateMs.toFixed(1)} ms`,
    `audio   : ${result.durationSec.toFixed(2)} s · ${result.pcmSamples} samples · ${result.utf8Bytes} UTF-8 bytes`,
  ];
  if (result.error) lines.push(`error   : ${result.stage} · ${result.error}`);
  els.loopResult.textContent = lines.join('\n');
}

async function runLoopback() {
  els.loopbackButton.disabled = true;
  state.loopBusy = true;
  setPill(els.loopStatus, t('loopRunning'), 'busy');
  els.loopResult.textContent = state.lang === 'zh' ? '正在运行回环自检…' : 'Running loopback self-test…';
  try {
    const message = els.messageInput.value.trim() || (state.lang === 'zh'
      ? 'AcousticDrop 自检：你好，声波！'
      : 'AcousticDrop self-test: hello over sound!');
    const result = await loopbackSelfTest({
      message,
      passphrase: els.passInput.value || 'loopback-secret',
      plaintextFlag: els.plaintextToggle.checked || !els.passInput.value,
      band: currentBand(),
      volume: currentVolume(),
      noiseSigma: 0.03,
    });
    state.lastLoop = result;
    renderLoopResult(result);
    setPill(els.loopStatus, result.ok ? t('loopPass') : t('loopFail'), result.ok ? 'ok' : 'err');
  } catch (err) {
    state.lastLoop = null;
    els.loopResult.textContent = err instanceof Error ? err.message : String(err);
    setPill(els.loopStatus, t('loopFail'), 'err');
  } finally {
    state.loopBusy = false;
    els.loopbackButton.disabled = false;
  }
}

els.langToggle.addEventListener('click', () => {
  state.lang = state.lang === 'zh' ? 'en' : 'zh';
  applyI18n();
});
els.messageInput.addEventListener('input', updateByteCount);
els.volumeSlider.addEventListener('input', () => {
  els.volumeValue.textContent = `${Math.round(currentVolume() * 100)}%`;
});
els.bandSelect.addEventListener('change', () => {
  if (state.demod && state.audioCtx) {
    state.demod = createStreamDemodulator({
      sampleRate: state.audioCtx.sampleRate,
      band: currentBand(),
    });
  }
});
document.getElementById('sendForm').addEventListener('submit', (ev) => {
  ev.preventDefault();
  transmit();
});
els.txButton.addEventListener('click', transmit);
els.listenButton.addEventListener('click', toggleListen);
els.loopbackButton.addEventListener('click', runLoopback);
els.clearLog.addEventListener('click', () => {
  els.messageLog.innerHTML = '';
});

applyI18n();
updateByteCount();
drawSpectrum();

void BANDS;
