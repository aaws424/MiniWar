// Persistent player settings (localStorage). Add a setting by adding it to SCHEMA:
// the settings menu is generated from this list automatically.
export const SCHEMA = [
  { group: 'Sound' },
  { key: 'masterVolume', label: 'Master volume', type: 'range', min: 0, max: 1, step: 0.05, def: 0.8 },
  { key: 'sfxVolume', label: 'Effects volume', type: 'range', min: 0, max: 1, step: 0.05, def: 0.9 },
  { key: 'musicVolume', label: 'Music volume', type: 'range', min: 0, max: 1, step: 0.05, def: 0.5 },
  { key: 'gunVolume', label: 'Gunfire volume', type: 'range', min: 0, max: 1.5, step: 0.05, def: 1 },
  { key: 'boomVolume', label: 'Explosions volume', type: 'range', min: 0, max: 1.5, step: 0.05, def: 1 },
  { key: 'voiceVolume', label: 'Voices (screams) volume', type: 'range', min: 0, max: 1.5, step: 0.05, def: 1 },
  { key: 'announcerVolume', label: 'Announcer volume', type: 'range', min: 0, max: 1.5, step: 0.05, def: 1 },
  { key: 'subtitles', label: 'Sound captions (off-screen gunfire, explosions, bomb)', type: 'bool', def: false },
  { key: 'jetVolume', label: 'Jetpack volume', type: 'range', min: 0, max: 1, step: 0.05, def: 0.4 },
  { key: 'screams', label: 'Death screams', type: 'bool', def: true },

  { group: 'Graphics' },
  { key: 'renderScale', label: 'Resolution', type: 'select', options: [['0.5', 'Low (50%)'], ['0.75', 'Medium (75%)'], ['1', 'High (100%)'], ['2', 'Ultra (Retina)']], def: '2' },
  { key: 'autoQuality', label: 'Auto quality (lower detail when slow)', type: 'bool', def: true },
  { key: 'particles', label: 'Particles', type: 'select', options: [['0.4', 'Low'], ['1', 'Normal'], ['1.6', 'High']], def: '1' },
  { key: 'gore', label: 'Gore', type: 'select', options: [['0', 'Off'], ['1', 'Normal'], ['2', 'Extreme']], def: '2' },
  { key: 'screenShake', label: 'Screen shake', type: 'range', min: 0, max: 1.5, step: 0.1, def: 1 },
  { key: 'parallax', label: 'Background layers', type: 'bool', def: true },
  { key: 'vignette', label: 'Vignette / effects', type: 'bool', def: true },
  { key: 'deathGray', label: 'Grayscale when dead', type: 'bool', def: true },
  { key: 'showFps', label: 'Show FPS', type: 'bool', def: false },

  { group: 'Aiming' },
  { key: 'aimLine', label: 'Aim laser', type: 'bool', def: true },
  { key: 'crosshair', label: 'Crosshair', type: 'select', options: [['cross', 'Cross'], ['dot', 'Dot'], ['circle', 'Circle'], ['off', 'Off']], def: 'cross' },
  { key: 'crosshairColor', label: 'Crosshair colour', type: 'color', def: '#4dff6a' },

  { group: 'Touch controls' },
  { key: 'touchSize', label: 'Button size', type: 'range', min: 0.6, max: 1.6, step: 0.05, def: 1 },
  { key: 'touchOpacity', label: 'Button opacity', type: 'range', min: 0.15, max: 1, step: 0.05, def: 0.6 },
  { key: 'fixedSticks', label: 'Fixed stick position', type: 'bool', def: false },
  { key: 'touchJetButton', label: 'Separate jetpack button (stick only moves)', type: 'bool', def: false },
  { key: 'touchSens', label: 'Aim sensitivity', type: 'range', min: 0.3, max: 1, step: 0.05, def: 1 },
  { key: 'editLayout', label: 'Edit button layout', type: 'action' },
  { key: 'resetLayout', label: 'Reset button layout', type: 'action' },
];

const KEY = 'miniwar.settings.v1';
const listeners = new Set();

export const Settings = {
  values: {},
  load() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* storage unavailable */ }
    for (const s of SCHEMA) if (s.key && s.type !== 'action') this.values[s.key] = saved[s.key] ?? s.def;
    this.values.touchLayout = saved.touchLayout ?? null;
  },
  get(k) { return this.values[k]; },
  num(k) { return Number(this.values[k]); },
  set(k, v) {
    this.values[k] = v;
    try { localStorage.setItem(KEY, JSON.stringify(this.values)); } catch { /* ignore */ }
    for (const fn of listeners) fn(k, v);
  },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};
Settings.load();
