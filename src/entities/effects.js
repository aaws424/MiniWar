import { rand } from '../core/geom.js';

// Short-lived visual particles. Cheap: no collision.
export class Particle {
  constructor(x, y, vx, vy, life, color, size, gravity = 600) {
    Object.assign(this, { x, y, vx, vy, life, maxLife: life, color, size, gravity });
  }
  update(dt) {
    this.vy += this.gravity * dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.life -= dt;
    if (this.life <= 0) this.dead = true;
  }
  draw(ctx) {
    ctx.globalAlpha = Math.max(0, this.life / this.maxLife);
    ctx.fillStyle = this.color;
    ctx.fillRect(this.x - this.size / 2, this.y - this.size / 2, this.size, this.size);
    ctx.globalAlpha = 1;
  }
}

export function burst(game, x, y, color, n = 8, speed = 200, size = 3) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = rand(speed * 0.3, speed);
    game.add(new Particle(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.2, 0.5), color, size));
  }
}

class Flash {
  constructor(x, y, r) { Object.assign(this, { x, y, r, life: 0.25 }); }
  update(dt) { this.life -= dt; if (this.life <= 0) this.dead = true; }
  draw(ctx) {
    const k = this.life / 0.25;
    ctx.fillStyle = `rgba(255,200,80,${k * 0.8})`;
    ctx.beginPath(); ctx.arc(this.x, this.y, this.r * (1.2 - k * 0.4), 0, Math.PI * 2); ctx.fill();
  }
}

// Area damage with line-of-sight check, plus visuals.
export function explode(game, x, y, radius, damage, owner) {
  game.add(new Flash(x, y, radius));
  burst(game, x, y, '#ffa030', 24, 420, 4);
  burst(game, x, y, '#555', 14, 250, 6);
  game.camera.shake = Math.max(game.camera.shake, 18);
  for (const s of game.soldiers) {
    if (!s.alive) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d > radius) continue;
    if (game.map.raycast(x, y, s.x, s.y)) continue;
    s.damage(damage * (1 - d / radius * 0.7), owner, 'grenade');
    const k = (1 - d / radius) * 600;
    s.vx += ((s.x - x) / (d || 1)) * k;
    s.vy += ((s.y - y) / (d || 1)) * k - 150;
  }
}
