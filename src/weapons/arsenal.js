import { Stats } from '../progress.js';
import { WEAPONS, MELEE, MACHETE, THROWABLES, START_THROWABLES, THROW_SLOTS, MAX_THROWABLES } from './weapons.js';
import { Bullet } from '../entities/projectiles.js';
import { Thrown, Molotov, ThrownKnife, Rocket, Drone, LauncherGrenade, Flame, EmpBall, StickyMine } from '../entities/throwables.js';
import { burst, Particle, MuzzleFlash } from '../entities/effects.js';
import { GUN_ART, GENERIC_GUN } from './gunArt.js';
import { Sfx } from '../audio/sfx.js';
import { dropLoot } from '../entities/loot.js';

// Per-soldier weapon state: two slots, ammo, reload, grenades, melee.
export class Arsenal {
  constructor(owner) {
    this.owner = owner;
    this.reset();
  }

  reset() {
    this.slots = [null, makeGun('pistol')]; // [primary, secondary]
    this.active = 1;
    this.cooldown = 0;
    this.reloading = 0;
    this.throwables = { ...START_THROWABLES };
    this.throwSel = 'frag';
    this.drone = null;
    this.meleeCd = 0;
    this.meleeAnim = 0;
    this.prevFire = false;
    this.zoomLevel = 0; // 0 = normal, 1 = scoped
    this.recoil = 0;
    this.machete = false;
  }

  get gun() { return this.slots[this.active]; }
  get grenades() { return this.throwables[this.throwSel] || 0; }

  // Add throwables of a type (capped). Returns true if anything was added.
  // Only THROW_SLOTS kinds fit: a new kind replaces the one you have selected.
  addThrowable(kind, n) {
    const have = this.throwables[kind] || 0;
    if (kind === 'drone') { if (have >= 1) return false; this.throwables.drone = 1; return true; }
    const kinds = Object.keys(this.throwables).filter(k => k !== 'drone' && this.throwables[k] > 0);
    const total = kinds.reduce((t, k) => t + this.throwables[k], 0);
    if (total >= MAX_THROWABLES) {
      if (have) return false; // full of this kind already
      // full with other kinds: the new kind replaces one of the selected kind
      const drop = kinds.includes(this.throwSel) ? this.throwSel : kinds[0];
      if (--this.throwables[drop] <= 0) delete this.throwables[drop];
    } else if (!have && kinds.length >= THROW_SLOTS) {
      const drop = kinds.includes(this.throwSel) ? this.throwSel : kinds[0];
      delete this.throwables[drop];
    }
    const now = Object.keys(this.throwables).filter(k => k !== 'drone').reduce((t, k) => t + this.throwables[k], 0);
    this.throwables[kind] = have + Math.max(1, Math.min(n, MAX_THROWABLES - now));
    if (!this.throwables[this.throwSel]) this.throwSel = kind;
    return true;
  }
  cycleThrowable() {
    const kinds = Object.keys(THROWABLES).filter(k => this.throwables[k] > 0);
    if (!kinds.length) return;
    const i = kinds.indexOf(this.throwSel);
    this.throwSel = kinds[(i + 1) % kinds.length];
  }
  get def() { return WEAPONS[this.gun.id]; }
  get zoom() { return this.def.zooms[this.zoomLevel] ?? 1; } // current scope magnification

  // Picking up a weapon. `st` = the dropped gun's ammo state (else a fresh gun).
  //  - same light gun (pistol/SMG/Uzi/Deagle) you already hold -> dual wield
  //  - same gun otherwise -> take its ammo
  //  - different gun -> replaces your primary; returns the old one so it can be dropped
  give(id, st) {
    const ng = st ? { id, ammo: st.ammo, reserve: st.reserve ?? 0, off: st.off ?? null } : makeGun(id);
    const cur = this.slots[0];
    if (cur && cur.id === id) { if (cur.reserve !== Infinity) cur.reserve += ng.ammo + ng.reserve; return null; }
    this.slots[0] = ng;
    this.active = 0; this.reloading = 0; this.zoomLevel = 0; this.cooldown = Math.max(this.cooldown, 0.25);
    return cur && (cur.ammo > 0 || cur.reserve > 0) ? cur : null;
  }
  // Dual wield: small arm in each hand (pistol, SMG, Uzi, Deagle - any mix).
  canDual(id) { const g = this.gun; return !!(WEAPONS[id]?.light && WEAPONS[g.id].light && !g.off); }
  dualPick(id, st) {
    const g = this.gun, d = WEAPONS[id];
    g.off = id;
    g.ammo += st ? st.ammo : d.mag;
    if (g.reserve !== Infinity) g.reserve += st ? (st.reserve ?? 0) : (d.reserve === Infinity ? d.mag * 3 : d.reserve);
    this.reloading = 0;
  }
  // What pressing E on gun `id` would do (for the on-screen tip).
  pickupTip(id) {
    if (id === 'machete') return this.machete ? 'You already have a machete' : 'Pick up Machete (stronger melee)';
    const d = WEAPONS[id];
    const cur = this.slots[0];
    if (cur && cur.id === id) return `Take ${d.name} ammo`;
    if (cur) return `Swap ${WEAPONS[cur.id].name} → ${d.name}`;
    return `Pick up ${d.name}`;
  }
  magOf(g = this.gun) { return WEAPONS[g.id].mag + (g.off ? WEAPONS[g.off].mag : 0); }

