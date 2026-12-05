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
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {} // iOS 17+: play even with the silent switch on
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
    if (this.ctx.state !== 'running') this.ctx.resume?.();
    if (!this._primed) { // iOS: play a silent sample inside the tap so the context really starts
      this._primed = true;
      const s = this.ctx.createBufferSource(); s.buffer = this.ctx.createBuffer(1, 1, 22050); s.connect(this.ctx.destination); s.start(0);
    }
  }

  setMuted(m) { this.muted = m; this.applyVolumes(); }
  applyVolumes() {
    if (!this.ctx) return;
    this.master.gain.value = this.muted ? 0 : Settings.num('masterVolume');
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
    let gain = vol * (this._catK ?? 1), pan = 0, dist = 0;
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
      ak47:    { body: 0.13, bodyF: 4200, bodyEnd: 300, bodyVol: 1.1, thump: 0.15, thumpF: 120, thumpVol: 1.2, mid: 0.07, midF: 280, tail: 0.35 },
      m4:      { body: 0.09, bodyF: 6000, bodyEnd: 600, bodyVol: 0.95, thump: 0.1, thumpF: 150, thumpVol: 0.9, mid: 0.05, midF: 380, tail: 0.25 },
      uzi:     { body: 0.05, bodyF: 3800, bodyEnd: 900, bodyVol: 0.7, thump: 0.06, thumpF: 170, thumpVol: 0.6, mid: 0.03, midF: 480, vol: 0.8, rev: 0.5 },
      deagle:  { body: 0.2, bodyF: 4800, bodyEnd: 250, bodyVol: 1.3, thump: 0.22, thumpF: 110, thumpVol: 1.4, mid: 0.08, midF: 300, tail: 0.6, vol: 1.15, rev: 1.2 },
      m60:     { body: 0.12, bodyF: 3600, bodyEnd: 260, bodyVol: 1.15, thump: 0.15, thumpF: 105, thumpVol: 1.3, mid: 0.06, midF: 250, tail: 0.3, vol: 1.05 },
      launcher: { body: 0.25, bodyF: 1400, bodyEnd: 300, bodyVol: 1.0, thump: 0.25, thumpF: 80, thumpVol: 1.4, tail: 0.3, vol: 1.0 },
      empgun:  { body: 0.3, bodyF: 2400, bodyEnd: 120, bodyVol: 0.8, thump: 0.12, thumpF: 60, thumpVol: 0.8, mid: 0.25, midF: 900, vol: 0.9 },
      flamer:  { body: 0.09, bodyF: 900, bodyEnd: 500, bodyVol: 0.35, thump: 0.05, thumpF: 70, thumpVol: 0.3, vol: 0.45, rev: 0.2 },
      rocket:  { body: 0.7, bodyF: 1800, bodyEnd: 200, bodyVol: 1.2, thump: 0.3, thumpF: 90, thumpVol: 1.2, tail: 0.9, vol: 1.2, rev: 1.2 },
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

  // Short, gruff death grunt ("ARGH!" / "UGH!") built from a buzzy voice source
  // through vowel formants with heavy saturation. pitch varies per soldier.
  // Death yell: a short "AARGH" - buzzy vocal source shaped by vowel formants,
  // pitch jumps up then cracks down, with breath noise through the same formants.
  scream(x, y, pitch = 1) {
    if (!Settings.get('screams')) return;
    const out = this._out(x, y, 1.0, { reverb: 0.7 }); if (!out) return;
    const c = this.ctx, t = c.currentTime;
    const dur = 0.42 + Math.random() * 0.18;
    const f0 = (190 + Math.random() * 60) * pitch;
    // source: sawtooth (vocal folds) + vibrato + small random wobble
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * 0.8, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 1.35, t + 0.06);
    o.frequency.setValueAtTime(f0 * 1.35, t + dur * 0.35);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.55, t + dur);
    const vib = c.createOscillator(); vib.frequency.value = 7 + Math.random() * 3;
    const vg = c.createGain(); vg.gain.value = f0 * 0.035; vib.connect(vg).connect(o.frequency);
    const soft = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 3800;
    const src = c.createGain(); src.gain.value = 0.6;
    o.connect(soft).connect(src);
    // breath through the same vowel
    const br = c.createBufferSource(); br.buffer = this.noiseBuf;
    const bg = c.createGain(); bg.gain.value = 0.25; br.connect(bg).connect(src);
    // vowel "AA" -> "UH": formant band-passes in parallel
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(1, t + 0.02);
    env.gain.setValueAtTime(0.9, t + dur * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const F = [[820, 620, 10, 1.0], [1250, 1000, 12, 0.55], [2700, 2500, 14, 0.25], [3500, 3300, 16, 0.1]];
    for (const [fa, fb, q, gv] of F) {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
      bp.frequency.setValueAtTime(fa, t); bp.frequency.exponentialRampToValueAtTime(fb, t + dur);
      const g = c.createGain(); g.gain.value = gv * q * 0.5;
      src.connect(bp).connect(g).connect(env);
    }
    const body = c.createGain(); body.gain.value = 0.12; src.connect(body).connect(env); // chest
    // a bit of grit, then out
    const sh = c.createWaveShaper(); sh.curve = this._driveCurve(6);
    const post = c.createGain(); post.gain.value = 0.5;
    env.connect(sh).connect(post).connect(out);
    o.start(t); vib.start(t); br.start(t, Math.random()); 
    for (const n of [o, vib, br]) n.stop(t + dur + 0.05);
  }

  // UI / announcer stings (not positional): objective taken, captured, planted...
  announce(kind = 'info') {
    const out = this._out(undefined, undefined, 0.55, { reverb: 0.25 }); if (!out) return;
    const seq = {
      info:    [[880, 0, 0.08], [1320, 0.1, 0.12]],
      take:    [[660, 0, 0.11], [880, 0.12, 0.11], [660, 0.24, 0.11], [880, 0.36, 0.2]],
      capture: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.12], [1047, 0.36, 0.4]],
      return:  [[988, 0, 0.12], [740, 0.14, 0.22]],
      drop:    [[440, 0, 0.14], [330, 0.16, 0.26]],
      planted: [[1250, 0, 0.09], [1250, 0.16, 0.09], [1250, 0.32, 0.09], [620, 0.5, 0.45]],
      defused: [[700, 0, 0.1], [940, 0.12, 0.1], [1400, 0.24, 0.35]],
      round:   [[660, 0, 0.1], [990, 0.12, 0.28]],
      medal:   [[784, 0, 0.07], [1175, 0.07, 0.07], [1568, 0.14, 0.2]],
      headshot:[[1568, 0, 0.05], [2093, 0.06, 0.16]],
      win:     [[523, 0, 0.14], [784, 0.14, 0.14], [1047, 0.28, 0.5]],
      lose:    [[392, 0, 0.2], [330, 0.2, 0.2], [262, 0.4, 0.5]],
    }[kind] ?? [[880, 0, 0.1]];
    for (const [f, delay, dur] of seq) {
      this._tone(out, { dur, wave: 'square', f0: f, vol: 0.16, delay, attack: 0.005 });
      this._tone(out, { dur: dur * 1.2, wave: 'triangle', f0: f / 2, vol: 0.22, delay, attack: 0.005 });
    }
  }

  // C4 beep: short bright sine "bip", heard from far away; pitch rises a little as time runs out.
  bombBeep(x, y, urgency = 0) {
    const out = this._out(x, y, 2.2, { reverb: 0.3 }); if (!out) return;
    this._tone(out, { dur: 0.09, wave: 'sine', f0: 2350 + urgency * 250, vol: 0.5, attack: 0.002 });
    this._tone(out, { dur: 0.09, wave: 'square', f0: 2350 + urgency * 250, vol: 0.06, attack: 0.002 });
  }
  // Last second before detonation: the rising "armed" whine.
  bombArm(x, y) {
    const out = this._out(x, y, 2.2, { reverb: 0.3 }); if (!out) return;
    this._tone(out, { dur: 1.1, wave: 'sine', f0: 1400, f1: 3600, vol: 0.4, attack: 0.01 });
  }

  cough(x, y, pitch = 1) {
    const out = this._out(x, y, 0.4, { reverb: 0.3 }); if (!out) return;
    for (let i = 0; i < 2; i++) {
      this._noise(out, { dur: 0.09, type: 'bandpass', freq: 900 * pitch, q: 2, vol: 0.8, delay: i * 0.16 });
      this._tone(out, { dur: 0.08, wave: 'sawtooth', f0: 160 * pitch, f1: 110 * pitch, vol: 0.15, delay: i * 0.16 });
    }
  }

  hiss(x, y, dur = 2) {
    const out = this._out(x, y, 0.35); if (!out) return;
    this._noise(out, { dur, type: 'highpass', freq: 2500, vol: 0.6, attack: 0.05, curve: 'lin' });
  }

  glass(x, y) {
    const out = this._out(x, y, 0.6); if (!out) return;
    for (let i = 0; i < 6; i++) this._tone(out, { dur: 0.15, wave: 'sine', f0: 2500 + Math.random() * 3000, vol: 0.2, delay: Math.random() * 0.08 });
    this._noise(out, { dur: 0.12, type: 'highpass', freq: 4000, vol: 0.6 });
  }

  whoosh(x, y) {
    const out = this._out(x, y, 0.9, { reverb: 1 }); if (!out) return;
    this._noise(out, { dur: 0.9, freq: 300, freqEnd: 1600, q: 0.7, vol: 1, attack: 0.05, brown: true });
    this._noise(out, { dur: 2.5, type: 'bandpass', freq: 600, q: 0.5, vol: 0.25, delay: 0.3, curve: 'lin' });
  }

  stab(x, y) {
    const out = this._out(x, y, 0.7, { reverb: 0.2 }); if (!out) return;
    this._noise(out, { dur: 0.1, type: 'bandpass', freq: 700, q: 3, vol: 0.9 });
    this._noise(out, { dur: 0.06, type: 'highpass', freq: 3000, vol: 0.4 });
  }

  thunk(x, y) {
    const out = this._out(x, y, 0.5, { reverb: 0.3 }); if (!out) return;
    this._tone(out, { dur: 0.08, wave: 'triangle', f0: 400, f1: 180, vol: 0.6 });
    this._noise(out, { dur: 0.04, type: 'bandpass', freq: 2000, q: 2, vol: 0.4 });
  }

  // Looping buzz for a flying drone (keyed by the drone object).
  drone(owner, on, x, y) { this._loop(owner, on, x, y, { type: 'sawtooth', f: 150, filter: 1400, vol: 0.12 }); }

  _loop(owner, on, x, y, { type, f, filter, vol }) {
    if (!this.ctx) return;
    this.loops ??= new Map();
    let L = this.loops.get(owner);
    if (!L && on) {
      const c = this.ctx;
      const o = c.createOscillator(); o.type = type; o.frequency.value = f;
      const lfo = c.createOscillator(); lfo.frequency.value = 23; const lg = c.createGain(); lg.gain.value = f * 0.08;
      lfo.connect(lg).connect(o.frequency);
      const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = filter;
      const g = c.createGain(); g.gain.value = 0;
      o.connect(fl).connect(g).connect(this.sfx);
      o.start(); lfo.start();
      L = { o, lfo, g }; this.loops.set(owner, L);
    }
    if (!L) return;
    const att = 1 / (1 + (Math.hypot(x - this.listener.x, y - this.listener.y) / 450) ** 2);
    L.g.gain.setTargetAtTime(on ? vol * att : 0, this.ctx.currentTime, 0.05);
    if (!on) { const t = this.ctx.currentTime + 0.3; L.o.stop(t); L.lfo.stop(t); this.loops.delete(owner); }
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

  // Reload: mag out, mag in, then charging handle / slide - spread over the reload time.
  reload(x, y, time = 1.5) {
    const out = this._out(x, y, 0.55, { reverb: 0.2 }); if (!out) return;
    const at = k => time * k;
    this._noise(out, { dur: 0.05, type: 'bandpass', freq: 1400, q: 3, vol: 0.8 });                 // release catch
    this._noise(out, { dur: 0.12, type: 'bandpass', freq: 900, freqEnd: 500, q: 2, vol: 0.5, delay: 0.03 }); // mag slides out
    this._noise(out, { dur: 0.09, type: 'bandpass', freq: 700, freqEnd: 1300, q: 2, vol: 0.5, delay: at(0.5) }); // mag slides in
    this._noise(out, { dur: 0.03, type: 'bandpass', freq: 2200, q: 5, vol: 1, delay: at(0.5) + 0.08 });     // seat click
    this._tone(out, { dur: 0.03, wave: 'square', f0: 600, vol: 0.12, delay: at(0.5) + 0.08 });
    this._noise(out, { dur: 0.08, type: 'bandpass', freq: 1600, freqEnd: 900, q: 3, vol: 0.7, delay: at(0.82) });  // pull back
    this._noise(out, { dur: 0.035, type: 'bandpass', freq: 3000, q: 5, vol: 1, delay: at(0.82) + 0.1 });          // snap forward
    this._tone(out, { dur: 0.04, wave: 'square', f0: 900, vol: 0.12, delay: at(0.82) + 0.1 });
  }
  empty(x, y) { this.click(x, y, 0, 4000); }

  pickup() {
    const out = this._out(undefined, undefined, 0.3, { reverb: 0 }); if (!out) return;
    this.click(undefined, undefined, 0, 2000);
    this._tone(out, { dur: 0.1, wave: 'triangle', f0: 500, f1: 800, vol: 0.5, delay: 0.03 });
  }

  // Your bullet landed: short bright tick (higher + doubled on a headshot).
  hitMarker(head = false) {
    const out = this._out(undefined, undefined, 0.32, { reverb: 0 }); if (!out) return;
    this._tone(out, { dur: 0.045, wave: 'square', f0: head ? 2400 : 1700, f1: head ? 2000 : 1400, vol: 0.5 });
    this._noise(out, { dur: 0.02, type: 'highpass', freq: 6000, vol: 0.5 });
    if (head) this._tone(out, { dur: 0.06, wave: 'sine', f0: 3200, vol: 0.4, delay: 0.04 });
  }
  // You got a kill: punchy confirm (thump + rising chime).
  killConfirm(head = false) {
    const out = this._out(undefined, undefined, 0.5, { reverb: 0.6 }); if (!out) return;
    this._tone(out, { dur: 0.18, wave: 'sine', f0: 160, f1: 50, vol: 1 });
    this._tone(out, { dur: 0.22, wave: 'triangle', f0: 880, vol: 0.45, delay: 0.02 });
    this._tone(out, { dur: 0.3, wave: 'triangle', f0: head ? 1760 : 1320, vol: 0.4, delay: 0.09 });
  }
  ui() { // menu tick
    const out = this._out(undefined, undefined, 0.25, { reverb: 0 }); if (!out) return;
    this._tone(out, { dur: 0.05, wave: 'square', f0: 900, f1: 1300, vol: 0.25 });
  }
  reward() { // challenge complete / level up sparkle
    const out = this._out(undefined, undefined, 0.4, { reverb: 0.3 }); if (!out) return;
    [660, 880, 1320].forEach((f, i) => this._tone(out, { dur: 0.18, wave: 'triangle', f0: f, f1: f * 1.01, vol: 0.4, delay: i * 0.08 }));
  }

  pin(x, y) { this.click(x, y, 0, 3500); this.click(x, y, 0.08, 2600); }

  zap(x, y) { // EMP crackle + power-down whine
    const out = this._out(x, y, 0.9, { reverb: 0.4 }); if (!out) return;
    this._noise(out, { dur: 0.5, type: 'bandpass', freq: 3500, freqEnd: 800, q: 2, vol: 0.7 });
    this._tone(out, { dur: 0.6, wave: 'sawtooth', f0: 1400, f1: 90, vol: 0.25 });
    for (let i = 0; i < 4; i++) this._noise(out, { dur: 0.03, type: 'highpass', freq: 5000, vol: 0.5, delay: 0.05 + i * 0.07 });
  }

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
    for (const L of (this.loops?.values() ?? [])) { try { L.o.stop(); L.lfo.stop(); } catch { /* stopped */ } }
    this.loops?.clear();
    for (const j of this.jets.values()) { try { j.src.stop(); } catch { /* already stopped */ } }
    this.jets.clear();
  }
}

