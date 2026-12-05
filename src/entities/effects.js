import { rand } from '../core/geom.js';
import { Sfx } from '../audio/sfx.js';
import { Settings } from '../settings.js';
import { TILE } from '../world/map.js';

// How many particles to spawn, scaled by the Particles setting.
export const Quality = { k: 1 }; // lowered by Game.autoQuality on slow devices
export const pcount = n => Math.max(0, Math.round(n * Settings.num('particles') * Quality.k));

// Short-lived visual particles. Cheap: no collision.
export class Particle {
  constructor(x, y, vx, vy, life, color, size, gravity = 600, drag = 0) {
    Object.assign(this, { x, y, vx, vy, life, maxLife: life, color, size, gravity, drag });
  }
  update(dt) {
    this.vy += this.gravity * dt;
    if (this.drag) { const k = Math.exp(-this.drag * dt); this.vx *= k; this.vy *= k; }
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

// Glowing spark streak.
class Spark extends Particle {
  draw(ctx) {
    const k = Math.max(0, this.life / this.maxLife);
    ctx.strokeStyle = `rgba(255,${180 + 70 * k | 0},80,${k})`; ctx.lineWidth = this.size; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(this.x - this.vx * 0.03, this.y - this.vy * 0.03); ctx.stroke();
  }
}

// Soft puff that grows and fades; starts hot (fire) and cools to smoke.
export class Puff {
  constructor(x, y, vx, vy, r, life, hot = 0, gray = 110) {
    Object.assign(this, { x, y, vx, vy, r, life, max: life, hot, gray });
  }
  update(dt) {
    const k = Math.exp(-dt * 2.2);
    this.vx *= k; this.vy = this.vy * k - 25 * dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.r += dt * 22;
    this.life -= dt;
    if (this.life <= 0) this.dead = true;
  }
  draw(ctx) {
    const t = this.life / this.max;               // 1 -> 0
    const heat = Math.max(0, this.hot - (1 - t) * 3); // fades to smoke quickly
    let c;
    if (heat > 0.5) c = `rgba(255,${200 * heat | 0},60,${0.9 * t})`;
    else if (heat > 0) c = `rgba(${200 + 55 * heat | 0},${90 + 80 * heat | 0},40,${0.8 * t})`;
    else c = `rgba(${this.gray},${this.gray},${this.gray},${0.45 * t})`;
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2); ctx.fill();
  }
}

// Bouncing debris chunk (dirt / rock) with tile collision.
class Debris {
  constructor(x, y, vx, vy, color) {
    Object.assign(this, { x, y, vx, vy, color, life: 2 + Math.random() * 2, size: 2 + Math.random() * 4, rot: 0, spin: (Math.random() - 0.5) * 20 });
  }
  update(dt) {
    const map = this.game.map;
    this.vy += 1300 * dt;
    const nx = this.x + this.vx * dt, ny = this.y + this.vy * dt;
    if (map.isSolidAt(nx, this.y)) this.vx *= -0.4; else this.x = nx;
    const t = map.tileAt(Math.floor(this.x / map.ts), Math.floor(ny / map.ts));
    if (t === TILE.SOLID || (t === TILE.PLATFORM && this.vy > 0 && ny % map.ts < 8)) { this.vy *= -0.35; this.vx *= 0.6; } else this.y = ny;
    this.rot += this.spin * dt;
    this.life -= dt;
    if (this.life <= 0) this.dead = true;
  }
  draw(ctx) {
    ctx.save(); ctx.globalAlpha = Math.min(1, this.life);
    ctx.translate(this.x, this.y); ctx.rotate(this.rot);
    ctx.fillStyle = this.color; ctx.fillRect(-this.size / 2, -this.size / 2, this.size, this.size * 0.8);
    ctx.restore();
  }
}

// Expanding pressure ring.
class Shockwave {
  constructor(x, y, r) { Object.assign(this, { x, y, R: r, life: 0.35 }); }
  update(dt) { this.life -= dt; if (this.life <= 0) this.dead = true; }
  draw(ctx) {
    const t = 1 - this.life / 0.35;
    ctx.strokeStyle = `rgba(255,255,255,${0.6 * (1 - t)})`;
    ctx.lineWidth = 10 * (1 - t) + 1;
    ctx.beginPath(); ctx.arc(this.x, this.y, this.R * (0.2 + t * 1.1), 0, Math.PI * 2); ctx.stroke();
  }
}

// Bright star-shaped flash at a gun muzzle, lasts a couple of frames.
export class MuzzleFlash {
  // With an owner the flash stays glued to the barrel (crouching, walking, recoil).
  constructor(x, y, angle, size = 1, owner = null, offHand = false) { Object.assign(this, { x, y, angle, size, life: 0.07, owner, offHand }); }
  update(dt) { this.life -= dt; if (this.life <= 0) this.dead = true; }
  draw(ctx) {
    if (this.owner?.alive && this.owner.muzzle) { const m = this.owner.muzzle(this.offHand); this.x = m.x; this.y = m.y; this.angle = m.a; }
    const s = this.size * (0.8 + Math.random() * 0.4);
    ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.angle);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 34 * s);
    g.addColorStop(0, 'rgba(255,240,180,.9)'); g.addColorStop(1, 'rgba(255,150,30,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 34 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.moveTo(0, -5 * s); ctx.lineTo(26 * s, 0); ctx.lineTo(0, 4 * s); ctx.lineTo(6 * s, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(8 * s, -9 * s); ctx.lineTo(6 * s, 0); ctx.lineTo(8 * s, 9 * s); ctx.fill();
    ctx.restore();
  }
}

