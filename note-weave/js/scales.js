/** Musical scales and quantization. Pure ES module, no DOM. */

export const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export const SCALE_INTERVALS = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  pentatonic: [0, 2, 4, 7, 9],
  dorian: [0, 2, 3, 5, 7, 9, 10],
};

export const SCALE_LABELS = {
  major: '大调',
  minor: '小调',
  pentatonic: '五声音阶',
  dorian: '多利亚',
};

export const SCALE_PRESETS = [
  { id: 'C major', label: 'C 大调' },
  { id: 'G major', label: 'G 大调' },
  { id: 'F major', label: 'F 大调' },
  { id: 'A minor', label: 'A 小调' },
  { id: 'D minor', label: 'D 小调' },
  { id: 'E minor', label: 'E 小调' },
  { id: 'C pentatonic', label: 'C 五声音阶' },
  { id: 'A pentatonic', label: 'A 五声音阶' },
  { id: 'D dorian', label: 'D 多利亚' },
  { id: 'A dorian', label: 'A 多利亚' },
];

const MODE_ALIASES = {
  major: 'major',
  maj: 'major',
  ionian: 'major',
  '大调': 'major',
  minor: 'minor',
  min: 'minor',
  aeolian: 'minor',
  '小调': 'minor',
  pentatonic: 'pentatonic',
  penta: 'pentatonic',
  pent: 'pentatonic',
  '五声': 'pentatonic',
  '五声音阶': 'pentatonic',
  dorian: 'dorian',
  dor: 'dorian',
  '多利亚': 'dorian',
};

export function parsePitch(token) {
  if (typeof token !== 'string' || token.length < 2) return null;
  const letter = token[0].toUpperCase();
  if (!(letter in LETTER_PC)) return null;
  let i = 1;
  let accidental = 0;
  let accidentalChar = '';
  if (token[i] === '#') {
    accidental = 1;
    accidentalChar = '#';
    i += 1;
  } else if (token[i] === 'b' || token[i] === 'B') {
    accidental = -1;
    accidentalChar = 'b';
    i += 1;
  }
  if (i >= token.length) return null;
  const octStr = token.slice(i);
  if (!isIntegerString(octStr)) return null;
  const octave = Number(octStr);
  if (octave < 0 || octave > 8) return null;
  const pc = (LETTER_PC[letter] + accidental + 12) % 12;
  const midi = (octave + 1) * 12 + pc;
  if (midi < 0 || midi > 127) return null;
  return {
    name: `${letter}${accidentalChar}${octave}`,
    letter,
    accidental,
    octave,
    pc,
    midi,
  };
}

export function midiToName(midi, preferFlat = false) {
  const n = clampMidi(midi);
  const pc = n % 12;
  const octave = Math.floor(n / 12) - 1;
  const names = preferFlat ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP;
  return `${names[pc]}${octave}`;
}

export function midiToFreq(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function clampMidi(midi) {
  const n = Math.round(Number(midi));
  if (!Number.isFinite(n)) return 60;
  return Math.min(127, Math.max(0, n));
}

export function parseScale(text) {
  if (typeof text !== 'string') return null;
  const raw = text.trim();
  if (!raw) return null;
  const parts = splitScaleParts(raw);
  if (!parts) return null;
  const root = parseRoot(parts.root);
  if (!root) return null;
  const mode = MODE_ALIASES[parts.mode.toLowerCase()] || MODE_ALIASES[parts.mode];
  if (!mode) return null;
  return {
    id: `${root.name} ${mode}`,
    root: root.name,
    rootPc: root.pc,
    mode,
    intervals: SCALE_INTERVALS[mode].slice(),
    label: `${root.name} ${SCALE_LABELS[mode]}`,
  };
}

export function scalePitchClasses(scale) {
  const parsed = typeof scale === 'string' ? parseScale(scale) : scale;
  if (!parsed) return [];
  return parsed.intervals.map((iv) => (parsed.rootPc + iv) % 12);
}

export function isInScale(midi, scale) {
  const pcs = scalePitchClasses(scale);
  if (!pcs.length) return true;
  return pcs.includes(((midi % 12) + 12) % 12);
}

export function quantizeMidi(midi, scale) {
  const parsed = typeof scale === 'string' ? parseScale(scale) : scale;
  const n = clampMidi(midi);
  if (!parsed) return n;
  if (isInScale(n, parsed)) return n;
  let best = n;
  let bestDist = Infinity;
  for (let delta = -6; delta <= 6; delta += 1) {
    const candidate = n + delta;
    if (candidate < 0 || candidate > 127) continue;
    if (!isInScale(candidate, parsed)) continue;
    const dist = Math.abs(delta);
    if (dist < bestDist || (dist === bestDist && candidate < best)) {
      best = candidate;
      bestDist = dist;
    }
  }
  return best;
}

export function quantizeNoteName(name, scale) {
  const pitch = parsePitch(name);
  if (!pitch) return name;
  const midi = quantizeMidi(pitch.midi, scale);
  const preferFlat = pitch.accidental < 0;
  return midiToName(midi, preferFlat);
}

export function quantizeNotes(notes, scale) {
  if (!Array.isArray(notes)) return [];
  return notes.map((n) => quantizeNoteName(n, scale));
}

export function scaleNotesInRange(scale, lowMidi, highMidi) {
  const parsed = typeof scale === 'string' ? parseScale(scale) : scale;
  const lo = clampMidi(lowMidi);
  const hi = clampMidi(highMidi);
  const out = [];
  for (let m = lo; m <= hi; m += 1) {
    if (!parsed || isInScale(m, parsed)) out.push(midiToName(m));
  }
  return out;
}

function parseRoot(token) {
  if (typeof token !== 'string' || !token) return null;
  const letter = token[0].toUpperCase();
  if (!(letter in LETTER_PC)) return null;
  let accidental = 0;
  let name = letter;
  if (token.length === 1) {
    return { name, pc: LETTER_PC[letter] };
  }
  if (token.length === 2 && token[1] === '#') {
    accidental = 1;
    name = `${letter}#`;
  } else if (token.length === 2 && (token[1] === 'b' || token[1] === 'B')) {
    accidental = -1;
    name = `${letter}b`;
  } else {
    return null;
  }
  return { name, pc: (LETTER_PC[letter] + accidental + 12) % 12 };
}

function splitScaleParts(raw) {
  const cleaned = raw.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const space = cleaned.indexOf(' ');
  if (space > 0) {
    return { root: cleaned.slice(0, space), mode: cleaned.slice(space + 1).trim() };
  }
  const modes = Object.keys(MODE_ALIASES).sort((a, b) => b.length - a.length);
  const lower = cleaned.toLowerCase();
  for (const mode of modes) {
    const m = mode.toLowerCase();
    if (lower.endsWith(m) && cleaned.length > mode.length) {
      return { root: cleaned.slice(0, cleaned.length - mode.length), mode };
    }
  }
  return null;
}

function isIntegerString(s) {
  if (!s) return false;
  let i = 0;
  if (s[0] === '-' || s[0] === '+') i = 1;
  if (i >= s.length) return false;
  for (; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    if (c < 48 || c > 57) return false;
  }
  return true;
}
