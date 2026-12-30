const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];

export function createAudioEngine() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (typeof AudioContext === 'undefined' && typeof webkitAudioContext === 'undefined') {
      return null;
    }
    if (!ctx) {
      const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function envGain(audio, start, peak, attack, decay) {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
    return gain;
  }

  function pluck(note = 0) {
    if (muted) return;
    const audio = ensure();
    if (!audio) return;
    const freq = PENTATONIC[((note % PENTATONIC.length) + PENTATONIC.length) % PENTATONIC.length];
    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const harm = audio.createOscillator();
    osc.type = 'triangle';
    harm.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.97, now + 0.45);
    harm.frequency.setValueAtTime(freq * 2.01, now);
    const g1 = envGain(audio, now, 0.12, 0.01, 0.7);
    const g2 = envGain(audio, now, 0.04, 0.008, 0.4);
    osc.connect(g1).connect(audio.destination);
    harm.connect(g2).connect(audio.destination);
    osc.start(now);
    harm.start(now);
    osc.stop(now + 0.75);
    harm.stop(now + 0.45);
  }

  function wood() {
    if (muted) return;
    const audio = ensure();
    if (!audio) return;
    const now = audio.currentTime;
    const buffer = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.08), audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const src = audio.createBufferSource();
    src.buffer = buffer;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    filter.Q.value = 2.4;
    const gain = envGain(audio, now, 0.18, 0.002, 0.08);
    src.connect(filter).connect(gain).connect(audio.destination);
    src.start(now);
    const click = audio.createOscillator();
    click.type = 'square';
    click.frequency.value = 880;
    const cg = envGain(audio, now, 0.05, 0.001, 0.04);
    click.connect(cg).connect(audio.destination);
    click.start(now);
    click.stop(now + 0.05);
  }

  function gong() {
    if (muted) return;
    const audio = ensure();
    if (!audio) return;
    const now = audio.currentTime;
    const partials = [146.8, 220.0, 311.1, 415.3];
    partials.forEach((freq, i) => {
      const osc = audio.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.985, now + 1.6);
      const gain = envGain(audio, now, 0.09 / (i + 1), 0.02, 1.8);
      osc.connect(gain).connect(audio.destination);
      osc.start(now);
      osc.stop(now + 1.9);
    });
  }

  function playCue(sound) {
    if (!sound) return;
    const type = typeof sound === 'string' ? sound : sound.type;
    const note = typeof sound === 'object' ? sound.note || 0 : 0;
    if (type === 'pluck') pluck(note);
    else if (type === 'wood') wood();
    else if (type === 'gong') gong();
  }

  return {
    pluck,
    wood,
    gong,
    playCue,
    setMuted(value) { muted = Boolean(value); },
    isMuted() { return muted; },
    unlock() { ensure(); },
  };
}
