import { Stats } from '../progress.js';
import { ZombieController } from '../ai/zombie.js';
import { Soldier } from '../entities/soldier.js';
import { PlayerController } from '../controllers/player.js';
import { BotController } from '../ai/bot.js';
import { Thrown, Molotov, Rocket, Drone, SmokeCloud, GasCloud, Fire, ThrownKnife, LauncherGrenade, Flame, EmpBall, empBlast, StickyMine } from '../entities/throwables.js';
import { Bullet } from '../entities/projectiles.js';
import { Loot } from '../entities/loot.js';
import { Prop, splinters } from '../entities/props.js';
import { MuzzleFlash, explode } from '../entities/effects.js';
import { gibSoldier, bloodSpray } from '../entities/gore.js';
import { WEAPONS } from '../weapons/weapons.js';
import { Sfx } from '../audio/sfx.js';
import { TEAMS } from '../entities/skins.js';

// Online sync. Model: the HOST browser runs the real simulation (bots, damage,
// pickups, projectiles). CLIENTS simulate only their own movement (so it feels
// instant), send inputs + position to the host, and render everything else from
// host snapshots (~30/s) plus one-off effect events.

const SEND_EVERY = 3; // ticks (60 Hz sim -> 20 Hz network; clients smooth in between)
const FULL_EVERY = 20; // every Nth snapshot repeats everything (~1 s) — otherwise only what changed

// Entity types mirrored to clients: how to serialise and how to rebuild a ghost.
const ENT = {
  Thrown:      { cls: Thrown,      out: e => [e.kind, r2(e.rot), r2(e.fuse)], make: (g, d) => Object.assign(new Thrown(d[4], fakeOwner, d[2], d[3], 0), { kind: d[4] }), apply: (e, d) => { e.rot = d[5]; e.fuse = d[6]; } },
  Molotov:     { cls: Molotov,     out: e => [r2(e.rot)], make: (g, d) => new Molotov(fakeOwner, d[2], d[3], 0), apply: (e, d) => { e.rot = d[4]; } },
  Rocket:      { cls: Rocket,      out: e => [r2(e.angle)], make: (g, d) => new Rocket(fakeOwner, d[2], d[3], d[4], WEAPONS.rocket), apply: (e, d) => { e.angle = d[4]; } },
  LauncherGrenade: { cls: LauncherGrenade, out: e => [r2(e.rot)], make: (g, d) => new LauncherGrenade(fakeOwner, d[2], d[3], 0, WEAPONS.launcher), apply: (e, d) => { e.rot = d[4]; e.vx = e.vy = 0; e.fuse = 9; } },
  EmpBall:     { cls: EmpBall,     out: e => [e.vx | 0, e.vy | 0], make: (g, d) => new EmpBall(fakeOwner, d[2], d[3], Math.atan2(d[5], d[4]), WEAPONS.empgun), apply: (e, d) => { e.life = 9; } },
  StickyMine:  { cls: StickyMine,  out: e => [e.stuck ? 1 : 0, r2(e.armT), r2(e.trig)], make: (g, d) => Object.assign(new StickyMine(fakeOwner, d[2], d[3], 0), { stuck: true }), apply: (e, d) => { e.stuck = true; e.armT = d[5]; e.trig = d[6]; } },
  Drone:       { cls: Drone,       out: e => [r2(e.angle), e.owner.id], make: (g, d) => new Drone(g.byId(d[5]) || fakeOwner, d[2], d[3], d[4]), apply: (e, d) => { e.angle = d[4]; e.vx = Math.cos(e.angle) * 330; } },
  SmokeCloud:  { cls: SmokeCloud,  out: e => [e.R | 0, r2(e.life)], make: (g, d) => new SmokeCloud(d[2], d[3]), apply: (e, d) => { e.R = d[4]; e.life = d[5]; } },
  GasCloud:    { cls: GasCloud,    out: e => [e.R | 0, r2(e.life)], make: (g, d) => new GasCloud(d[2], d[3], null), apply: (e, d) => { e.R = d[4]; e.life = d[5]; } },
  Fire:        { cls: Fire,        out: e => [r2(e.life), r2(e.max)], make: (g, d) => new Fire(d[2], d[3], null, d[5]), apply: (e, d) => { e.life = d[4]; e.max = d[5]; } },
  Loot:        { cls: Loot,        out: e => [e.kind, e.item, e.data.off ?? 0, e.data.n ?? 0, r2(e.life)], make: (g, d) => new Loot(d[4], d[4] === 'gun' ? { id: d[5], off: d[6] || null, ammo: 0 } : { k: d[5], n: d[7] }, d[2], d[3], 0, 0), apply: (e, d) => { e.life = d[8]; } },
  Prop:        { cls: Prop,        out: e => [e.kind, e.fuse ? 1 : 0, e.leaking ? 1 : 0, e.hp | 0], make: (g, d) => new Prop(d[4], d[2], d[3]), apply: (e, d) => { e.fuse = d[5]; e.leaking = !!d[6]; if (d[7] < e.hp) e.shakeAt = e.game?.time; e.hp = d[7]; } },
  ThrownKnife: { cls: ThrownKnife, out: e => [r2(e.rot), e.stuck ? 1 : 0, e.vx | 0, e.vy | 0, r2(e.life)], make: (g, d) => new ThrownKnife(fakeOwner, d[2], d[3], 0), apply: (e, d) => { e.rot = d[4]; e.stuck = d[5]; e.vx = d[6]; e.vy = d[7]; e.life = d[8]; } },
};
const fakeOwner = { vx: 0, vy: 0, intent: { aim: 0, fire: false }, alive: true, arsenal: {}, id: null };
const r2 = v => Math.round(v * 100) / 100;

