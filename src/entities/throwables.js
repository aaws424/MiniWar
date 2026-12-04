import { TILE } from '../world/map.js';
import { Sfx } from '../audio/sfx.js';
import { explode, Puff, Particle, pcount } from './effects.js';
import { segmentBox } from '../core/geom.js';
import { THROW_ART } from '../weapons/gunArt.js';
import { GRENADE } from '../weapons/weapons.js';

// All new projectile / area entities. Each has update(dt)/draw(ctx).
// `game.authority` is false on online clients: they show visuals only,
// damage is decided by the host.

const rand = (a, b) => a + Math.random() * (b - a);

// Shared bouncy physics for thrown objects. Returns 'wall' | 'floor' | null on contact.
function bouncePhysics(o, dt, gravity = 1100, bounce = 0.4) {
  const map = o.game.map;
  o.vy += gravity * dt;
  let hit = null;
  const nx = o.x + o.vx * dt;
  if (map.isSolidAt(nx, o.y)) { hit = 'wall'; o.vx *= -bounce; } else o.x = nx;
  const ny = o.y + o.vy * dt;
  const tile = map.tileAt(Math.floor(o.x / map.ts), Math.floor(ny / map.ts));
  const onPlat = tile === TILE.PLATFORM && o.vy > 0 && (ny % map.ts) < 10;
  if (tile === TILE.SOLID || onPlat) { hit = hit || (o.vy > 0 ? 'floor' : 'wall'); o.vy *= -bounce; o.vx *= 0.7; } else o.y = ny;
  return hit;
}

