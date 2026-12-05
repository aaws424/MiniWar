import { Stats } from './progress.js';
import { Quality } from './entities/effects.js';
import { Camera } from './core/camera.js';
import { Input } from './core/input.js';
import { Soldier } from './entities/soldier.js';
import { Pickup, PICKUPS } from './entities/pickup.js';
import { PlayerController } from './controllers/player.js';
import { BotController } from './ai/bot.js';
import { Hud } from './ui/hud.js';
import { TouchControls } from './ui/touch.js';
import { WEAPONS, THROWABLES } from './weapons/weapons.js';
import { Sfx } from './audio/sfx.js';
import { Settings } from './settings.js';
import { Profile } from './profile.js';
import { TEAMS, teamSkin, randomSkin } from './entities/skins.js';
import { NetSync } from './net/sync.js';
import { MODES } from './modes/modes.js';
import { predictThrow } from './entities/throwables.js';
import { placeProps } from './entities/props.js';

const BOT_NAMES = ['Viper', 'Rook', 'Blaze', 'Ghost', 'Tank', 'Echo', 'Fox', 'Nova', 'Grit', 'Sarge'];

// Owns the world: map, entities, camera, HUD. Entities only need update(dt)/draw(ctx).
export class Game {
  constructor(canvas, map, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.map = map;
    this.options = options;
    this.authority = true; // false on online clients
    this.quality = Quality.k; // remembered from earlier matches (auto quality)
    this.killLimit = options.killLimit ?? 20;
    this.camera = new Camera();
    this.input = new Input(canvas);
    this.hud = new Hud(this);
    this.touch = new TouchControls(this);
    this.entities = [];
    this.soldiers = [];
    this.time = 0;
    this.winner = null;
    this.resize();
    this.flash = 0; this.hitstop = 0;
    this.fps = 60; this._fpsT = performance.now(); this._frames = 0;
    this.unsubSettings = Settings.onChange(k => { if (k === 'renderScale') this.resize(); });
    canvas.classList.add('playing');
    Sfx.onCaption = (t, x, y) => this.caption(t, x, y);
    canvas.addEventListener('touchstart', this._tap = () => { if (!this.player?.alive) this.input.pressed.add('Tap'); }, { passive: true });

    for (const m of map.markers) if (PICKUPS[m.type]) this.add(new Pickup(m.type, m.x, m.y));

    this.mode = MODES[options.mode] ? options.mode : 'ffa'; // see modes/modes.js
    this.teams = !!MODES[this.mode].teams;
    this.teamKills = [0, 0];
    this.firstTime = !Stats.d.tutorialSeen && this.mode !== 'training';
    this.countdown = this.mode === 'training' || options.net?.mid ? 0 : this.firstTime ? 6 : 3.4;
    this.pops = []; // floating +XP texts
    if (options.net) { // online: everyone comes from the host's roster
      const sync = new NetSync(this, options.net);
      this.player = sync.buildRoster(options.net.roster);
      this.camera.x = this.player.x - this.camera.worldW / 2;
      this.camera.y = this.player.y - this.camera.worldH / 2;
      this.rules = MODES[this.mode].create?.(this) ?? null;
      if (this.authority && this.mode !== 'training') placeProps(this);
      return;
    }
    if (this.mode !== 'training') placeProps(this);
    const human = MODES[this.mode].humanTeam;
    const myTeam = this.teams ? (human ?? options.team ?? 0) : null;
    const s = this.pickSpawn(null, myTeam);
    this.player = this.addSoldier(new Soldier({
      name: options.name || Profile.name || 'You', x: s.x, y: s.y, team: myTeam,
      skin: myTeam !== null ? teamSkin(Profile.skin, myTeam) : Profile.skin,
      controller: new PlayerController(this.input, this),
      id: options.playerId,
    }));
    this.camera.x = s.x - this.camera.worldW / 2;
    this.camera.y = s.y - this.camera.worldH / 2;

    const n = Math.max(0, Math.min(MODES[this.mode].maxBots ?? 11, options.bots ?? 4));
    for (let i = 0; i < n; i++) this.addBot(i);
    this.rules = MODES[this.mode].create?.(this) ?? null; // objective rules (CTF, bomb...)
  }

