import { WEAPONS, GRENADE, MELEE } from './weapons.js';
import { Bullet, Grenade } from '../entities/projectiles.js';
import { burst } from '../entities/effects.js';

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
    this.grenades = GRENADE.start;
    this.meleeCd = 0;
    this.meleeAnim = 0;
    this.prevFire = false;
    this.zoomLevel = 0; // 0 = normal, 1 = scoped
  }

  get gun() { return this.slots[this.active]; }
  get def() { return WEAPONS[this.gun.id]; }

  // Picking up a weapon fills the primary slot (or refills ammo if it's the same gun).
  give(id) {
    const cur = this.slots[0];
    if (cur && cur.id === id) { cur.reserve += WEAPONS[id].mag * 2; return; }
    this.slots[0] = makeGun(id);
    this.switchTo(0);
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
    if (this.reloading > 0 || g.ammo >= d.mag || g.reserve <= 0) return;
    this.reloading = d.reloadTime;
  }

  update(dt, intent) {
    const s = this.owner, g = this.gun, d = this.def;
    this.cooldown -= dt;
    this.meleeCd -= dt;
    this.meleeAnim = Math.max(0, this.meleeAnim - dt);

    if (intent.swap) this.switchTo(this.active === 0 ? 1 : 0);
    if (intent.zoom) this.zoomLevel = this.zoomLevel ? 0 : 1;
    if (intent.reload) this.startReload();

    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) {
        const need = d.mag - g.ammo;
        const take = Math.min(need, g.reserve);
        g.ammo += take;
        if (g.reserve !== Infinity) g.reserve -= take;
      }
    }

    // Fire: auto weapons fire while held, semi-auto only on press.
    const wantsFire = intent.fire && (d.auto || !this.prevFire);
    this.prevFire = intent.fire;
    if (wantsFire && this.cooldown <= 0 && this.reloading <= 0) {
      if (g.ammo > 0) this.fire(intent.aim);
      else this.startReload();
    }

    if (intent.grenade && this.grenades > 0) {
      this.grenades--;
      s.game.add(new Grenade(s, s.eyeX, s.eyeY, intent.aim));
    }

    if (intent.melee && this.meleeCd <= 0) this.melee(intent.aim);

    // Out of primary ammo entirely: drop back to pistol.
    if (this.active === 0 && g.ammo === 0 && g.reserve === 0) { this.slots[0] = null; this.switchTo(1); }
  }

  fire(aim) {
    const s = this.owner, d = this.def;
    this.gun.ammo--;
    this.cooldown = 1 / d.fireRate;
    const scoped = this.zoomLevel ? 0.4 : 1;
    const mx = s.x + Math.cos(aim) * (10 + d.length), my = s.y - s.h * 0.08 + Math.sin(aim) * (10 + d.length);
    // Spawn from the body so a muzzle poking into a wall can't shoot through it.
    for (let i = 0; i < d.pellets; i++) {
      const a = aim + (Math.random() - 0.5) * d.spread * 2 * scoped;
      const b = new Bullet(s, s.x, s.y - s.h * 0.08, a, d);
      s.game.add(b);
    }
    burst(s.game, mx, my, '#ffd060', 3, 80, 3);
    if (s === s.game.player) s.game.camera.shake = Math.max(s.game.camera.shake, d.damage * d.pellets / 12);
    this.muzzle = 0.05;
  }

  melee(aim) {
    const s = this.owner;
    this.meleeCd = MELEE.cooldown;
    this.meleeAnim = 0.2;
    const hx = s.x + Math.cos(aim) * MELEE.range, hy = s.y + Math.sin(aim) * MELEE.range;
    for (const o of s.game.soldiers) {
      if (o === s || !o.alive) continue;
      if (Math.abs(o.x - hx) < o.w / 2 + 12 && Math.abs(o.y - hy) < o.h / 2 + 12) {
        o.damage(MELEE.damage, s, 'melee');
        o.vx += Math.cos(aim) * 300; o.vy -= 120;
        burst(s.game, o.x, o.y, '#c22', 8, 180);
      }
    }
  }

  // Drawn in soldier's rotated arm space (x = along aim).
  draw(ctx) {
    const d = this.def;
    const kick = this.cooldown > 0 ? Math.max(0, this.cooldown * d.fireRate - 0.7) * 6 : 0;
    const punch = this.meleeAnim > 0 ? Math.sin((this.meleeAnim / 0.2) * Math.PI) * 14 : 0;
    ctx.fillStyle = d.color;
    ctx.fillRect(4 - kick + punch, -3, d.length, 6);
    ctx.fillRect(6 - kick + punch, 2, 5, 6);
    if (this.muzzle > 0) {
      this.muzzle -= 1 / 60;
      ctx.fillStyle = '#ffe080';
      ctx.beginPath(); ctx.arc(6 + d.length, 0, 6, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function makeGun(id) {
  const d = WEAPONS[id];
  return { id, ammo: d.mag, reserve: d.reserve };
}
