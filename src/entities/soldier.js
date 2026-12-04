import { moveBody } from '../world/physics.js';
import { Arsenal } from '../weapons/arsenal.js';
import { GUN_ART, GENERIC_GUN, THROW_ART } from '../weapons/gunArt.js';
import { Particle } from './effects.js';
import { gibSoldier, bloodSpray } from './gore.js';
import { Sfx } from '../audio/sfx.js';

// Tunables in one place so balancing is easy.
export const SOLDIER = {
  w: 20, h: 40,
  runSpeed: 240, groundAccel: 11, groundFriction: 13, airAccel: 4.5,
  gravity: 1250, maxFall: 850,
  jetAccel: 2300, maxRise: 360, jetSpool: 9, // jetSpool = how fast thrust ramps up (per second)
  fuelDrain: 0.5, fuelRegen: 0.3, fuelRegenGround: 0.9,
  maxHp: 100, respawnTime: 3,
};

const SKIN = '#e3b58e', SKIN_SH = '#c4936c', PANTS = '#3b4030', BOOTS = '#1f1f1f';

const emptyIntent = () => ({ moveX: 0, jet: false, down: false, aim: 0, fire: false, reload: false, grenade: false, melee: false, swap: false, zoom: false });

// A soldier is driven by a controller (human or bot) that fills `intent` every tick.
export class Soldier {
  constructor({ name, color, controller, x, y }) {
    this.name = name;
    this.color = color;
    this.dark = shade(color, -0.35);
    this.controller = controller;
    this.w = SOLDIER.w; this.h = SOLDIER.h;
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.intent = emptyIntent();
    this.kills = 0; this.deaths = 0;
    this.voice = 0.8 + Math.random() * 0.45; // scream pitch
    this.arsenal = new Arsenal(this);
    this.spawn(x, y);
  }

  spawn(x, y) {
    this.x = x; this.y = y; this.vx = this.vy = 0;
    this.prevX = x; this.prevY = y;
    this.hp = SOLDIER.maxHp;
    this.fuel = 1;
    this.alive = true;
    this.respawnIn = 0;
    this.facing = 1;
    this.jetting = false;
    this.thrust = 0;
    this.hurtFlash = 0;
    this.walkPhase = 0;
    this.squash = 0;
    this.smokeT = 0;
    this.spawnShield = 1.5;
    this.lastHit = { x: 0, y: -1 };
    this.arsenal.reset();
  }

  get eyeX() { return this.x; }
  get eyeY() { return this.y - this.h * 0.28; }
  get shoulderY() { return this.y - 5; }

  update(dt) {
    if (!this.alive) {
      this.respawnIn -= dt;
      if (this.respawnIn <= 0) this.game.respawn(this);
      return;
    }
    this.intent = Object.assign(emptyIntent(), this.controller?.think(this, dt));
    const it = this.intent;
    const wasGround = this.onGround, fallSpeed = this.vy;

    // Horizontal: accelerate toward target speed, brake harder when there's no input.
    const target = it.moveX * SOLDIER.runSpeed;
    const k = this.onGround ? (it.moveX ? SOLDIER.groundAccel : SOLDIER.groundFriction) : SOLDIER.airAccel;
    this.vx += (target - this.vx) * (1 - Math.exp(-k * dt));

    // Jetpack: thrust spools up/down smoothly instead of snapping on/off.
    const wantJet = it.jet && this.fuel > 0;
    this.thrust += ((wantJet ? 1 : 0) - this.thrust) * (1 - Math.exp(-SOLDIER.jetSpool * dt));
    this.jetting = this.thrust > 0.15;
    if (wantJet) {
      this.vy -= SOLDIER.jetAccel * this.thrust * dt;
      if (this.vy < -SOLDIER.maxRise) this.vy += (-SOLDIER.maxRise - this.vy) * (1 - Math.exp(-10 * dt));
      this.fuel = Math.max(0, this.fuel - SOLDIER.fuelDrain * dt);
    } else {
      this.fuel = Math.min(1, this.fuel + (this.onGround ? SOLDIER.fuelRegenGround : SOLDIER.fuelRegen) * dt);
    }
    this.vy = Math.min(SOLDIER.maxFall, this.vy + SOLDIER.gravity * dt);
    this.dropDown = it.down;
    moveBody(this, this.game.map, dt);

    if (this.onGround && !wasGround && fallSpeed > 250) {
      this.squash = Math.min(1, fallSpeed / 800);
      Sfx.thud(this.x, this.y + 20, 0.3);
      for (let i = 0; i < 6; i++) this.game.add(new Particle(this.x + (Math.random() - 0.5) * 20, this.y + 20, (Math.random() - 0.5) * 120, -Math.random() * 60, 0.4, 'rgba(180,160,130,.6)', 4, 200));
    }
    this.squash = Math.max(0, this.squash - dt * 5);

    if (this.onGround) this.walkPhase += Math.abs(this.vx) * dt * 0.055;
    this.facing = Math.cos(it.aim) >= 0 ? 1 : -1;
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.spawnShield = Math.max(0, this.spawnShield - dt);
    this.arsenal.update(dt, it);

    // Jet smoke
    if (this.jetting) {
      this.smokeT -= dt;
      if (this.smokeT <= 0) {
        this.smokeT = 0.03;
        const nx = this.x - this.facing * 11, ny = this.y + 6;
        this.game.add(new Particle(nx, ny, (Math.random() - 0.5) * 40, 160 + Math.random() * 80, 0.25, '#ffcf60', 4, -100));
        this.game.add(new Smoke(nx, ny + 6));
      }
    }
    Sfx.jet(this, this.jetting, this.x, this.y);

    this.inBush = this.game.map.isBushAt(this.x, this.y) || this.game.map.isBushAt(this.x, this.y + 12);
    this.nearbyPickup = this._pickupThisTick || null;
    this._pickupThisTick = null;

    if (this.y > this.game.map.height + 200) this.damage(9999, null, 'fell');
  }