  // Bots join the smaller team in TDM; in FFA they alternate looks.
  addBot(i = this.soldiers.length) {
    let team = null;
    if (this.teams) {
      const c = [0, 1].map(t => this.soldiers.filter(o => o.team === t).length);
      team = MODES[this.mode].humanTeam ?? (c[0] <= c[1] ? 0 : 1);
    }
    const look = team !== null ? TEAMS[team].preset : (i % 2 ? 'insurgent' : 'swat');
    const sp = this.pickSpawn(null, team);
    return this.addSoldier(new Soldier({
      name: BOT_NAMES[i % BOT_NAMES.length] + (i >= BOT_NAMES.length ? ' ' + (i + 1) : ''),
      skin: randomSkin(look), team, x: sp.x, y: sp.y,
      controller: new BotController(this.options.difficulty),
    }));
  }

  // Auto quality: if the frame rate stays low, render at a lower resolution and
  // with fewer particles (mainly for phones/tablets). Never goes back up mid-match.
  autoQuality() {
    if (!Settings.get('autoQuality') || this.time < 2) return;
    this._slow = this.fps < 48 ? (this._slow || 0) + 1 : 0;
    if (this._slow < 4 || (this.quality ?? 1) <= 0.75) return;
    this._slow = 0;
    this.quality = Math.max(0.75, (this.quality ?? 1) - 0.125);
    Quality.k = this.quality;
    this.resize();
  }

  resize() {
    const scale = Number(Settings.get('renderScale'));
    const dpr = (scale >= 2 ? Math.min(window.devicePixelRatio || 1, 2) : scale) * (this.quality ?? 1);
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.dpr = dpr;
    this.viewW = w; this.viewH = h;
    // Base zoom keeps roughly the same amount of world visible on phones and PCs.
    this.baseZoom = Math.max(0.55, Math.min(w / 680, h / 384)) * dpr;
    this.camera.resize(this.canvas.width, this.canvas.height);
    this.camera.targetZoom = this.camera.zoom = this.baseZoom;
  }

  add(e) { e.game = this; this.entities.push(e); return e; }
  addSoldier(s) { this.soldiers.push(s); return this.add(s); }
  notify(text) { this.hud.notify(text); }
  // Big message + sound for everyone (sent to online clients too).
  // `team`: makes the sound a win/lose sting depending on the local player's team.
  announce(text, sound = 'info', team, fromNet = false) {
    this.hud.notify(text, 3.5);
    Sfx.announce(team !== undefined && team !== null && sound === 'team' ? (this.player.team === team ? 'win' : 'lose') : sound);
    if (!fromNet) this.net?.emit('note', { t: text, s: sound, tm: team });
  }
  // Personal hint (only this player) with a soft beep.
  tip(text, sound = 'info') { this.hud.tip(text); Sfx.announce(sound); }
  // Hit-direction indicator: remember where damage to the local player came from.
  hurtFrom(s, attacker, fromNet = false) {
    if (s === this.player) (this.hitDirs ??= []).push({ x: attacker.x, y: attacker.y, t: 1 });
    else if (!fromNet) this.net?.emit('hurt', { i: s.id, x: attacker.x | 0, y: attacker.y | 0 });
  }
  drawHitDirs(ctx, W, H) {
    if (!this.hitDirs?.length) return;
    const p = this.player, R = Math.min(W, H) * 0.28;
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.lineCap = 'round';
    for (const d of this.hitDirs) {
      const a = Math.atan2(d.y - p.y, d.x - p.x);
      ctx.strokeStyle = `rgba(255,40,30,${0.75 * d.t})`; ctx.lineWidth = 10 * this.dpr;
      ctx.beginPath(); ctx.arc(0, 0, R, a - 0.32, a + 0.32); ctx.stroke();
    }
    ctx.restore();
    this.hitDirs = this.hitDirs.filter(d => (d.t -= 1 / 60 / 1.1) > 0);
  }
  // Sound captions: only for sounds whose source is off screen.
  caption(text, x, y) {
    if (!Settings.get('subtitles')) return;
    const c = this.camera, p = this.player;
    if (x > c.x && x < c.x + c.worldW && y > c.y && y < c.y + c.worldH) return;
    if (Math.hypot(x - p.x, y - p.y) > 1600) return;
    this.captions ??= [];
    const ex = this.captions.find(k => k.text === text);
    const dir = x < p.x - 40 ? '◀ ' : x > p.x + 40 ? '' : y < p.y ? '▲ ' : '▼ ';
    const tail = x > p.x + 40 ? ' ▶' : '';
    if (ex) { ex.t = 1.6; ex.label = `${dir}[${text}]${tail}`; return; }
    this.captions.push({ text, label: `${dir}[${text}]${tail}`, t: 1.6 });
    if (this.captions.length > 3) this.captions.shift();
  }
  byId(id) { return this.soldiers.find(o => o.id === id) || null; }
  weaponName(id) { return WEAPONS[id]?.name ?? id; }
  throwIcon() { const a = this.player.arsenal; return THROWABLES[a.throwSel]?.icon; }

