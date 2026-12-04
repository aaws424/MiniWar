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

const BOT_NAMES = ['Viper', 'Rook', 'Blaze', 'Ghost', 'Tank', 'Echo', 'Fox', 'Nova', 'Grit', 'Sarge'];
const BOT_COLORS = ['#d9534f', '#e67e22', '#8e44ad', '#16a085', '#7f8c8d', '#c0392b', '#d35400', '#27ae60', '#b8860b', '#6c5ce7'];

// Owns the world: map, entities, camera, HUD. Entities only need update(dt)/draw(ctx).
export class Game {
  constructor(canvas, map, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.map = map;
    this.options = options;
    this.authority = true; // false on online clients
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

    for (const m of map.markers) if (PICKUPS[m.type]) this.add(new Pickup(m.type, m.x, m.y));

    const s = this.pickSpawn();
    this.player = this.addSoldier(new Soldier({
      name: 'You', color: '#3a8ee6', x: s.x, y: s.y,
      controller: new PlayerController(this.input, this),
    }));
    this.camera.x = s.x - this.camera.worldW / 2;
    this.camera.y = s.y - this.camera.worldH / 2;

    const n = Math.max(0, Math.min(10, options.bots ?? 4));
    for (let i = 0; i < n; i++) {
      const sp = this.pickSpawn();
      this.addSoldier(new Soldier({
        name: BOT_NAMES[i % BOT_NAMES.length], color: BOT_COLORS[i % BOT_COLORS.length], x: sp.x, y: sp.y,
        controller: new BotController(options.difficulty),
      }));
    }
  }

  resize() {
    const scale = Number(Settings.get('renderScale'));
    const dpr = scale >= 2 ? Math.min(window.devicePixelRatio || 1, 2) : scale;
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.dpr = dpr;
    this.viewW = w; this.viewH = h;
    // Base zoom keeps roughly the same amount of world visible on phones and PCs.
    this.baseZoom = Math.max(0.55, Math.min(w / 850, h / 480)) * dpr;
    this.camera.resize(this.canvas.width, this.canvas.height);
    this.camera.targetZoom = this.camera.zoom = this.baseZoom;
  }

  add(e) { e.game = this; this.entities.push(e); return e; }
  addSoldier(s) { this.soldiers.push(s); return this.add(s); }
  notify(text) { this.hud.notify(text); }
  weaponName(id) { return WEAPONS[id]?.name ?? id; }
  throwIcon() { const a = this.player.arsenal; return THROWABLES[a.throwSel]?.icon; }

  // Spawn point furthest from living enemies.
  pickSpawn(forSoldier) {
    const others = this.soldiers.filter(o => o !== forSoldier && o.alive);
    let best = null, bestScore = -Infinity;
    for (const sp of this.map.spawns) {
      const d = others.length ? Math.min(...others.map(o => Math.hypot(o.x - sp.x, o.y - sp.y))) : Math.random();
      const score = d + Math.random() * 200;
      if (score > bestScore) { bestScore = score; best = sp; }
    }
    return best;
  }

  respawn(s) {
    const sp = this.pickSpawn(s);
    s.spawn(sp.x, sp.y);
  }

  onKill(victim, killer, cause) {
    const how = { headshot: '⊕', grenade: '✸', melee: '🗡', knife: '🗡', fell: '↓', toxic: '☣', fire: '🔥' }[cause] ?? '→';
    this.hud.kill(killer && killer !== victim ? `${killer.name} ${how} ${victim.name}` : `${victim.name} ${how}`);
    if (killer && this.killLimit && killer.kills >= this.killLimit && !this.winner) {
      this.winner = killer;
      this.endTimer = 4;
    }
  }

  update(dt) {
    this.time += dt;
    if (this.winner) {
      this.endTimer -= dt;
      if (this.endTimer <= 0) { this.onEnd?.(); return; }
    }
    this.flash = Math.max(0, this.flash - dt * 2.5);
    if (this.hitstop > 0) { this.hitstop -= dt; this.input.endFrame(); return; }
    // Remember last positions so render() can interpolate between ticks.
    for (const e of this.entities) { e.prevX = e.x; e.prevY = e.y; }
    this.camPrevX = this.camera.x; this.camPrevY = this.camera.y;
    for (const e of this.entities) e.update?.(dt);
    this.entities = this.entities.filter(e => !e.dead);
    this.hud.update(dt);

    const p = this.player;
    const scope = p.alive && p.arsenal.zoomLevel ? p.arsenal.def.zoom : 1;
    this.camera.targetZoom = this.baseZoom / scope;
    // Look ahead toward the aim direction so you can see where you shoot.
    const look = 120 * scope;
    const focus = p.arsenal.drone && !p.arsenal.drone.dead ? p.arsenal.drone : p;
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
      if (e.inBush !== undefined) e.drawAlpha = !e.inBush ? 1 : e === p ? 0.55 : e.concealed ? 0 : 0.6;
      e.draw(ctx);
      e.x = ex; e.y = ey;
    }
    map.drawBushes(ctx, camera);
    this.drawAim(ctx, alpha);
    this.drawPickupPrompt(ctx);
    camera.x = cx; camera.y = cy;
    this.drawScreenFx(ctx);
    this.hud.draw(ctx);
    this.drawCrosshair(ctx, alpha);
    this.touch.draw(ctx);
    // Grayscale world while you're dead.
    const gray = !p.alive && Settings.get('deathGray');
    if (gray !== this._gray) { this._gray = gray; this.canvas.style.filter = gray ? 'grayscale(1) contrast(1.15) brightness(.9)' : ''; }
    this._frames++;
    const now = performance.now();
    if (now - this._fpsT > 500) { this.fps = this._frames * 1000 / (now - this._fpsT); this._frames = 0; this._fpsT = now; }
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
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    const p = this.player;
    if (p.alive && p.hp < 35) { // low health red pulse
      ctx.fillStyle = `rgba(160,0,0,${(0.35 - p.hp / 100) * (0.6 + 0.4 * Math.sin(this.time * 6))})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (p.hurtFlash > 0) { ctx.fillStyle = `rgba(200,0,0,${p.hurtFlash * 1.5})`; ctx.fillRect(0, 0, W, H); }
    if (this.flash > 0) { ctx.fillStyle = `rgba(255,250,235,${Math.min(0.8, this.flash)})`; ctx.fillRect(0, 0, W, H); }
  }

  // Laser sight: bright beam that stops at walls, with a glowing dot where it lands.
  drawAim(ctx, alpha = 1) {
    const p = this.player;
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
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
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

  drawPickupPrompt(ctx) {
    const p = this.player, pk = p.nearbyPickup;
    if (!p.alive || !pk || !pk.available) return;
    const key = p.controller.usingTouch ? '✋' : 'E';
    const text = `${key}  ${this.weaponName(pk.item)}`;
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
    this.input.destroy(); this.touch.destroy(); Sfx.stopAll(); this.unsubSettings();
    this.canvas.style.filter = ''; this.canvas.classList.remove('playing');
  }
}

const lerp = (a, b, t) => a + (b - a) * t;
