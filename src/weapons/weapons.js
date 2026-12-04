// Weapon definitions. Pure data: add a new gun by adding an entry here.
// fireRate = shots per second, spread = radians, zoom = how far the scope zooms out.
export const WEAPONS = {
  pistol: {
    name: 'Pistol', damage: 18, fireRate: 4, auto: false, mag: 12, reserve: Infinity,
    reloadTime: 1.0, spread: 0.03, pellets: 1, speed: 1500, range: 900, zoom: 1.2,
    length: 16, color: '#444', crate: false, kick: 25, camKick: 6, climb: 0.05,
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
  rocket: {
    name: 'Rocket Launcher', damage: 120, fireRate: 0.8, auto: false, mag: 1, reserve: 5,
    reloadTime: 2.2, spread: 0.01, pellets: 1, speed: 750, range: 3000, zoom: 1.6,
    length: 40, color: '#4a5a32', kick: 300, camKick: 26, climb: 0.15, projectile: 'rocket', radius: 115,
  },
};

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
  drone:   { name: 'Drone',    icon: '✈', max: 1, color: '#555c66' },
};
export const START_THROWABLES = { frag: 2, knife: 2 };
