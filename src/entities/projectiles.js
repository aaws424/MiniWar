import { segmentBox } from '../core/geom.js';
import { burst, explode } from './effects.js';
import { GRENADE } from '../weapons/weapons.js';
import { TILE } from '../world/map.js';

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
      const t = segmentBox(this.x, this.y, nx, ny, s.x, s.y, s.w / 2, s.h / 2);
      if (t !== null && t < hitT) { hitT = t; hitSoldier = s; }
    }
    this.px = this.x; this.py = this.y;
    const ex = this.x + (nx - this.x) * hitT, ey = this.y + (ny - this.y) * hitT;
    this.travelled += Math.hypot(ex - this.x, ey - this.y);
    this.x = ex; this.y = ey;
    if (hitSoldier) {
      // Headshots do double damage.
      const head = ey < hitSoldier.y - hitSoldier.h * 0.2;
      hitSoldier.damage(this.damage * (head ? 2 : 1), this.owner, head ? 'headshot' : 'shot');
      burst(game, ex, ey, '#c22', 6, 160);
      this.dead = true;
    } else if (hitT < 1) {
      burst(game, ex, ey, '#cba', 4, 120, 2);
      this.dead = true;
    }
    if (this.travelled > this.range) this.dead = true;
  }
  draw(ctx) {
    ctx.strokeStyle = 'rgba(255,240,150,.9)';
    ctx.lineWidth = 2;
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
    if (map.isSolidAt(nx, this.y)) { this.vx *= -0.5; } else this.x = nx;
    const ny = this.y + this.vy * dt;
    const tile = map.tileAt(Math.floor(this.x / map.ts), Math.floor(ny / map.ts));
    const onPlatform = tile === TILE.PLATFORM && this.vy > 0 && (ny % map.ts) < 10;
    if (tile === TILE.SOLID || onPlatform) { this.vy *= -0.4; this.vx *= 0.7; } else this.y = ny;
    this.fuse -= dt;
    if (this.fuse <= 0) {
      this.dead = true;
      explode(this.game, this.x, this.y, GRENADE.radius, GRENADE.damage, this.owner);
    }
  }
  draw(ctx) {
    ctx.fillStyle = '#3c5a2a';
    ctx.beginPath(); ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2); ctx.fill();
    if (Math.floor(this.fuse * 6) % 2 === 0) {
      ctx.fillStyle = '#f33';
      ctx.beginPath(); ctx.arc(this.x, this.y - 4, 2, 0, Math.PI * 2); ctx.fill();
    }
  }
}
