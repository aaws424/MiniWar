import { Settings } from '../settings.js';

// Procedural sound effects: oscillators + filtered noise + a generated reverb.
// No audio files. Call Sfx.unlock() from a user gesture first.
// Sounds take a world position and are attenuated/panned relative to the listener.
class SfxEngine {
  constructor() {
    this.ctx = null;
    this.listener = { x: 0, y: 0 };
    this.jets = new Map();
    Settings.onChange(() => this.applyVolumes());
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = this.ctx = new AC();
      this.master = c.createGain();
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.15;
      this.master.connect(comp).connect(c.destination);
      this.sfx = c.createGain(); this.sfx.connect(this.master);
      this.jetBus = c.createGain(); this.jetBus.connect(this.master);
      // Small room reverb from decaying noise
      this.reverb = c.createConvolver();
      this.reverb.buffer = this._impulse(1.4, 3);
      this.revSend = c.createGain(); this.revSend.gain.value = 0.22;
      this.revSend.connect(this.reverb).connect(this.sfx);
      // Gentle saturation for gun "grit"
      this.drive = c.createWaveShaper();
      this.drive.curve = this._driveCurve(2.5);
      this.drive.connect(this.sfx);
      this.noiseBuf = this._noiseBuf(2);
      this.brownBuf = this._noiseBuf(2, true);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  applyVolumes() {
    if (!this.ctx) return;
    this.master.gain.value = Settings.num('masterVolume');
    this.sfx.gain.value = Settings.num('sfxVolume');
    this.jetBus.gain.value = Settings.num('jetVolume');
  }

  _noiseBuf(seconds, brown = false) {
    const len = this.ctx.sampleRate * seconds;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return buf;
  }
  _impulse(seconds, decay) {
    const c = this.ctx, len = c.sampleRate * seconds;
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
    }
    return buf;
  }
  _driveCurve(k) {
    const n = 1024, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / n) * 2 - 1; curve[i] = Math.tanh(k * x) / Math.tanh(k); }
    return curve;
  }

  // Output node for a positional sound. bus: 'dry' | 'drive'. Returns null if inaudible.
  _out(x, y, vol = 1, { bus = 'dry', reverb = 1 } = {}) {
    if (!this.ctx) return null;
    let gain = vol, pan = 0, dist = 0;
    if (x !== undefined) {
      const dx = x - this.listener.x, dy = y - this.listener.y;
      dist = Math.hypot(dx, dy);
      gain *= 1 / (1 + (dist / 500) ** 2);
      pan = Math.max(-1, Math.min(1, dx / 700));
    }
    if (gain < 0.008) return null;
    const c = this.ctx;
    const g = c.createGain(); g.gain.value = gain;
    // distant sounds lose their highs
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 18000 / (1 + dist / 350);
    g.connect(lp);
    let node = lp;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; node.connect(p); node = p; }
    node.connect(bus === 'drive' ? this.drive : this.sfx);
    if (reverb) { const s = c.createGain(); s.gain.value = reverb * (0.5 + Math.min(1, dist / 600)); node.connect(s).connect(this.revSend); }
    return g;
  }

  _noise(out, { dur = 0.2, type = 'lowpass', freq = 2000, freqEnd, q = 1, vol = 1, attack = 0.001, delay = 0, brown = false, curve = 'exp' }) {
    const c = this.ctx, t = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = brown ? this.brownBuf : this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    else { g.gain.setValueAtTime(vol, t + dur * 0.3); g.gain.linearRampToValueAtTime(0, t + dur); }
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 1.2); src.stop(t + dur + 0.05);
  }

  _tone(out, { dur = 0.1, wave = 'sine', f0 = 440, f1, vol = 0.5, delay = 0, attack = 0.001 }) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = wave;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + dur + 0.05);
  }

  // Gun recipe: crack (transient) + body (filtered noise) + thump (pitch-dropping sine) + tail.
  _gun(x, y, r) {
    const out = this._out(x, y, r.vol ?? 1, { bus: 'drive', reverb: r.rev ?? 1 }); if (!out) return;
    const v = 0.92 + Math.random() * 0.16, p = 0.95 + Math.random() * 0.1;
    this._noise(out, { dur: 0.012, type: 'highpass', freq: 4000, vol: 0.9 * v });                        // crack
    this._noise(out, { dur: r.body, freq: r.bodyF * p, freqEnd: r.bodyEnd, q: 0.7, vol: r.bodyVol * v }); // body
    this._tone(out, { dur: r.thump, wave: 'sine', f0: r.thumpF * p, f1: 38, vol: r.thumpVol });          // low punch
    if (r.mid) this._tone(out, { dur: r.mid, wave: 'triangle', f0: r.midF * p, f1: r.midF * 0.35, vol: 0.35 });
    if (r.tail) this._noise(out, { dur: r.tail, type: 'bandpass', freq: 700, freqEnd: 180, q: 0.6, vol: 0.28, delay: 0.02, brown: true });
  }

  shoot(id, x, y) {
    const R = {
      pistol:  { body: 0.10, bodyF: 4200, bodyEnd: 500, bodyVol: 0.9, thump: 0.12, thumpF: 170, thumpVol: 0.9, mid: 0.06, midF: 520, tail: 0.25 },
      smg:     { body: 0.06, bodyF: 3500, bodyEnd: 700, bodyVol: 0.75, thump: 0.07, thumpF: 150, thumpVol: 0.7, mid: 0.04, midF: 420, vol: 0.85, rev: 0.6 },
      rifle:   { body: 0.11, bodyF: 5500, bodyEnd: 450, bodyVol: 1.0, thump: 0.13, thumpF: 140, thumpVol: 1.0, mid: 0.06, midF: 330, tail: 0.3 },
      shotgun: { body: 0.30, bodyF: 3000, bodyEnd: 160, bodyVol: 1.3, thump: 0.28, thumpF: 120, thumpVol: 1.4, tail: 0.6, vol: 1.2 },
      sniper:  { body: 0.45, bodyF: 7000, bodyEnd: 140, bodyVol: 1.4, thump: 0.42, thumpF: 110, thumpVol: 1.6, mid: 0.12, midF: 260, tail: 1.3, vol: 1.3, rev: 1.6 },
    }[id] ?? { body: 0.1, bodyF: 4000, bodyEnd: 500, bodyVol: 0.9, thump: 0.1, thumpF: 160, thumpVol: 0.8 };
    this._gun(x, y, R);
    // mechanical follow-ups
    if (id === 'shotgun') { this.click(x, y, 0.42, 2600); this.click(x, y, 0.55, 1900); }
    if (id === 'sniper') { this.click(x, y, 0.55, 2200); this.click(x, y, 0.75, 1700); }
  }

  click(x, y, delay = 0, f = 3000) {
    const out = this._out(x, y, 0.35, { reverb: 0 }); if (!out) return;
    this._noise(out, { dur: 0.03, type: 'bandpass', freq: f, q: 4, vol: 0.9, delay });
    this._tone(out, { dur: 0.02, wave: 'square', f0: f / 2, vol: 0.15, delay });
  }

  explosion(x, y, size = 1) {
    const out = this._out(x, y, 1.6 * size, { bus: 'drive', reverb: 2 }); if (!out) return;
    this._noise(out, { dur: 0.02, type: 'highpass', freq: 2000, vol: 1 });                                 // snap
    this._tone(out, { dur: 0.9, wave: 'sine', f0: 95, f1: 22, vol: 1.8, attack: 0.004 });                  // sub boom
    this._tone(out, { dur: 0.35, wave: 'triangle', f0: 180, f1: 40, vol: 0.8 });
    this._noise(out, { dur: 1.6, freq: 1600, freqEnd: 70, q: 0.5, vol: 1.6, attack: 0.004, brown: true }); // rumble
    this._noise(out, { dur: 0.5, freq: 5000, freqEnd: 400, vol: 0.7 });                                     // blast
    // crackle/debris
    for (let i = 0; i < 10; i++) {
      this._noise(out, { dur: 0.04, type: 'bandpass', freq: 1500 + Math.random() * 3500, q: 3, vol: 0.25 + Math.random() * 0.3, delay: 0.15 + Math.random() * 0.9 });
    }
  }

  // Ear-ringing tone after a close explosion.
  tinnitus(strength = 1) {
    const out = this._out(undefined, undefined, 0.07 * strength, { reverb: 0 }); if (!out) return;
    this._tone(out, { dur: 2.5 * strength, wave: 'sine', f0: 3800, f1: 3700, vol: 1, attack: 0.05 });
  }

  hit(x, y) {
    const out = this._out(x, y, 0.7, { reverb: 0.3 }); if (!out) return;
    this._noise(out, { dur: 0.09, type: 'bandpass', freq: 800, q: 2, vol: 0.9 });
    this._tone(out, { dur: 0.07, wave: 'sine', f0: 220, f1: 80, vol: 0.6 });
  }

  ricochet(x, y) {
    const out = this._out(x, y, 0.22); if (!out) return;
    this._tone(out, { dur: 0.15, wave: 'sine', f0: 2800 + Math.random() * 1500, f1: 900, vol: 0.3 });
  }

  splat(x, y) {
    const out = this._out(x, y, 1.1, { reverb: 0.5 }); if (!out) return;
    this._noise(out, { dur: 0.35, freq: 900, freqEnd: 100, vol: 1.2, q: 4 });
    this._noise(out, { dur: 0.25, type: 'bandpass', freq: 350, q: 5, vol: 0.8, delay: 0.04 });
    this._tone(out, { dur: 0.3, wave: 'sine', f0: 130, f1: 35, vol: 0.9 });
    for (let i = 0; i < 4; i++) this._noise(out, { dur: 0.06, type: 'bandpass', freq: 500 + Math.random() * 600, q: 6, vol: 0.4, delay: 0.1 + i * 0.07 });
  }

  // Formant-synthesised scream. pitch varies per soldier.
  scream(x, y, pitch = 1) {
    if (!Settings.get('screams')) return;
    const out = this._out(x, y, 0.55, { reverb: 1.2 }); if (!out) return;
    const c = this.ctx, t = c.currentTime;
    const dur = 0.7 + Math.random() * 0.5;
    const o = c.createOscillator(); o.type = 'sawtooth';
    const f0 = (380 + Math.random() * 160) * pitch;
    o.frequency.setValueAtTime(f0 * 0.8, t);
    o.frequency.linearRampToValueAtTime(f0 * 1.15, t + 0.08);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.55, t + dur);
    const vib = c.createOscillator(); vib.frequency.value = 7 + Math.random() * 4;
    const vg = c.createGain(); vg.gain.value = f0 * 0.04;
    vib.connect(vg).connect(o.frequency);
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(1, t + 0.03);
    env.gain.setValueAtTime(1, t + dur * 0.5);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    // vowel "AAH" -> "UH" formants
    const formants = [[800, 650, 1], [1200, 1000, 0.6], [2800, 2500, 0.3]];
    for (const [fa, fb, gv] of formants) {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 9;
      bp.frequency.setValueAtTime(fa, t); bp.frequency.linearRampToValueAtTime(fb, t + dur);
      const g = c.createGain(); g.gain.value = gv * 2.2;
      o.connect(bp).connect(g).connect(env);
    }
    env.connect(out);
    this._noise(out, { dur: dur * 0.8, type: 'bandpass', freq: 1500, q: 1, vol: 0.12 });
    o.start(t); vib.start(t); o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
  }

  thud(x, y, vol = 0.3) {
    const out = this._out(x, y, vol, { reverb: 0.2 }); if (!out) return;
    this._tone(out, { dur: 0.09, wave: 'sine', f0: 150, f1: 55, vol: 0.7 });
    this._noise(out, { dur: 0.05, freq: 500, vol: 0.4 });
  }

  melee(x, y) {
    const out = this._out(x, y, 0.5); if (!out) return;
    this._noise(out, { dur: 0.16, type: 'bandpass', freq: 500, freqEnd: 2500, q: 1.5, vol: 0.6 });
  }

  reload(x, y) { this.click(x, y, 0, 2500); this.click(x, y, 0.3, 1800); this.click(x, y, 0.5, 3200); }
  empty(x, y) { this.click(x, y, 0, 4000); }

  pickup() {
    const out = this._out(undefined, undefined, 0.3, { reverb: 0 }); if (!out) return;
    this.click(undefined, undefined, 0, 2000);
    this._tone(out, { dur: 0.1, wave: 'triangle', f0: 500, f1: 800, vol: 0.5, delay: 0.03 });
  }

  pin(x, y) { this.click(x, y, 0, 3500); this.click(x, y, 0.08, 2600); }

  bounce(x, y) {
    const out = this._out(x, y, 0.3, { reverb: 0.2 }); if (!out) return;
    this._tone(out, { dur: 0.06, wave: 'triangle', f0: 600, f1: 300, vol: 0.5 });
    this._noise(out, { dur: 0.03, type: 'bandpass', freq: 2500, q: 3, vol: 0.4 });
  }

  // Continuous, low, soft jetpack rumble per soldier.
  jet(owner, on, x, y) {
    if (!this.ctx) return;
    let j = this.jets.get(owner);
    if (!j && on) {
      const c = this.ctx;
      const src = c.createBufferSource(); src.buffer = this.brownBuf; src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320; f.Q.value = 0.5;
      const gain = c.createGain(); gain.gain.value = 0;
      const pan = c.createStereoPanner ? c.createStereoPanner() : null;
      src.connect(f).connect(gain);
      if (pan) gain.connect(pan).connect(this.jetBus); else gain.connect(this.jetBus);
      src.start();
      j = { src, gain, pan, f };
      this.jets.set(owner, j);
    }
    if (!j) return;
    const dx = x - this.listener.x, dy = y - this.listener.y;
    const att = 1 / (1 + (Math.hypot(dx, dy) / 400) ** 2);
    const t = this.ctx.currentTime;
    j.gain.gain.setTargetAtTime(on ? 0.35 * att : 0, t, on ? 0.08 : 0.12);
    j.f.frequency.setTargetAtTime(on ? 280 + Math.random() * 60 : 200, t, 0.1);
    if (j.pan) j.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, dx / 700)), t, 0.05);
  }

  stopAll() {
    for (const j of this.jets.values()) { try { j.src.stop(); } catch { /* already stopped */ } }
    this.jets.clear();
  }
}

export const Sfx = new SfxEngine();
