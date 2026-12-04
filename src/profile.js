import { PRESETS } from './entities/skins.js';

// The local player's name + appearance, saved in the browser.
const KEY = 'miniwar.profile.v1';
export const Profile = {
  name: 'Player',
  skin: { ...PRESETS.swat },
  load() {
    try {
      const p = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (p) { this.name = p.name || this.name; this.skin = { ...PRESETS.swat, ...p.skin }; }
    } catch { /* storage unavailable */ }
  },
  save() { try { localStorage.setItem(KEY, JSON.stringify({ name: this.name, skin: this.skin })); } catch { /* ignore */ } },
};
Profile.load();
