import { TEAMS } from '../entities/skins.js';
import { explode } from '../entities/effects.js';
import { Sfx } from '../audio/sfx.js';

// Game modes. Each entry: display name, whether it's team-based, and an optional
// `create(game)` returning the mode's rules object. A rules object may implement:
//   update(dt)            host only: run the rules
//   draw(ctx)             world-space visuals (flags, bomb sites...)
//   hud(ctx, w, h)        top-centre scoreboard (replaces the default)
//   onKill(victim, killer)
//   allowRespawn(s)       false = stay dead (round-based modes)
//   botGoal(s)            { x, y, urgent, crouch } where a bot should head
//   netState() / applyNet(st)   online sync of the mode state
// Objective positions are derived from each map's spawn points, so every map works.
export const MODES = {
  ffa:  { name: 'Free-for-all' },
  tdm:  { name: 'Team Deathmatch', teams: true },
  ctf:  { name: 'Capture the Flag', teams: true, create: g => new CaptureTheFlag(g) },
  bomb: { name: 'Bomb Defuse', teams: true, create: g => new BombDefuse(g) },
};

const near = (a, b, r) => Math.abs(a.x - b.x) < r && Math.abs(a.y - b.y) < r * 1.2;
const groundBelow = (map, x, y) => { for (let i = 0; i < 400 && !map.isSolidAt(x, y + 1) && y < map.height; i++) y += 4; return y; };
const living = (g, team) => g.soldiers.filter(s => s.alive && s.team === team);

// Furthest-left spawn is team 0's base, furthest-right is team 1's.
function bases(map) {
  const sp = [...map.spawns].sort((a, b) => a.x - b.x);
  const L = sp[0], R = sp[sp.length - 1];
  return [{ x: L.x, y: groundBelow(map, L.x, L.y) }, { x: R.x, y: groundBelow(map, R.x, R.y) }];
}

function flagShape(ctx, x, y, color, t, carried = false) {
  ctx.strokeStyle = '#ddd'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 44); ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(x, y - 44);
  for (let i = 0; i <= 6; i++) ctx.lineTo(x + i * 4.5, y - 44 + Math.sin(t * 8 + i) * 2.2 * (carried ? 1.6 : 1));
  for (let i = 6; i >= 0; i--) ctx.lineTo(x + i * 4.5, y - 28 + Math.sin(t * 8 + i) * 2.2 * (carried ? 1.6 : 1));
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1; ctx.stroke();
}

function bar(ctx, x, y, k, color) {
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 22, y, 44, 6);
  ctx.fillStyle = color; ctx.fillRect(x - 21, y + 1, 42 * k, 4);
}

function teamScore(ctx, w, a, b, sub) {
  ctx.textAlign = 'center'; ctx.font = 'bold 18px sans-serif';
  ctx.fillStyle = TEAMS[0].color; ctx.fillText(`${TEAMS[0].name} ${a}`, w / 2 - 70, 16);
  ctx.fillStyle = '#aaa'; ctx.fillText(':', w / 2, 16);
  ctx.fillStyle = TEAMS[1].color; ctx.fillText(`${b} ${TEAMS[1].name}`, w / 2 + 75, 16);
  ctx.font = '12px sans-serif'; ctx.fillStyle = '#ddd'; ctx.fillText(sub, w / 2, 34);
}

