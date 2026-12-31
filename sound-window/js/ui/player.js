export class StudioPlayer {
  constructor() {
    this.ctx = null;
    this.source = null;
    this.gain = null;
    this.analyser = null;
    this.playing = false;
    this.startedAt = 0;
    this.offset = 0;
    this.duration = 0;
    this.loop = true;
    this.region = null;
    this.buffer = null;
    this.onEnded = null;
  }

  async ensure() {
    if (!this.ctx) this.ctx = new AudioContext();
    if (this.ctx.state === "suspended") await this.ctx.resume();
    if (!this.gain) {
      this.gain = this.ctx.createGain();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.65;
      this.gain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
  }

  setBuffer(audioBuffer) {
    this.stop();
    this.buffer = audioBuffer;
    this.duration = audioBuffer ? audioBuffer.duration : 0;
  }

  currentTime() {
    if (!this.playing || !this.ctx) return this.offset;
    let t = this.offset + (this.ctx.currentTime - this.startedAt);
    const bounds = this.playBounds();
    if (this.loop && t >= bounds.end) {
      const span = Math.max(0.001, bounds.end - bounds.start);
      t = bounds.start + ((t - bounds.start) % span);
    }
    return Math.min(t, this.duration);
  }

  playBounds() {
    if (this.region && this.region.end > this.region.start) {
      return { start: this.region.start, end: this.region.end };
    }
    return { start: 0, end: this.duration };
  }

  async play(fromTime) {
    if (!this.buffer) return;
    await this.ensure();
    this.stopSource();
    const bounds = this.playBounds();
    let offset = fromTime ?? this.offset;
    if (offset < bounds.start || offset >= bounds.end - 0.005) offset = bounds.start;
    this.offset = offset;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer;
    src.loop = this.loop;
    if (this.loop) {
      src.loopStart = bounds.start;
      src.loopEnd = bounds.end;
    }
    src.connect(this.gain);
    src.onended = () => {
      if (!this.playing) return;
      if (!this.loop) {
        this.playing = false;
        this.offset = bounds.end;
        this.onEnded?.();
      }
    };
    src.start(0, offset);
    this.source = src;
    this.startedAt = this.ctx.currentTime;
    this.playing = true;
  }

  pause() {
    if (!this.playing) return;
    this.offset = this.currentTime();
    this.stopSource();
    this.playing = false;
  }

  stop() {
    this.stopSource();
    this.playing = false;
    this.offset = this.region ? this.region.start : 0;
  }

  stopSource() {
    if (this.source) {
      try { this.source.onended = null; this.source.stop(); } catch { /* already stopped */ }
      this.source.disconnect();
      this.source = null;
    }
  }

  seek(time) {
    const t = Math.max(0, Math.min(this.duration, time));
    this.offset = t;
    if (this.playing) this.play(t);
  }

  getByteFrequency() {
    if (!this.analyser) return null;
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(data);
    return data;
  }

  getFloatFrequency() {
    if (!this.analyser) return null;
    const data = new Float32Array(this.analyser.frequencyBinCount);
    this.analyser.getFloatFrequencyData(data);
    return data;
  }
}

export function channelsToAudioBuffer(ctx, channels, sampleRate) {
  const buffer = ctx.createBuffer(channels.length, channels[0].length, sampleRate);
  for (let c = 0; c < channels.length; c++) buffer.copyToChannel(channels[c], c);
  return buffer;
}
