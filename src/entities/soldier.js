import { moveBody } from '../world/physics.js';
import { Arsenal } from '../weapons/arsenal.js';

// Tunables in one place so balancing is easy.
export const SOLDIER = {
  w: 20, h: 40,
  runSpeed: 230, airControl: 0.6,
  gravity: 1300, maxFall: 900,
  jetAccel: 2500, maxRise: 380,
  fuelDrain: 0.55, fuelRegen: 0.35, fuelRegenGround: 0.9,
  maxHp: 100, respawnTime: 3,
};

const emptyIntent = () => ({ moveX: 0, jet: false, down: false, aim: 0, fire: false, reload: false, grenade: false, melee: false, swap: false, zoom: false });

// A soldier is driven by a controller (human or bot) that fills `intent` every tick.
export class Soldier {
  constructor({ name, color, controller, x, y }) {
    this.name = name;
    this.color = color;
    this.controller = controller;
    this.w = SOLDIER.w; this.h = SOLDIER.h;
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.intent = emptyIntent();
    this.kills = 0; this.deaths = 0;
    this.arsenal = new Arsenal(this);
    this.spawn(x, y);
  }

  spawn(x, y) {
    this.x = x; this.y = y; this.vx = this.vy = 0;
    this.hp = SOLDIER.maxHp;
    this.fuel = 1;
    this.alive = true;
    this.respawnIn = 0;
    this.facing = 1;
    this.jetting = false;
    this.hurtFlash = 0;
    this.arsenal.reset();
  }

  get eyeX() { return this.x; }
  get eyeY() { return this.y - this.h * 0.28; }

  update(dt) {
    if (!this.alive) {
      this.respawnIn -= dt;
      if (this.respawnIn <= 0) this.game.respawn(this);
      return;
    }
    this.intent = Object.assign(emptyIntent(), this.controller?.think(this, dt));
    const it = this.intent;

    // Horizontal movement
    const target = it.moveX * SOLDIER.runSpeed;
    const accel = this.onGround ? 14 : 14 * SOLDIER.airControl;
    this.vx += (target - this.vx) * Math.min(1, accel * dt);

    // Jetpack
    this.jetting = it.jet && this.fuel > 0;
    if (this.jetting) {
      this.vy -= SOLDIER.jetAccel * dt;
      if (this.vy < -SOLDIER.maxRise) this.vy = -SOLDIER.maxRise;
      this.fuel = Math.max(0, this.fuel - SOLDIER.fuelDrain * dt);
    } else {
      this.fuel = Math.min(1, this.fuel + (this.onGround ? SOLDIER.fuelRegenGround : SOLDIER.fuelRegen) * dt);
    }
    this.vy = Math.min(SOLDIER.maxFall, this.vy + SOLDIER.gravity * dt);
    this.dropDown = it.down;
    moveBody(this, this.game.map, dt);

    this.facing = Math.cos(it.aim) >= 0 ? 1 : -1;
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.arsenal.update(dt, it);

    if (this.y > this.game.map.height + 200) this.damage(9999, null, 'fell');
  }

  damage(amount, attacker, cause = 'shot') {
    if (!this.alive) return;
    this.hp -= amount;
    this.hurtFlash = 0.15;
    if (this.hp <= 0) this.die(attacker, cause);
  }

  die(attacker, cause) {
    this.alive = false;
    this.hp = 0;
    this.deaths++;
    this.respawnIn = SOLDIER.respawnTime;
    if (attacker && attacker !== this) attacker.kills++;
    this.game.onKill?.(this, attacker, cause);
  }

  draw(ctx) {
    if (!this.alive) return;
    const { x, y, w, h, facing } = this;
    const aim = this.intent.aim;
    const t = this.game.time;
    ctx.save();
    ctx.translate(x, y);

    // Jetpack + flame
    ctx.fillStyle = '#555';
    ctx.fillRect(-facing * w * 0.5 - 5, -h * 0.2, 8, h * 0.4);
    if (this.jetting) {
      const fl = 10 + Math.random() * 10;
      ctx.fillStyle = '#ffb030';
      ctx.beginPath();
      ctx.moveTo(-facing * w * 0.5 - 6, h * 0.2);
      ctx.lineTo(-facing * w * 0.5 + 4, h * 0.2);
      ctx.lineTo(-facing * w * 0.5 - 1, h * 0.2 + fl);
      ctx.fill();
    }

    // Legs (simple walk cycle)
    const walk = this.onGround && Math.abs(this.vx) > 20 ? Math.sin(t * 14) * 6 : 0;
    ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3, h * 0.15); ctx.lineTo(-3 + walk, h * 0.5);
    ctx.moveTo(3, h * 0.15); ctx.lineTo(3 - walk, h * 0.5);
    ctx.stroke();

    // Body
    ctx.fillStyle = this.hurtFlash > 0 ? '#fff' : this.color;
    roundRect(ctx, -w / 2, -h * 0.18, w, h * 0.38, 5); ctx.fill();
    // Head
    ctx.fillStyle = this.hurtFlash > 0 ? '#fff' : '#f0c8a0';
    ctx.beginPath(); ctx.arc(0, -h * 0.32, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = this.color;
    ctx.beginPath(); ctx.arc(0, -h * 0.35, 9, Math.PI, 0); ctx.fill();

    // Arm + weapon, rotated toward aim
    ctx.save();
    ctx.translate(0, -h * 0.08);
    ctx.rotate(aim);
    if (Math.cos(aim) < 0) ctx.scale(1, -1);
    this.arsenal.draw(ctx);
    ctx.fillStyle = '#f0c8a0';
    ctx.beginPath(); ctx.arc(8, 1, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.restore();

    // Name + health bar
    ctx.fillStyle = 'rgba(0,0,0,.5)';
    ctx.fillRect(x - 18, y - h / 2 - 16, 36, 4);
    ctx.fillStyle = this.hp > 40 ? '#5f5' : '#f55';
    ctx.fillRect(x - 18, y - h / 2 - 16, 36 * (this.hp / SOLDIER.maxHp), 4);
    ctx.fillStyle = '#fff'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(this.name, x, y - h / 2 - 20);
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
