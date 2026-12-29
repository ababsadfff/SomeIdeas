/** Real-time Web Audio engine: drums, synths, master FX, analyser. */

import { midiToFreq, parsePitch, quantizeMidi } from './scales.js';
import { isTrackAudible } from './project.js';
import { encodeWav, renderProjectToWav } from './wav.js';

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.filter = null;
    this.delay = null;
    this.delayWet = null;
    this.reverb = null;
    this.reverbWet = null;
    this.analyser = null;
    this.playing = false;
    this.project = null;
    this.currentStep = 0;
    this.nextNoteTime = 0;
    this.timer = null;
    this.lookahead = 0.12;
    this.scheduleAhead = 0.025;
    this.onStep = null;
    this.noiseBuffer = null;
  }

  async ensure() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
      this.buildGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    return this.ctx;
  }

  buildGraph(ctx) {
    this.master = ctx.createGain();
    this.master.gain.value = 0.85;

    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 12000;
    this.filter.Q.value = 0.7;

    this.delay = ctx.createDelay(1.5);
    this.delay.delayTime.value = 0.28;
    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.32;
    this.delayWet = ctx.createGain();
    this.delayWet.gain.value = 0.18;
    this.delay.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delay);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = makeImpulse(ctx, 1.8, 2.4);
    this.reverbWet = ctx.createGain();
    this.reverbWet.gain.value = 0.22;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.72;

    this.master.connect(this.filter);
    this.filter.connect(this.analyser);
    this.filter.connect(this.delay);
    this.delay.connect(this.delayWet);
    this.delayWet.connect(this.analyser);
    this.filter.connect(this.reverb);
    this.reverb.connect(this.reverbWet);
    this.reverbWet.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    this.noiseBuffer = makeNoise(ctx, 1.0);
  }

  applyProject(project) {
    this.project = project;
    if (!this.ctx) return;
    const master = project.master || {};
    this.master.gain.setTargetAtTime(master.volume ?? 0.85, this.ctx.currentTime, 0.02);
    this.filter.frequency.setTargetAtTime(master.filter ?? 12000, this.ctx.currentTime, 0.03);
    this.delayWet.gain.setTargetAtTime(master.delay ?? 0.18, this.ctx.currentTime, 0.03);
    this.reverbWet.gain.setTargetAtTime(master.reverb ?? 0.22, this.ctx.currentTime, 0.03);
  }

  async play(project) {
    await this.ensure();
    this.applyProject(project);
    if (this.playing) return;
    this.playing = true;
    this.currentStep = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.06;
    this.tick();
  }

  stop() {
    this.playing = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.onStep) this.onStep(-1);
  }

  tick() {
    if (!this.playing || !this.ctx || !this.project) return;
    while (this.nextNoteTime < this.ctx.currentTime + this.lookahead) {
      this.scheduleStep(this.currentStep, this.nextNoteTime);
      this.advance();
    }
    this.timer = setTimeout(() => this.tick(), this.scheduleAhead * 1000);
  }

  advance() {
    const steps = this.project.steps || 16;
    const bpm = this.project.bpm || 100;
    const swing = this.project.swing || 0;
    const stepDur = 60 / bpm / 4;
    const t0 = swingStepTime(this.currentStep, stepDur, swing);
    const t1 = swingStepTime(this.currentStep + 1, stepDur, swing);
    this.nextNoteTime += t1 - t0;
    this.currentStep = (this.currentStep + 1) % steps;
  }

  scheduleStep(step, time) {
    const project = this.project;
    const col = step % project.steps;
    if (this.onStep) {
      const delayMs = Math.max(0, (time - this.ctx.currentTime) * 1000);
      setTimeout(() => {
        if (this.playing && this.onStep) this.onStep(col);
      }, delayMs);
    }
    const stepDur = 60 / (project.bpm || 100) / 4;
    for (const track of project.tracks) {
      if (!isTrackAudible(track, project)) continue;
      const cell = track.steps[col];
      if (!cell || cell.type === 'rest') continue;
      const gain = track.volume ?? 0.7;
      if (track.kind === 'drum') this.triggerDrum(track, cell, time, gain);
      else this.triggerSynth(track, cell, time, stepDur, gain, project);
    }
  }

  triggerDrum(track, cell, time, gain) {
    const accent = cell.accent ? 1.22 : 1;
    const g = gain * accent;
    if (track.voice === 'snare') this.playSnare(time, g);
    else if (track.voice === 'hat') this.playHat(time, g);
    else this.playKick(time, g);
  }

  playKick(time, gain) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);
    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), time + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + 0.32);
    osc.connect(amp);
    amp.connect(this.master);
    osc.start(time);
    osc.stop(time + 0.34);
  }

  playSnare(time, gain) {
    const ctx = this.ctx;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 0.8;
    const nAmp = ctx.createGain();
    nAmp.gain.setValueAtTime(gain * 0.7, time);
    nAmp.gain.exponentialRampToValueAtTime(0.0001, time + 0.18);
    noise.connect(bp);
    bp.connect(nAmp);
    nAmp.connect(this.master);
    noise.start(time);
    noise.stop(time + 0.2);

    const osc = ctx.createOscillator();
    const oAmp = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(186, time);
    oAmp.gain.setValueAtTime(gain * 0.35, time);
    oAmp.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
    osc.connect(oAmp);
    oAmp.connect(this.master);
    osc.start(time);
    osc.stop(time + 0.14);
  }

  playHat(time, gain) {
    const ctx = this.ctx;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7000;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain * 0.28, time);
    amp.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
    noise.connect(hp);
    hp.connect(amp);
    amp.connect(this.master);
    noise.start(time);
    noise.stop(time + 0.07);
  }

  triggerSynth(track, cell, time, stepDur, gain, project) {
    const notes = cell.notes || [];
    const voice = track.voice || 'lead';
    const dur = voice === 'pad' ? stepDur * 3.2 : voice === 'bass' ? stepDur * 1.5 : stepDur * 1.1;
    for (const name of notes) {
      const pitch = parsePitch(name);
      if (!pitch) continue;
      const midi = project.scaleLock ? quantizeMidi(pitch.midi, project.scale) : pitch.midi;
      this.playTone(midiToFreq(midi), track.waveform || 'sawtooth', time, dur, gain, voice);
    }
  }

  playTone(freq, wave, time, dur, gain, voice) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(voice === 'bass' ? 900 : voice === 'pad' ? 1800 : 3200, time);
    const peak = (voice === 'pad' ? 0.12 : voice === 'bass' ? 0.22 : 0.16) * gain;
    const attack = voice === 'pad' ? 0.08 : 0.01;
    const release = voice === 'pad' ? 0.25 : 0.08;
    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), time + attack);
    amp.gain.setValueAtTime(Math.max(0.001, peak * 0.75), time + Math.max(attack, dur - release));
    amp.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(filter);
    filter.connect(amp);
    amp.connect(this.master);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  getWaveform(target) {
    if (!this.analyser) return;
    this.analyser.getByteTimeDomainData(target);
  }

  getSpectrum(target) {
    if (!this.analyser) return;
    this.analyser.getByteFrequencyData(target);
  }

  async exportWav(project) {
    try {
      const wav = await renderOffline(project);
      if (wav) return wav;
    } catch {
      // Fall through to deterministic PCM synth.
    }
    return renderProjectToWav(project, { bars: 2, sampleRate: 44100 });
  }
}