  // Hidden in a hedge unless they fired recently.
  get concealed() { return this.inBush && this.game.time - (this.lastFired ?? -9) > 1.2; }

  // dirX/dirY = direction the hit travelled (for blood spray and gib force)
  damage(amount, attacker, cause = 'shot', dirX = 0, dirY = 0) {
    if (!this.alive || (this.spawnShield > 0 && cause !== 'fell')) return;
    this.hp -= amount;
    this.hurtFlash = 0.12;
    this.lastHit = { x: dirX, y: dirY };
    if (attacker && attacker === this.game.player && attacker !== this) this.game.lastHitMarker = this.game.time;
    if (cause !== 'fell') bloodSpray(this.game, this.x, this.y - 4, dirX, dirY, Math.min(14, 3 + amount / 6), 260);
    if (this.hp <= 0) this.die(attacker, cause);
  }

  die(attacker, cause) {
    this.alive = false;
    this.hp = 0;
    this.deaths++;
    this.respawnIn = SOLDIER.respawnTime;
    Sfx.jet(this, false, this.x, this.y);
    Sfx.scream(this.x, this.y, this.voice);
    if (attacker && attacker !== this) attacker.kills++;
    const power = cause === 'grenade' ? 1.6 : cause === 'headshot' ? 1.2 : 1;
    if (cause !== 'fell') gibSoldier(this.game, this, this.lastHit.x, this.lastHit.y, power);
    this.arsenal.dropOnDeath?.();
    this.game.onKill?.(this, attacker, cause);
  }

