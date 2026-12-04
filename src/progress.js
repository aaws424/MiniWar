// Lifetime stats, XP and levels (saved in the browser). XP comes at the end of each match.
const KEY = 'miniwar.stats.v1';
const blank = () => ({ kills: 0, deaths: 0, headshots: 0, shots: 0, hits: 0, matches: 0, wins: 0, weapons: {}, xp: 0, time: 0 });

// Things you unlock by levelling up. type: head/face = headgear/face options, preset = outfit presets.
export const UNLOCKS = [
  { level: 2, type: 'preset', id: 'ranger', label: 'Ranger outfit' },
  { level: 2, type: 'head', id: 'beret', label: 'Beret' },
  { level: 3, type: 'head', id: 'balaclava', label: 'Balaclava' },
  { level: 4, type: 'preset', id: 'mercenary', label: 'Mercenary outfit' },
  { level: 4, type: 'head', id: 'bandana', label: 'Bandana' },
  { level: 5, type: 'face', id: 'mask', label: 'Gas mask' },
  { level: 6, type: 'preset', id: 'ghost', label: 'Ghost camo' },
  { level: 8, type: 'preset', id: 'desert', label: 'Desert Ops camo' },
  { level: 10, type: 'preset', id: 'jungle', label: 'Jungle camo' },
  { level: 12, type: 'preset', id: 'crimson', label: 'Crimson Elite' },
  { level: 15, type: 'preset', id: 'gold', label: 'Gold Commander' },
];

export const Stats = {
  d: blank(),
  load() { try { this.d = { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { this.d = blank(); } },
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch { /* ignore */ } },
  shot(n = 1) { this.d.shots += n; },
  hit() { this.d.hits++; },
  weaponKill(id) { this.d.weapons[id] = (this.d.weapons[id] || 0) + 1; },

  // XP needed to go from level L to L+1.
  need(L) { return 800 + 250 * (L - 1); },
  levelInfo(xp = this.d.xp) {
    let L = 1, left = xp;
    while (left >= this.need(L)) { left -= this.need(L); L++; }
    return { level: L, into: left, need: this.need(L) };
  },
  get level() { return this.levelInfo().level; },
  unlocked(type, id) {
    const u = UNLOCKS.find(u => u.type === type && u.id === id);
    return !u || this.level >= u.level;
  },

  // Called once at the end of a match. Returns what was earned.
  // Extra XP (rewarded ad). Returns the same shape as endMatch.
  bonusXp(xp) {
    const before = this.level; this.d.xp += xp; this.save(); const after = this.level;
    return { xp, before, after, unlocked: UNLOCKS.filter(u => u.level > before && u.level <= after) };
  },
  endMatch({ kills, deaths, headshots, won, seconds }) {
    const before = this.level;
    const xp = 100 + kills * 100 + headshots * 25 + (won ? 500 : 0);
    Object.assign(this.d, {
      kills: this.d.kills + kills, deaths: this.d.deaths + deaths, headshots: this.d.headshots + headshots,
      matches: this.d.matches + 1, wins: this.d.wins + (won ? 1 : 0), xp: this.d.xp + xp, time: this.d.time + seconds,
    });
    this.save();
    const after = this.level;
    return { xp, before, after, unlocked: UNLOCKS.filter(u => u.level > before && u.level <= after) };
  },
};
Stats.load();
