import { WEAPONS, THROWABLES } from '../weapons/weapons.js';
import { GUN_ART, GENERIC_GUN, THROW_ART } from '../weapons/gunArt.js';
import { Sfx } from '../audio/sfx.js';

// Something lying on the ground that a soldier dropped: a gun (keeps its ammo,
// press E / ✋ to take it) or throwables (picked up just by walking over them).
// Disappears after a while.
export class Loot {
  // kind 'gun': data = { id, ammo, reserve, off }  (off = off-hand gun id when dual wielding)   kind 'throw': data = { k, n }
  constructor(kind, data, x, y, vx = 0, vy = -150) {
    this.kind = kind; this.data = data;
    this.x = x; this.y = y; this.vx = vx; this.vy = vy;
    this.life = 30; this.rot = (Math.random() - 0.5) * 0.6;
  }
  get item() { return this.kind === 'gun' ? this.data.id : this.data.k; }
  get available() { return true; }
  get manual() { return this.kind === 'gun'; }

  update(dt) {
    const map = this.game.map;
    // fall + settle on the ground (or a platform)
    this.vy = Math.min(900, this.vy + 1400 * dt);
    const nx = this.x + this.vx * dt;
    if (!map.isSolidAt(nx, this.y)) this.x = nx; else this.vx = 0;
    const ny = this.y + this.vy * dt;
    if (this.vy > 0 && (map.isSolidAt(this.x, ny + 6) || map.isPlatformAt?.(this.x, ny + 6))) { this.vy = 0; this.vx *= 0.5; }
    else this.y = ny;
    this.vx *= Math.exp(-dt * 2);
    if ((this.life -= dt) <= 0) { this.dead = true; return; }
    this.checkNear();
  }

  // Also runs on online clients (so the pickup prompt shows), but only the host hands items out.
  checkNear() {
    const g = this.game;
    for (const s of g.soldiers) {
      if (!s.alive || Math.abs(s.x - this.x) > 26 || Math.abs(s.y - this.y) > 34) continue;
      if (this.manual) {
        s._pickupThisTick = this;
        const auto = !s.arsenal.slots[0] && !s.zombie; // only a pistol: walk over a gun to take it
        if ((!auto && (!(s.intent.pickup || s.intent.dualPick) || s.nearbyPickup !== this)) || !g.authority) continue;
        if (s.intent.dualPick) { // X / 2×: into the other hand (small arms only)
          if (!s.arsenal.canDual(this.data.id)) continue;
          s.arsenal.dualPick(this.data.id, this.data);
          if (this.data.off) dropLoot(g, 'gun', { id: this.data.off, ammo: 0, reserve: 0 }, this.x, this.y - 10); // its own off-hand gun stays behind
          if (s === g.player) Sfx.pickup();
          this.dead = true; return;
        }
        const dropped = s.arsenal.give(this.data.id, this.data);
        if (dropped) dropLoot(g, 'gun', dropped, s.x, s.y - 10, -s.facing * 120);
        if (s === g.player) Sfx.pickup();
        this.dead = true; return;
      }
      if (!g.authority) continue;
      if (s.arsenal.addThrowable(this.data.k, this.data.n)) {
        if (s === g.player) { g.notify(`Picked up ${THROWABLES[this.data.k].name}`); Sfx.pickup(); }
        this.dead = true; return;
      }
    }
  }

  draw(ctx) {
    const t = this.game.time;
    if (this.life < 5 && Math.floor(t * 8) % 2) return; // blink before vanishing
    ctx.save(); ctx.translate(this.x, this.y);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
    g.addColorStop(0, 'rgba(255,220,120,.35)'); g.addColorStop(1, 'rgba(255,220,120,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(this.rot);
    if (this.kind === 'gun') {
      const art = GUN_ART[this.data.id] || GENERIC_GUN;
      ctx.translate(-art.muzzle / 2, 0); art.draw(ctx);
      if (this.data.off) { ctx.translate(4, 5); (GUN_ART[this.data.off] || GENERIC_GUN).draw(ctx); }
    } else THROW_ART[this.data.k]?.(ctx);
    ctx.restore();
  }
}

export function dropLoot(game, kind, data, x, y, vx = (Math.random() - 0.5) * 160) {
  return game.add(new Loot(kind, data, x, y, vx, -180 - Math.random() * 80));
}

export const lootName = l => l.kind === 'gun' ? (l.data.off ? 'Dual ' : '') + (WEAPONS[l.data.id]?.name ?? l.data.id) : THROWABLES[l.data.k]?.name;