  // ---------------- drawing ----------------
  draw(ctx) {
    if (!this.alive) return;
    const { x, y, facing } = this;
    const aim = this.intent.aim;
    const t = this.game.time;
    const flash = this.hurtFlash > 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = this.drawAlpha ?? 1;
    if (this.spawnShield > 0) ctx.globalAlpha *= 0.5 + 0.5 * Math.sin(t * 30) ** 2;

    // squash on landing, slight lean into movement
    const sq = this.squash * 0.18;
    ctx.translate(0, 20); ctx.scale(1 + sq, 1 - sq); ctx.translate(0, -20);
    ctx.save();
    ctx.scale(facing, 1);
    ctx.rotate(Math.max(-0.15, Math.min(0.15, this.vx / 1600)) * facing);

    // --- jetpack (behind body)
    box(ctx, '#4b5157', -15, -12, 8, 18, 3);
    box(ctx, '#5d646b', -14, -11, 3, 16, 1.5);
    box(ctx, '#2a2d31', -14, 5, 6, 4, 1);
    if (this.jetting) {
      const L = (14 + Math.random() * 10) * this.thrust;
      const g = ctx.createLinearGradient(0, 9, 0, 9 + L);
      g.addColorStop(0, '#fff6c0'); g.addColorStop(0.3, '#ffb030'); g.addColorStop(1, 'rgba(255,60,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(-15, 9); ctx.quadraticCurveTo(-11, 9 + L * 1.1, -7, 9); ctx.fill();
    }

    // --- legs
    const air = !this.onGround;
    const ph = this.walkPhase;
    const moving = !air && Math.abs(this.vx) > 15;
    const legAngles = i => {
      if (air) return this.jetting ? [0.25 + i * 0.25, 0.6] : [-0.2 + i * 0.5, 0.5];
      if (!moving) return [i ? 0.08 : -0.08, 0.05];
      const s = Math.sin(ph + i * Math.PI);
      const dir = Math.sign(this.vx) * facing; // walking backwards reverses the cycle
      return [s * 0.65 * dir, Math.max(0, -Math.cos(ph + i * Math.PI)) * 1.0 + 0.1];
    };
    for (const i of [1, 0]) {
      const [th, kn] = legAngles(i);
      const hipX = i ? -2 : 2, hipY = 4;
      const kx = hipX + Math.sin(th) * 8, ky = hipY + Math.cos(th) * 8;
      const fx = kx + Math.sin(th - kn) * 8, fy = ky + Math.cos(th - kn) * 8;
      ctx.strokeStyle = i ? shade(PANTS, -0.25) : PANTS; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
      box(ctx, BOOTS, fx - 3, fy - 2, 9, 5, 2);
    }

    // --- torso
    const body = flash ? '#fff' : this.color;
    box(ctx, body, -9, -12, 18, 19, 5);
    box(ctx, flash ? '#fff' : this.dark, -9, -1, 18, 4, 1);        // belt
    box(ctx, '#c9a227', -2, -1, 4, 4, 1);                           // buckle
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(-7, -11, 3, 10); // strap
    box(ctx, flash ? '#fff' : this.dark, 2, -9, 6, 5, 1.5);          // chest pouch
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(-8, -11, 16, 2);

    // --- head
    const bob = moving ? Math.abs(Math.sin(ph)) * 1.5 : Math.sin(t * 2) * 0.5;
    ctx.translate(0, -bob);
    box(ctx, flash ? '#fff' : SKIN_SH, -3, -16, 6, 5, 1);           // neck
    ctx.fillStyle = flash ? '#fff' : SKIN;
    ctx.beginPath(); ctx.arc(1, -20, 7, 0, Math.PI * 2); ctx.fill();
    // helmet
    ctx.fillStyle = flash ? '#fff' : this.dark;
    ctx.beginPath(); ctx.arc(0, -22, 8.5, Math.PI * 1.02, Math.PI * 2.05); ctx.fill();
    ctx.fillRect(-9, -23, 18, 3);
    ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(-4, -29, 6, 2);
    // goggles
    box(ctx, '#1a1a1a', 1, -22, 8, 4, 2);
    ctx.fillStyle = '#7fd4ff'; ctx.fillRect(5, -21, 3, 2);
    ctx.restore();

    // --- arms + gun (aim space)
    const art = GUN_ART[this.arsenal.gun.id] || GENERIC_GUN;
    const a = this.arsenal;
    const recoil = a.recoil * 6;
    const punch = a.meleeAnim > 0 ? Math.sin((a.meleeAnim / 0.2) * Math.PI) * 14 : 0;
    ctx.translate(0, -5 - (moving ? Math.abs(Math.sin(ph)) * 1.5 : 0));
    ctx.rotate(aim - ((a.aimKick || 0) + a.recoil * 0.12) * facing);
    if (facing < 0) ctx.scale(1, -1);
    const gx = 8 - recoil + punch;
    const sleeve = flash ? '#fff' : this.dark;
    // back arm to the grip
    arm(ctx, -3, 0, gx, 3, sleeve);
    ctx.save(); ctx.translate(gx, 0); art.draw(ctx); ctx.restore();
    // front arm to the foregrip (or also to the grip for pistols)
    const fxp = art.front != null ? gx + art.front : gx + 1;
    arm(ctx, 3, 1, fxp, 2, sleeve);
    if (a.meleeAnim > 0) { // knife slash in the front hand
      ctx.save(); ctx.translate(fxp + 2, 2); ctx.rotate(-0.6 + (1 - a.meleeAnim / 0.2) * 1.4); THROW_ART.knife(ctx); ctx.restore();
    }
    ctx.restore();

    this.drawLabel(ctx);
  }

  drawLabel(ctx) {
    if ((this.drawAlpha ?? 1) < 0.3) return;
    const { x, y } = this;
    const top = y - 36;
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.fillRect(x - 17, top, 34, 4);
    ctx.fillStyle = this.hp > 60 ? '#5f5' : this.hp > 30 ? '#fc3' : '#f44';
    ctx.fillRect(x - 17, top, 34 * Math.max(0, this.hp / SOLDIER.maxHp), 4);
    ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillText(this.name, x + 1, top - 3);
    ctx.fillStyle = this === this.game.player ? '#ffcc33' : '#fff'; ctx.fillText(this.name, x, top - 4);
  }
}

class Smoke {
  constructor(x, y) {
    Object.assign(this, { x, y, vx: (Math.random() - 0.5) * 30, vy: 60 + Math.random() * 40, r: 4, life: 0.7 + Math.random() * 0.3 });
    this.max = this.life;
  }
  update(dt) {
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.vy *= 1 - dt * 2.5; this.vy -= 30 * dt;
    this.r += dt * 18; this.life -= dt;
    if (this.life <= 0) this.dead = true;
  }
  draw(ctx) {
    ctx.fillStyle = `rgba(140,140,140,${0.35 * (this.life / this.max)})`;
    ctx.beginPath(); ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2); ctx.fill();
  }
}

function arm(ctx, sx, sy, hx, hy, sleeve) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = sleeve; ctx.lineWidth = 5;
  const mx = (sx + hx) / 2, my = Math.max(sy, hy) + 4; // slight elbow drop
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(mx, my, hx, hy); ctx.stroke();
  ctx.fillStyle = SKIN;
  ctx.beginPath(); ctx.arc(hx, hy, 3, 0, Math.PI * 2); ctx.fill();
}

function box(ctx, color, x, y, w, h, r) { ctx.fillStyle = color; roundRect(ctx, x, y, w, h, r); ctx.fill(); }

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = c => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(f).map(v => v.toString(16).padStart(2, '0')).join('');
}
