import { Sfx } from '../audio/sfx.js';
import { TILE } from '../world/map.js';
import { Settings } from '../settings.js';

const goreLevel = () => Settings.num('gore');
const amount = n => Math.round(n * Settings.num('particles') * (goreLevel() >= 2 ? 1.8 : 1));

const BLOOD = ['#8a0b0b', '#a3120f', '#6d0707', '#b81c14'];
const bloodColor = () => BLOOD[(Math.random() * BLOOD.length) | 0];

// Blood droplet: flies, then paints the wall/floor it hits and vanishes.
export class BloodDrop {
  constructor(x, y, vx, vy, size = 2 + Math.random() * 3) {
    Object.assign(this, { x, y, vx, vy, size, color: bloodColor(), life: 2 });
    this.px = x; this.py = y;
  }
  update(dt) {
    const map = this.game.map;
    this.px = this.x; this.py = this.y;
    this.vy += 1200 * dt;
    this.vx *= 1 - dt * 0.5;
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.life -= dt;
    const tile = map.tileAt(Math.floor(this.x / map.ts), Math.floor(this.y / map.ts));
    if (tile === TILE.SOLID || (tile === TILE.PLATFORM && this.vy > 0 && this.y % map.ts < 8)) {
      map.stampDecal(this.x, this.y, this.size * 2.2, this.color, 0.85);
      this.dead = true;
    }
    if (this.life <= 0) this.dead = true;
  }
  draw(ctx) {
    ctx.strokeStyle = this.color; ctx.lineWidth = this.size; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(this.px, this.py); ctx.lineTo(this.x + 0.01, this.y); ctx.stroke();
  }
}

export function bloodSpray(game, x, y, dirX, dirY, n = 10, speed = 300) {
  if (!goreLevel()) return;
  for (let i = 0; i < amount(n); i++) {
    const a = Math.atan2(dirY, dirX) + (Math.random() - 0.5) * 1.4;
    const s = speed * (0.3 + Math.random() * 0.9);
    game.add(new BloodDrop(x, y, Math.cos(a) * s, Math.sin(a) * s - 60));
  }
}

// A physical body part: bounces, spins, bleeds, then fades.
export class Gib {
  constructor(x, y, vx, vy, kind, color) {
    Object.assign(this, { x, y, vx, vy, kind, color });
    this.rot = Math.random() * Math.PI * 2;
    this.spin = (Math.random() - 0.5) * 20;
    this.life = 10 + Math.random() * 4;
    this.bleed = 1.5;
    this.r = { head: 8, torso: 9, arm: 5, leg: 6, chunk: 4, helmet: 8, rib: 4, organ: 5, eye: 2 }[kind] ?? 4;
    this.px = x; this.py = y;
    this.lastThud = 0;
  }
  update(dt) {
    const map = this.game.map;
    this.px = this.x; this.py = this.y;
    this.vy += 1300 * dt;
    const nx = this.x + this.vx * dt;
    if (map.isSolidAt(nx + Math.sign(this.vx) * this.r, this.y)) { this.vx *= -0.4; this.spin *= -0.6; this._impact(); }
    else this.x = nx;
    const ny = this.y + this.vy * dt;
    const footY = ny + this.r;
    const tile = map.tileAt(Math.floor(this.x / map.ts), Math.floor(footY / map.ts));
    if (tile === TILE.SOLID || (tile === TILE.PLATFORM && this.vy > 0 && footY % map.ts < 10)) {
      if (Math.abs(this.vy) > 120) this._impact();
      this.vy *= -0.3; this.vx *= 0.75; this.spin *= 0.7;
      if (Math.abs(this.vy) < 40) this.vy = 0;
      this.y = Math.floor(footY / map.ts) * map.ts - this.r;
    } else this.y = ny;
    if (map.isSolidAt(this.x, this.y - this.r) && this.vy < 0) this.vy *= -0.3;
    this.rot += this.spin * dt;
    this.life -= dt;
    this.lastThud -= dt;
    // trail of blood while moving
    if (this.bleed > 0 && this.kind !== 'helmet') {
      this.bleed -= dt;
      if (Math.random() < dt * 25) this.game.add(new BloodDrop(this.x, this.y, this.vx * 0.2 + (Math.random() - 0.5) * 40, this.vy * 0.2, 1.5 + Math.random() * 1.5));
    }
    if (this.life <= 0) this.dead = true;
  }
  _impact() {
    if (this.kind !== 'helmet') this.game.map.stampDecal(this.x, this.y + this.r, 6 + Math.random() * 5, bloodColor(), 0.8);
    if (this.lastThud <= 0) { Sfx.thud(this.x, this.y, 0.25); this.lastThud = 0.15; }
  }
  draw(ctx) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, this.life);
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);
    const skin = '#e0b48c', meat = '#8e1a12', bone = '#efe6d6';
    switch (this.kind) {
      case 'head':
        ctx.fillStyle = skin; circle(ctx, 0, 0, 7);
        ctx.fillStyle = meat; ctx.beginPath(); ctx.arc(0, 0, 7, 0.6, 2.2); ctx.fill();
        ctx.fillStyle = '#222'; ctx.fillRect(2, -3, 2, 2);
        break;
      case 'helmet':
        ctx.fillStyle = this.color; ctx.beginPath(); ctx.arc(0, 2, 9, Math.PI, 0); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(-10, 1, 20, 3);
        break;
      case 'torso':
        ctx.fillStyle = this.color; rr(ctx, -8, -10, 16, 18, 4); ctx.fill();
        ctx.fillStyle = meat; ctx.fillRect(-8, 6, 16, 4);
        ctx.fillStyle = bone; ctx.fillRect(-2, 8, 4, 3);
        break;
      case 'arm':
        ctx.fillStyle = this.color; rr(ctx, -2.5, -8, 5, 11, 2); ctx.fill();
        ctx.fillStyle = skin; circle(ctx, 0, 5, 3);
        ctx.fillStyle = meat; ctx.fillRect(-2.5, -9, 5, 2);
        break;
      case 'leg':
        ctx.fillStyle = '#3b4030'; rr(ctx, -3, -9, 6, 14, 2); ctx.fill();
        ctx.fillStyle = '#1d1d1d'; rr(ctx, -3, 4, 8, 4, 1.5); ctx.fill();
        ctx.fillStyle = meat; ctx.fillRect(-3, -10, 6, 2);
        ctx.fillStyle = bone; ctx.fillRect(-1, -12, 2, 3);
        break;
      case 'rib':
        ctx.strokeStyle = bone; ctx.lineWidth = 2;
        for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(0, i * 3, 5, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
        ctx.fillStyle = meat; ctx.fillRect(-1, -4, 2, 8);
        break;
      case 'organ':
        ctx.fillStyle = '#9e2f3c'; ctx.beginPath(); ctx.ellipse(0, 0, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c4505a'; ctx.beginPath(); ctx.ellipse(-1, -1, 3, 2, 0, 0, Math.PI * 2); ctx.fill();
        break;
      case 'eye':
        ctx.fillStyle = '#fff'; circle(ctx, 0, 0, 2.5); ctx.fillStyle = '#226'; circle(ctx, 0.8, 0, 1.2);
        break;
      default:
        ctx.fillStyle = meat; circle(ctx, 0, 0, this.r);
        ctx.fillStyle = '#b03024'; circle(ctx, -1, -1, this.r * 0.5);
    }
    ctx.restore();
  }
}

