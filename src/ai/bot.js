import { WEAPONS } from '../weapons/weapons.js';

// Difficulty presets. aimError = radians of wobble, reaction = seconds before firing at a new target.
export const DIFFICULTY = {
  easy: { aimError: 0.22, reaction: 0.9, grenadeChance: 0.15 },
  normal: { aimError: 0.11, reaction: 0.5, grenadeChance: 0.3 },
  hard: { aimError: 0.05, reaction: 0.25, grenadeChance: 0.45 },
};

// Simple state-light bot brain: pick a target, chase it, shoot when visible,
// grab pickups when weak, and wiggle out when stuck.
export class BotController {
  constructor(level = 'normal') {
    this.cfg = DIFFICULTY[level] ?? DIFFICULTY.normal;
    this.target = null;
    this.seenFor = 0;
    this.strafe = 1;
    this.strafeT = 0;
    this.jetBurst = 0;
    this.stuckT = 0;
    this.lastX = 0;
    this.wobble = Math.random() * 10;
    this.grenadeCd = 3;
    this.aim = 0;
  }

  think(s, dt) {
    const g = s.game, map = g.map;
    const it = {};
    this.wobble += dt;
    this.grenadeCd -= dt;

    // Choose target: nearest visible enemy, else nearest enemy.
    let best = null, bestScore = Infinity;
    for (const o of g.soldiers) {
      if (!o.alive || !s.isEnemy(o)) continue;
      const d = Math.hypot(o.x - s.x, o.y - s.y);
      const visible = canSee(s, o, map);
      const score = d * (visible ? 1 : 2.5) * (o === this.target ? 0.8 : 1);
      if (score < bestScore) { bestScore = score; best = o; }
    }
    if (best !== this.target) { this.target = best; this.seenFor = 0; }
    const t = this.target;

    // Goal: a pickup if weak / under-armed, otherwise the target.
    let goal = t;
    const a = s.arsenal;
    const want = s.hp < 45 ? 'health' : !a.slots[0] ? 'weapon' : null;
    if (want) {
      const p = nearest(g.entities.filter(e => e.type === want && e.available), s);
      if (p && Math.hypot(p.x - s.x, p.y - s.y) < 900) goal = p;
    }

    const visible = t && canSee(s, t, map);
    if (visible) this.seenFor += dt; else this.seenFor = 0;

    // Movement
    if (goal) {
      const dx = goal.x - s.x, dy = goal.y - s.y;
      const range = WEAPONS[a.gun.id].range;
      if (visible && goal === t && Math.abs(dx) < range * 0.5) {
        // In a fight: strafe back and forth.
        this.strafeT -= dt;
        if (this.strafeT <= 0) { this.strafe = Math.random() < 0.5 ? -1 : 1; this.strafeT = 0.5 + Math.random(); }
        it.moveX = this.strafe;
      } else {
        it.moveX = Math.abs(dx) > 12 ? Math.sign(dx) : 0;
      }
      // Fly up when the goal is above or a wall blocks the way.
      if (dy < -40 || s.hitWall) this.jetBurst = Math.max(this.jetBurst, 0.3);
      if (visible && Math.random() < dt * 0.8) this.jetBurst = 0.4; // dodge hop
      it.down = dy > 60 && s.onGround;
    }

    // Stuck detection
    if (Math.abs(s.x - this.lastX) < 1 && it.moveX) this.stuckT += dt; else this.stuckT = 0;
    this.lastX = s.x;
    if (this.stuckT > 0.6) { this.jetBurst = 0.6; this.strafe *= -1; this.stuckT = 0; }

    this.jetBurst -= dt;
    it.jet = this.jetBurst > 0 && s.fuel > 0.05;

    // Aim + shoot
    if (t) {
      const lead = Math.hypot(t.x - s.x, t.y - s.y) / WEAPONS[a.gun.id].speed;
      const tx = t.x + t.vx * lead, ty = t.y - 6 + t.vy * lead;
      const err = Math.sin(this.wobble * 3.1) * this.cfg.aimError;
      const desired = Math.atan2(ty - s.eyeY, tx - s.eyeX) + err;
      this.aim = turnToward(this.aim, desired, dt * 10);
      it.aim = this.aim;
      const dist = Math.hypot(t.x - s.x, t.y - s.y);
      if (visible && this.seenFor > this.cfg.reaction && dist < WEAPONS[a.gun.id].range) {
        it.fire = a.def.auto ? true : Math.random() < dt * 8;
        if (dist < 40) it.melee = true;
        if (this.grenadeCd <= 0 && dist > 150 && dist < 450 && a.grenades > 0) {
          this.grenadeCd = 4;
          if (a.throwSel === 'drone' || a.throwSel === 'smoke') it.cycle = true;
          if (Math.random() < this.cfg.grenadeChance) { it.grenade = true; it.aim = desired - 0.35 * Math.sign(Math.cos(desired)); }
        }
      }
      if (!visible && a.gun.ammo < a.def.mag * 0.5) it.reload = true;
      if (a.slots[0] && a.active !== 0) it.swap = true;
      if (s.nearbyPickup && (!a.slots[0] || Math.random() < 0.01)) it.pickup = true;
    } else {
      it.aim = this.aim;
    }
    return it;
  }
}

// Enemies hiding in a hedge are invisible unless very close.
function canSee(s, o, map) {
  if (o.concealed && Math.hypot(o.x - s.x, o.y - s.y) > 110) return false;
  for (const e of s.game.entities) if (e.blocks && e.blocks(s.eyeX, s.eyeY, o.x, o.y)) return false; // smoke
  return !map.raycast(s.eyeX, s.eyeY, o.x, o.y - 6);
}

function nearest(list, s) {
  let best = null, bd = Infinity;
  for (const e of list) { const d = Math.hypot(e.x - s.x, e.y - s.y); if (d < bd) { bd = d; best = e; } }
  return best;
}

function turnToward(a, b, k) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, k);
}