export function burst(game, x, y, color, n = 8, speed = 200, size = 3) {
  for (let i = 0; i < pcount(n); i++) {
    const a = Math.random() * Math.PI * 2, s = rand(speed * 0.3, speed);
    game.add(new Particle(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.2, 0.5), color, size));
  }
}

class Flash {
  constructor(x, y, r) { Object.assign(this, { x, y, r: r * 1.25, life: 0.22 }); }
  update(dt) { this.life -= dt; if (this.life <= 0) this.dead = true; }
  draw(ctx) {
    const k = this.life / 0.22;
    const g = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.r * 1.3);
    g.addColorStop(0, `rgba(255,255,230,${k})`); g.addColorStop(0.4, `rgba(255,190,70,${k * 0.8})`); g.addColorStop(1, 'rgba(255,120,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(this.x, this.y, this.r * 1.3, 0, Math.PI * 2); ctx.fill();
  }
}

// Area damage with line-of-sight check, plus a big satisfying blast.
export function explode(game, x, y, radius, damage, owner) {
  const map = game.map;
  game.add(new Flash(x, y, radius));
  game.add(new Shockwave(x, y, radius));
  Sfx.explosion(x, y);
  map.stampDecal(x, y, radius * 0.55, 'rgba(15,10,8,1)', 0.6);
  map.stampDecal(x, y, radius * 0.3, 'rgba(0,0,0,1)', 0.5);
  // fireball + smoke
  for (let i = 0; i < pcount(14); i++) {
    const a = Math.random() * Math.PI * 2, s = rand(40, 260);
    game.add(new Puff(x + Math.cos(a) * 10, y + Math.sin(a) * 10, Math.cos(a) * s, Math.sin(a) * s - 40, rand(10, 22), rand(0.6, 1.1), 1));
  }
  for (let i = 0; i < pcount(12); i++) {
    const a = Math.random() * Math.PI * 2, s = rand(20, 120);
    game.add(new Puff(x, y, Math.cos(a) * s, Math.sin(a) * s - 60, rand(14, 26), rand(1.6, 3.2), 0, 70 + Math.random() * 60 | 0));
  }
  // sparks + debris
  for (let i = 0; i < pcount(30); i++) {
    const a = Math.random() * Math.PI * 2, s = rand(200, 700);
    game.add(new Spark(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.3, 0.7), '#fff', 2, 500, 2));
  }
  const dirt = map.theme.dirt;
  for (let i = 0; i < pcount(18); i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, s = rand(200, 600);
    game.add(new Debris(x, y, Math.cos(a) * s, Math.sin(a) * s, i % 3 ? dirt[i % dirt.length] : map.theme.rock));
  }
  // camera: shake + flash + ear ringing if close to the player
  const p = game.player;
  const dp = Math.hypot(p.x - x, p.y - y);
  const near = Math.max(0, 1 - dp / 700);
  game.camera.shake = Math.max(game.camera.shake, 10 + 30 * near);
  game.flash = Math.max(game.flash || 0, 0.6 * near);
  if (dp < radius * 1.6 && p.alive) Sfx.tinnitus(1 - dp / (radius * 1.6));
  game.hitstop = Math.max(game.hitstop || 0, 0.05 * near);

  if (game.authority === false) return; // online clients: visuals only
  game.net?.emit('boom', { x: x | 0, y: y | 0, r: radius });
  for (const e of game.entities) if (e.hitT && !e.dead && Math.hypot(e.cx - x, e.cy - y) < radius + 10) e.hurt(damage * 1.5 + 30, owner);
  for (const s of game.soldiers) {
    if (!s.alive) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d > radius) continue;
    // Check cover from a point nudged toward the target, so a blast on the floor
    // under your feet (rocket point-blank) can't hide behind the floor tile itself.
    const ox = x + (s.x - x) / (d || 1) * Math.min(14, d), oy = y + (s.y - y) / (d || 1) * Math.min(14, d);
    if (d > 45 && map.raycast(ox, oy, s.x, s.y)) continue;
    const nx = (s.x - x) / (d || 1), ny = (s.y - y) / (d || 1);
    const k = (1 - d / radius) * 700;
    s.vx += nx * k; s.vy += ny * k - 200;
    // full damage in the blast core (a rocket at your own feet kills you), falling off outside it
    s.damage(damage * (d < 55 ? 1 : 1 - (d - 55) / radius * 0.7), owner, 'grenade', nx, ny);
  }
}