// ---------- Throwable grenades: frag / smoke / toxic ----------
export class Thrown {
  constructor(kind, owner, x, y, angle, power = 1) {
    this.kind = kind; this.owner = owner;
    this.x = x; this.y = y;
    this.vx = Math.cos(angle) * GRENADE.throwSpeed * power + owner.vx * 0.5;
    this.vy = Math.sin(angle) * GRENADE.throwSpeed * power + owner.vy * 0.5;
    this.fuse = kind === 'frag' ? GRENADE.fuse : kind === 'emp' ? 1.5 : 1.6;
    this.rot = 0;
  }
  update(dt) {
    const hit = bouncePhysics(this, dt);
    if (hit && Math.hypot(this.vx, this.vy) > 80) Sfx.bounce(this.x, this.y);
    this.rot += this.vx * dt * 0.08;
    this.fuse -= dt;
    if (this.fuse <= 0) {
      this.dead = true;
      const g = this.game;
      if (this.kind === 'frag') explode(g, this.x, this.y, GRENADE.radius, GRENADE.damage, this.owner);
      else if (this.kind === 'smoke') { g.add(new SmokeCloud(this.x, this.y)); Sfx.hiss(this.x, this.y, 2.5); }
      else if (this.kind === 'emp') empBlast(g, this.x, this.y, 150, 4.5, 8, this.owner);
      else if (this.kind === 'toxic') { g.add(new GasCloud(this.x, this.y, this.owner)); Sfx.hiss(this.x, this.y, 2); }
    }
  }
  draw(ctx) {
    ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.rot);
    THROW_ART[this.kind](ctx);
    ctx.restore();
    if (this.kind === 'frag' && Math.floor(this.fuse * (this.fuse < 0.8 ? 12 : 5)) % 2 === 0) {
      ctx.fillStyle = '#f33'; ctx.beginPath(); ctx.arc(this.x, this.y - 9, 2, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// Thick smoke that blocks bots' vision and hides everyone inside.
export class SmokeCloud {
  constructor(x, y) {
    Object.assign(this, { x, y, life: 11, R: 30, maxR: 125 });
    this.puffs = [];
    for (let i = 0; i < 26; i++) this.puffs.push({ a: Math.random() * 6.28, d: Math.random(), r: rand(22, 42), s: rand(-0.3, 0.3), g: 120 + Math.random() * 50 | 0 });
  }
  get radius() { return this.R; }
  update(dt) {
    this.life -= dt;
    this.R += (this.maxR - this.R) * (1 - Math.exp(-dt * 1.5));
    for (const p of this.puffs) p.a += p.s * dt;
    if (this.life <= 0) this.dead = true;
  }
  // Does the segment pass through this cloud?
  blocks(x0, y0, x1, y1) {
    if (this.life < 1.5) return false;
    const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((this.x - x0) * dx + (this.y - y0) * dy) / L));
    return Math.hypot(x0 + dx * t - this.x, y0 + dy * t - this.y) < this.R * 0.75;
  }
  draw(ctx) {
    const a = Math.min(1, this.life / 2) * Math.min(1, (11 - this.life) * 2 + 0.3);
    for (const p of this.puffs) {
      const px = this.x + Math.cos(p.a) * p.d * this.R, py = this.y - 10 + Math.sin(p.a) * p.d * this.R * 0.6;
      ctx.fillStyle = `rgba(${p.g},${p.g},${p.g + 5},${0.55 * a})`;
      ctx.beginPath(); ctx.arc(px, py, p.r * (this.R / this.maxR) + 8, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// Poison gas: damages anyone inside over time.
export class GasCloud {
  constructor(x, y, owner) {
    Object.assign(this, { x, y, owner, life: 8, R: 20, maxR: 105, tick: 0 });
    this.puffs = [];
    for (let i = 0; i < 20; i++) this.puffs.push({ a: Math.random() * 6.28, d: Math.random(), r: rand(18, 34), s: rand(-0.4, 0.4) });
  }
  update(dt) {
    this.life -= dt;
    this.R += (this.maxR - this.R) * (1 - Math.exp(-dt * 1.8));
    for (const p of this.puffs) p.a += p.s * dt;
    this.tick -= dt;
    if (this.tick <= 0 && this.game.authority) {
      this.tick = 0.25;
      for (const s of this.game.soldiers) {
        if (!s.alive || Math.hypot(s.x - this.x, s.y - this.y) > this.R) continue;
        s.damage(4, this.owner, 'toxic', 0, -1);
        if (Math.random() < 0.3) Sfx.cough(s.x, s.y, s.voice);
      }
    }
    if (this.life <= 0) this.dead = true;
  }
  draw(ctx) {
    const a = Math.min(1, this.life / 1.5);
    for (const p of this.puffs) {
      const px = this.x + Math.cos(p.a) * p.d * this.R, py = this.y - 8 + Math.sin(p.a) * p.d * this.R * 0.6;
      ctx.fillStyle = `rgba(120,200,60,${0.28 * a})`;
      ctx.beginPath(); ctx.arc(px, py, p.r * (this.R / this.maxR) + 6, 0, Math.PI * 2); ctx.fill();
    }
    if (Math.random() < 0.3) this.game.add(new Particle(this.x + rand(-this.R, this.R) * 0.7, this.y + rand(-20, 20), 0, -20, 1, 'rgba(180,255,90,.6)', 3, -10));
  }
}

// ---------- Molotov: shatters on impact and spreads fire on the ground ----------
export class Molotov {
  constructor(owner, x, y, angle) {
    this.owner = owner; this.x = x; this.y = y; this.rot = 0;
    this.vx = Math.cos(angle) * 620 + owner.vx * 0.5;
    this.vy = Math.sin(angle) * 620 + owner.vy * 0.5;
    this.armed = 0.08;
  }
  update(dt) {
    this.armed -= dt;
    const hit = bouncePhysics(this, dt, 1100, 0.2);
    this.rot += dt * 10;
    if (Math.random() < 0.5) this.game.add(new Particle(this.x, this.y - 10, rand(-20, 20), -40, 0.3, '#ffb030', 3, -60));
    let hitSoldier = false;
    for (const s of this.game.soldiers) if (s.alive && s !== this.owner && Math.abs(s.x - this.x) < 12 && Math.abs(s.y - this.y) < 22) hitSoldier = true;
    if ((hit || hitSoldier) && this.armed <= 0) this.shatter();
  }
  shatter() {
    this.dead = true;
    const g = this.game;
    Sfx.glass(this.x, this.y);
    Sfx.whoosh(this.x, this.y);
    for (let i = 0; i < pcount(14); i++) g.add(new Particle(this.x, this.y, rand(-200, 200), rand(-250, -50), 0.5, 'rgba(200,230,200,.8)', 2, 900));
    // drop flames along the floor beneath the impact, spreading sideways
    for (let i = -4; i <= 4; i++) g.add(new Fire(this.x + i * 16 + rand(-5, 5), this.y - 6, this.owner, 6 + Math.random() * 1.5));
    g.add(new Puff(this.x, this.y, 0, -60, 26, 0.6, 1));
  }
  draw(ctx) {
    ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.rot); THROW_ART.molotov(ctx); ctx.restore();
  }
}

// A single flame that falls to the floor and burns there.
export class Fire {
  constructor(x, y, owner, life = 6) {
    Object.assign(this, { x, y, owner, life, max: life, vy: 0, tick: Math.random() * 0.3, settled: false });
    this.seed = Math.random() * 10;
  }
  update(dt) {
    const map = this.game.map;
    if (!this.settled) {
      this.vy += 900 * dt;
      const ny = this.y + this.vy * dt;
      const t = map.tileAt(Math.floor(this.x / map.ts), Math.floor((ny + 2) / map.ts));
      if (t === TILE.SOLID || t === TILE.PLATFORM) { this.settled = true; this.y = Math.floor((ny + 2) / map.ts) * map.ts - 2; }
      else this.y = ny;
      if (map.isSolidAt(this.x, this.y)) this.dead = true;
      if (this.y > map.height) this.dead = true;
    }
    this.life -= dt;
    this.tick -= dt;
    if (this.tick <= 0) {
      this.tick = 0.2;
      if (this.game.authority) for (const s of this.game.soldiers) {
        if (s.alive && Math.abs(s.x - this.x) < 16 && s.y + 20 > this.y - 26 && s.y - 20 < this.y) s.damage(5, this.owner, 'fire', 0, -1);
      }
      if (Math.random() < 0.6) this.game.add(new Puff(this.x, this.y - 20, rand(-10, 10), -40, 6, 1.4, 0, 60));
      if (this.settled && Math.random() < 0.15) this.game.map.stampDecal(this.x, this.y + 4, 10, 'rgba(10,8,5,1)', 0.25);
    }
    if (this.life <= 0) this.dead = true;
  }
  draw(ctx) {
    const k = Math.min(1, this.life / 1.2, (this.max - this.life) * 4);
    const t = this.game.time * 12 + this.seed;
    const h = (22 + Math.sin(t) * 5 + Math.sin(t * 2.3) * 3) * k;
    const w = 10 * k;
    const g = ctx.createLinearGradient(0, this.y, 0, this.y - h);
    g.addColorStop(0, 'rgba(255,240,170,.95)'); g.addColorStop(0.35, 'rgba(255,150,30,.9)'); g.addColorStop(1, 'rgba(200,40,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(this.x - w, this.y);
    ctx.quadraticCurveTo(this.x - w * 0.9 + Math.sin(t) * 3, this.y - h * 0.6, this.x + Math.sin(t * 1.7) * 4, this.y - h);
    ctx.quadraticCurveTo(this.x + w * 0.9 + Math.cos(t) * 3, this.y - h * 0.6, this.x + w, this.y);
    ctx.fill();
    // ground glow
    const gl = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, 34);
    gl.addColorStop(0, `rgba(255,140,30,${0.3 * k})`); gl.addColorStop(1, 'rgba(255,100,0,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(this.x, this.y, 34, 0, Math.PI * 2); ctx.fill();
  }
}

// ---------- Throwing knife: fast, spins, sticks in walls ----------
export class ThrownKnife {
  constructor(owner, x, y, angle) {
    this.owner = owner; this.x = x; this.y = y;
    this.vx = Math.cos(angle) * 950 + owner.vx * 0.3;
    this.vy = Math.sin(angle) * 950 + owner.vy * 0.3;
    this.rot = angle; this.stuck = 0; this.life = 6;
  }
  update(dt) {
    const g = this.game;
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }
    if (this.stuck) return;
    this.vy += 500 * dt;
    const nx = this.x + this.vx * dt, ny = this.y + this.vy * dt;
    for (const s of g.soldiers) {
      if (!s.alive || s === this.owner) continue;
      if (segmentBox(this.x, this.y, nx, ny, s.x, s.y + s.crouchOff / 2, s.w / 2, s.h / 2 - s.crouchOff / 2) !== null) {
        const sp = Math.hypot(this.vx, this.vy);
        const head = ny < s.y - s.h * 0.2;
        if (g.authority) s.damage(999, this.owner, head ? 'headshot' : 'knife', this.vx / sp, this.vy / sp);
        Sfx.stab(s.x, s.y);
        this.dead = true; return;
      }
    }
    const wall = g.map.raycast(this.x, this.y, nx, ny, 3);
    if (wall) { this.x = wall.x; this.y = wall.y; this.stuck = 1; this.life = 4; Sfx.thunk(this.x, this.y); return; }
    this.x = nx; this.y = ny;
    this.rot += dt * 25;
  }
  draw(ctx) {
    ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.stuck ? Math.atan2(this.vy, this.vx) : this.rot);
    ctx.globalAlpha = Math.min(1, this.life);
    THROW_ART.knife(ctx); ctx.restore();
  }
}

// ---------- Rocket: straight, smoky, explodes on contact ----------
export class Rocket {
  constructor(owner, x, y, angle, def) {
    this.owner = owner; this.x = x; this.y = y; this.angle = angle;
    this.speed = def.speed * 0.5; this.max = def.speed; this.def = def; this.life = 4;
    this.vx = Math.cos(angle) * this.speed; this.vy = Math.sin(angle) * this.speed;
  }
  update(dt) {
    const g = this.game;
    this.speed = Math.min(this.max, this.speed + 1800 * dt);
    this.vx = Math.cos(this.angle) * this.speed; this.vy = Math.sin(this.angle) * this.speed + 0;
    const nx = this.x + this.vx * dt, ny = this.y + this.vy * dt;
    let boom = !!g.map.raycast(this.x, this.y, nx, ny, 3);
    for (const s of g.soldiers) if (s.alive && s !== this.owner && segmentBox(this.x, this.y, nx, ny, s.x, s.y + s.crouchOff / 2, s.w / 2, s.h / 2 - s.crouchOff / 2) !== null) boom = true;
    this.x = nx; this.y = ny;
    this.life -= dt;
    g.add(new Puff(this.x - Math.cos(this.angle) * 14, this.y - Math.sin(this.angle) * 14, rand(-15, 15), rand(-15, 15), 5, 0.9, 0.6, 150));
    if (boom || this.life <= 0 || this.y > g.map.height) {
      this.dead = true;
      explode(g, this.x - Math.cos(this.angle) * 6, this.y - Math.sin(this.angle) * 6, this.def.radius, this.def.damage, this.owner);
    }
  }
  draw(ctx) {
    ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.angle);
    ctx.fillStyle = '#5b6a3a'; ctx.fillRect(-12, -3, 18, 6);
    ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(6, -3); ctx.lineTo(13, 0); ctx.lineTo(6, 3); ctx.fill();
    ctx.fillStyle = '#333'; ctx.fillRect(-14, -5, 4, 10);
    const f = 10 + Math.random() * 10;
    const gr = ctx.createLinearGradient(-14, 0, -14 - f, 0);
    gr.addColorStop(0, '#fff6c0'); gr.addColorStop(1, 'rgba(255,100,0,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(-14, -3); ctx.lineTo(-14 - f, 0); ctx.lineTo(-14, 3); ctx.fill();
    ctx.restore();
  }
}

// ---------- Kamikaze drone: steered by its owner's aim, fire to detonate ----------
export class Drone {
  constructor(owner, x, y, angle) {
    this.owner = owner; this.x = x; this.y = y; this.angle = angle;
    this.speed = 290; this.life = 10; this.armed = 0.4;
    this.prevG = true;
    this.vx = Math.cos(angle) * this.speed; this.vy = Math.sin(angle) * this.speed;
    this.prevFire = true;
  }
  update(dt) {
    const g = this.game, o = this.owner;
    this.life -= dt; this.armed -= dt;
    // steer toward owner's aim direction (aim is measured from the drone for the player)
    const target = o.alive ? o.intent.aim : this.angle;
    let d = (target - this.angle) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
    this.angle += Math.max(-6.5 * dt, Math.min(6.5 * dt, d)); // turns faster = tighter control
    this.vx = Math.cos(this.angle) * this.speed; this.vy = Math.sin(this.angle) * this.speed;
    const nx = this.x + this.vx * dt, ny = this.y + this.vy * dt;
    let boom = !!g.map.raycast(this.x, this.y, nx, ny, 3) && this.armed <= 0;
    if (g.map.isSolidAt(nx, ny)) boom = true;
    for (const s of g.soldiers) if (s.alive && s !== o && Math.abs(s.x - nx) < 18 && Math.abs(s.y - ny) < 26) boom = true;
    // Detonate: tap the grenade button / G (or click on PC). On touch the aim stick
    // steers the drone, so pushing it to the edge must NOT blow it up.
    const fire = o.intent.fire && !o.controller?.usingTouch, gb = !!o.intent.grenadeHold;
    if (((fire && !this.prevFire) || (gb && !this.prevG)) && this.armed <= 0) boom = true;
    this.prevFire = fire; this.prevG = gb;
    if (!o.alive || this.life <= 0) boom = true;
    this.x = nx; this.y = ny;
    Sfx.drone(this, true, this.x, this.y);
    if (boom) this.detonate();
  }
  detonate() {
    this.dead = true;
    Sfx.drone(this, false, this.x, this.y);
    explode(this.game, this.x, this.y, 105, 115, this.owner);
    if (this.owner.arsenal.drone === this) this.owner.arsenal.drone = null;
  }
  draw(ctx) {
    const t = this.game.time;
    ctx.save(); ctx.translate(this.x, this.y);
    ctx.rotate(Math.max(-0.5, Math.min(0.5, Math.cos(this.angle) * 0 + this.vx / 1500)));
    ctx.fillStyle = '#3d444c'; ctx.fillRect(-12, -1.5, 24, 3);
    ctx.fillStyle = '#555c66'; ctx.beginPath(); ctx.ellipse(0, 1, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a2f35'; ctx.fillRect(-4, 4, 8, 4);
    ctx.fillStyle = Math.sin(t * 20) > 0 ? '#ff3030' : '#600'; ctx.beginPath(); ctx.arc(0, 0, 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(200,200,200,.45)';
    for (const px of [-12, 12]) { ctx.beginPath(); ctx.ellipse(px, -3, 8 * Math.abs(Math.sin(t * 50 + px)), 1.5, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    if (this.owner === this.game.player) {
      ctx.strokeStyle = 'rgba(255,60,60,.5)'; ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.arc(this.x, this.y, 105, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
  }
}

// Where a throwable will go if thrown now at `aim`: list of points for the dotted arc.
const THROW_PHYS = { knife: [950, 0.3, 500], molotov: [620, 0.5, 1100], sticky: [600, 0.5, 1100] };
export function predictThrow(kind, owner, aim) {
  const map = owner.game.map;
  const [speed, carry, grav] = THROW_PHYS[kind] ?? [GRENADE.throwSpeed, 0.5, 1100];
  let x = owner.eyeX, y = owner.eyeY;
  let vx = Math.cos(aim) * speed + owner.vx * carry, vy = Math.sin(aim) * speed + owner.vy * carry;
  const pts = [], dt = 1 / 60;
  for (let i = 0; i < 110; i++) {
    vy += grav * dt;
    const nx = x + vx * dt, ny = y + vy * dt;
    const hit = map.raycast(x, y, nx, ny, 2);
    if (hit) { pts.push({ x: hit.x, y: hit.y, end: true }); break; }
    x = nx; y = ny;
    if (i % 3 === 0) pts.push({ x, y });
  }
  return pts;
}

// ---------- Grenade launcher shell: bounces, explodes on a soldier or after 1.4s ----------
export class LauncherGrenade {
  constructor(owner, x, y, angle, def) {
    this.owner = owner; this.def = def; this.x = x; this.y = y; this.fuse = 1.4; this.rot = 0;
    this.vx = Math.cos(angle) * def.speed + (owner.vx ?? 0) * 0.3; this.vy = Math.sin(angle) * def.speed + (owner.vy ?? 0) * 0.3;
  }
  update(dt) {
    const g = this.game;
    const hit = bouncePhysics(this, dt, 1000, 0.45);
    if (hit && Math.hypot(this.vx, this.vy) > 80) Sfx.bounce(this.x, this.y);
    this.rot += dt * 14; this.fuse -= dt;
    let boom = this.fuse <= 0 || this.y > g.map.height;
    for (const s of g.soldiers) if (s.alive && s !== this.owner && Math.abs(s.x - this.x) < 14 && Math.abs(s.y - this.y) < 24) boom = true;
    if (boom && g.authority) { this.dead = true; explode(g, this.x, this.y - 4, this.def.radius, this.def.damage, this.owner); }
    if (Math.random() < 0.5) g.add(new Puff(this.x, this.y, rand(-10, 10), rand(-10, 10), 3, 0.5, 0.5, 120));
  }
  draw(ctx) {
    ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.rot);
    ctx.fillStyle = '#6a7a3a'; ctx.beginPath(); ctx.ellipse(0, 0, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9a227'; ctx.fillRect(-2, -4, 2, 8);
    ctx.restore();
  }
}

// ---------- Flamethrower jet: short-lived fireball that burns what it touches ----------
export class Flame {
  constructor(owner, x, y, angle, def) {
    this.owner = owner; this.x = x; this.y = y; this.life = def.range / def.speed; this.max = this.life;
    const sp = def.speed * (0.85 + Math.random() * 0.3);
    this.vx = Math.cos(angle) * sp + (owner.vx ?? 0) * 0.5; this.vy = Math.sin(angle) * sp + (owner.vy ?? 0) * 0.5;
    this.dmg = def.damage; this.hit = new Set(); this.seed = Math.random() * 6;
  }
  update(dt) {
    const g = this.game;
    this.vy -= 60 * dt; // hot air rises a bit
    const nx = this.x + this.vx * dt, ny = this.y + this.vy * dt;
    if (g.map.isSolidAt(nx, ny)) {
      this.vx *= -0.2; this.vy *= -0.2; this.life = Math.min(this.life, 0.12);
      if (g.authority && Math.random() < 0.04) g.add(new Fire(this.x, this.y, this.owner, 2.5));
    } else { this.x = nx; this.y = ny; }
    this.vx *= Math.exp(-dt * 1.5); this.vy *= Math.exp(-dt * 1.5);
    if (g.authority) for (const s of g.soldiers) {
      if (!s.alive || s === this.owner || this.hit.has(s)) continue;
      if (Math.abs(s.x - this.x) < 16 && Math.abs(s.y - this.y) < 26) { this.hit.add(s); s.damage(this.dmg, this.owner, 'fire', Math.sign(this.vx), -0.3); }
    }
    if ((this.life -= dt) <= 0) this.dead = true;
  }
  draw(ctx) {
    const k = 1 - this.life / this.max, r = 4 + k * 16;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, r);
    gr.addColorStop(0, `rgba(255,240,180,${0.8 - k * 0.6})`); gr.addColorStop(0.5, `rgba(255,120,20,${0.6 - k * 0.45})`); gr.addColorStop(1, 'rgba(160,30,0,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(this.x, this.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

// ---------- EMP: knocks out jetpacks in a radius for a few seconds ----------
export function empBlast(g, x, y, r, secs, dmg, owner, fromNet = false) {
  g.add(new EmpFx(x, y, r));
  Sfx.zap?.(x, y);
  if (!fromNet) g.net?.emit('emp', { x: x | 0, y: y | 0, r });
  if (!g.authority) return;
  for (const s of g.soldiers) {
    if (!s.alive || Math.hypot(s.x - x, s.y - y) > r) continue;
    if (owner && s !== owner && s.team !== null && s.team === owner.team) continue;
    s.empT = Math.max(s.empT || 0, s === owner ? secs * 0.5 : secs);
    if (s !== owner && dmg) s.damage(dmg, owner, 'emp', 0, -1);
  }
}
export class EmpFx {
  constructor(x, y, r) { this.x = x; this.y = y; this.r = r; this.life = 0.5; }
  update(dt) { if ((this.life -= dt) <= 0) this.dead = true; }
  draw(ctx) {
    const k = 1 - this.life / 0.5;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(120,200,255,${1 - k})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(this.x, this.y, this.r * (0.3 + k * 0.7), 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = `rgba(220,240,255,${0.9 - k})`; ctx.lineWidth = 1.5;
    for (let i = 0; i < 7; i++) zigzag(ctx, this.x, this.y, Math.random() * Math.PI * 2, this.r * (0.4 + Math.random() * 0.6));
    ctx.restore();
  }
}
export function zigzag(ctx, x, y, a, len) {
  ctx.beginPath(); ctx.moveTo(x, y);
  for (let d = 12; d < len; d += 12) ctx.lineTo(x + Math.cos(a) * d + (Math.random() - 0.5) * 12, y + Math.sin(a) * d + (Math.random() - 0.5) * 12);
  ctx.stroke();
}
// EMP gun shot: a crackling ball of lightning.
export class EmpBall {
  constructor(owner, x, y, angle, def) {
    this.owner = owner; this.x = x; this.y = y; this.life = def.range / def.speed; this.dmg = def.damage;
    this.vx = Math.cos(angle) * def.speed; this.vy = Math.sin(angle) * def.speed;
  }
  update(dt) {
    const g = this.game;
    const nx = this.x + this.vx * dt, ny = this.y + this.vy * dt;
    let boom = g.map.isSolidAt(nx, ny) || (this.life -= dt) <= 0;
    for (const s of g.soldiers) if (s.alive && s !== this.owner && Math.abs(s.x - nx) < 16 && Math.abs(s.y - ny) < 26) boom = true;
    this.x = nx; this.y = ny;
    if (boom && g.authority) { this.dead = true; empBlast(g, this.x, this.y, 80, 3.5, this.dmg, this.owner); }
  }
  draw(ctx) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, 14);
    gr.addColorStop(0, 'rgba(240,250,255,.95)'); gr.addColorStop(0.4, 'rgba(110,190,255,.7)'); gr.addColorStop(1, 'rgba(60,120,255,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(this.x, this.y, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(200,235,255,.9)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) zigzag(ctx, this.x, this.y, Math.random() * Math.PI * 2, 18);
    ctx.restore();
  }
}

// ---------- Sticky mine: sticks where it lands, then blows up when an enemy comes close ----------
const MINE_R = 75;
export class StickyMine {
  constructor(owner, x, y, angle) {
    this.owner = owner; this.x = x; this.y = y; this.stuck = false; this.armT = 1.2; this.trig = 0; this.life = 45;
    this.vx = Math.cos(angle) * 600 + (owner.vx ?? 0) * 0.5; this.vy = Math.sin(angle) * 600 + (owner.vy ?? 0) * 0.5;
    this.rot = 0;
  }
  update(dt) {
    const g = this.game;
    if (!this.stuck) {
      this.vy += 1100 * dt;
      const nx = this.x + this.vx * dt, ny = this.y + this.vy * dt;
      const hit = g.map.raycast(this.x, this.y, nx, ny, 2);
      const plat = !hit && this.vy > 0 && g.map.isPlatformAt(nx, ny);
      if (hit || plat) { // stick to the surface
        if (hit) { this.x = hit.x - Math.sign(this.vx) * 3 * (Math.abs(this.vx) > Math.abs(this.vy) ? 1 : 0); this.y = hit.y - (this.vy > 0 && Math.abs(this.vy) >= Math.abs(this.vx) ? 4 : 0); }
        else { this.x = nx; this.y = Math.floor(ny / g.map.ts) * g.map.ts - 3; }
        this.stuck = true; this.vx = this.vy = 0; Sfx.click?.(this.x, this.y, 0, 900);
      } else { this.x = nx; this.y = ny; this.rot += dt * 10; }
      if (this.y > g.map.height) this.dead = true;
    }
    this.armT -= dt;
    if (!g.authority) return;
    if (this.trig > 0) { if ((this.trig -= dt) <= 0) this.boom(); return; }
    if ((this.life -= dt) <= 0) return this.boom();
    if (this.armT > 0) return;
    const o = this.owner;
    for (const s of g.soldiers) {
      if (!s.alive || s === o || (o.team != null && s.team === o.team)) continue;
      if (Math.hypot(s.x - this.x, s.y - this.y) < MINE_R) { this.trig = 0.25; Sfx.click?.(this.x, this.y, 0, 2600); break; }
    }
  }
  boom() { this.dead = true; explode(this.game, this.x, this.y, 120, 110, this.owner); }
  draw(ctx) {
    ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.rot);
    THROW_ART.sticky(ctx);
    ctx.restore();
    const armed = this.armT <= 0, blink = Math.floor(this.game.time * (this.trig > 0 ? 20 : 2)) % 2 === 0;
    if (armed && blink) { ctx.fillStyle = '#ff2b20'; ctx.beginPath(); ctx.arc(this.x, this.y, 2.5, 0, Math.PI * 2); ctx.fill(); }
    if (armed && this.owner === this.game.player) { // your own mines show their trigger zone
      ctx.strokeStyle = 'rgba(255,80,40,.25)'; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.arc(this.x, this.y, MINE_R, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
  }
}
