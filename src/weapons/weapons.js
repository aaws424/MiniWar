// Weapon definitions. Pure data: add a new gun by adding an entry here.
// fireRate = shots per second, spread = radians, zoom = how far the scope zooms out.
export const WEAPONS = {
  pistol: {
    name: 'Pistol', damage: 18, fireRate: 4, auto: false, mag: 12, reserve: Infinity,
    reloadTime: 1.0, spread: 0.03, pellets: 1, speed: 1500, range: 900, zoom: 1.2,
    length: 16, color: '#444', kick: 25, camKick: 6, climb: 0.05,
  },
  smg: {
    name: 'SMG', damage: 11, fireRate: 13, auto: true, mag: 30, reserve: 120,
    reloadTime: 1.4, spread: 0.09, pellets: 1, speed: 1500, range: 800, zoom: 1.2,
    length: 22, color: '#2d3b4f', kick: 18, camKick: 4, climb: 0.025,
  },
  rifle: {
    name: 'Rifle', damage: 17, fireRate: 9, auto: true, mag: 30, reserve: 90,
    reloadTime: 1.8, spread: 0.04, pellets: 1, speed: 1800, range: 1200, zoom: 1.5,
    length: 30, color: '#3d4a2b', kick: 35, camKick: 6, climb: 0.035,
  },
  shotgun: {
    name: 'Shotgun', damage: 13, fireRate: 1.3, auto: false, mag: 6, reserve: 24,
    reloadTime: 2.0, spread: 0.22, pellets: 8, speed: 1300, range: 450, zoom: 1.2,
    length: 28, color: '#5a3a22', kick: 260, camKick: 22, climb: 0.2,
  },
  sniper: {
    name: 'Sniper', damage: 90, fireRate: 0.9, auto: false, mag: 5, reserve: 15,
    reloadTime: 2.4, spread: 0.005, pellets: 1, speed: 3200, range: 3000, zoom: 2.6,
    length: 38, color: '#22303a', kick: 340, camKick: 34, climb: 0.28, hitstop: 0.06, flash: 0.35,
  },
  // ---- classics
  ak47: {
    name: 'AK-47', damage: 22, fireRate: 8, auto: true, mag: 30, reserve: 90,
    reloadTime: 2.0, spread: 0.06, pellets: 1, speed: 1800, range: 1200, zooms: [1, 1.4, 1.8],
    length: 32, kick: 45, camKick: 8, climb: 0.05,
  },
  m4: {
    name: 'M4', damage: 16, fireRate: 11, auto: true, mag: 30, reserve: 120,
    reloadTime: 1.7, spread: 0.035, pellets: 1, speed: 1900, range: 1300, zooms: [1, 1.5, 2],
    length: 30, kick: 30, camKick: 5, climb: 0.028,
  },
  uzi: {
    name: 'Uzi', damage: 9, fireRate: 17, auto: true, mag: 32, reserve: 128,
    reloadTime: 1.3, spread: 0.13, pellets: 1, speed: 1400, range: 650, zooms: [1, 1.2],
    length: 18, kick: 14, camKick: 3, climb: 0.02,
  },
  deagle: {
    name: 'Desert Eagle', damage: 48, fireRate: 2.2, auto: false, mag: 7, reserve: 28,
    reloadTime: 1.5, spread: 0.02, pellets: 1, speed: 2000, range: 1100, zooms: [1, 1.4],
    length: 18, kick: 120, camKick: 14, climb: 0.16,
  },
  m60: {
    name: 'M60', damage: 19, fireRate: 10, auto: true, mag: 100, reserve: 100,
    reloadTime: 3.2, spread: 0.08, pellets: 1, speed: 1800, range: 1200, zooms: [1, 1.5],
    length: 40, kick: 40, camKick: 7, climb: 0.03,
  },
  rocket: {
    name: 'Rocket Launcher', damage: 120, fireRate: 0.8, auto: false, mag: 1, reserve: 5,
    reloadTime: 2.2, spread: 0.01, pellets: 1, speed: 750, range: 3000, zoom: 1.6,
    length: 40, color: '#4a5a32', kick: 300, camKick: 26, climb: 0.15, projectile: 'rocket', radius: 115,
  },
  launcher: {
    name: 'Grenade Launcher', damage: 95, fireRate: 1.1, auto: false, mag: 4, reserve: 8,
    reloadTime: 2.6, spread: 0.02, pellets: 1, speed: 820, range: 1400, zooms: [1, 1.5],
    length: 34, kick: 160, camKick: 14, climb: 0.12, projectile: 'grenade', radius: 105,
  },
  empgun: {
    name: 'EMP Gun', damage: 14, fireRate: 1.4, auto: false, mag: 5, reserve: 15,
    reloadTime: 2.0, spread: 0.01, pellets: 1, speed: 640, range: 1100, zooms: [1, 1.4],
    length: 30, kick: 60, camKick: 6, climb: 0.08, projectile: 'emp',
  },
  flamer: {
    name: 'Flamethrower', damage: 7, fireRate: 22, auto: true, mag: 120, reserve: 120,
    reloadTime: 2.4, spread: 0.12, pellets: 1, speed: 520, range: 300, zooms: [1],
    length: 34, kick: 6, camKick: 1.5, climb: 0.004, projectile: 'flame',
  },
};

