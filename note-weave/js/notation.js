/**
 * Hand-written text notation parser and serializer.
 * Never uses eval, new Function, or dynamic code execution.
 */

import { parsePitch, parseScale } from './scales.js';

export const REST_TOKENS = new Set(['.', '-', '~']);
export const HIT_TOKENS = new Set(['x', 'X', 'o', 'O']);
export const WAVEFORMS = ['sine', 'square', 'sawtooth', 'triangle'];
export const DRUM_VOICES = ['kick', 'snare', 'hat'];
export const SYNTH_VOICES = ['lead', 'bass', 'pad'];

const WAVE_ALIASES = {
  sine: 'sine',
  sin: 'sine',
  '正弦': 'sine',
  square: 'square',
  sq: 'square',
  '方波': 'square',
  sawtooth: 'sawtooth',
  saw: 'sawtooth',
  '锯齿': 'sawtooth',
  '锯齿波': 'sawtooth',
  triangle: 'triangle',
  tri: 'triangle',
  '三角': 'triangle',
  '三角波': 'triangle',
};

const KIND_ALIASES = {
  drum: 'drum',
  drums: 'drum',
  '鼓': 'drum',
  synth: 'synth',
  '合成器': 'synth',
  '旋律': 'synth',
};

const VOICE_ALIASES = {
  kick: 'kick',
  bd: 'kick',
  '底鼓': 'kick',
  snare: 'snare',
  sd: 'snare',
  '军鼓': 'snare',
  hat: 'hat',
  hh: 'hat',
  hihat: 'hat',
  '踩镲': 'hat',
  lead: 'lead',
  '主音': 'lead',
  bass: 'bass',
  '贝斯': 'bass',
  pad: 'pad',
  '垫音': 'pad',
  '和弦': 'pad',
};

const HEADER_KEYS = {
  title: 'title',
  name: 'title',
  '标题': 'title',
  bpm: 'bpm',
  tempo: 'bpm',
  '速度': 'bpm',
  scale: 'scale',
  key: 'scale',
  '音阶': 'scale',
  swing: 'swing',
  '摇摆': 'swing',
  steps: 'steps',
  '步数': 'steps',
};

export function parseNotation(text) {
  const errors = [];
  const source = typeof text === 'string' ? text.replace(/\r\n/g, '\n').replace(/\r/g, '\n') : '';
  const lines = source.split('\n');
  const meta = {
    title: '未命名',
    bpm: 100,
    scale: 'C major',
    swing: 0,
    steps: 16,
  };
  const tracks = [];
  const seenIds = new Set();
  let i = 0;

  while (i < lines.length) {
    const lineNo = i + 1;
    const raw = lines[i];
    const trimmed = raw.trim();
    i += 1;
    if (!trimmed || trimmed.startsWith('#')) continue;

    const header = tryParseHeader(trimmed);
    if (header) {
      applyHeader(header, meta, errors, lineNo);
      continue;
    }

    const trackHead = parseTrackHeader(trimmed, lineNo, errors);
    if (!trackHead) {
      errors.push(makeError(lineNo, 1, `无法识别的行：${trimmed}`));
      continue;
    }

    const stepLine = readNextContentLine(lines, i);
    if (!stepLine) {
      errors.push(makeError(lineNo, 1, `轨道「${trackHead.name}」缺少步进音符行`));
      continue;
    }
    i = stepLine.index + 1;
    const steps = parseStepRow(stepLine.text, trackHead.kind, meta.steps, stepLine.lineNo, errors);
    if (seenIds.has(trackHead.id)) {
      errors.push(makeError(lineNo, 1, `重复的轨道编号：${trackHead.id}`));
    }
    seenIds.add(trackHead.id);
    tracks.push({
      ...trackHead,
      mute: false,
      solo: false,
      volume: defaultVolume(trackHead.voice),
      steps,
    });
  }

  if (!parseScale(meta.scale)) {
    errors.push(makeError(1, 1, `无法识别的音阶：${meta.scale}`));
  }
  if (tracks.length === 0) {
    errors.push(makeError(1, 1, '至少需要一条轨道'));
  }

  return {
    ok: errors.length === 0,
    meta,
    tracks,
    errors,
  };
}