// ======================= Capture the Flag =======================
// Grab the enemy flag, bring it to your own flag. Your flag must be at home to score.
// Touch your own dropped flag to send it home. Dropped flags return after 20s.
export class CaptureTheFlag {
  constructor(g) {
    this.g = g; this.capsToWin = 3; this.caps = [0, 0];
    this.flags = bases(g.map).map((h, t) => ({ team: t, home: h, x: h.x, y: h.y, state: 'home', carrier: null, dropT: 0, vy: 0 }));
  }
  update(dt) {
    const g = this.g;
    for (const f of this.flags) {
      const c = f.carrier && g.byId(f.carrier);
      if (f.state === 'carried') {
        if (!c || !c.alive) { this.drop(f); continue; }
        f.x = c.x; f.y = c.y + 20;
      } else if (f.state === 'dropped') {
        if (!g.map.isSolidAt(f.x, f.y + 1)) { f.vy = Math.min(900, f.vy + 1500 * dt); f.y += f.vy * dt; if (g.map.isSolidAt(f.x, f.y)) f.y = Math.floor(f.y / g.map.ts) * g.map.ts - 0.5; }
        if ((f.dropT -= dt) <= 0) this.reset(f, `${TEAMS[f.team].name} flag returned`);
      }
      for (const s of g.soldiers) {
        if (!s.alive || s.team === null || !near(s, { x: f.x, y: f.y - 20 }, 30)) continue;
        if (s.team !== f.team && f.state !== 'carried') {
          f.state = 'carried'; f.carrier = s.id; g.announce(`${s.name} took the ${TEAMS[f.team].name} flag!`, 'take');
        } else if (s.team === f.team && f.state === 'dropped') this.reset(f, `${s.name} returned the flag`);
      }
    }
    // captures: carrier of enemy flag reaches own flag at home
    for (const f of this.flags) {
      if (f.state !== 'carried') continue;
      const c = g.byId(f.carrier), own = this.flags[1 - f.team];
      if (c && own.state === 'home' && near(c, { x: own.home.x, y: own.home.y - 20 }, 40)) {
        this.caps[c.team]++;
        c.kills += 2; // reward in the scoreboard
        this.reset(f, `${c.name} captured the flag! (${TEAMS[c.team].name} ${this.caps[c.team]})`, 'team', c.team);
        if (this.caps[c.team] >= this.capsToWin) { g.winner = { name: TEAMS[c.team].name, team: c.team }; g.endTimer = 5; }
      }
    }
  }
  emitSfx() {}
  drop(f) {
    f.state = 'dropped'; f.carrier = null; f.dropT = 20; f.vy = 0;
    this.g.announce(`${TEAMS[f.team].name} flag dropped`, 'drop');
  }
  reset(f, msg, sound = 'return', team) { Object.assign(f, { state: 'home', carrier: null, x: f.home.x, y: f.home.y }); if (msg) this.g.announce(msg, sound, team); }
  onKill() {}
  // Personal hints for the local player.
  tips(p) {
    const g = this.g;
    if (!this._intro && g.time > 1) { this._intro = true; g.tip('Capture the Flag: grab the enemy flag ⚑ and bring it to your own flag'); }
    const carrying = this.flags.some(f => f.carrier === p.id);
    if (carrying && !this._carrying) g.tip('You have the flag! Bring it home to your flag (follow the arrow)', 'take');
    this._carrying = carrying;
  }
  // Where the arrow points for player p.
  target(p) {
    if (p.team === null) return null;
    const mine = this.flags[p.team], theirs = this.flags[1 - p.team];
    const col = TEAMS[p.team].color;
    if (theirs.carrier === p.id) return { x: mine.home.x, y: mine.home.y, color: col, label: mine.state === 'home' ? 'CAPTURE' : 'BASE (your flag is gone!)' };
    if (mine.state === 'carried') { const c = this.g.byId(mine.carrier); if (c) return { x: c.x, y: c.y + 20, color: '#ff5050', label: 'KILL CARRIER' }; }
    if (mine.state === 'dropped') return { x: mine.x, y: mine.y, color: col, label: 'RETURN FLAG' };
    if (theirs.state === 'carried') { const c = this.g.byId(theirs.carrier); if (c) return { x: c.x, y: c.y + 20, color: col, label: 'ESCORT' }; }
    return { x: theirs.x, y: theirs.y, color: TEAMS[1 - p.team].color, label: 'ENEMY FLAG' };
  }
  draw(ctx) {
    const t = this.g.time;
    for (const f of this.flags) {
      const col = TEAMS[f.team].color;
      // base pad
      ctx.fillStyle = col; ctx.globalAlpha = 0.35;
      ctx.beginPath(); ctx.ellipse(f.home.x, f.home.y, 34, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      if (f.state === 'carried') { const c = this.g.byId(f.carrier); if (c) flagShape(ctx, c.x - c.facing * 10, c.y + 8, col, t, true); }
      else flagShape(ctx, f.x, f.y, col, t);
      if (f.state === 'dropped') { ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(Math.ceil(f.dropT) + 's', f.x + 10, f.y - 50); }
    }
  }
  hud(ctx, w) {
    const st = f => f.state === 'home' ? 'safe' : f.state === 'carried' ? 'TAKEN' : 'dropped';
    teamScore(ctx, w, `⚑${this.caps[0]}`, `${this.caps[1]}⚑`, `Capture the Flag · first to ${this.capsToWin} · your flag: ${st(this.flags[this.g.player.team ?? 0])}`);
  }
  botGoal(s) {
    const mine = this.flags[s.team], theirs = this.flags[1 - s.team];
    if (theirs.carrier === s.id) return { x: mine.home.x, y: mine.home.y - 20, urgent: true };
    if (mine.state === 'carried') { const c = this.g.byId(mine.carrier); if (c) return { x: c.x, y: c.y, urgent: true }; }
    if (mine.state === 'dropped') return { x: mine.x, y: mine.y - 20, urgent: true };
    const defender = (s.id?.toString().charCodeAt(s.id.length - 1) ?? 0) % 3 === 0;
    if (defender) return { x: mine.home.x + (s.team ? -60 : 60), y: mine.home.y - 20 };
    if (theirs.state === 'carried') { const c = this.g.byId(theirs.carrier); if (c) return { x: c.x, y: c.y }; } // escort
    return { x: theirs.x, y: theirs.y - 20, urgent: true }; // attackers run for the flag, shooting on the way
  }
  netState() { return { c: this.caps, f: this.flags.map(f => [f.state, f.carrier, f.x | 0, f.y | 0, f.dropT | 0]) }; }
  applyNet(d) {
    this.caps = d.c;
    d.f.forEach(([state, carrier, x, y, dropT], i) => Object.assign(this.flags[i], { state, carrier, x, y, dropT }));
  }
}

// ======================= Bomb Defuse =======================
// Terrorists (team 1) attack: carry the bomb to site A or B and hold E / ✋ to plant.
// SWAT (team 0) defend: stop the plant, or hold E / ✋ at a planted bomb to defuse.
// No respawns inside a round. Wiping out the other team also wins the round.
const PLANT_TIME = 3, DEFUSE_TIME = 7, FUSE = 35, ROUND_TIME = 100, POST = 5;
export class BombDefuse {
  constructor(g) {
    this.g = g; this.roundsToWin = 4; this.rounds = [0, 0]; this.round = 0;
    this.attack = 1;          // Terrorists always carry the bomb, SWAT always defend/defuse
    this.sites = this.pickSites(g.map, 1 - this.attack);
    this.startRound();
  }
  // Two well-separated spots in the defenders' (right) half, one high (A), one low (B).
  // Sites are in the defending team's half (team 0 spawns left, team 1 right).
  pickSites(map, defTeam) {
    const W = map.width, side = m => defTeam === 1 ? m.x : W - m.x;
    let cands = map.markers.filter(m => side(m) > W * 0.55 && side(m) < W * 0.95);
    if (cands.length < 2) cands = map.markers.filter(m => side(m) > W / 2);
    if (cands.length < 2) cands = map.spawns;
    const byY = [...cands].sort((a, b) => a.y - b.y);
    const A = byY[0];
    const B = [...byY].reverse().find(m => Math.hypot(m.x - A.x, m.y - A.y) > 350) ?? byY[byY.length - 1];
    return [A, B].map((m, i) => ({ name: 'AB'[i], x: m.x, y: groundBelow(map, m.x, m.y), r: 80 }));
  }
  startRound() {
    const g = this.g;
    this.state = 'live'; this.timer = ROUND_TIME; this.post = 0;
    this.bomb = { state: 'carried', carrier: null, x: 0, y: 0, fuse: FUSE, beep: 0 };
    this.plant = 0; this.defuse = 0; this.planter = null; this.defuser = null;
    this.round++;
    this.rushSite = this.sites[Math.random() < 0.5 ? 0 : 1]; // bot terrorists all hit the same site
    if (!g.authority) return;
    if (this.round > 1) g.announce(`Round ${this.round}`, 'round');
    for (const s of g.soldiers) s._site = null;
    for (const s of g.soldiers) { const sp = g.pickSpawn(s); s.spawn(sp.x, sp.y); }
    const att = living(g, this.attack);
    if (att.length) this.bomb.carrier = att[Math.floor(Math.random() * att.length)].id;
    else this.bomb.state = 'none';
  }
  allowRespawn() { return false; }
  endRound(team, why) {
    if (this.state !== 'live') return;
    this.state = 'post'; this.post = POST;
    this.rounds[team]++;
    this.g.announce(`${TEAMS[team].name} win the round — ${why}`, 'team', team);
    if (this.rounds[team] >= this.roundsToWin) { this.g.winner = { name: TEAMS[team].name, team }; this.g.endTimer = 5; }
  }
  update(dt) {
    const g = this.g, b = this.bomb, def = 1 - this.attack;
    if (this.state === 'post') { if ((this.post -= dt) <= 0 && !g.winner) this.startRound(); return; }
    this.timer -= dt;
    // bomb carrier / dropped bomb pickup
    if (b.state === 'carried') {
      const c = g.byId(b.carrier);
      if (!c || !c.alive) { b.state = 'dropped'; b.carrier = null; if (c) { b.x = c.x; b.y = groundBelow(g.map, c.x, c.y); } g.announce('The bomb was dropped!', 'drop'); }
      else { b.x = c.x; b.y = c.y; }
    }
    if (b.state === 'dropped') for (const s of living(g, this.attack)) if (near(s, { x: b.x, y: b.y - 10 }, 26)) { b.state = 'carried'; b.carrier = s.id; g.announce(`${s.name} picked up the bomb`, 'take'); break; }
    // planting: carrier crouched inside a site
    if (b.state === 'carried') {
      const c = g.byId(b.carrier), site = c && this.sites.find(st => near(c, st, st.r));
      if (c && site && c.onGround && c.intent.use) { // hold E / ✋ to plant
        this.planter = c.id; this.plant += dt;
        if (this.plant >= PLANT_TIME) {
          b.state = 'planted'; b.carrier = null; b.x = c.x; b.y = groundBelow(g.map, c.x, c.y); b.fuse = FUSE; b.site = site.name;
          g.announce(`Bomb planted at ${site.name}! Defenders: defuse it!`, 'planted'); this.plant = 0; this.planter = null;
        }
      } else { this.plant = 0; this.planter = null; }
    }
    // defusing + fuse
    if (b.state === 'planted') {
      b.fuse -= dt;
      b.beep -= dt;
      if (b.beep <= 0) { // CS-style beep: once a second at first, faster and faster near the end
        const k = Math.max(0, b.fuse) / FUSE; b.beep = 0.1 + 0.9 * k * k;
        Sfx.bombBeep(b.x, b.y, 1 - k); g.net?.emit('sfx', { n: 'bombBeep', x: b.x, y: b.y, a: 1 - k });
        if (b.fuse < 1.2 && !b.final) { b.final = true; Sfx.bombArm(b.x, b.y); g.net?.emit('sfx', { n: 'bombArm', x: b.x, y: b.y, a: 0 }); }
      }
      const d = living(g, def).find(s => s.intent.use && near(s, { x: b.x, y: b.y - 16 }, 40)); // hold E / ✋ to defuse
      if (d) { this.defuser = d.id; this.defuse += dt; if (this.defuse >= DEFUSE_TIME) { b.state = 'defused'; Sfx.announce('defused'); this.endRound(def, `${d.name} defused the bomb`); } }
      else { this.defuse = 0; this.defuser = null; }
      if (b.fuse <= 0 && b.state === 'planted') {
        b.state = 'exploded';
        explode(g, b.x, b.y - 10, 320, 400, null);
        this.endRound(this.attack, 'the bomb exploded');
      }
    }
    // elimination / time
    if (this.state !== 'live') return;
    const teamHas = t => g.soldiers.some(s => s.team === t);
    if (teamHas(def) && !living(g, def).length) this.endRound(this.attack, 'defenders eliminated');
    else if (teamHas(this.attack) && !living(g, this.attack).length && b.state !== 'planted') this.endRound(def, 'attackers eliminated');
    else if (this.timer <= 0 && b.state !== 'planted') this.endRound(def, 'time ran out');
  }
  tips(p) {
    const g = this.g, b = this.bomb;
    if (this._tipRound !== this.round && g.time > 0.5) {
      this._tipRound = this.round;
      g.tip(p.team === this.attack ? 'TERRORISTS: take the bomb to site A or B and hold E / ✋ to plant it' : 'SWAT: defend sites A and B — if the bomb is planted, hold E / ✋ on it to defuse');
    }
    const carrying = b.carrier === p.id;
    if (carrying && !this._carrying) g.tip('You have the bomb! Go to A or B (arrow) and hold E / ✋ to plant', 'take');
    this._carrying = carrying;
  }
  target(p) {
    const b = this.bomb, g = this.g;
    if (this.state !== 'live' || p.team === null) return null;
    const nearestSite = () => this.sites.reduce((a, s) => Math.hypot(s.x - p.x, s.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? s : a);
    if (p.team === this.attack) {
      if (b.carrier === p.id) { const s = nearestSite(); return { x: s.x, y: s.y, color: '#ff8040', label: `PLANT ${s.name}` }; }
      if (b.state === 'dropped') return { x: b.x, y: b.y, color: '#ff8040', label: 'GET BOMB' };
      if (b.state === 'planted') return { x: b.x, y: b.y, color: '#ff8040', label: 'GUARD BOMB' };
      const c = g.byId(b.carrier); return c ? { x: c.x, y: c.y + 20, color: '#ff8040', label: 'ESCORT' } : null;
    }
    if (b.state === 'planted') return { x: b.x, y: b.y, color: '#4da3ff', label: 'DEFUSE' };
    return null;
  }
  onKill() {}
  draw(ctx) {
    const g = this.g, b = this.bomb, t = g.time;
    for (const st of this.sites) {
      ctx.fillStyle = 'rgba(255,80,40,.13)'; ctx.fillRect(st.x - st.r, st.y - st.r * 1.2, st.r * 2, st.r * 1.2);
      ctx.strokeStyle = 'rgba(255,90,50,.6)'; ctx.setLineDash([8, 6]); ctx.lineWidth = 2;
      ctx.strokeRect(st.x - st.r, st.y - st.r * 1.2, st.r * 2, st.r * 1.2); ctx.setLineDash([]);
      ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,110,70,.75)';
      ctx.fillText(st.name, st.x, st.y - st.r * 1.2 + 34);
    }
    const drawBomb = (x, y, blink) => {
      ctx.fillStyle = '#5a4630'; ctx.fillRect(x - 9, y - 8, 18, 8);
      ctx.fillStyle = '#2b2b2b'; ctx.fillRect(x - 5, y - 11, 10, 4);
      ctx.fillStyle = blink ? '#ff2a2a' : '#661010'; ctx.fillRect(x - 2, y - 10, 4, 2);
    };
    if (b.state === 'dropped' || b.state === 'planted') drawBomb(b.x, b.y, b.state === 'planted' ? Math.floor(t * (6 - 5 * b.fuse / FUSE)) % 2 === 0 : false);
    if (b.state === 'carried') { const c = g.byId(b.carrier); if (c?.alive) drawBomb(c.x - c.facing * 12, c.y + 2, false); }
    const pl = this.planter && g.byId(this.planter), df = this.defuser && g.byId(this.defuser);
    if (pl) bar(ctx, pl.x, pl.y - 40, this.plant / PLANT_TIME, '#ff8040');
    if (df) bar(ctx, df.x, df.y - 40, this.defuse / DEFUSE_TIME, '#4da3ff');
  }
  hud(ctx, w) {
    const b = this.bomb, me = this.g.player;
    const tm = b.state === 'planted' ? `💣 ${Math.ceil(b.fuse)}s` : `${Math.max(0, Math.ceil(this.timer))}s`;
    const role = me.team === this.attack ? (b.carrier === me.id ? 'YOU HAVE THE BOMB: hold E / ✋ in A or B to plant' : 'ATTACK: plant at A or B') : (b.state === 'planted' ? 'DEFUSE: hold E / ✋ at the bomb' : 'DEFEND sites A and B');
    teamScore(ctx, w, this.rounds[0], this.rounds[1], `Round ${this.round} · ${tm} · ${role}`);
  }
  botGoal(s) {
    const b = this.bomb, g = this.g;
    if (this.state !== 'live') return null;
    if (s.team === this.attack) {
      if (b.carrier === s.id) {
        s._site ??= this.rushSite ?? this.sites[0];
        return { x: s._site.x, y: s._site.y - 20, urgent: true, crouch: near(s, s._site, s._site.r * 0.6) };
      }
      if (b.state === 'dropped') return { x: b.x, y: b.y - 10, urgent: true };
      if (b.state === 'planted') return { x: b.x + 70, y: b.y - 20 };
      // the rest of the team rushes the chosen site ahead of the bomb to clear it
      const rs = this.rushSite ?? this.sites[0];
      return { x: rs.x + (s.x < rs.x ? -40 : 40), y: rs.y - 20, urgent: g.time % 20 < 14 };
    }
    if (b.state === 'planted') return { x: b.x, y: b.y - 16, urgent: true, crouch: near(s, { x: b.x, y: b.y - 16 }, 30) };
    const site = this.sites[(s.id?.toString().charCodeAt(s.id.length - 1) ?? 0) % 2];
    return { x: site.x, y: site.y - 20 };
  }
  netState() {
    const b = this.bomb;
    return { a: this.attack, r: this.rounds, n: this.round, s: this.state, t: this.timer | 0, b: [b.state, b.carrier, b.x | 0, b.y | 0, +b.fuse.toFixed(1)], p: [this.planter, +this.plant.toFixed(2), this.defuser, +this.defuse.toFixed(2)] };
  }
  applyNet(d) {
    if (d.a !== this.attack) { this.attack = d.a; this.sites = this.pickSites(this.g.map, 1 - d.a); }
    this.rounds = d.r; this.round = d.n; this.state = d.s; this.timer = d.t;
    const [state, carrier, x, y, fuse] = d.b; Object.assign(this.bomb, { state, carrier, x, y, fuse });
    [this.planter, this.plant, this.defuser, this.defuse] = d.p;
  }
}