// Host-side controller for a remote human: replays their latest input + position.
class RemoteController {
  constructor() { this.st = null; this.it = {}; this.oneShots = {}; }
  receive(d) {
    this.st = d.st;
    this.it = d.it;
    for (const k of ['grenade', 'melee', 'reload', 'pickup', 'dualPick']) if (d.it[k]) this.oneShots[k] = true;
  }
  think(s) {
    const st = this.st;
    if (!st) return {};
    if (st.life === s.life && st.alive) { s.x = st.x; s.y = st.y; s.vx = st.vx; s.vy = st.vy; }
    if (s.arsenal.slots[st.act]) s.arsenal.active = st.act;
    if (st.sel && s.arsenal.throwables[st.sel] > 0) s.arsenal.throwSel = st.sel;
    const it = { ...this.it, ...this.oneShots };
    this.oneShots = {};
    return it;
  }
}

export class NetSync {
  constructor(game, net) {
    this.game = game; this.role = net.role; this.myId = net.myId; this.session = net.session;
    this.tick = 0; this.events = []; this.nextNid = 1;
    this.ghosts = new Map();
    this.snapN = 0; this.forceFull = true; this.sent = new Map(); // host: last sent pieces (delta)
    this.slowCache = new Map(); // client: last full soldier rows
    this.pending = {}; // client: one-shot inputs since last send
    game.net = this; game.sync = this;
    game.authority = this.role === 'host';
    net.session.game = game;
  }

  // Create everyone in the roster. Returns the local player.
  buildRoster(roster) {
    const g = this.game;
    let me = null;
    for (const r of roster) { const s = this.addMember(r); if (r.id === this.myId) me = s; }
    return me;
  }

  // One roster entry -> soldier (also used when someone joins mid-match).
  addMember(r) {
    const g = this.game;
    this.forceFull = true; // newcomer needs everything
    {
      const sp = g.pickSpawn(null, r.team);
      let controller = null;
      if (r.id === this.myId) controller = new PlayerController(g.input, g);
      else if (this.role === 'host') controller = r.zombie ? new ZombieController('normal') : r.bot ? new BotController('normal') : new RemoteController();
      const s = g.addSoldier(new Soldier({ id: r.id, name: r.name, skin: r.skin, team: r.team, x: sp.x, y: sp.y, controller }));
      s.life = 0;
      if (this.role === 'client' && r.id !== this.myId) s.puppet = true;
      if (this.role === 'host' && !r.bot && r.id !== this.myId) s.remote = true;
      return s;
    }
  }

