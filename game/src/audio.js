// Synthesized sound for Skyfall Isles: every effect is built from oscillators and
// filtered noise in WebAudio, so the game ships no audio files. Sound starts only
// after the player's first click, as browsers require.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.wind = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startWind();
  }

  startWind() {
    const ctx = this.ctx;
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    this.wind = gain;
  }

  tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noiseBurst(dur, filterFreq, vol) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
  }

  breakBlock() {
    this.noiseBurst(0.12, 900, 0.5);
    this.tone(140, 0.1, 'triangle', 0.25, 70);
  }

  placeBlock() {
    this.tone(220, 0.08, 'square', 0.18, 160);
    this.noiseBurst(0.05, 1400, 0.2);
  }

  pickup() {
    this.tone(660, 0.12, 'sine', 0.3);
    setTimeout(() => this.tone(880, 0.14, 'sine', 0.3), 70);
    setTimeout(() => this.tone(1320, 0.2, 'sine', 0.25), 150);
  }

  flip() {
    this.noiseBurst(0.5, 2400, 0.35);
    this.tone(300, 0.5, 'sawtooth', 0.12, 900);
    this.tone(150, 0.5, 'sine', 0.2, 60);
  }

  hurt() {
    this.tone(200, 0.25, 'sawtooth', 0.3, 60);
  }

  win() {
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((n, i) => setTimeout(() => this.tone(n, 0.3, 'triangle', 0.3), i * 110));
  }

  lose() {
    const notes = [392, 330, 262, 196];
    notes.forEach((n, i) => setTimeout(() => this.tone(n, 0.35, 'triangle', 0.25), i * 140));
  }

  click() {
    this.tone(700, 0.06, 'sine', 0.2);
  }

  denied() {
    this.tone(160, 0.12, 'square', 0.15, 120);
  }
}
