import { Sfx } from './sfx.js';
import { Settings } from '../settings.js';

// Procedural music: a moody menu theme and a driving in-match loop, built from
// oscillators and noise on the fly (no audio files). Uses Sfx's AudioContext.
const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
const STYLES = {
  menu: {
    bpm: 76, steps: 16,
    chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]], // Am F G Em
    arp: [0, 1, 2, 1, 0, 2, 1, 2], drums: false, bass: true,
  },
  match: {
    bpm: 124, steps: 16,
    chords: [[50, 53, 57], [50, 53, 57], [46, 50, 53], [48, 52, 55]], // Dm Dm Bb C
    arp: [0, 0, 2, 0, 1, 0, 2, 1], drums: true, bass: true,
  },
};

export const Music = {
  style: null, step: 0, bar: 0, next: 0, timer: null, bus: null,

  play(style) {
    if (this.style === style) return;
    this.style = style; this.step = 0; this.bar = 0;
    this._ensure();
  },
  stop() { this.style = null; },

  _ensure() {
    const c = Sfx.ctx;
    if (!c) { setTimeout(() => this.style && this._ensure(), 500); return; } // wait for the first tap/click
    if (!this.bus) {
      this.bus = c.createGain(); this.bus.connect(Sfx.master);
      this.apply(); Settings.onChange(k => k === 'musicVolume' && this.apply());
    }
    if (!this.timer) { this.next = c.currentTime + 0.1; this.timer = setInterval(() => this._tick(), 50); }
  },
  apply() { if (this.bus) this.bus.gain.value = this.muted ? 0 : Settings.num('musicVolume') * 0.5; },
  setMuted(m) { this.muted = m; this.apply(); },

  _tick() {
    const c = Sfx.ctx, st = STYLES[this.style];
    if (!c || !st) return;
    if (c.state !== 'running') { this.next = c.currentTime + 0.1; return; }
    const dt = 60 / st.bpm / 4; // 16th notes
    while (this.next < c.currentTime + 0.2) {
      this._play(st, this.step, this.next, dt);
      this.next += dt;
      if (++this.step >= st.steps) { this.step = 0; this.bar++; }
    }
  },

  _play(st, i, t, dt) {
    const chord = st.chords[Math.floor(this.bar / (st.drums ? 1 : 1)) % st.chords.length];
    // pad on the bar
    if (i === 0) for (const n of chord) this._tone(NOTE(n), t, dt * 16, 'triangle', st.drums ? 0.035 : 0.05, 0.4);
    // arpeggio
    if (i % 2 === 0) { const n = chord[st.arp[(i / 2) % st.arp.length]] + 12; this._tone(NOTE(n), t, dt * 1.8, 'square', st.drums ? 0.018 : 0.022, 0.01, 2200); }
    // bass
    if (st.bass && (st.drums ? i % 4 === 0 || i === 6 || i === 14 : i % 8 === 0)) this._tone(NOTE(chord[0] - 12), t, dt * (st.drums ? 1.6 : 7), 'sawtooth', 0.06, 0.01, 500);
    if (!st.drums) return;
    if (i % 4 === 0) this._kick(t);
    if (i === 4 || i === 12) this._noise(t, 0.12, 1800, 0.09);   // snare
    if (i % 2 === 1) this._noise(t, 0.03, 8000, 0.025);           // hi-hat
  },

  _tone(f, t, dur, type, vol, attack = 0.01, cutoff = 4000) {
    const c = Sfx.ctx, o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
    o.type = type; o.frequency.value = f; lp.frequency.value = cutoff;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(this.bus); o.start(t); o.stop(t + dur + 0.05);
  },
  _kick(t) {
    const c = Sfx.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(this.bus); o.start(t); o.stop(t + 0.25);
  },
  _noise(t, dur, freq, vol) {
    const c = Sfx.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = Sfx.noiseBuf; f.type = 'highpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.bus); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  },
};