  // On death everything you carried falls on the ground.
  dropOnDeath() {
    const s = this.owner, g = s.game;
    if (!g.authority || s.zombie || g.rules?.noLoot) return;
    const p = this.slots[0];
    if (p && (p.ammo > 0 || p.reserve > 0)) dropLoot(g, 'gun', { ...p }, s.x, s.y - 10);
    const sec = this.slots[1];
    if (sec?.off) dropLoot(g, 'gun', { id: sec.off, ammo: WEAPONS[sec.off].mag, reserve: 0 }, s.x, s.y - 10);
    for (const [k, n] of Object.entries(this.throwables)) if (n > 0 && k !== 'drone') dropLoot(g, 'throw', { k, n }, s.x, s.y - 10);
    this.throwables = {};
  }

  switchTo(i) {
    if (!this.slots[i] || i === this.active) return;
    this.active = i;
    this.reloading = 0;
    this.cooldown = Math.max(this.cooldown, 0.25);
    this.zoomLevel = 0;
  }

  startReload() {
    const g = this.gun, d = this.def;
    if (this.reloading > 0 || g.ammo >= this.magOf(g) || g.reserve <= 0) return;
    this.reloading = d.reloadTime;
    Sfx.reload(this.owner.x, this.owner.y, d.reloadTime);
  }