  // Spawn point furthest from living enemies.
  pickSpawn(forSoldier, team = forSoldier?.team ?? null) {
    const others = this.soldiers.filter(o => o !== forSoldier && o.alive && (team === null || o.team !== team));
    let best = null, bestScore = -Infinity;
    // Team mode: team 0 spawns on the left half, team 1 on the right.
    let spawns = this.map.spawns;
    if (team !== null) {
      const side = spawns.filter(sp => (team === 0 ? sp.x < this.map.width / 2 : sp.x >= this.map.width / 2));
      if (side.length) spawns = side;
    }
    for (const sp of spawns) {
      const d = others.length ? Math.min(...others.map(o => Math.hypot(o.x - sp.x, o.y - sp.y))) : Math.random();
      const score = d + Math.random() * 200;
      if (score > bestScore) { bestScore = score; best = sp; }
    }
    return best;
  }

  // Kill streaks and medals (First Blood, Headshot, Double Kill, Revenge, Spree...).
  awardMedals(k, v, cause) {
    const m = [];
    if (!this.firstBlood) { this.firstBlood = true; m.push('First Blood'); }
    if (cause === 'headshot') { k.headshots = (k.headshots || 0) + 1; m.push('Headshot'); }
    if (cause === 'melee' || cause === 'knife') m.push('Humiliation');
    k.multi = this.time - (k.lastKillT ?? -9) < 3.5 ? (k.multi || 1) + 1 : 1; k.lastKillT = this.time;
    if (k.multi >= 2) m.push(['Double Kill', 'Triple Kill', 'Multi Kill', 'Rampage'][Math.min(3, k.multi - 2)]);
    if (k.nemesis === v.id) { m.push('Revenge'); k.nemesis = null; }
    k.streak = (k.streak || 0) + 1;
    const st = { 5: 'Killing Spree', 10: 'Unstoppable', 15: 'Godlike', 20: 'Legendary' }[k.streak];
    if (st) { m.push(st); this.hud.kill(`${k.name} is on a ${st.toUpperCase()}! (${k.streak})`); this.net?.emit('kill', { t: `${k.name} is on a ${st.toUpperCase()}! (${k.streak})` }); }
    for (const name of m) this.medal(k, name);
  }
  medal(s, name, fromNet = false) {
    if (s === this.player || fromNet) { this.hud.medal(name); Sfx.announce(name === 'Headshot' ? 'headshot' : 'medal'); }
    if (!fromNet && s !== this.player) this.net?.emit('medal', { i: s.id, m: name });
  }

  respawn(s) {
    if (!this.authority) return; // the host decides
    if (this.rules?.allowRespawn?.(s) === false) return; // round-based: wait for next round
    const sp = this.pickSpawn(s);
    s.spawn(sp.x, sp.y);
    this.rules?.onSpawn?.(s);
  }

