import { WEAPONS, CRATE_WEAPONS, GRENADE } from '../weapons/weapons.js';
import { SOLDIER } from './soldier.js';
import { pick } from '../core/geom.js';

// Pickup types. Add a new one here and a map marker for it in world/map.js.
export const PICKUPS = {
  weapon: {
    respawn: 15, color: '#c9a227',
    roll: () => pick(CRATE_WEAPONS),
    label: p => WEAPONS[p.item].name,
    apply: (s, p) => { s.arsenal.give(p.item); return true; },
  },
  health: {
    respawn: 20, color: '#e33',
    label: () => '+HP',
    apply: s => { if (s.hp >= SOLDIER.maxHp) return false; s.hp = Math.min(SOLDIER.maxHp, s.hp + 50); return true; },
  },
  grenades: {
    respawn: 20, color: '#3c5a2a',
    label: () => 'Grenades',
    apply: s => { if (s.arsenal.grenades >= GRENADE.max) return false; s.arsenal.grenades = Math.min(GRENADE.max, s.arsenal.grenades + 2); return true; },
  },
};

export class Pickup {
  constructor(type, x, y) {
    this.type = type; this.def = PICKUPS[type];
    this.x = x; this.y = y;
    this.timer = 0;
    this.roll();
  }
  roll() { this.item = this.def.roll?.(); }
  get available() { return this.timer <= 0; }

  update(dt) {
    if (this.timer > 0) { this.timer -= dt; if (this.timer <= 0) this.roll(); return; }
    for (const s of this.game.soldiers) {
      if (!s.alive) continue;
      if (Math.abs(s.x - this.x) < 22 && Math.abs(s.y - this.y) < 30 && this.def.apply(s, this)) {
        this.timer = this.def.respawn;
        if (s === this.game.player) this.game.notify(`Picked up ${this.def.label(this)}`);
        break;
      }
    }
  }

  draw(ctx) {
    if (!this.available) return;
    const bob = Math.sin(this.game.time * 3 + this.x) * 3;
    const x = this.x, y = this.y + bob;
    ctx.fillStyle = this.def.color;
    ctx.fillRect(x - 12, y - 9, 24, 18);
    ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 2;
    ctx.strokeRect(x - 12, y - 9, 24, 18);
    ctx.fillStyle = '#fff';
    if (this.type === 'health') { ctx.fillRect(x - 2, y - 6, 4, 12); ctx.fillRect(x - 6, y - 2, 12, 4); }
    ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(this.def.label(this), x, y - 13);
  }
}