  update(dt, intent) {
    const s = this.owner, g = this.gun, d = this.def;
    this.cooldown -= dt;
    this.meleeCd -= dt;
    this.meleeAnim = Math.max(0, this.meleeAnim - dt);
    this.recoil = Math.max(0, this.recoil - dt * 6);
    this.aimKick = (this.aimKick || 0) * Math.exp(-dt * 9);

    if (intent.swap) this.switchTo(this.active === 0 ? 1 : 0);
    if (intent.zoom) { this.zoomLevel = (this.zoomLevel + 1) % this.def.zooms.length; Sfx.click(this.owner.x, this.owner.y, 0, 2800); }
    if (intent.reload) this.startReload();

    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) {
        const need = this.magOf(g) - g.ammo;
        const take = Math.min(need, g.reserve);
        g.ammo += take;
        if (g.reserve !== Infinity) g.reserve -= take;
      }
    }

    // Holding fire keeps shooting at the gun's fire rate (semi-autos included).
    const wantsFire = intent.fire;
    this.prevFire = intent.fire;
    if (this.drone) { /* fire button belongs to the drone while it flies */ }
    else if (wantsFire && this.cooldown <= 0 && this.reloading <= 0) {
      if (g.ammo > 0) this.fire(intent.aim);
      else { Sfx.empty(s.x, s.y); this.startReload(); }
    }

    if (intent.cycle) this.cycleThrowable();
    if (!this.throwables[this.throwSel]) this.cycleThrowable();
    this.aimingThrow = !!intent.grenadeHold && this.grenades > 0 && !this.drone;
    if (intent.grenade && this.grenades > 0 && !this.drone) this.throwItem(intent.aim);

    if (intent.melee && this.meleeCd <= 0) this.melee(intent.aim);

    // Out of primary ammo entirely: drop back to pistol.
    if (this.active === 0 && g.ammo === 0 && g.reserve === 0) { this.slots[0] = null; this.switchTo(1); }
  }

  fire(aim) {
    const s = this.owner, g = s.game;
    // dual wield: alternate hands; the off-hand gun uses its own stats
    this.dualSide = this.gun.off ? !this.dualSide : false;
    const gid = this.dualSide ? this.gun.off : this.gun.id, d = WEAPONS[gid];
    aim -= (this.aimKick || 0) * (Math.cos(aim) >= 0 ? 1 : -1); // recoil climb
    if (!s.remote) this.gun.ammo--; // remote players count their own ammo
    this.cooldown = 1 / (d.fireRate * (this.gun.off ? 1.8 : 1)); // two guns fire twice as often
    this.recoil = Math.min(1, this.recoil + 0.35 + d.damage * d.pellets / 200);
    const crouch = s.crouch ? 0.45 : 1; // crouching: steadier aim, less kick
    const scoped = (this.zoomLevel ? 0.4 : 1) * crouch;
    // exact end of the drawn barrel (same transform as Soldier.draw)
    const { x: mx, y: my } = s.muzzle(this.dualSide);
    // Bullets start at the barrel, unless a wall sits between shoulder and barrel (no shooting through walls).
    const blocked = g.map.raycast(s.x, s.shoulderY, mx, my, 3);
    const bx = blocked ? s.x : mx, by = blocked ? s.shoulderY : my;
    g.net?.emit('shot', { o: s.id, g: gid, x: bx | 0, y: by | 0, mx: mx | 0, my: my | 0, a: +aim.toFixed(3), d: this.dualSide ? 1 : 0 });
    if (d.projectile === 'rocket') { if (g.authority) g.add(new Rocket(s, bx, by, aim, d)); }
    else if (d.projectile === 'grenade') { if (g.authority) g.add(new LauncherGrenade(s, bx, by, aim, d)); }
    else if (d.projectile === 'emp') { if (g.authority) g.add(new EmpBall(s, bx, by, aim, d)); }
    else if (d.projectile === 'flame') g.add(new Flame(s, bx, by, aim + (Math.random() - 0.5) * d.spread * 2, d));
    else for (let i = 0; i < d.pellets; i++) {
      const a = aim + (Math.random() - 0.5) * d.spread * 2 * scoped;
      g.add(new Bullet(s, bx, by, a, d));
    }
    g.add(new MuzzleFlash(mx, my, aim, d.pellets > 1 || d.damage > 50 ? 1.6 : 1, s, this.dualSide));
    // ejected shell casing
    const back = aim + Math.PI / 2 * -Math.sign(Math.cos(aim) || 1);
    g.add(new Particle(s.x + Math.cos(aim) * 12, s.shoulderY + Math.sin(aim) * 12,
      Math.cos(back) * 90 + (Math.random() - 0.5) * 40, -120 - Math.random() * 60, 0.8, '#d8b040', 2.5, 900));
    Sfx.shoot(gid, s.x, s.y);
    s.lastFired = g.time;
    if (s === g.player) Stats.shot(d.pellets);
    if (this.gun.ammo <= 0) { this.cooldown = Math.max(this.cooldown, 0.15); this.startReload(); } // auto reload
    // Kick: push the shooter back, climb the aim, jolt the camera.
    const kick = (d.kick ?? 20) * (s.crouch ? 0.5 : 1);
    s.vx -= Math.cos(aim) * kick;
    s.vy -= Math.sin(aim) * kick * 0.6;
    this.aimKick = (this.aimKick || 0) + (d.climb ?? 0.03) * (0.7 + Math.random() * 0.6) * (s.crouch ? 0.45 : 1);
    if (s === g.player) {
      g.camera.kick(-Math.cos(aim) * (d.camKick ?? 5) * crouch, -Math.sin(aim) * (d.camKick ?? 5) * crouch);
      g.camera.shake = Math.max(g.camera.shake, 2 + d.damage * d.pellets / 12);
      if (d.hitstop) g.hitstop = d.hitstop;
      if (d.flash) g.flash = Math.max(g.flash || 0, d.flash);
    }
  }

  throwItem(aim) {
    const s = this.owner, g = s.game, k = this.throwSel;
    this.throwables[k]--;
    this.meleeAnim = 0.15;
    const x = s.eyeX, y = s.eyeY;
    g.net?.emit('throw', { o: s.id });
    if (!g.authority) { if (k === 'knife') Sfx.melee(x, y); else Sfx.pin(x, y); return; } // host spawns it
    if (k === 'knife') { g.add(new ThrownKnife(s, x, y, aim)); Sfx.melee(x, y); return; }
    Sfx.pin(x, y);
    if (k === 'molotov') g.add(new Molotov(s, x, y, aim));
    else if (k === 'sticky') g.add(new StickyMine(s, x, y, aim));
    else if (k === 'drone') { this.drone = g.add(new Drone(s, x, y - 10, aim)); Sfx.click(x, y, 0, 1500); }
    else g.add(new Thrown(k, s, x, y, aim));
  }

  melee(aim) {
    const s = this.owner;
    const M = this.machete ? MACHETE : MELEE;
    this.meleeCd = M.cooldown;
    this.meleeAnim = 0.2;
    Sfx.melee(s.x, s.y);
    s.game.net?.emit('melee', { o: s.id });
    const hx = s.x + Math.cos(aim) * M.range, hy = s.y + Math.sin(aim) * M.range;
    // one victim per swing: the closest one in reach (stacked enemies don't all die)
    let o = null, bd = Infinity;
    for (const c of s.game.soldiers) {
      if (c === s || !c.alive || !s.isEnemy(c)) continue;
      if (Math.abs(c.x - hx) < c.w / 2 + 12 && Math.abs(c.y - hy) < c.h / 2 + 12) { const d = Math.hypot(c.x - s.x, c.y - s.y); if (d < bd) { bd = d; o = c; } }
    }
    if (!o && s.game.authority) for (const e of s.game.entities) if (e.hitT && !e.dead && Math.abs(e.cx - hx) < e.w / 2 + 12 && Math.abs(e.cy - hy) < e.h / 2 + 12) { e.hurt(s.meleeDmg ?? M.damage, s); break; }
    if (o) {
      {
        if (s.game.authority) o.damage(s.meleeDmg ?? M.damage, s, 'melee', Math.cos(aim), Math.sin(aim));
        Sfx.stab(o.x, o.y);
        o.vx += Math.cos(aim) * 300; o.vy -= 120;
      }
    }
  }
}

function makeGun(id) {
  const d = WEAPONS[id];
  return { id, ammo: d.mag, reserve: d.reserve };
}