  // Big feedback when *you* get a kill: banner, floating XP, screen punch.
  killFx(victim, cause) {
    const xp = cause === 'headshot' ? 125 : 100;
    try { navigator.vibrate?.(30); } catch { /* ignore */ }
    Sfx.killConfirm(cause === 'headshot');
    this.hud.killPop(victim?.name ?? 'Enemy', xp, cause === 'headshot');
    if (victim) this.pops.push({ x: victim.x, y: victim.y - 30, text: `+${xp}`, t: 1.1 });
    this.camera.shake = Math.max(this.camera.shake, 7); this.hitstop = Math.max(this.hitstop, 0.045);
  }
  // Bobbing "YOU" arrow over the player for the first seconds of each life.
  drawYou(ctx) {
    const p = this.player; if (!p?.alive) return;
    if (p._lifeStart === undefined || p._wasDead) { p._lifeStart = this.time; }
    p._wasDead = false;
    const age = this.time - p._lifeStart; if (age > 4) return;
    const c = this.camera, z = c.zoom * this.dpr, d = this.dpr;
    const x = (p.x - c.x) * z, y = (p.y - 62 - c.y) * z + Math.sin(this.time * 6) * 4 * d;
    ctx.save(); ctx.globalAlpha = Math.min(1, (4 - age) * 1.5);
    ctx.fillStyle = '#7dff5a'; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineWidth = 3 * d;
    ctx.beginPath(); ctx.moveTo(x - 11 * d, y - 12 * d); ctx.lineTo(x + 11 * d, y - 12 * d); ctx.lineTo(x, y); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.font = `${Math.round(16 * d)}px "Black Ops One", sans-serif`; ctx.textAlign = 'center';
    ctx.strokeText('YOU', x, y - 18 * d); ctx.fillText('YOU', x, y - 18 * d);
    ctx.restore();
  }
  drawPops(ctx) {
    if (!this.pops.length) return;
    const c = this.camera, z = c.zoom * this.dpr;
    ctx.save(); ctx.textAlign = 'center'; ctx.font = `bold ${Math.round(22 * this.dpr)}px "Black Ops One", sans-serif`;
    for (const q of this.pops) {
      const x = (q.x - c.x) * z, y = (q.y - c.y) * z;
      ctx.globalAlpha = Math.min(1, q.t * 2.5); ctx.lineWidth = 4 * this.dpr; ctx.strokeStyle = 'rgba(0,0,0,.75)';
      ctx.strokeText(q.text, x, y); ctx.fillStyle = '#ffd94a'; ctx.fillText(q.text, x, y);
    }
    ctx.restore();
  }
  onKill(victim, killer, cause) {
    const how = { headshot: '⊕', grenade: '✸', melee: '🗡', knife: '🗡', fell: '↓', toxic: '☣', fire: '🔥' }[cause] ?? '→';
    const text = killer && killer !== victim ? `${killer.name} ${how} ${victim.name}` : `${victim.name} ${how}`;
    this.hud.kill(text);
    this.net?.emit('kill', { t: text, v: victim.id, k: killer?.id ?? null, w: killWeapon(killer, cause), c: cause });
    if (victim === this.player) this.setDeathCam(killer?.id, killWeapon(killer, cause));
    if (killer && killer !== victim) this.awardMedals(killer, victim, cause);
    if (killer === this.player && victim !== killer) Stats.weaponKill(['grenade', 'fire', 'toxic', 'melee', 'knife', 'emp'].includes(cause) ? (cause === 'melee' && killer.arsenal.machete ? 'machete' : cause) : killer.arsenal.gun.id);
    if (killer === this.player && victim !== killer) this.trackKill(cause, killer.streak);
    if (killer === this.player && victim !== killer) this.killFx(victim, cause);
    victim.streak = 0; victim.nemesis = killer && killer !== victim ? killer.id : null;
    if (this.teams && killer && killer !== victim && killer.team !== null && killer.team !== victim.team) this.teamKills[killer.team]++;
    this.rules?.onKill?.(victim, killer, cause);
    if (this.rules) return; // objective modes decide the winner themselves
    if (this.winner || !this.killLimit) return;
    if (this.mode === 'tdm') {
      const t = this.teamKills.findIndex(k => k >= this.killLimit);
      if (t >= 0) { this.winner = { name: TEAMS[t].name, team: t }; this.endTimer = 5; }
    } else if (killer && killer.kills >= this.killLimit) {
      this.winner = killer;
      this.endTimer = 5;
    }
  }

  // Daily challenge progress for the local player's kills (not in training).
  trackKill(cause, streak) {
    if (this.mode === 'training') return;
    Stats.track('kills');
    if (cause === 'headshot') Stats.track('headshots');
    if (cause === 'grenade' || cause === 'fire') Stats.track('grenade');
    if (cause === 'melee' || cause === 'knife') Stats.track('melee');
    if (streak) Stats.track('streak', streak);
  }

