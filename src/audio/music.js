import { Sfx } from './sfx.js';
import { Settings } from '../settings.js';

// Procedural music: a moody menu theme and a driving in-match loop, built from
// oscillators and noise on the fly (no audio files). Uses Sfx's AudioContext.
const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
const STYLES = {
  menu: {
    bpm: 84, steps: 16,
    chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]], // Am F G Em
    arp: [0, 1, 2, 1, 0, 2, 1, 2], drums: 'soft', bass: true,
  },
  match: {
    bpm: 132, steps: 16,
    // two sections, 4 bars each: verse (Dm Dm Bb C) then a lifted chorus (F C Dm Bb)
    sections: [[[50, 53, 57], [50, 53, 57], [46, 50, 53], [48, 52, 55]], [[53, 57, 60], [48, 52, 55], [50, 53, 57], [46, 50, 53]]],
    arp: [0, 0, 2, 0, 1, 0, 2, 1], drums: true, bass: true, power: true, lead: [12, 0, 7, 10, 12, 15, 14, 10],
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
    if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05; // tab was hidden: don't burst-play the backlog
    const dt = 60 / st.bpm / 4; // 16th notes
    while (this.next < c.currentTime + 0.2) {
      this._play(st, this.step, this.next, dt);
      this.next += dt;
      if (++this.step >= st.steps) { this.step = 0; this.bar++; }
    }
  },

  _play(st, i, t, dt) {
    const sec = st.sections ? st.sections[Math.floor(this.bar / 4) % st.sections.length] : st.chords;
    const chord = sec[this.bar % sec.length];
    const chorus = st.sections && Math.floor(this.bar / 4) % 2 === 1;
    const full = st.drums === true;
    // pad on the bar
    if (i === 0) for (const n of chord) this._tone(NOTE(n), t, dt * 16, 'triangle', full ? 0.03 : 0.05, 0.4);
    // arpeggio (an octave higher in the chorus)
    if (i % 2 === 0) { const n = chord[st.arp[(i / 2) % st.arp.length]] + (chorus ? 24 : 12); this._tone(NOTE(n), t, dt * 1.8, 'square', full ? 0.016 : 0.022, 0.01, 2400); }
    // driving bass: 8ths in the match, long notes in the menu
    if (st.bass) {
      if (full) { if (i % 2 === 0) this._tone(NOTE(chord[0] - 12 + (i === 14 ? 7 : 0)), t, dt * 1.7, 'sawtooth', 0.055, 0.005, 650); }
      else if (i % 8 === 0) this._tone(NOTE(chord[0] - 12), t, dt * 7, 'sawtooth', 0.06, 0.01, 500);
    }
    // distorted power chord stabs (root + fifth) on the off-beats
    if (st.power && (i === 0 || i === 3 || i === 6 || i === 10)) {
      for (const n of [chord[0] - 12, chord[0] - 5]) this._tone(NOTE(n), t, dt * 1.5, 'sawtooth', 0.03, 0.004, 1400);
    }
    // a simple lead line in the chorus
    if (chorus && st.lead && i % 4 === 0) this._tone(NOTE(chord[0] + 12 + st.lead[(this.bar * 4 + i / 4) % st.lead.length]), t, dt * 3.5, 'triangle', 0.035, 0.02, 3000);
    if (!st.drums) return;
    if (!full) { // menu: soft heartbeat kick + light hats
      if (i === 0 || i === 10) this._kick(t, 0.12);
      if (i % 4 === 2) this._noise(t, 0.025, 9000, 0.012);
      return;
    }
    if (i % 4 === 0) this._kick(t);
    if (i === 4 || i === 12) { this._noise(t, 0.14, 1600, 0.1); this._tone(190, t, 0.08, 'triangle', 0.05, 0.001); } // snare
    if (i % 2 === 1) this._noise(t, 0.03, 8000, 0.025);           // hi-hat
    if (i === 14 && chorus) this._noise(t, 0.05, 6000, 0.04);     // open-hat push
    if (i === 0 && this.bar % 4 === 0) this._noise(t, 1.2, 5000, 0.06); // crash at each section start
    if (this.bar % 4 === 3 && i >= 12) this._tom(t, [220, 180, 150, 120][i - 12]); // fill into the next section
  },
  _tom(t, f) {
    const c = Sfx.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.18);
    g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(this.bus); o.start(t); o.stop(t + 0.25);
  },

  _tone(f, t, dur, type, vol, attack = 0.01, cutoff = 4000) {
    const c = Sfx.ctx, o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
    o.type = type; o.frequency.value = f; lp.frequency.value = cutoff;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(this.bus); o.start(t); o.stop(t + dur + 0.05);
  },
  _kick(t, vol = 0.28) {
    const c = Sfx.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(this.bus); o.start(t); o.stop(t + 0.25);
  },
  _noise(t, dur, freq, vol) {
    const c = Sfx.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = Sfx.noiseBuf; f.type = 'highpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.bus); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  },
};
