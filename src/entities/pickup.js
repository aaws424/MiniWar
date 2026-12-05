import { WEAPONS, CRATE_WEAPONS, THROWABLES } from '../weapons/weapons.js';
import { SOLDIER } from './soldier.js';
import { pick } from '../core/geom.js';
import { Sfx } from '../audio/sfx.js';
import { GUN_ART, THROW_ART } from '../weapons/gunArt.js';
import { dropLoot } from './loot.js';

// Pickup types. Add a new one here and a map marker for it in world/map.js.
export const PICKUPS = {
  weapon: {
    respawn: 15, color: '#c9a227', manual: true,
    roll: () => Math.random() < 0.08 ? 'machete' : pick(CRATE_WEAPONS),
    label: p => p.item === 'machete' ? 'Machete' : WEAPONS[p.item].name,
    apply: (s, p) => {
      if (p.item === 'machete') { if (s.arsenal.machete) return false; s.arsenal.machete = true; return true; } const old = s.arsenal.give(p.item); if (old) dropLoot(s.game, 'gun', old, s.x, s.y - 10, -s.facing * 120); return true; },
  },
  health: {
    respawn: 20, color: '#ee3333',
    roll: () => pick(['hp', 'hp', 'hp', 'armor', 'helmet']),
    label: p => ({ hp: '+HP', armor: 'Armor', helmet: 'Helmet' }[p.item] ?? '+HP'),
    apply: (s, p) => {
      if (p.item === 'armor') { if (s.armor >= 100) return false; s.armor = 100; return true; }
      if (p.item === 'helmet') { if (s.helmet) return false; s.helmet = true; return true; }
      if (s.hp >= SOLDIER.maxHp) return false; s.hp = Math.min(SOLDIER.maxHp, s.hp + 50); return true; },
  },
  grenades: {
    respawn: 18, color: '#3c5a2a',
    roll: () => pick(['frag', 'frag', 'smoke', 'toxic', 'molotov', 'knife', 'emp', 'sticky']),
    label: p => THROWABLES[p.item].name,
    apply: (s, p) => s.arsenal.addThrowable(p.item, 1),
  },
  drone: {
    respawn: 30, color: '#ff4040', manual: true,
    roll: () => 'drone',
    label: () => 'Drone',
    apply: s => s.arsenal.addThrowable('drone', 1),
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
      if (Math.abs(s.x - this.x) > 26 || Math.abs(s.y - this.y) > 32) continue;
      // Weapons need the pickup button (E / ✋); health and grenades are automatic.
      if (this.def.manual) {
        s._pickupThisTick = this;
        // only a pistol? weapons are picked up just by walking over them
        const auto = this.type === 'weapon' && !s.arsenal.slots[0] && this.item !== 'machete' && !s.zombie;
        if (!auto && (!(s.intent.pickup || s.intent.dualPick) || s.nearbyPickup !== this)) continue;
        if (s.intent.dualPick && this.type === 'weapon' && this.game.authority) { // X / 2×: other hand
          if (!s.arsenal.canDual(this.item)) continue;
          s.arsenal.dualPick(this.item); this.timer = this.def.respawn;
          if (s === this.game.player) { this.game.notify(`Dual wield ${this.def.label(this)}`); Sfx.pickup(); }
          break;
        }
        if (!s.intent.pickup && !auto) continue;
      }
      if (!this.game.authority) continue; // online clients: the host hands out pickups
      if (this.def.apply(s, this)) {
        this.timer = this.def.respawn;
        if (s === this.game.player) { this.game.notify(`Picked up ${this.def.label(this)}`); Sfx.pickup(); }
        break;
      }
    }
  }

  draw(ctx) {
    if (!this.available) return;
    const t = this.game.time;
    const bob = Math.sin(t * 3 + this.x) * 3;
    const x = this.x, y = this.y + 4 + bob;
    // glow
    const pulse = 0.75 + 0.25 * Math.sin(t * 4 + this.x);
    const g = ctx.createRadialGradient(x, y, 2, x, y, 40 * pulse);
    g.addColorStop(0, this.def.color + '88'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 40 * pulse, 0, Math.PI * 2); ctx.fill();
    // soft light beam rising from the item so it's easy to spot across the map
    const bg = ctx.createLinearGradient(0, this.y + 14, 0, this.y - 70);
    bg.addColorStop(0, this.def.color + '55'); bg.addColorStop(1, this.def.color + '00');
    ctx.fillStyle = bg; ctx.fillRect(this.x - 9, this.y - 70, 18, 84);
    // shadow on the floor
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath(); ctx.ellipse(this.x, this.y + 15, 12 - bob, 3, 0, 0, Math.PI * 2); ctx.fill();

    if (this.type === 'weapon') {
      ctx.save(); ctx.translate(x - 12, y); ctx.rotate(Math.sin(t * 2) * 0.08);
      GUN_ART[this.item]?.draw(ctx);
      ctx.restore();
    } else if (this.type === 'health' && this.item === 'armor') {
      box(ctx, '#2f4a6a', x - 10, y - 10, 20, 20, 5); box(ctx, '#3f6a96', x - 7, y - 7, 14, 12, 3);
      ctx.fillStyle = '#9fd0ff'; ctx.fillRect(x - 1.5, y - 6, 3, 10);
    } else if (this.type === 'health' && this.item === 'helmet') {
      ctx.fillStyle = '#3c4a2e'; ctx.beginPath(); ctx.arc(x, y + 4, 11, Math.PI, 0); ctx.fill();
      box(ctx, '#2c3822', x - 13, y + 2, 26, 4, 2);
    } else if (this.type === 'health') {
      box(ctx, '#f2f2f2', x - 11, y - 8, 22, 16, 3);
      box(ctx, '#ccc', x - 11, y + 4, 22, 4, 2);
      ctx.fillStyle = '#d22'; ctx.fillRect(x - 2.5, y - 6, 5, 11); ctx.fillRect(x - 6, y - 3, 12, 5);
      box(ctx, '#888', x - 4, y - 11, 8, 3, 1);
    } else {
      box(ctx, '#4a5a2a', x - 13, y - 2, 26, 11, 2);
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x - 13, y + 3, 26, 2);
      ctx.fillStyle = '#e8d870'; ctx.font = 'bold 6px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('AMMO', x, y + 6);
      for (const dx of this.item === 'drone' ? [0] : [-6, 6]) {
        ctx.save(); ctx.translate(x + dx, y - 8); THROW_ART[this.item]?.(ctx); ctx.restore();
      }
    }
    // name tag: dark pill with a coloured edge
    const label = this.def.label(this);
    ctx.font = '600 11px Oswald, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width + 12, ly = y - 24;
    box(ctx, 'rgba(10,8,6,.78)', x - tw / 2, ly - 8, tw, 16, 5);
    ctx.fillStyle = this.def.color; ctx.fillRect(x - tw / 2, ly + 6, tw, 2);
    ctx.fillStyle = '#fff'; ctx.fillText(label, x, ly);
    ctx.textBaseline = 'alphabetic';
  }
}

function box(ctx, c, x, y, w, h, r) {
  ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); ctx.fill();
}