export const Sfx = new SfxEngine();

// Per-category volume: each listed sound method runs with its category's multiplier.
const CATS = {
  gunVolume: ['shoot', 'empty', 'reload', 'ricochet'],
  boomVolume: ['explosion', 'zap', 'tinnitus'],
  voiceVolume: ['scream', 'cough'],
  announcerVolume: ['announce', 'bombBeep', 'bombArm'],
};
for (const [key, names] of Object.entries(CATS)) for (const n of names) {
  const fn = Sfx[n]; if (typeof fn !== 'function') continue;
  Sfx[n] = function (...args) {
    const prev = this._catK; this._catK = Settings.num(key);
    try { return fn.apply(this, args); } finally { this._catK = prev; }
  };
}
// Captions for sounds you can hear but not see (set Sfx.onCaption from the game).
for (const [n, text] of [['shoot', 'gunfire'], ['explosion', 'explosion'], ['bombBeep', 'bomb beeping']]) {
  const fn = Sfx[n];
  Sfx[n] = function (...args) {
    const r = fn.apply(this, args);
    const [a, b, c] = args; const x = n === 'shoot' ? b : a, y = n === 'shoot' ? c : b;
    if (x !== undefined && this.onCaption) this.onCaption(text, x, y);
    return r;
  };
}