async function renderOffline(project) {
  const sampleRate = 44100;
  const bars = 2;
  const steps = project.steps || 16;
  const bpm = project.bpm || 100;
  const swing = project.swing || 0;
  const stepDur = 60 / bpm / 4;
  const totalSteps = steps * bars;
  const duration = swingStepTime(totalSteps, stepDur, swing) + 0.7;
  const ctx = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
  const engine = new AudioEngine();
  engine.ctx = ctx;
  engine.buildGraph(ctx);
  engine.applyProject(project);
  engine.project = project;
  for (let i = 0; i < totalSteps; i += 1) {
    const t = 0.02 + swingStepTime(i, stepDur, swing);
    const col = i % steps;
    for (const track of project.tracks) {
      if (!isTrackAudible(track, project)) continue;
      const cell = track.steps[col];
      if (!cell || cell.type === 'rest') continue;
      const gain = track.volume ?? 0.7;
      if (track.kind === 'drum') engine.triggerDrum(track, cell, t, gain);
      else engine.triggerSynth(track, cell, t, stepDur, gain, project);
    }
  }
  const rendered = await ctx.startRendering();
  return encodeWav([rendered.getChannelData(0), rendered.getChannelData(1)], sampleRate);
}

function swingStepTime(stepIndex, stepDur, swing) {
  const pair = Math.floor(stepIndex / 2);
  const odd = stepIndex % 2 === 1;
  return pair * 2 * stepDur + (odd ? stepDur * (1 + swing) : 0);
}

function makeNoise(ctx, seconds) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 0x12345678;
  for (let i = 0; i < data.length; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = (seed / 0xffffffff) * 2 - 1;
  }
  return buffer;
}

function makeImpulse(ctx, seconds, decay) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  let seed = 0xabcdef01;
  for (let c = 0; c < 2; c += 1) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = (seed / 0xffffffff) * 2 - 1;
      data[i] = noise * (1 - i / length) ** decay;
    }
  }
  return buffer;
}