// Machete: melee upgrade found in weapon crates (replaces the knife slash until you die).
export const MACHETE = { damage: 100, range: 54, cooldown: 0.55 };

// Small arms can be dual-wielded: press X / 2× on another small arm while holding one.
for (const id of ['pistol', 'smg', 'uzi', 'deagle']) WEAPONS[id].light = true;

// Zoom levels (cycled with right click / Z / ⌕). Sniper gets the most.
// Zoom matches how far the gun is effective: long-range guns zoom further.
for (const d of Object.values(WEAPONS)) {
  const max = Math.round(Math.min(1.9, Math.max(1, 1 + (d.range - 600) / 2400)) * 100) / 100;
  d.zooms = max < 1.15 ? [1] : max < 1.5 ? [1, max] : [1, Math.round((1 + max) / 2 * 100) / 100, max];
  d.zoom = d.zooms[d.zooms.length - 1];
}

// Weapons that can appear in crates.
export const CRATE_WEAPONS = Object.keys(WEAPONS).filter(id => WEAPONS[id].crate !== false);

export const GRENADE = { damage: 120, radius: 130, fuse: 2.0, throwSpeed: 680, max: 4, start: 2 };
export const MELEE = { damage: 55, range: 38, cooldown: 0.45 }; // knife slash

// Throwables: hold G to aim (dotted arc), release to throw; T / ⇅ cycles.
// A soldier carries at most THROW_SLOTS kinds (the drone doesn't count).
export const THROW_SLOTS = 2;
export const THROWABLES = {
  frag:    { name: 'Frag',     icon: '💣', max: 4, color: '#3c5a2a' },
  smoke:   { name: 'Smoke',    icon: '💨', max: 3, color: '#9aa0a6' },
  toxic:   { name: 'Toxic',    icon: '☣', max: 3, color: '#7ac943' },
  molotov: { name: 'Molotov',  icon: '🔥', max: 3, color: '#c8641e' },
  knife:   { name: 'Knives',   icon: '🗡', max: 2, color: '#cfd8dc' },
  sticky:  { name: 'Sticky Mine', icon: '🧲', max: 2, color: '#d35400' },
  emp:     { name: 'EMP',      icon: '⚡', max: 2, color: '#3a8fd8' },
  drone:   { name: 'Drone',    icon: '✈', max: 1, color: '#555c66' },
};
// Grenades/knives carried in total (all kinds together; the drone doesn't count).
export const MAX_THROWABLES = 2;
export const START_THROWABLES = { frag: 1 };