  // Kill-cam: a couple of seconds looking at whoever killed you.
  setDeathCam(killerId, weapon) {
    const k = killerId != null && killerId !== this.player.id ? this.byId(killerId) : null;
    this.deathCam = { killer: k, weapon, t: this.time };
    this.spectating = k;
  }

  // Who the camera watches while you're dead: the kill-cam target first, then
  // living teammates (or anyone in free-for-all). Click / Space / tap cycles.
  spectateTarget() {
    const p = this.player, dc = this.deathCam;
    if (dc?.killer?.alive && this.time - dc.t < 2.5) return dc.killer;
    const pool = this.soldiers.filter(s => s !== p && s.alive && (!this.teams || p.team === null || s.team === p.team));
    const all = pool.length ? pool : this.soldiers.filter(s => s !== p && s.alive);
    if (!all.length) return p;
    const next = this.input.hit('Space') || this.input.hit('MouseLeft') || this.input.hit('Tap');
    let i = all.indexOf(this.spectating);
    if (i < 0) i = 0; else if (next) i = (i + 1) % all.length;
    this.spectating = all[i];
    return this.spectating;
  }

  update(dt) {
    this.time += dt;
    if (this.winner) {
      this.endTimer -= dt;
      if (this.endTimer <= 0) { this.onEnd?.(); return; }
    }
    this.flash = Math.max(0, this.flash - dt * 2.5);
    if (this.countdown > 0) {
      const before = Math.ceil(this.countdown); this.countdown -= dt;
      const now = Math.ceil(this.countdown);
      if (now !== before && now <= 3) { if (now > 0) Sfx.ui?.(); else { Sfx.reward?.(); this.hud.fight = 0.9; if (this.firstTime) { Stats.d.tutorialSeen = 1; Stats.save(); } } }
    }
    for (const q of this.pops) { q.t -= dt; q.y -= 40 * dt; }
    this.pops = this.pops.filter(q => q.t > 0);
    if (this.hitstop > 0) { this.hitstop -= dt; this.input.endFrame(); return; }
    // Remember last positions so render() can interpolate between ticks.
    for (const e of this.entities) { e.prevX = e.x; e.prevY = e.y; }
    this.camPrevX = this.camera.x; this.camPrevY = this.camera.y;
    for (const e of this.entities) e.update?.(dt);
    this.entities = this.entities.filter(e => !e.dead);
    if (this.authority) this.rules?.update(dt);
    this.rules?.tips?.(this.player); // local hints for whoever is playing on this screen
    this.hud.update(dt);
    this.net?.afterUpdate();

    const p = this.player;
    const scope = p.alive ? p.arsenal.zoom : 1;
    this.camera.targetZoom = this.baseZoom / scope;
    // Look ahead toward the aim direction so you can see where you shoot.
    const look = 120 * scope;
    if (p.alive) { this.deathCam = null; this.spectating = null; }
    const focus = !p.alive ? this.spectateTarget() : p.arsenal.drone && !p.arsenal.drone.dead ? p.arsenal.drone : p;
    if (this.deathCam && focus === this.deathCam.killer) this.camera.targetZoom *= 1.2;
    this.camera.follow(focus.x, focus.y, this.map, dt, Math.cos(p.intent.aim) * look, Math.sin(p.intent.aim) * look * 0.6);
    Sfx.listener.x = p.x; Sfx.listener.y = p.y;
    if (this.input.hit('Escape') && performance.now() > (this.resumedAt ?? 0) + 250) this.quit();
    this.input.endFrame();
  }