  // Client -> host after the old host left: bots get their brains back, other
  // humans become remote-controlled, synced objects become real again.
  promote(oldId, roster) {
    const g = this.game;
    this.role = 'host'; g.authority = true;
    this.peerLeft(oldId);
    const byId = new Map(roster.map(r => [r.id, r]));
    for (const s of g.soldiers) {
      if (s === g.player) continue;
      const r = byId.get(s.id);
      s.puppet = false;
      if (s.tx !== undefined) { s.x = s.tx; s.y = s.ty; }
      if (r?.zombie) s.controller = new ZombieController('normal');
      else if (r?.bot || !r) s.controller = new BotController('normal');
      else { s.controller = new RemoteController(); s.remote = true; }
      if (!s.alive) s.respawnIn = Math.max(s.respawnIn || 0, 1);
    }
    let maxNid = 0;
    for (const [nid, gh] of this.ghosts) {
      maxNid = Math.max(maxNid, nid);
      if (gh instanceof Prop || gh instanceof Loot) { delete gh.update; gh.ghost = false; if (gh instanceof Loot) { gh.vx = gh.vy = 0; } }
      else gh.dead = true; // in-flight grenades etc. are lost in the handover
    }
    this.ghosts.clear();
    this.nextNid = maxNid + 1;
    this.events = [];
  }

  emit(type, d) { if (this.role === 'host') this.events.push([type, d]); }

  // ---------------- per tick ----------------
  afterUpdate() {
    this.tick++;
    if (this.role === 'client') {
      const p = this.game.player, it = p.intent;
      for (const k of ['grenade', 'melee', 'reload', 'pickup', 'dualPick']) if (it[k]) this.pending[k] = true;
      if (this.tick % SEND_EVERY) return;
      const a = p.arsenal;
      this.session.sendToHost({
        k: 'in',
        st: { x: p.x | 0, y: p.y | 0, vx: p.vx | 0, vy: p.vy | 0, alive: p.alive, life: p.life, act: a.active, sel: a.throwSel },
        it: { moveX: it.moveX, jet: it.jet, down: it.down, aim: r2(it.aim), fire: it.fire, use: !!it.use, ...this.pending },
      });
      this.pending = {};
      return;
    }
    if (this.tick % SEND_EVERY) return;
    this.session.broadcast(this.snapshot());
    this.events = [];
  }

  // Bandwidth: position/aim go every snapshot; everything else (score, ammo,
  // loadout, objects that didn't move...) only when it changed, plus a full
  // copy about once a second so late joiners catch up.
  snapshot() {
    const g = this.game;
    const full = this.forceFull || this.snapN++ % FULL_EVERY === 0;
    this.forceFull = false;
    const sent = this.sent;
    const changed = (key, v) => { const j = JSON.stringify(v); if (!full && sent.get(key) === j) return false; sent.set(key, j); return true; };
    const s = g.soldiers.map(o => {
      const a = o.arsenal;
      const row = {
        i: o.id, x: o.x | 0, y: o.y | 0, vx: o.vx | 0, vy: o.vy | 0, a: r2(o.intent.aim),
        f: (o.alive ? 1 : 0) | (o.jetting ? 2 : 0) | (o.onGround ? 4 : 0) | (o.concealed ? 8 : 0) | (o.inBush ? 16 : 0) | (o.crouch ? 32 : 0),
        hp: Math.ceil(o.hp),
      };
      if (!o.alive || full) row.rs = r2(o.respawnIn);
      const slow = { l: o.life, k: o.kills, d: o.deaths, h: o.headshots || 0,
        g: a.gun.id, p: a.slots[0]?.id ?? null, du: [a.slots[0]?.off ?? 0, a.slots[1]?.off ?? 0], th: a.throwables, ts: a.throwSel, dr: a.drone?.nid ?? 0, mc: a.machete ? 1 : 0, em: Math.ceil((o.empT || 0) * 4) / 4, ar: Math.ceil(o.armor || 0), hm: o.helmet ? 1 : 0 };
      if (changed('s' + o.id, slow)) Object.assign(row, slow);
      return row;
    });
    const e = [], u = [];
    for (const ent of g.entities) {
      const t = ENT[ent.constructor.name];
      if (!t) continue;
      ent.nid ??= this.nextNid++;
      const r = [ent.nid, ent.constructor.name, ent.x | 0, ent.y | 0, ...t.out(ent)];
      if (changed('e' + ent.nid, r)) e.push(r); else u.push(ent.nid);
    }
    if (this.snapN % 100 === 0) for (const k of sent.keys()) if (k[0] === 'e' && !g.entities.some(x => 'e' + x.nid === k)) sent.delete(k);
    const out = { k: 'snap', s, e };
    if (u.length) out.u = u;
    if (full) out.full = 1;
    const p = g.entities.filter(x => x.def && x.available !== undefined).map(x => [x.available ? 1 : 0, x.item ?? 0]);
    if (changed('p', p)) out.p = p;
    if (this.events.length) out.ev = this.events;
    if (changed('tk', g.teamKills)) out.tk = g.teamKills;
    const md = g.rules?.netState?.();
    if (md !== undefined && changed('md', md)) out.md = md;
    if (g.winner) out.win = { n: g.winner.name, t: g.winner.team ?? null, i: g.winner.id ?? null };
    return out;
  }

