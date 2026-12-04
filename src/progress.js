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

// Rank titles shown next to the level.
const RANKS = ['Recruit', 'Private', 'Corporal', 'Sergeant', 'Staff Sergeant', 'Lieutenant', 'Captain', 'Major', 'Colonel', 'General', 'Warlord'];
export const rankName = L => RANKS[Math.min(RANKS.length - 1, Math.floor((L - 1) / 2))];

// Daily challenges: 3 a day (same for everyone on a given date), XP when done.
const POOL = [
  { k: 'kills', goals: [15, 25, 40], text: n => `Get ${n} kills`, xp: 300 },
  { k: 'headshots', goals: [5, 10], text: n => `Land ${n} headshots`, xp: 350 },
  { k: 'wins', goals: [1, 2], text: n => `Win ${n} match${n > 1 ? 'es' : ''}`, xp: 400 },
  { k: 'grenade', goals: [3, 6], text: n => `${n} explosive kills`, xp: 300 },
  { k: 'melee', goals: [2, 4], text: n => `${n} knife or machete kills`, xp: 350 },
  { k: 'matches', goals: [3], text: n => `Play ${n} matches`, xp: 250 },
  { k: 'streak', goals: [5], text: n => `Get a ${n}-kill streak`, xp: 400, max: true },
  { k: 'objective', goals: [1], text: () => 'Win a CTF, Bomb or Hill match', xp: 450 },
];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const dayNum = s => Math.floor(new Date(s.replace(/-/g, '/')).getTime() / 864e5);

export const Stats = {
  d: blank(),
  load() { try { this.d = { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { this.d = blank(); } },
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch { /* ignore */ } },
  shot(n = 1) { this.d.shots += n; },
  hit() { this.d.hits++; },
  weaponKill(id) { this.d.weapons[id] = (this.d.weapons[id] || 0) + 1; },

  onChallenge: null, // (challenge) => void   UI hook when one completes

  // Today's challenges (made on first call of the day) + daily login streak bonus.
  daily() {
    const d = this.d, t = today();
    if (d.daily?.day !== t) {
      let seed = dayNum(t) * 9301 + 49297;
      const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
      const pool = [...POOL].sort(() => rnd() - 0.5).slice(0, 3);
      d.daily = { day: t, list: pool.map(c => ({ k: c.k, goal: c.goals[Math.floor(rnd() * c.goals.length)], prog: 0, xp: c.xp, done: false })) };
      const last = d.lastDay ? dayNum(d.lastDay) : null;
      d.streak = last === dayNum(t) - 1 ? (d.streak || 0) + 1 : 1;
      d.lastDay = t;
      d.streakXp = 100 * Math.min(7, d.streak);
      d.xp += d.streakXp; // welcome-back bonus
      this.save();
    }
    return d.daily;
  },
  challengeText(c) { return POOL.find(p => p.k === c.k)?.text(c.goal) ?? c.k; },
  // Progress a challenge; returns completed ones.
  track(k, n = 1) {
    const list = this.daily().list, done = [];
    for (const c of list) {
      if (c.k !== k || c.done) continue;
      c.prog = POOL.find(p => p.k === k)?.max ? Math.max(c.prog, n) : c.prog + n;
      if (c.prog >= c.goal) { c.prog = c.goal; c.done = true; this.d.xp += c.xp; done.push(c); this.onChallenge?.(c); }
    }
    this.save();
    return done;
  },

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
