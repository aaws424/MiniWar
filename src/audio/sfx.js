// Procedural sound effects built from oscillators + filtered noise (no audio files).
// Call Sfx.unlock() from a user gesture (browsers block audio until then).
// Positional: pass world x,y and sounds are panned/attenuated relative to the listener.
class SfxEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.listener = { x: 0, y: 0 };
    this.volume = 0.7;
    this.jets = new Map(); // owner -> { gain, src }
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp).connect(this.ctx.destination);
      this.noiseBuf = this._makeNoise(2);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  _makeNoise(seconds) {
    const len = this.ctx.sampleRate * seconds;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // Returns an output node (gain + pan) for a sound at world position, or null if inaudible.
  _out(x, y, vol = 1) {
    if (!this.ctx) return null;
    let gain = vol, pan = 0;
    if (x !== undefined) {
      const dx = x - this.listener.x, dy = y - this.listener.y;
      const d = Math.hypot(dx, dy);
      gain *= 1 / (1 + (d / 450) ** 2);
      pan = Math.max(-1, Math.min(1, dx / 600));
    }
    if (gain < 0.01) return null;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    if (this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p).connect(this.master);
    } else g.connect(this.master);
    return g;
  }

  // Noise burst through a filter with an exponential decay envelope.
  _noise(out, { dur = 0.2, type = 'lowpass', freq = 2000, freqEnd, q = 1, vol = 1, attack = 0.002, delay = 0 }) {
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  }

  // Pitched tone with a frequency sweep.
  _tone(out, { dur = 0.1, wave = 'square', f0 = 440, f1, vol = 0.5, delay = 0 }) {
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = wave;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + dur + 0.05);
  }

  // ---- Public sounds ----
  shoot(id, x, y) {
    const out = this._out(x, y, 0.9); if (!out) return;
    const v = 0.9 + Math.random() * 0.2;
    switch (id) {
      case 'pistol':
        this._noise(out, { dur: 0.12, freq: 3500, freqEnd: 400, vol: 0.8 * v });
        this._tone(out, { dur: 0.08, wave: 'triangle', f0: 320, f1: 80, vol: 0.5 });
        break;
      case 'smg':
        this._noise(out, { dur: 0.07, type: 'bandpass', freq: 2200, freqEnd: 700, q: 0.8, vol: 0.7 * v });
        this._tone(out, { dur: 0.05, wave: 'square', f0: 220, f1: 90, vol: 0.2 });
        break;
      case 'rifle':
        this._noise(out, { dur: 0.15, freq: 5000, freqEnd: 300, vol: 0.9 * v });
        this._tone(out, { dur: 0.1, wave: 'sawtooth', f0: 180, f1: 50, vol: 0.35 });
        break;
      case 'shotgun':
        this._noise(out, { dur: 0.35, freq: 2500, freqEnd: 150, vol: 1.2 * v });
        this._tone(out, { dur: 0.2, wave: 'sine', f0: 120, f1: 35, vol: 0.9 });
        this._noise(out, { dur: 0.05, type: 'highpass', freq: 3000, vol: 0.3, delay: 0.45 }); // pump
        this._noise(out, { dur: 0.05, type: 'highpass', freq: 2500, vol: 0.3, delay: 0.55 });
        break;
      case 'sniper':
        this._noise(out, { dur: 0.6, freq: 6000, freqEnd: 120, vol: 1.3 * v });
        this._tone(out, { dur: 0.35, wave: 'sine', f0: 90, f1: 30, vol: 1 });
        this._noise(out, { dur: 0.9, type: 'bandpass', freq: 600, freqEnd: 200, q: 0.5, vol: 0.25, delay: 0.08 }); // echo tail
        break;
      default:
        this._noise(out, { dur: 0.12, freq: 3000, freqEnd: 400, vol: 0.8 });
    }
  }

  explosion(x, y) {
    const out = this._out(x, y, 1.4); if (!out) return;
    this._noise(out, { dur: 1.2, freq: 1200, freqEnd: 60, vol: 1.4, attack: 0.005 });
    this._tone(out, { dur: 0.6, wave: 'sine', f0: 80, f1: 25, vol: 1.2 });
    this._noise(out, { dur: 0.25, type: 'highpass', freq: 2000, vol: 0.5 });
  }

  hit(x, y) {
    const out = this._out(x, y, 0.6); if (!out) return;
    this._noise(out, { dur: 0.08, type: 'bandpass', freq: 900, q: 2, vol: 0.7 });
    this._tone(out, { dur: 0.06, wave: 'sine', f0: 200, f1: 90, vol: 0.4 });
  }

  ricochet(x, y) {
    const out = this._out(x, y, 0.25); if (!out) return;
    this._tone(out, { dur: 0.12, wave: 'sine', f0: 2400 + Math.random() * 1500, f1: 900, vol: 0.25 });
  }

  splat(x, y) {
    const out = this._out(x, y, 1); if (!out) return;
    this._noise(out, { dur: 0.3, freq: 700, freqEnd: 120, vol: 1, q: 3 });
    this._noise(out, { dur: 0.2, type: 'bandpass', freq: 400, q: 4, vol: 0.6, delay: 0.05 });
    this._tone(out, { dur: 0.25, wave: 'sine', f0: 140, f1: 40, vol: 0.7 });
  }

  thud(x, y, vol = 0.3) {
    const out = this._out(x, y, vol); if (!out) return;
    this._tone(out, { dur: 0.08, wave: 'sine', f0: 160, f1: 60, vol: 0.6 });
    this._noise(out, { dur: 0.05, freq: 500, vol: 0.4 });
  }

  melee(x, y) {
    const out = this._out(x, y, 0.5); if (!out) return;
    this._noise(out, { dur: 0.15, type: 'bandpass', freq: 600, freqEnd: 2500, q: 1.5, vol: 0.6 });
  }

  reload(x, y) {
    const out = this._out(x, y, 0.4); if (!out) return;
    this._noise(out, { dur: 0.04, type: 'highpass', freq: 3000, vol: 0.6 });
    this._noise(out, { dur: 0.05, type: 'highpass', freq: 2200, vol: 0.6, delay: 0.25 });
  }

  empty(x, y) {
    const out = this._out(x, y, 0.3); if (!out) return;
    this._tone(out, { dur: 0.03, wave: 'square', f0: 1800, vol: 0.3 });
  }

  pickup() {
    const out = this._out(undefined, undefined, 0.35); if (!out) return;
    this._tone(out, { dur: 0.1, wave: 'triangle', f0: 600, f1: 900, vol: 0.5 });
    this._tone(out, { dur: 0.15, wave: 'triangle', f0: 900, f1: 1300, vol: 0.5, delay: 0.08 });
  }

  bounce(x, y) {
    const out = this._out(x, y, 0.25); if (!out) return;
    this._tone(out, { dur: 0.05, wave: 'triangle', f0: 700, f1: 400, vol: 0.5 });
  }

  // Continuous jetpack hiss per soldier; call every tick with on/off.
  jet(owner, on, x, y) {
    if (!this.ctx) return;
    let j = this.jets.get(owner);
    if (!j && on) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf; src.loop = true;
      const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.7;
      const gain = this.ctx.createGain(); gain.gain.value = 0;
      const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
      src.connect(f).connect(gain);
      if (pan) gain.connect(pan).connect(this.master); else gain.connect(this.master);
      src.start();
      j = { src, gain, pan, f };
      this.jets.set(owner, j);
    }
    if (!j) return;
    const dx = x - this.listener.x, dy = y - this.listener.y;
    const att = 1 / (1 + (Math.hypot(dx, dy) / 450) ** 2);
    const t = this.ctx.currentTime;
    j.gain.gain.setTargetAtTime(on ? 0.22 * att : 0, t, 0.05);
    j.f.frequency.setTargetAtTime(on ? 800 + Math.random() * 300 : 500, t, 0.05);
    if (j.pan) j.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, dx / 600)), t, 0.05);
  }

  stopAll() {
    for (const j of this.jets.values()) { try { j.src.stop(); } catch { /* already stopped */ } }
    this.jets.clear();
  }
}

export const Sfx = new SfxEngine();