  // ---------------- host: messages from clients ----------------
  onPeer(id, d) {
    if (d.k !== 'in') return;
    const s = this.game.byId(id);
    if (s?.controller instanceof RemoteController) s.controller.receive(d);
  }
  peerLeft(id) {
    const g = this.game, s = g.byId(id);
    if (!s) return;
    s.dead = true; g.soldiers = g.soldiers.filter(o => o !== s);
    Sfx.jet(s, false, 0, 0);
    g.notify(`${s.name} left`);
    this.emit('leave', { id, n: s.name });
  }

  // ---------------- client: messages from host ----------------
  onHost(d) {
    if (d.k !== 'snap') return;
    if (!d.full && !this.gotFull) return; // wait for a complete picture first
    this.gotFull = true;
    const g = this.game;
    for (const ev of d.ev ?? []) this.playEvent(ev[0], ev[1]);
    for (const o of d.s) { const c = this.slowCache.get(o.i) ?? {}; this.slowCache.set(o.i, Object.assign(c, o)); this.applySoldier(c); }
    // entities (u = still there, unchanged)
    const seen = new Set(d.u ?? []);
    for (const row of d.e) {
      const [nid, type] = row;
      seen.add(nid);
      let gh = this.ghosts.get(nid);
      if (!gh) {
        const t = ENT[type]; if (!t) continue;
        gh = t.make(g, row);
        gh.nid = nid; gh.ghost = true; gh.tx = row[2]; gh.ty = row[3];
        gh.update = ghostUpdate;
        g.add(gh); this.ghosts.set(nid, gh);
      }
      gh.tx = row[2]; gh.ty = row[3];
      ENT[type].apply(gh, row);
    }
    for (const [nid, gh] of this.ghosts) if (!seen.has(nid)) { gh.dead = true; if (gh instanceof Drone) Sfx.drone(gh, false, gh.x, gh.y); this.ghosts.delete(nid); }
    // pickups (same order as the host's, both built from the map)
    const pks = g.entities.filter(x => x.def && x.available !== undefined);
    if (d.p) d.p.forEach(([av, item], i) => { const pk = pks[i]; if (!pk) return; pk.timer = av ? 0 : 1; if (item) pk.item = item; });
    if (d.tk) g.teamKills = d.tk;
    if (d.md) g.rules?.applyNet(d.md);
    if (d.win && !g.winner) {
      g.winner = d.win.i ? (g.byId(d.win.i) || { name: d.win.n }) : { name: d.win.n, team: d.win.t };
      g.endTimer = 5;
    }
    // my drone (steering uses its position)
    const meRow = d.s.find(o => o.i === this.myId);
    g.player.arsenal.drone = meRow?.dr ? this.ghosts.get(meRow.dr) || null : null;
  }

  applySoldier(o) {
    const g = this.game, s = g.byId(o.i);
    if (!s) return;
    const alive = !!(o.f & 1);
    s.kills = o.k; s.deaths = o.d; s.headshots = o.h;
    const a = s.arsenal;
    a.machete = !!o.mc; s.empT = o.em; s.armor = o.ar; s.helmet = !!o.hm;
    if (s === g.player) {
      if (o.hp < s.hp && alive) s.hurtFlash = 0.15;
      if (alive && (!s.alive || o.l !== s.life)) { s.spawn(o.x, o.y); } // respawned / new round
      if (!alive && s.alive) { s.alive = false; Sfx.jet(s, false, s.x, s.y); }
      s.life = o.l; s.hp = o.hp; s.respawnIn = o.rs;
      if ((a.slots[0]?.id ?? null) !== o.p) { if (o.p) a.give(o.p); else { a.slots[0] = null; a.switchTo(1); } }
      a.throwables = o.th;
      for (const i of [0, 1]) { const gs = a.slots[i], want = o.du[i] || null; if (gs && gs.off !== want) { gs.off = want; if (want) gs.ammo = a.magOf(gs); } }
      return;
    }
    // puppet
    if (alive && !s.alive) { s.spawn(o.x, o.y); s.spawnShield = 1.5; }
    s.alive = alive; s.hp = o.hp; s.life = o.l;
    s.tx = o.x; s.ty = o.y; s.vx = o.vx; s.vy = o.vy;
    s.intent.aim = o.a;
    s.jetting = !!(o.f & 2); s.onGround = !!(o.f & 4);
    s.netConcealed = !!(o.f & 8); s.inBush = !!(o.f & 16); s.crouch = !!(o.f & 32);
    if (a.gun.id !== o.g) { if (o.p === o.g) { a.slots[0] = { id: o.g, ammo: 1, reserve: 0 }; a.active = 0; } else a.active = 1; }
    a.throwables = o.th; a.throwSel = o.ts;
    for (const i of [0, 1]) if (a.slots[i]) a.slots[i].off = o.du[i] || null;
  }