// Blow a soldier apart. force = direction/strength of the killing blow.
export function gibSoldier(game, s, fx = 0, fy = -1, power = 1) {
  const lvl = goreLevel();
  Sfx.splat(s.x, s.y);
  if (!lvl) { game.add(new Gib(s.x, s.y - 14, fx * 200, -300, 'helmet', s.color)); return; }
  const kinds = ['head', 'helmet', 'torso', 'arm', 'arm', 'leg', 'leg', 'chunk', 'chunk', 'chunk', 'chunk', 'chunk', 'rib', 'organ'];
  if (lvl >= 2) kinds.push('chunk', 'chunk', 'chunk', 'chunk', 'rib', 'organ', 'organ', 'eye', 'eye');
  for (const kind of kinds) {
    const oy = kind === 'head' || kind === 'helmet' || kind === 'eye' ? -14 : kind === 'leg' ? 12 : 0;
    const sp = (220 + Math.random() * 340) * power;
    const a = Math.atan2(fy, fx) + (Math.random() - 0.5) * 2.4;
    game.add(new Gib(s.x + (Math.random() - 0.5) * 8, s.y + oy,
      Math.cos(a) * sp + s.vx * 0.5, Math.sin(a) * sp - 220 - Math.random() * 220, kind, s.color));
  }
  bloodSpray(game, s.x, s.y, fx, fy - 0.5, 45, 500 * power);
  bloodSpray(game, s.x, s.y, -fx, -1, 20, 300);
  bloodSpray(game, s.x, s.y - 14, 0, -1, 15, 420); // fountain
  // pool of blood on the nearest floor below
  const map = game.map;
  for (let yy = s.y; yy < s.y + 200; yy += 4) {
    if (map.isSolidAt(s.x, yy)) {
      for (let i = 0; i < 6; i++) map.stampDecal(s.x + (Math.random() - 0.5) * 40, yy + 2, 10 + Math.random() * 8, bloodColor(), 0.9);
      break;
    }
  }
  game.add(new BloodMist(s.x, s.y));
  if (lvl >= 2) game.add(new BloodMist(s.x + fx * 20, s.y + fy * 20));
}

class BloodMist {
  constructor(x, y) { Object.assign(this, { x, y, life: 0.5 }); }
  update(dt) { this.life -= dt; if (this.life <= 0) this.dead = true; }
  draw(ctx) {
    const k = this.life / 0.5;
    const g = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, 50 * (1.5 - k));
    g.addColorStop(0, `rgba(150,10,10,${0.6 * k})`); g.addColorStop(1, 'rgba(120,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(this.x, this.y, 50 * (1.5 - k), 0, Math.PI * 2); ctx.fill();
  }
}

function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
