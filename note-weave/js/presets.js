/** Built-in demo songs as notation text. */

export const PRESETS = [
  {
    id: 'lofi',
    name: '城市夜景 Lo-Fi',
    notation: `# 城市夜景 Lo-Fi
title: 城市夜景 Lo-Fi
bpm: 86
scale: A minor
swing: 0.18
steps: 16

kick | 底鼓 | drum | kick
x . . .  . . x .  x . . .  . . . .

snare | 军鼓 | drum | snare
. . . .  x . . .  . . . .  x . . x

hat | 踩镲 | drum | hat
x . x .  x . x x  x . x .  x . x .

lead | 主音 | synth | lead | triangle
E4 . . G4  . A4 . .  G4 . E4 .  D4 . . .

bass | 贝斯 | synth | bass | triangle
A1 . . .  . . A1 .  E2 . . .  G1 . . .

pad | 垫音 | synth | pad | sine
A2+C3+E3 . . .  . . . .  F2+A2+C3 . . .  . . . .
`,
  },
  {
    id: 'chiptune',
    name: '像素冒险 Chiptune',
    notation: `# 像素冒险 Chiptune
title: 像素冒险 Chiptune
bpm: 140
scale: C major
swing: 0
steps: 16

kick | 底鼓 | drum | kick
x . . .  x . . .  x . . .  x . x .

snare | 军鼓 | drum | snare
. . . .  x . . .  . . . .  x . . .

hat | 踩镲 | drum | hat
x x x x  x x x x  x x x x  x x x x

lead | 主音 | synth | lead | square
C5 . E5 G5  . E5 C5 .  D5 . F5 A5  G5 . E5 C5

bass | 贝斯 | synth | bass | square
C2 . C2 .  G1 . G1 .  A1 . A1 .  G1 . G1 .

pad | 垫音 | synth | pad | square
C3+E3+G3 . . .  . . . .  F3+A3+C4 . . .  G3+B3+D4 . . .
`,
  },
  {
    id: 'synthwave',
    name: '雨夜合成器 Synthwave',
    notation: `# 雨夜合成器 Synthwave
title: 雨夜合成器 Synthwave
bpm: 100
scale: A minor
swing: 0.06
steps: 16

kick | 底鼓 | drum | kick
x . . .  x . . .  x . . .  x . . .

snare | 军鼓 | drum | snare
. . . .  x . . .  . . . .  x . . .

hat | 踩镲 | drum | hat
x . x x  x . x .  x . x x  x . x x

lead | 主音 | synth | lead | sawtooth
A4 . C5 .  E5 . C5 .  D5 . C5 .  B4 . G4 .

bass | 贝斯 | synth | bass | sawtooth
A1 . A1 A1  . A1 . A1  F1 . F1 F1  G1 . G1 .

pad | 垫音 | synth | pad | sawtooth
A2+C3+E3 . . .  . . . .  F2+A2+C3 . . .  G2+B2+D3 . . .
`,
  },
  {
    id: 'minimal',
    name: '极简节拍 Minimal Groove',
    notation: `# 极简节拍 Minimal Groove
title: 极简节拍 Minimal Groove
bpm: 122
scale: D dorian
swing: 0.12
steps: 16

kick | 底鼓 | drum | kick
x . . .  . . . .  x . . x  . . . .

snare | 军鼓 | drum | snare
. . . .  x . . .  . . . .  x . . .

hat | 踩镲 | drum | hat
. . x .  . . x .  . . x .  . x x .

lead | 主音 | synth | lead | sine
. . . .  D4 . . .  . . . .  A4 . . .

bass | 贝斯 | synth | bass | sine
D2 . . .  . . D2 .  . . . .  C2 . . .

pad | 垫音 | synth | pad | triangle
D3+F3+A3 . . .  . . . .  . . . .  . . . .
`,
  },
];

export function getPreset(id) {
  return PRESETS.find((p) => p.id === id) || PRESETS[0];
}