  playEvent(type, d) {
    const g = this.game;
    switch (type) {
      case 'shot': {
        if (d.o === this.myId) return;
        const s = g.byId(d.o); const def = WEAPONS[d.g]; if (!def) return;
        if (s) { s.arsenal.recoil = Math.min(1, s.arsenal.recoil + 0.4); s.lastFired = g.time; }
        g.add(new MuzzleFlash(d.mx, d.my, d.a, def.pellets > 1 || def.damage > 50 ? 1.6 : 1, s, !!d.d));
        Sfx.shoot(d.g, d.x, d.y);
        if (def.projectile === 'flame') g.add(new Flame(s || fakeOwner, d.mx, d.my, d.a + (Math.random() - 0.5) * def.spread * 2, def));
        else if (!def.projectile) for (let i = 0; i < def.pellets; i++) g.add(new Bullet(s || fakeOwner, d.x, d.y, d.a + (Math.random() - 0.5) * def.spread * 2, def));
        break;
      }
      case 'crate': splinters(g, d.x, d.y); break;
      case 'boom': explode(g, d.x, d.y, d.r, 0, null); break;
      case 'gib': { const s = g.byId(d.i); if (s) { gibSoldier(g, s, d.fx, d.fy, d.p); Sfx.scream(s.x, s.y, s.voice); } break; }
      case 'scream': { const s = g.byId(d.i); if (s) Sfx.scream(s.x, s.y, s.voice); break; }
      case 'blood': bloodSpray(g, d.x, d.y, d.dx, d.dy, d.n, 260); break;
      case 'emp': empBlast(g, d.x, d.y, d.r, 0, 0, null, true); break;
      case 'hurt': if (d.i === this.myId) g.hurtFrom(g.player, d, true); break;
      case 'hit': if (d.a === this.myId) { g.lastHitMarker = g.time; Stats.hit(); } break;
      case 'kill': g.hud.kill(d.t); if (d.v === this.myId) g.setDeathCam(d.k, d.w); if (d.k === this.myId && d.v !== d.k && d.c) { g.trackKill(d.c, 0); g.killFx(g.byId?.(d.v) ?? null, d.c); } break;
      case 'melee': { const s = g.byId(d.o); if (s && s !== g.player) { s.arsenal.meleeAnim = 0.2; Sfx.melee(s.x, s.y); } break; }
      case 'throw': { const s = g.byId(d.o); if (s && s !== g.player) { s.arsenal.meleeAnim = 0.15; Sfx.pin(s.x, s.y); } break; }
      case 'sfx': Sfx[d.n]?.(d.x, d.y, d.a); break;
      case 'medal': if (d.i === this.myId) g.medal(g.player, d.m, true); break;
      case 'note': g.announce(d.t, d.s, d.tm, true); break;
      case 'leave': { const s = g.byId(d.id); if (s) { s.dead = true; g.soldiers = g.soldiers.filter(o => o !== s); g.notify(`${d.n} left`); } break; }
    }
  }
}

// Ghost entities just glide toward the host's latest position.
function ghostUpdate(dt) {
  const k = 1 - Math.exp(-dt * 18);
  this.x += (this.tx - this.x) * k;
  this.y += (this.ty - this.y) * k;
  if (this instanceof Drone) Sfx.drone(this, true, this.x, this.y);
  this.checkNear?.(); // loot: show the pickup prompt
  if (this instanceof GasCloud || this instanceof SmokeCloud) { for (const p of this.puffs) p.a += p.s * dt; }
}

export { TEAMS };
