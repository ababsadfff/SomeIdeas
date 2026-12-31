/** 程序化 Web Audio 合成器：四首原创离线曲目，无外部音频文件。 */

import { TRACKS, trackById } from "./params.js";

const midi = (n) => 440 * 2 ** ((n - 69) / 12);

function createNoiseBuffer(ctx, seconds = 1.2) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 0x2f6e2b1;
  for (let i = 0; i < length; i += 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = (seed / 0xffffffff) * 2 - 1;
  }
  return buffer;
}

function envGain(ctx, time, peak, attack, decay) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + attack + decay);
  return gain;
}

export class PulseSynth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.analyser = null;
    this.noise = null;
    this.trackId = "synthwave";
    this.bpm = trackById("synthwave").bpm;
    this.volume = 0.78;
    this.muted = false;
    this.playing = false;
    this.step = 0;
    this.nextTime = 0;
    this.timer = null;
    this.fileAudio = null;
    this.fileSource = null;
    this.mode = "synth";
  }

  async resumeWithTimeout(ms = 1600) {
    if (!this.ctx || this.ctx.state !== "suspended") return;
    await Promise.race([
      this.ctx.resume(),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error("audio-resume-timeout")), ms);
      }),
    ]);
  }

  async ensure() {
    if (this.ctx) {
      await this.resumeWithTimeout();
      return this.ctx;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.72;
    this.master.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
    this.noise = createNoiseBuffer(this.ctx);
    this.applyGain();
    await this.resumeWithTimeout();
    return this.ctx;
  }

  applyGain() {
    if (!this.master || !this.ctx) return;
    const value = this.muted ? 0.0001 : Math.max(0.0001, this.volume);
    this.master.gain.setTargetAtTime(value, this.ctx.currentTime, 0.03);
  }

  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1, Number(volume) || 0));
    this.applyGain();
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this.applyGain();
  }

  setBpm(bpm) {
    this.bpm = Math.max(60, Math.min(180, Math.round(Number(bpm) || 112)));
  }

  setTrack(trackId) {
    const track = trackById(trackId);
    this.trackId = track.id;
    this.bpm = track.bpm;
    this.step = 0;
  }

  getAnalyser() {
    return this.analyser;
  }

  isLive() {
    if (!this.ctx || this.ctx.state !== "running") return false;
    if (this.mode === "file") {
      return Boolean(this.fileAudio && !this.fileAudio.paused && !this.fileAudio.ended);
    }
    return this.playing;
  }

  async start() {
    await this.ensure();
    if (this.mode === "file" && this.fileAudio) {
      await this.fileAudio.play();
      this.playing = true;
      return;
    }
    this.mode = "synth";
    if (this.playing) return;
    this.playing = true;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.06;
    this.scheduler();
  }

  stop() {
    this.playing = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.fileAudio) this.fileAudio.pause();
  }

  async toggle() {
    if (this.playing) {
      this.stop();
      return false;
    }
    await this.start();
    return true;
  }

  async loadFile(file) {
    await this.ensure();
    this.stop();
    if (this.fileSource) {
      try {
        this.fileSource.disconnect();
      } catch {
        /* already disconnected */
      }
      this.fileSource = null;
    }
    if (this.fileAudio) {
      URL.revokeObjectURL(this.fileAudio.src);
      this.fileAudio = null;
    }
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.src = url;
    audio.loop = true;
    audio.crossOrigin = "anonymous";
    this.fileAudio = audio;
    this.fileSource = this.ctx.createMediaElementSource(audio);
    this.fileSource.connect(this.master);
    this.mode = "file";
    await audio.play();
    this.playing = true;
  }

  useSynth() {
    if (this.fileAudio) this.fileAudio.pause();
    this.mode = "synth";
  }

  scheduler() {
    if (!this.playing || this.mode !== "synth" || !this.ctx) return;
    const secondsPerStep = 60 / this.bpm / 4;
    while (this.nextTime < this.ctx.currentTime + 0.12) {
      this.scheduleStep(this.step, this.nextTime, secondsPerStep);
      this.nextTime += secondsPerStep;
      this.step = (this.step + 1) % 64;
    }
    this.timer = setTimeout(() => this.scheduler(), 25);
  }

  scheduleStep(step, time, dur) {
    switch (this.trackId) {
      case "chiptune":
        this.playChiptune(step, time, dur);
        break;
      case "deep":
        this.playDeep(step, time, dur);
        break;
      case "acid":
        this.playAcid(step, time, dur);
        break;
      default:
        this.playSynthwave(step, time, dur);
    }
  }

  playKick(time, punch = 1) {
    const osc = this.ctx.createOscillator();
    const gain = envGain(this.ctx, time, 0.95 * punch, 0.004, 0.28);
    osc.type = "sine";
    osc.frequency.setValueAtTime(148, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.18);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(time);
    osc.stop(time + 0.32);
  }

  playSnare(time, tone = 180) {
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1200;
    const gain = envGain(this.ctx, time, 0.42, 0.002, 0.16);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    noise.start(time);
    noise.stop(time + 0.2);

    const osc = this.ctx.createOscillator();
    const og = envGain(this.ctx, time, 0.18, 0.002, 0.1);
    osc.type = "triangle";
    osc.frequency.setValueAtTime(tone, time);
    osc.connect(og);
    og.connect(this.master);
    osc.start(time);
    osc.stop(time + 0.14);
  }

  playHat(time, open = false) {
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 7000;
    const gain = envGain(this.ctx, time, open ? 0.16 : 0.09, 0.001, open ? 0.18 : 0.045);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    noise.start(time);
    noise.stop(time + (open ? 0.22 : 0.07));
  }

  playTone(time, freq, dur, type, peak, filterFreq) {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = envGain(this.ctx, time, peak, 0.01, Math.max(0.05, dur * 0.9));
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(filterFreq, time);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start(time);
    osc.stop(time + dur + 0.05);
  }

  playSynthwave(step, time, dur) {
    const s = step % 16;
    if (s % 4 === 0) this.playKick(time, 1);
    if (s === 4 || s === 12) this.playSnare(time, 190);
    if (s % 2 === 1) this.playHat(time, s === 15);
    const bassNotes = [36, 36, 43, 36, 39, 39, 34, 34, 36, 36, 43, 41, 39, 38, 36, 34];
    this.playTone(time, midi(bassNotes[s]), dur * 0.95, "sawtooth", 0.16, 420);
    if (s % 4 === 0) {
      const chords = [
        [60, 64, 67],
        [55, 59, 62],
        [57, 60, 64],
        [53, 57, 60],
      ];
      const chord = chords[Math.floor(step / 16) % 4];
      chord.forEach((n, i) => {
        this.playTone(time, midi(n), dur * 3.6, "sawtooth", 0.045, 1400 + i * 200);
        this.playTone(time, midi(n) * 1.005, dur * 3.6, "square", 0.02, 900);
      });
    }
    const lead = [72, 0, 74, 76, 0, 79, 76, 74, 72, 0, 67, 69, 71, 72, 74, 76];
    if (lead[s]) this.playTone(time, midi(lead[s]), dur * 0.85, "square", 0.05, 2400);
  }

  playChiptune(step, time, dur) {
    const s = step % 16;
    if (s % 4 === 0) this.playKick(time, 0.85);
    if (s === 4 || s === 12) this.playSnare(time, 240);
    this.playHat(time, false);
    const bass = [48, 48, 55, 48, 51, 51, 46, 46, 48, 50, 51, 53, 55, 53, 51, 50];
    this.playTone(time, midi(bass[s]), dur * 0.7, "square", 0.11, 1800);
    const arp = [72, 76, 79, 84, 79, 76, 72, 67, 71, 74, 77, 83, 77, 74, 71, 67];
    this.playTone(time, midi(arp[s]), dur * 0.55, "square", 0.06, 4200);
    if (s % 8 === 0) {
      const lead = [84, 83, 81, 79];
      this.playTone(time, midi(lead[Math.floor(step / 8) % 4]), dur * 3.2, "triangle", 0.07, 3200);
    }
  }

  playDeep(step, time, dur) {
    const s = step % 16;
    if (s === 0 || s === 10) this.playKick(time, 1.05);
    if (s === 8) this.playSnare(time, 140);
    if (s % 4 === 2) this.playHat(time, true);
    const bass = [28, 28, 28, 31, 28, 28, 26, 26, 28, 28, 33, 31, 28, 26, 24, 26];
    this.playTone(time, midi(bass[s]), dur * 1.05, "sine", 0.28, 180);
    this.playTone(time, midi(bass[s] + 12), dur * 0.9, "triangle", 0.06, 320);
    if (s === 0) {
      [43, 50, 55, 58].forEach((n) => {
        this.playTone(time, midi(n), dur * 15, "sine", 0.035, 700);
      });
    }
    if (s === 6 || s === 14) {
      this.playTone(time, midi(62 + (s === 14 ? 3 : 0)), dur * 2.4, "triangle", 0.05, 1200);
    }
  }

  playAcid(step, time, dur) {
    const s = step % 16;
    const kicks = [0, 3, 6, 8, 11, 14];
    if (kicks.includes(s)) this.playKick(time, s === 0 || s === 8 ? 1 : 0.7);
    if (s === 4 || s === 12) this.playSnare(time, 210);
    if (s === 7 || s === 15) this.playSnare(time, 260);
    if (s % 2 === 0) this.playHat(time, s % 8 === 6);
    const notes = [36, 36, 48, 36, 39, 36, 43, 41, 36, 46, 36, 43, 39, 36, 48, 43];
    const accent = [1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0];
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = envGain(this.ctx, time, accent[s] ? 0.2 : 0.12, 0.004, dur * 0.85);
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(midi(notes[s]), time);
    if (s === 2 || s === 14) {
      osc.frequency.exponentialRampToValueAtTime(midi(notes[(s + 1) % 16]), time + dur);
    }
    filter.type = "lowpass";
    filter.Q.value = 14;
    const cutoff = accent[s] ? 1800 : 620;
    filter.frequency.setValueAtTime(cutoff, time);
    filter.frequency.exponentialRampToValueAtTime(180, time + dur * 0.9);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start(time);
    osc.stop(time + dur + 0.04);
  }
}

export { TRACKS };