  render(alpha = 1) {
    const { ctx, camera, map } = this;
    const p = this.player;
    camera.shakeScale = Settings.num('screenShake');
    // Interpolate camera + entities between the last two fixed ticks.
    const cx = camera.x, cy = camera.y;
    if (this.camPrevX !== undefined) { camera.x = lerp(this.camPrevX, cx, alpha); camera.y = lerp(this.camPrevY, cy, alpha); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    map.drawBackground(ctx, this.canvas.width, this.canvas.height, Settings.get('parallax') ? camera : null);
    camera.apply(ctx);
    map.drawBounds(ctx);
    map.draw(ctx, camera);
    for (const e of this.entities) {
      if (!e.draw) continue;
      const ex = e.x, ey = e.y;
      if (e.prevX !== undefined) { e.x = lerp(e.prevX, ex, alpha); e.y = lerp(e.prevY, ey, alpha); }
      // Hedges hide enemies; your own soldier shows faintly inside one.
      if (e.inBush !== undefined) {
        e.drawAlpha = !e.inBush ? 1 : e === p ? 0.55 : e.concealed ? 0 : 0.6;
      }
      e.draw(ctx);
      e.x = ex; e.y = ey;
    }
    this.rules?.draw?.(ctx);
    map.drawBushes(ctx, camera);
    this.drawAim(ctx, alpha);
    this.drawPickupPrompt(ctx);
    camera.x = cx; camera.y = cy;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    map.drawOverlay(ctx, this.canvas.width, this.canvas.height, this.time);
    this.drawScreenFx(ctx);
    this.drawYou(ctx);
    this.drawPops(ctx);
    this.hud.draw(ctx);
    this.drawObjective(ctx);
    this.drawCrosshair(ctx, alpha);
    this.touch.draw(ctx);
    // Grayscale world while you're dead.
    const gray = !p.alive && Settings.get('deathGray');
    if (gray !== this._gray || this._gray === undefined) { this._gray = gray; this.canvas.style.filter = gray ? 'grayscale(1) contrast(1.15) brightness(.9)' : 'saturate(1.18) contrast(1.06)'; }
    this._frames++;
    const now = performance.now();
    if (now - this._fpsT > 500) { this.fps = this._frames * 1000 / (now - this._fpsT); this._frames = 0; this._fpsT = now; this.autoQuality(); }
    if (Settings.get('showFps')) {
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = '#0f0'; ctx.font = '12px monospace'; ctx.textAlign = 'left';
      ctx.fillText(`${this.fps.toFixed(0)} fps  ${this.entities.length} ent`, 12, this.viewH - 12);
    }
  }

  drawScreenFx(ctx) {
    const W = this.canvas.width, H = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (Settings.get('vignette')) {
      if (this._vigW !== W || this._vigH !== H) { // pre-rendered once per screen size (a full-screen gradient every frame is slow on phones)
        const v = this._vig ??= document.createElement('canvas'); v.width = Math.ceil(W / 4); v.height = Math.ceil(H / 4);
        const c = v.getContext('2d'), w = v.width, h = v.height;
        const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
        // colour grade: warm light from above, cool shadow below
        const lg = c.createLinearGradient(0, 0, 0, h);
        lg.addColorStop(0, 'rgba(255,190,110,.10)'); lg.addColorStop(0.5, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(20,30,70,.16)');
        c.fillStyle = lg; c.fillRect(0, 0, w, h);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.5)');
        c.fillStyle = g; c.fillRect(0, 0, w, h); this._vigW = W; this._vigH = H;
      }
      ctx.drawImage(this._vig, 0, 0, W, H);
    }
    const p = this.player;
    if (p.alive && p.hp < 35) { // low health red pulse
      ctx.fillStyle = `rgba(160,0,0,${(0.35 - p.hp / 100) * (0.6 + 0.4 * Math.sin(this.time * 6))})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (p.hurtFlash > 0) { ctx.fillStyle = `rgba(200,0,0,${p.hurtFlash * 1.5})`; ctx.fillRect(0, 0, W, H); }
    this.drawHitDirs(ctx, W, H);
    if (this.flash > 0) { ctx.fillStyle = `rgba(255,250,235,${Math.min(0.8, this.flash)})`; ctx.fillRect(0, 0, W, H); }
  }

  // Laser sight: bright beam that stops at walls, with a glowing dot where it lands.
  drawAim(ctx, alpha = 1) {
    const p = this.player;
    if (p.alive && p.arsenal.aimingThrow) return this.drawThrowArc(ctx);
    if (!p.alive || !Settings.get('aimLine') || p.arsenal.drone) return;
    const px = lerp(p.prevX ?? p.x, p.x, alpha), py = lerp(p.prevY ?? p.y, p.y, alpha) - 5;
    const a = p.intent.aim - (p.arsenal.aimKick || 0) * p.facing;
    const len = p.arsenal.zoomLevel ? 900 : 320;
    const x0 = px + Math.cos(a) * 40, y0 = py + Math.sin(a) * 40;
    let x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
    const hit = this.map.raycast(x0, y0, x1, y1, 6);
    if (hit) { x1 = hit.x; y1 = hit.y; }
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(255,40,40,.9)'); g.addColorStop(1, 'rgba(255,40,40,.15)');
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,0,0,.18)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = g; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    if (hit) {
      ctx.fillStyle = 'rgba(255,60,60,.35)'; ctx.beginPath(); ctx.arc(x1, y1, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff4040'; ctx.beginPath(); ctx.arc(x1, y1, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Arrow to the current objective (flag, base, bomb site...). On screen: a marker
  // bobbing above it; off screen: an arrow on the screen edge pointing at it.
  drawObjective(ctx) {
    const o = this.player.alive && this.rules?.target?.(this.player);
    if (!o) return;
    const cam = this.camera;
    let sx = (o.x - cam.x) * cam.zoom / this.dpr, sy = (o.y - 50 - cam.y) * cam.zoom / this.dpr;
    const W = this.viewW, H = this.viewH, m = 46;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const on = sx > m && sx < W - m && sy > m && sy < H - m;
    let ang = Math.PI / 2;
    if (!on) {
      const cx = W / 2, cy = H / 2;
      ang = Math.atan2(sy - cy, sx - cx);
      const k = Math.min((W / 2 - m) / Math.abs(Math.cos(ang) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(ang) || 1e-6));
      sx = cx + Math.cos(ang) * k; sy = cy + Math.sin(ang) * k;
    } else sy += Math.sin(this.time * 5) * 4;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang);
    ctx.fillStyle = o.color; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -10); ctx.lineTo(-3, 0); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    const lx = sx - Math.cos(ang) * 24, ly = sy - Math.sin(ang) * 24 + 4;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(o.label, lx, ly);
    ctx.fillStyle = o.color; ctx.fillText(o.label, lx, ly);
  }

  // Dotted path of the throwable you're holding (hold G / 💣, release to throw).
  drawThrowArc(ctx) {
    const p = this.player, a = p.arsenal;
    const pts = predictThrow(a.throwSel, p, p.intent.aim);
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    for (const q of pts) { ctx.beginPath(); ctx.arc(q.x, q.y, 3.6, 0, Math.PI * 2); ctx.fill(); }
    pts.forEach((q, i) => {
      ctx.fillStyle = `rgba(255,255,255,${0.95 - i / pts.length * 0.5})`;
      ctx.beginPath(); ctx.arc(q.x, q.y, 2.2, 0, Math.PI * 2); ctx.fill();
    });
    const end = pts[pts.length - 1];
    if (end) {
      const r = a.throwSel === 'frag' ? 130 * 0.5 : 16;
      ctx.strokeStyle = 'rgba(255,90,60,.8)'; ctx.lineWidth = 2; ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.arc(end.x, end.y, r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
  }

  // Crosshair at the mouse (PC) or a fixed distance along the aim (touch).
  drawCrosshair(ctx, alpha) {
    const style = Settings.get('crosshair');
    const p = this.player;
    if (p.arsenal.drone && p.controller.usingTouch) return;
    if (style === 'off' || !p.alive) return;
    let sx, sy;
    const touch = p.controller.usingTouch;
    if (!touch && this.input.mouse.active) { sx = this.input.mouse.x; sy = this.input.mouse.y; }
    else {
      const cam = this.camera, a = p.intent.aim;
      const wx = lerp(p.prevX ?? p.x, p.x, alpha) + Math.cos(a) * 180, wy = lerp(p.prevY ?? p.y, p.y, alpha) - 5 + Math.sin(a) * 180;
      sx = (wx - cam.x) * cam.zoom / this.dpr; sy = (wy - cam.y) * cam.zoom / this.dpr;
    }
    const CH = 0.5; // crosshair size
    ctx.setTransform(this.dpr * CH, 0, 0, this.dpr * CH, sx * this.dpr * (1 - CH), sy * this.dpr * (1 - CH));
    const a = p.arsenal;
    const spread = 6 + (a.def.spread * 120) * (a.zoomLevel ? 0.4 : 1) + (a.aimKick || 0) * 120 + a.recoil * 8;
    const col = Settings.get('crosshairColor');
    ctx.lineCap = 'round';
    const stroke = (w, c) => {
      ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath();
      if (style === 'cross') {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(sx + dx * spread, sy + dy * spread); ctx.lineTo(sx + dx * (spread + 9), sy + dy * (spread + 9)); }
      } else if (style === 'circle') { ctx.arc(sx, sy, spread + 4, 0, Math.PI * 2); }
      ctx.stroke();
    };
    stroke(4, 'rgba(0,0,0,.6)'); stroke(2, col);
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.arc(sx, sy, 2.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx, sy, 1.6, 0, Math.PI * 2); ctx.fill();
    // hit marker when we recently damaged someone
    if (this.time - (this.lastHitMarker ?? -9) < 0.15) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath();
      for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { ctx.moveTo(sx + dx * 5, sy + dy * 5); ctx.lineTo(sx + dx * 11, sy + dy * 11); }
      ctx.stroke();
    }
  }

  // Sniper scope: black mask with a round lens around the crosshair, fine reticle, mil-dots.
  drawScope(ctx, sx, sy) {
    const W = this.viewW, H = this.viewH, R = Math.min(W, H) * 0.4;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(sx, sy, R, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(0,0,0,.93)'; ctx.fill('evenodd');
    const lens = ctx.createRadialGradient(sx, sy, R * 0.6, sx, sy, R);
    lens.addColorStop(0, 'rgba(0,0,0,0)'); lens.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.fillStyle = lens; ctx.beginPath(); ctx.arc(sx, sy, R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#111'; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(sx - R, sy); ctx.lineTo(sx + R, sy); ctx.moveTo(sx, sy - R); ctx.lineTo(sx, sy + R); ctx.stroke();
    ctx.lineWidth = 4; ctx.beginPath(); // thick posts
    ctx.moveTo(sx - R, sy); ctx.lineTo(sx - R * 0.45, sy); ctx.moveTo(sx + R * 0.45, sy); ctx.lineTo(sx + R, sy); ctx.moveTo(sx, sy + R * 0.45); ctx.lineTo(sx, sy + R); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,.85)';
    for (let i = 1; i <= 4; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.beginPath(); ctx.arc(sx + dx * i * R * 0.09, sy + dy * i * R * 0.09, 1.8, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#ff3030'; ctx.beginPath(); ctx.arc(sx, sy, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  drawPickupPrompt(ctx) {
    const p = this.player, pk = p.nearbyPickup;
    if (!p.alive || !pk || !pk.available) return;
    if (pk.manual === false || (pk.def && !pk.def.manual)) return;
    const key = p.controller.usingTouch ? '✋' : 'E';
    let text = pk.item === 'drone' ? `${key}  Pick up Drone` : `${key}  ${p.arsenal.pickupTip(pk.item)}`;
    if (pk.item !== 'drone' && p.arsenal.canDual(pk.item)) text += `   ${p.controller.usingTouch ? '2×' : 'X'}  Dual wield`;
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    const w = ctx.measureText(text).width + 14;
    const y = pk.y - 38 + Math.sin(this.time * 6) * 2;
    ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(pk.x - w / 2, y - 10, w, 18);
    ctx.strokeStyle = '#ffcc33'; ctx.lineWidth = 1; ctx.strokeRect(pk.x - w / 2 + 0.5, y - 9.5, w - 1, 17);
    ctx.fillStyle = '#ffcc33'; ctx.fillText(text, pk.x, y + 3);
  }

  // Esc / ☰: ask the shell to pause.
  quit() { this.onPause?.(); }

  destroy() {
    this.input.destroy(); this.touch.destroy(); Sfx.stopAll(); this.unsubSettings(); Sfx.onCaption = null; this.canvas.removeEventListener('touchstart', this._tap);
    this.canvas.style.filter = ''; this.canvas.classList.remove('playing');
  }
}

function killWeapon(k, cause) {
  if (!k) return cause === 'fell' ? 'gravity' : cause === 'fire' ? 'fire' : '';
  const special = { grenade: 'an explosion', fire: 'fire', toxic: 'toxic gas', knife: 'a throwing knife', emp: 'EMP', melee: k.arsenal?.machete ? 'a machete' : 'a knife' }[cause];
  return special ?? (WEAPONS[k.arsenal?.gun?.id]?.name ?? '') + (cause === 'headshot' ? ' (headshot)' : '');
}

const lerp = (a, b, t) => a + (b - a) * t;
