import { explode, burst } from './effects.js';
import { dropLoot } from './loot.js';
import { CRATE_WEAPONS, WEAPONS, THROWABLES } from '../weapons/weapons.js';
import { Sfx } from '../audio/sfx.js';

// Map props that bullets, blades and blasts can break:
//  barrel — red fuel drum, blows up when shot enough (chain reactions!)
//  crate  — wooden box, splinters and sometimes leaves loot behind
// Only the host decides damage; online clients get them as ghosts (sync ENT table).
export const PROPS = {
  barrel: { w: 22, h: 30, hp: 45 },
  crate:  { w: 30, h: 28, hp: 60 },
};

export class Prop {
  constructor(kind, x, y) {
    this.kind = kind; this.x = x; this.y = y; // x,y = bottom centre
    const d = PROPS[kind]; this.w = d.w; this.h = d.h; this.hp = d.hp;
    this.fuse = 0; this.shake = 0; this.attacker = null;
  }
  get cx() { return this.x; }
  get cy() { return this.y - this.h / 2; }

  // Shot / slashed / caught in a blast.
  hurt(amount, by) {
    if (this.dead || this.fuse) return;
    this.shakeAt = this.game.time;
    if (!this.game.authority) return;
    this.hp -= amount; this.attacker = by ?? this.attacker;
    if (this.hp > 0) {
      if (this.kind === 'barrel' && this.hp < 25) this.leaking = true;
      return;
    }
    if (this.kind === 'barrel') this.fuse = 0.12 + Math.random() * 0.1; // tiny delay: chains ripple outward
    else this.breakCrate();
  }

  update(dt) {
    if (this.fuse) {
      this.fuse -= dt;
      if (this.fuse <= 0) { this.dead = true; explode(this.game, this.x, this.cy, 140, 95, this.attacker); }
    }
  }

  breakCrate() {
    const g = this.game;
    this.dead = true;
    g.net?.emit('crate', { x: this.x | 0, y: this.cy | 0 });
    splinters(g, this.x, this.cy);
    const r = Math.random();
    if (r < 0.35) {
      const id = CRATE_WEAPONS[Math.floor(Math.random() * CRATE_WEAPONS.length)];
      dropLoot(g, 'gun', { id, ammo: WEAPONS[id].mag, reserve: WEAPONS[id].mag * 2 }, this.x, this.cy);
    } else if (r < 0.65) {
      const ks = Object.keys(THROWABLES).filter(k => k !== 'drone');
      dropLoot(g, 'throw', { k: ks[Math.floor(Math.random() * ks.length)], n: 1 }, this.x, this.cy);
    }
  }

  // Bullet segment test: returns t in [0,1] or null.
  hitT(x0, y0, x1, y1) {
    const bx0 = this.x - this.w / 2, bx1 = this.x + this.w / 2, by0 = this.y - this.h, by1 = this.y;
    let t0 = 0, t1 = 1; const dx = x1 - x0, dy = y1 - y0;
    for (const [p, q] of [[-dx, x0 - bx0], [dx, bx1 - x0], [-dy, y0 - by0], [dy, by1 - y0]]) {
      if (p === 0) { if (q < 0) return null; continue; }
      const r = q / p;
      if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
    }
    return t0;
  }

  draw(ctx) {
    const t = this.game.time;
    ctx.save();
    ctx.translate(this.x + (t - (this.shakeAt ?? -9) < 0.15 ? Math.sin(t * 90) * 2 : 0), this.y);
    const w = this.w, h = this.h;
    if (this.kind === 'barrel') {
      const glow = this.fuse || (this.leaking && Math.sin(t * 12) > 0.6);
      ctx.fillStyle = glow ? '#ff5a2a' : '#b3261e';
      ctx.beginPath(); ctx.roundRect(-w / 2, -h, w, h, 4); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(w / 6, -h, w / 3, h);
      ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(-w / 2 + 3, -h, 3, h);
      ctx.fillStyle = '#6b1410'; ctx.fillRect(-w / 2, -h * 0.72, w, 3); ctx.fillRect(-w / 2, -h * 0.32, w, 3);
      ctx.fillStyle = '#ffd23a'; // hazard mark
      ctx.beginPath(); ctx.moveTo(0, -h * 0.62); ctx.lineTo(5, -h * 0.42); ctx.lineTo(-5, -h * 0.42); ctx.closePath(); ctx.fill();
      if (this.leaking) { ctx.fillStyle = 'rgba(40,30,20,.6)'; ctx.fillRect(-w / 2 - 6, -2, w + 12, 2); }
    } else {
      ctx.fillStyle = '#9a6b3c'; ctx.fillRect(-w / 2, -h, w, h);
      ctx.strokeStyle = '#5e3e20'; ctx.lineWidth = 3;
      ctx.strokeRect(-w / 2 + 1.5, -h + 1.5, w - 3, h - 3);
      ctx.beginPath(); ctx.moveTo(-w / 2 + 2, -h + 2); ctx.lineTo(w / 2 - 2, -2); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.fillRect(-w / 2, -h * 0.5, w, 1.5);
      if (this.hp < PROPS.crate.hp * 0.5) { ctx.strokeStyle = 'rgba(30,15,5,.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-6, -h + 3); ctx.lineTo(-1, -h * 0.55); ctx.lineTo(-7, -h * 0.3); ctx.stroke(); }
    }
    ctx.restore();
  }
}

export function splinters(g, x, y) {
  burst(g, x, y, '#9a6b3c', 14, 320, 4);
  burst(g, x, y, '#5e3e20', 8, 240, 3);
  Sfx.melee?.(x, y);
}

// Scatter props on open floor (host/offline only). Avoids spawns so nobody
// spawns next to a barrel, and keeps them spread out.
export function placeProps(g) {
  const map = g.map, ts = map.ts, out = [];
  const spots = [];
  for (let ty = 1; ty < map.rows - 1; ty++) for (let tx = 1; tx < map.cols - 1; tx++) {
    if (map.tileAt(tx, ty) !== 0 || map.tileAt(tx, ty - 1) !== 0 || map.tileAt(tx, ty + 1) !== 1) continue;
    spots.push({ x: (tx + 0.5) * ts, y: (ty + 1) * ts });
  }
  const n = Math.min(14, Math.round(spots.length / 30));
  for (let tries = 0; tries < 400 && out.length < n && spots.length; tries++) {
    const s = spots[Math.floor(Math.random() * spots.length)];
    if (map.spawns.some(p => Math.hypot(p.x - s.x, p.y - s.y) < 200)) continue;
    if (map.markers.some(p => Math.hypot(p.x - s.x, p.y - s.y) < 60)) continue;
    if (out.some(p => Math.hypot(p.x - s.x, p.y - s.y) < 150)) continue;
    out.push(s);
  }
  out.forEach((s, i) => g.add(new Prop(i % 3 === 0 ? 'barrel' : 'crate', s.x, s.y)));
}
