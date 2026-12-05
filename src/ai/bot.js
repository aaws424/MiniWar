import { Nav } from './nav.js';
import { WEAPONS } from '../weapons/weapons.js';
import { inFov } from '../world/vision.js';

// Difficulty presets.
//  aimError  = radians of aim wobble       reaction = seconds of seeing you before shooting
//  turn      = how fast they swing aim     burst/pause = trigger discipline (seconds)
//  memory    = seconds they chase your last known spot
export const DIFFICULTY = {
  easy:   { aimError: 0.30, reaction: 1.1,  turn: 4,  burst: 0.35, pause: 0.9, grenadeChance: 0.1,  memory: 2.5, hearing: 500 },
  normal: { aimError: 0.18, reaction: 0.7,  turn: 6,  burst: 0.5,  pause: 0.6, grenadeChance: 0.2,  memory: 4,   hearing: 750 },
  hard:   { aimError: 0.08, reaction: 0.35, turn: 10, burst: 0.9,  pause: 0.3, grenadeChance: 0.35, memory: 6,   hearing: 1000 },
};

// How far a bot can see: about what a player sees on screen with the same gun
// (a scoped sniper sees further, a pistol doesn't).
const VIEW = { x: 520, y: 320 };

// Bots play by the same rules as players: they only know about enemies they
// can see (in their view cone, in range, not hidden in a hedge or smoke) or hear
// shooting nearby. Otherwise they patrol between spawn points and pickups.
export class BotController {
  constructor(level = 'normal') {
    this.cfg = DIFFICULTY[level] ?? DIFFICULTY.normal;
    this.target = null;      // enemy currently visible
    this.lastKnown = null;   // { x, y, t } where an enemy was last seen/heard
    this.seenFor = 0;
    this.strafe = 1; this.strafeT = 0;
    this.jetBurst = 0;
    this.stuckT = 0; this.lastX = 0;
    this.wobble = Math.random() * 10;
    this.grenadeCd = 4;
    this.aim = 0;
    this.patrol = null; this.patrolT = 0;
    this.trigger = 0;        // >0 firing burst, <0 pausing
    this.lookT = 0;
  }

