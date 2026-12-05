import { segmentBox } from '../core/geom.js';
import { burst, explode } from './effects.js';
import { GRENADE } from '../weapons/weapons.js';
import { TILE } from '../world/map.js';
import { Sfx } from '../audio/sfx.js';

export class Bullet {
  constructor(owner, x, y, angle, w) {
    this.owner = owner;
    this.x = x; this.y = y;
    this.vx = Math.cos(angle) * w.speed; this.vy = Math.sin(angle) * w.speed;
    this.damage = w.damage;
    this.range = w.range;
    this.travelled = 0;
    this.px = x; this.py = y;
  }
  update(dt) {
    const { game } = this;
    const nx = this.x + this.vx * dt, ny = this.y + this.vy * dt;
    let hitT = 1, hitSoldier = null;
    const wall = game.map.raycast(this.x, this.y, nx, ny, 3);
    if (wall) hitT = Math.hypot(wall.x - this.x, wall.y - this.y) / Math.hypot(nx - this.x, ny - this.y);
    for (const s of game.soldiers) {
      if (!s.alive || s === this.owner) continue;
      const t = segmentBox(this.x, this.y, nx, ny, s.x, s.y + s.crouchOff / 2, s.w / 2, s.h / 2 - s.crouchOff / 2);
      if (t !== null && t < hitT) { hitT = t; hitSoldier = s; }
    }
    let hitProp = null;
    for (const e of game.entities) {
      if (!e.hitT || e.dead) continue;
      const t = e.hitT(this.x, this.y, nx, ny);
      if (t !== null && t < hitT) { hitT = t; hitProp = e; hitSoldier = null; }
    }
    this.px = this.x; this.py = this.y;
    const ex = this.x + (nx - this.x) * hitT, ey = this.y + (ny - this.y) * hitT;
    this.travelled += Math.hypot(ex - this.x, ey - this.y);
    this.x = ex; this.y = ey;
    if (hitSoldier) {
      // Headshots do double damage.
      const head = ey < hitSoldier.y - hitSoldier.h * 0.2;
      const sp = Math.hypot(this.vx, this.vy);
      hitSoldier.damage(this.damage * (head ? 2 : 1), this.owner, head ? 'headshot' : 'shot', this.vx / sp, this.vy / sp);
      Sfx.hit(ex, ey);
      if (this.owner && this.owner === game.player && hitSoldier !== game.player) { Sfx.hitMarker(head); }
      this.dead = true;
    } else if (hitProp) {
      hitProp.hurt(this.damage, this.owner);
      burst(game, ex, ey, hitProp.kind === 'barrel' ? '#e8c070' : '#9a6b3c', 4, 140, 2);
      Sfx.ricochet?.(ex, ey);
      this.dead = true;
    } else if (hitT < 1) {
      burst(game, ex, ey, '#cba', 4, 120, 2);
      if (Math.random() < 0.3) Sfx.ricochet(ex, ey);
      game.map.stampDecal(ex, ey, 2.5, 'rgba(0,0,0,1)', 0.5);
      this.dead = true;
    }
    if (this.travelled > this.range) this.dead = true;
  }
  draw(ctx) {
    const g = ctx.createLinearGradient(this.px, this.py, this.x, this.y);
    g.addColorStop(0, 'rgba(255,220,120,0)'); g.addColorStop(1, 'rgba(255,250,210,1)');
    ctx.strokeStyle = g; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(this.px, this.py); ctx.lineTo(this.x, this.y); ctx.stroke();
  }
}

export class Grenade {
  constructor(owner, x, y, angle, power = 1) {
    this.owner = owner;
    this.x = x; this.y = y;
    this.vx = Math.cos(angle) * GRENADE.throwSpeed * power + owner.vx * 0.5;
    this.vy = Math.sin(angle) * GRENADE.throwSpeed * power + owner.vy * 0.5;
    this.fuse = GRENADE.fuse;
    this.r = 5;
  }
  update(dt) {
    const map = this.game.map;
    this.vy += 1100 * dt;
    // Axis-separated bounce against solid tiles and platforms.
    const nx = this.x + this.vx * dt;
    if (map.isSolidAt(nx, this.y)) { this.vx *= -0.5; if (Math.abs(this.vx) > 60) Sfx.bounce(this.x, this.y); } else this.x = nx;
    const ny = this.y + this.vy * dt;
    const tile = map.tileAt(Math.floor(this.x / map.ts), Math.floor(ny / map.ts));
    const onPlatform = tile === TILE.PLATFORM && this.vy > 0 && (ny % map.ts) < 10;
    if (tile === TILE.SOLID || onPlatform) { if (this.vy > 150) Sfx.bounce(this.x, this.y); this.vy *= -0.4; this.vx *= 0.7; } else this.y = ny;
    this.fuse -= dt;
    if (this.fuse <= 0) {
      this.dead = true;
      explode(this.game, this.x, this.y, GRENADE.radius, GRENADE.damage, this.owner);
    }
  }
  draw(ctx) {
    ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.x * 0.08);
    ctx.fillStyle = '#3c5a2a'; ctx.beginPath(); ctx.ellipse(0, 0, 5, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(-5, -1, 10, 1.5); ctx.fillRect(-0.75, -6, 1.5, 12);
    ctx.fillStyle = '#999'; ctx.fillRect(-2, -9, 4, 3);
    ctx.restore();
    if (Math.floor(this.fuse * (this.fuse < 0.8 ? 12 : 5)) % 2 === 0) {
      ctx.fillStyle = '#f33';
      ctx.beginPath(); ctx.arc(this.x, this.y - 9, 2, 0, Math.PI * 2); ctx.fill();
    }
  }
}