export function serializeNotation(project) {
  const meta = project.meta || project;
  const tracks = project.tracks || [];
  const title = meta.title || '未命名';
  const lines = [
    `# ${title}`,
    `title: ${title}`,
    `bpm: ${formatNumber(meta.bpm ?? 100)}`,
    `scale: ${meta.scale || 'C major'}`,
    `swing: ${formatNumber(meta.swing ?? 0)}`,
    `steps: ${meta.steps ?? 16}`,
    '',
  ];
  for (const track of tracks) {
    lines.push(serializeTrackHeader(track));
    lines.push(serializeStepRow(track));
    lines.push('');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

export function notationFromParse(parsed) {
  return serializeNotation({ meta: parsed.meta, tracks: parsed.tracks });
}

export function parseStepToken(token, kind) {
  if (typeof token !== 'string' || !token) return null;
  if (REST_TOKENS.has(token)) return { type: 'rest' };
  if (kind === 'drum') {
    if (token === 'x' || token === 'o') return { type: 'hit', accent: false };
    if (token === 'X' || token === 'O') return { type: 'hit', accent: true };
    return null;
  }
  const parts = token.split('+');
  if (parts.length === 0 || parts.length > 6) return null;
  const notes = [];
  for (const part of parts) {
    const pitch = parsePitch(part);
    if (!pitch) return null;
    notes.push(pitch.name);
  }
  return { type: 'notes', notes };
}

export function serializeStep(step, kind) {
  if (!step || step.type === 'rest') return '.';
  if (kind === 'drum') return step.accent ? 'X' : 'x';
  if (step.type === 'notes' && Array.isArray(step.notes) && step.notes.length) {
    return step.notes.join('+');
  }
  return '.';
}

export function emptyStep() {
  return { type: 'rest' };
}

export function cloneSteps(steps) {
  return (steps || []).map((s) => {
    if (!s || s.type === 'rest') return { type: 'rest' };
    if (s.type === 'hit') return { type: 'hit', accent: Boolean(s.accent) };
    return { type: 'notes', notes: (s.notes || []).slice() };
  });
}

function tryParseHeader(line) {
  const colon = findHeaderColon(line);
  if (colon < 0) return null;
  const keyRaw = line.slice(0, colon).trim();
  const value = line.slice(colon + 1).trim();
  const key = HEADER_KEYS[keyRaw] || HEADER_KEYS[keyRaw.toLowerCase()];
  if (!key) return null;
  return { key, value };
}

function findHeaderColon(line) {
  if (line.includes('|')) return -1;
  const ascii = line.indexOf(':');
  const full = line.indexOf('：');
  if (ascii < 0) return full;
  if (full < 0) return ascii;
  return Math.min(ascii, full);
}

function applyHeader(header, meta, errors, lineNo) {
  const { key, value } = header;
  if (key === 'title') {
    if (!value) {
      errors.push(makeError(lineNo, 1, '标题不能为空'));
      return;
    }
    meta.title = value.slice(0, 80);
    return;
  }
  if (key === 'bpm') {
    const n = parseNumber(value);
    if (n === null || n < 40 || n > 240) {
      errors.push(makeError(lineNo, 1, `速度 BPM 必须是 40 到 240 之间的数字，收到：${value}`));
      return;
    }
    meta.bpm = n;
    return;
  }
  if (key === 'scale') {
    const parsed = parseScale(value);
    if (!parsed) {
      errors.push(makeError(lineNo, 1, `无法识别的音阶：${value}（例如 C major、A minor、C pentatonic、D dorian）`));
      return;
    }
    meta.scale = parsed.id;
    return;
  }
  if (key === 'swing') {
    const n = parseNumber(value);
    if (n === null || n < 0 || n > 0.75) {
      errors.push(makeError(lineNo, 1, `摇摆必须是 0 到 0.75 之间的数字，收到：${value}`));
      return;
    }
    meta.swing = n;
    return;
  }
  if (key === 'steps') {
    const n = parseNumber(value);
    if (n !== 8 && n !== 16 && n !== 32) {
      errors.push(makeError(lineNo, 1, `步数只能是 8、16 或 32，收到：${value}`));
      return;
    }
    meta.steps = n;
  }
}

function parseTrackHeader(line, lineNo, errors) {
  const parts = splitPipe(line);
  if (parts.length < 3) return null;
  const id = parts[0].trim();
  const name = parts[1].trim();
  const kindRaw = parts[2].trim();
  if (!isTrackId(id)) {
    errors.push(makeError(lineNo, 1, `轨道编号只能包含字母、数字、下划线：${id}`));
    return null;
  }
  if (!name) {
    errors.push(makeError(lineNo, 1, '轨道名称不能为空'));
    return null;
  }
  const kind = KIND_ALIASES[kindRaw] || KIND_ALIASES[kindRaw.toLowerCase()];
  if (!kind) {
    errors.push(makeError(lineNo, 1, `轨道类型必须是 drum 或 synth，收到：${kindRaw}`));
    return null;
  }
  let waveform = kind === 'drum' ? 'sine' : defaultWaveform(id, name);
  let voice = inferVoice(id, name, kind);
  if (parts.length >= 4) {
    const extra = parts[3].trim();
    const wave = WAVE_ALIASES[extra] || WAVE_ALIASES[extra.toLowerCase()];
    const voiceHit = VOICE_ALIASES[extra] || VOICE_ALIASES[extra.toLowerCase()];
    if (wave) waveform = wave;
    else if (voiceHit) voice = voiceHit;
    else {
      errors.push(makeError(lineNo, 1, `无法识别的音色或波形：${extra}`));
    }
  }
  if (parts.length >= 5) {
    const extra = parts[4].trim();
    const wave = WAVE_ALIASES[extra] || WAVE_ALIASES[extra.toLowerCase()];
    const voiceHit = VOICE_ALIASES[extra] || VOICE_ALIASES[extra.toLowerCase()];
    if (wave) waveform = wave;
    else if (voiceHit) voice = voiceHit;
    else errors.push(makeError(lineNo, 1, `无法识别的音色或波形：${extra}`));
  }
  if (kind === 'drum' && !DRUM_VOICES.includes(voice)) voice = 'kick';
  if (kind === 'synth' && !SYNTH_VOICES.includes(voice)) voice = 'lead';
  return { id, name, kind, voice, waveform };
}

function parseStepRow(line, kind, expected, lineNo, errors) {
  const tokens = tokenizeSteps(line);
  const steps = [];
  if (tokens.length !== expected) {
    errors.push(makeError(lineNo, 1, `步进数量应为 ${expected}，实际为 ${tokens.length}`));
  }
  const count = Math.max(tokens.length, expected);
  for (let i = 0; i < count; i += 1) {
    if (i >= tokens.length) {
      steps.push({ type: 'rest' });
      continue;
    }
    const parsed = parseStepToken(tokens[i], kind);
    if (!parsed) {
      errors.push(makeError(lineNo, i + 1, `无法识别的音符「${tokens[i]}」`));
      steps.push({ type: 'rest' });
    } else {
      steps.push(parsed);
    }
  }
  return steps.slice(0, expected);
}

function tokenizeSteps(line) {
  const tokens = [];
  let current = '';
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === ' ' || ch === '\t' || ch === '|' || ch === ',') {
      if (current) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current) tokens.push(current);
  return tokens;
}

function serializeTrackHeader(track) {
  const kind = track.kind === 'drum' ? 'drum' : 'synth';
  if (kind === 'drum') {
    return `${track.id} | ${track.name} | drum | ${track.voice || 'kick'}`;
  }
  return `${track.id} | ${track.name} | synth | ${track.voice || 'lead'} | ${track.waveform || 'sawtooth'}`;
}

function serializeStepRow(track) {
  const kind = track.kind === 'drum' ? 'drum' : 'synth';
  return (track.steps || []).map((step) => serializeStep(step, kind)).join(' ');
}

function readNextContentLine(lines, start) {
  for (let i = start; i < lines.length; i += 1) {
    const text = lines[i].trim();
    if (!text || text.startsWith('#')) continue;
    if (tryParseHeader(text) || (text.includes('|') && splitPipe(text).length >= 3)) {
      return null;
    }
    return { text, lineNo: i + 1, index: i };
  }
  return null;
}

function inferVoice(id, name, kind) {
  const blob = `${id} ${name}`.toLowerCase();
  for (const [alias, voice] of Object.entries(VOICE_ALIASES)) {
    if (blob.includes(alias.toLowerCase())) return voice;
  }
  return kind === 'drum' ? 'kick' : 'lead';
}

function defaultWaveform(id, name) {
  const voice = inferVoice(id, name, 'synth');
  if (voice === 'bass') return 'triangle';
  if (voice === 'pad') return 'sine';
  return 'sawtooth';
}

function defaultVolume(voice) {
  if (voice === 'kick') return 0.9;
  if (voice === 'snare') return 0.75;
  if (voice === 'hat') return 0.45;
  if (voice === 'bass') return 0.7;
  if (voice === 'pad') return 0.4;
  return 0.62;
}

function splitPipe(line) {
  return line.split('|').map((p) => p.trim());
}

function isTrackId(id) {
  if (!id || id.length > 32) return false;
  for (let i = 0; i < id.length; i += 1) {
    const c = id.charCodeAt(i);
    const ok =
      (c >= 48 && c <= 57) ||
      (c >= 65 && c <= 90) ||
      (c >= 97 && c <= 122) ||
      c === 95 ||
      c === 45;
    if (!ok) return false;
  }
  return true;
}

export function parseNumber(value) {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  if (!s) return null;
  let i = 0;
  let sign = 1;
  if (s[0] === '+' || s[0] === '-') {
    if (s[0] === '-') sign = -1;
    i = 1;
  }
  if (i >= s.length) return null;
  let seenDot = false;
  let seenDigit = false;
  let intPart = 0;
  let frac = 0;
  let fracDiv = 1;
  for (; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    if (c === 46) {
      if (seenDot) return null;
      seenDot = true;
      continue;
    }
    if (c < 48 || c > 57) return null;
    seenDigit = true;
    if (!seenDot) intPart = intPart * 10 + (c - 48);
    else {
      frac = frac * 10 + (c - 48);
      fracDiv *= 10;
    }
  }
  if (!seenDigit) return null;
  return sign * (intPart + frac / fracDiv);
}

function formatNumber(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return '0';
  if (Number.isInteger(x)) return String(x);
  return String(Math.round(x * 1000) / 1000);
}

function makeError(line, column, message) {
  return { line, column, message: `第 ${line} 行：${message}` };
}