  think(s, dt) {
    const g = s.game, map = g.map, a = s.arsenal, cfg = this.cfg;
    const it = {};
    this.wobble += dt; this.grenadeCd -= dt; this.lookT -= dt;
    const def = WEAPONS[a.gun.id];

    // ---- perception
    let best = null, bestD = Infinity;
    for (const o of g.soldiers) {
      if (!o.alive || !s.isEnemy(o)) continue;
      const d = Math.hypot(o.x - s.x, o.y - s.y);
      if (canSee(s, o, map, def.zoom)) { if (d < bestD) { bestD = d; best = o; } }
      else if (g.time - (o.lastFired ?? -9) < 0.25 && d < cfg.hearing && (!this.lastKnown || g.time - this.lastKnown.t > 0.5)) {
        // heard a shot: remember roughly where it came from
        this.lastKnown = { x: o.x + (Math.random() - 0.5) * 120, y: o.y, t: g.time };
      }
    }
    if (best !== this.target) { this.target = best; this.seenFor = 0; }
    const t = this.target;
    if (t) { this.seenFor += dt; this.lastKnown = { x: t.x, y: t.y, t: g.time }; }
    if (this.lastKnown && g.time - this.lastKnown.t > cfg.memory) this.lastKnown = null;

    // ---- choose where to go
    let goal = null;
    const want = this.rush ? null : s.hp < 45 ? 'health' : !a.slots[0] ? 'weapon' : null;
    if (want && !t) {
      const p = nearest(g.entities.filter(e => e.type === want && e.available), s);
      if (p && Math.hypot(p.x - s.x, p.y - s.y) < 900) goal = p;
    }
    // objective modes (CTF / bomb): urgent jobs beat chasing enemies
    const obj = g.rules?.botGoal?.(s);
    if (!goal && obj?.urgent) goal = obj;
    if (!goal) goal = t || this.lastKnown || obj;
    // Opening seconds of a free-for-all: head toward the human so the first fight comes fast.
    const hp = g.player;
    if (!goal && !g.teams && g.time < 22 && hp?.alive && hp !== s && !g.rules?.botGoal) goal = hp;
    if (!goal) { // patrol
      this.patrolT -= dt;
      if (!this.patrol || this.patrolT <= 0 || Math.hypot(this.patrol.x - s.x, this.patrol.y - s.y) < 60) {
        const spots = [...map.spawns, ...g.entities.filter(e => e.type && e.available)];
        this.patrol = spots[Math.floor(Math.random() * spots.length)];
        // FFA: often drift toward the human so the action stays where the player is
        if (!g.teams && !g.rules?.botGoal && hp?.alive && hp !== s && Math.random() < 0.4) this.patrol = { x: hp.x + (Math.random() - 0.5) * 300, y: hp.y };
        this.patrolT = 8 + Math.random() * 6;
      }
      goal = this.patrol;
    }

    // ---- movement
    if (goal) {
      const dx = goal.x - s.x, dy = goal.y - s.y;
      if (t && goal === t && !this.rush && Math.abs(dx) < def.range * 0.5) {
        this.strafeT -= dt;
        if (this.strafeT <= 0) { this.strafe = Math.random() < 0.5 ? -1 : 1; this.strafeT = 0.6 + Math.random(); }
        it.moveX = this.strafe;
      } else {
        // follow the path (recomputed a few times a second)
        this.wpT = (this.wpT ?? 0) - dt;
        if (this.wpT <= 0 || this.wpGoal !== goal) {
          g.nav ??= new Nav(map);
          this.wp = g.nav.waypoint(s.x, s.y, goal.x, goal.y, 3); this.wpT = 0.2; this.wpGoal = goal;
        }
        const w = this.wp && this.wp.dist > 1 ? this.wp : goal;
        const wx = w.x - s.x, wy = w.y - s.y;
        it.moveX = Math.abs(wx) > 8 ? Math.sign(wx) : 0;
        if (wy < -10 || (s.hitWall && it.moveX)) this.jetBurst = Math.max(this.jetBurst, 0.2);
        it.down = wy > 24 && s.onGround;
      }
      if (t && Math.random() < dt * 0.6) this.jetBurst = 0.35; // dodge hop
    }
    if (obj?.crouch && goal === obj) { it.moveX = 0; it.down = false; it.jet = false; this.jetBurst = 0; it.use = true; } // hold use to plant/defuse
    if (Math.abs(s.x - this.lastX) < 1 && it.moveX) this.stuckT += dt; else this.stuckT = 0;
    this.lastX = s.x;
    if (this.stuckT > 0.6) { this.jetBurst = 0.6; this.strafe *= -1; this.stuckT = 0; if (!t) this.patrol = null; }
    this.jetBurst -= dt;
    // Out of fuel: stop jetting until the tank is mostly full again, so the next
    // jump actually clears the wall instead of sipping fuel forever.
    if (s.fuel < 0.08) this.refuel = true;
    if (this.refuel && s.fuel > 0.7) this.refuel = false;
    if (this.refuel && s.hitWall && s.onGround) it.moveX = 0;
    it.jet = this.jetBurst > 0 && !this.refuel;
    if (it.jet && s.hitWall) this.jetBurst = Math.max(this.jetBurst, 0.5); // commit to the climb

    // ---- aim: at a visible enemy; otherwise look where they're going / last noise
    let desired;
    if (t) {
      const lead = Math.hypot(t.x - s.x, t.y - s.y) / def.speed;
      const tx = t.x + t.vx * lead, ty = t.y - 6 + t.vy * lead;
      const err = Math.sin(this.wobble * 2.3) * cfg.aimError + Math.sin(this.wobble * 5.7) * cfg.aimError * 0.4;
      desired = Math.atan2(ty - s.eyeY, tx - s.eyeX) + err;
    } else if (this.lastKnown) {
      desired = Math.atan2(this.lastKnown.y - s.eyeY, this.lastKnown.x - s.eyeX);
    } else {
      // glance around now and then, otherwise face the way we walk
      if (this.lookT <= 0) { this.lookT = 1.5 + Math.random() * 2; this.glance = (Math.random() - 0.5) * 0.8; }
      const dir = it.moveX ? it.moveX : Math.cos(this.aim) >= 0 ? 1 : -1;
      desired = (dir > 0 ? 0 : Math.PI) + this.glance;
    }
    this.aim = turnToward(this.aim, desired, dt * cfg.turn);
    it.aim = this.aim;

    // ---- shooting (in bursts, after a reaction delay)
    if (t) {
      const dist = Math.hypot(t.x - s.x, t.y - s.y);
      const onTarget = Math.abs(angleDiff(this.aim, desired)) < 0.25;
      this.trigger -= dt;
      if (this.trigger < -cfg.pause) this.trigger = cfg.burst * (0.6 + Math.random() * 0.8);
      if (this.seenFor > cfg.reaction && dist < def.range && onTarget && this.trigger > 0) {
        it.fire = def.auto ? true : Math.random() < dt * 5;
      }
      if (dist < 40) it.melee = true;
      if (this.grenadeCd <= 0 && dist > 150 && dist < 450 && a.grenades > 0 && this.seenFor > cfg.reaction) {
        this.grenadeCd = 5;
        if (a.throwSel === 'drone' || a.throwSel === 'smoke') it.cycle = true;
        else if (Math.random() < cfg.grenadeChance) { it.grenade = true; it.aim = desired - 0.35 * Math.sign(Math.cos(desired)); }
      }
    } else {
      this.trigger = 0;
      if (a.gun.ammo < a.magOf() * 0.5) it.reload = true;
    }
    if (a.slots[0] && a.active !== 0) it.swap = true;
    if (s.nearbyPickup && (!a.slots[0] || Math.random() < 0.01)) it.pickup = true;
    return it;
  }
}

// Same rules as the player's view: on screen (range scales with scope zoom),
// inside the view cone, not hidden in a hedge, not behind smoke or walls.
function canSee(s, o, map, zoom = 1) {
  const dx = o.x - s.x, dy = o.y - s.y;
  if (Math.abs(dx) > VIEW.x * zoom || Math.abs(dy) > VIEW.y * zoom) return false;
  if (!inFov(s, o.x, o.y)) return false;
  if (o.concealed && Math.hypot(dx, dy) > 110) return false;
  for (const e of s.game.entities) if (e.blocks && e.blocks(s.eyeX, s.eyeY, o.x, o.y)) return false; // smoke
  return !map.raycast(s.eyeX, s.eyeY, o.x, o.y - 6);
}

function nearest(list, s) {
  let best = null, bd = Infinity;
  for (const e of list) { const d = Math.hypot(e.x - s.x, e.y - s.y); if (d < bd) { bd = d; best = e; } }
  return best;
}

function angleDiff(a, b) { return Math.atan2(Math.sin(b - a), Math.cos(b - a)); }
function turnToward(a, b, k) { return a + angleDiff(a, b) * Math.min(1, k); }
