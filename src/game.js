import { Camera } from './core/camera.js';
import { Input } from './core/input.js';
import { Soldier } from './entities/soldier.js';
import { Pickup, PICKUPS } from './entities/pickup.js';
import { PlayerController } from './controllers/player.js';
import { BotController } from './ai/bot.js';
import { Hud } from './ui/hud.js';
import { TouchControls } from './ui/touch.js';
import { WEAPONS } from './weapons/weapons.js';
import { Sfx } from './audio/sfx.js';

const BOT_NAMES = ['Viper', 'Rook', 'Blaze', 'Ghost', 'Tank', 'Echo', 'Fox', 'Nova', 'Grit', 'Sarge'];
const BOT_COLORS = ['#d9534f', '#e67e22', '#8e44ad', '#16a085', '#7f8c8d', '#c0392b', '#d35400', '#27ae60', '#b8860b', '#6c5ce7'];

// Owns the world: map, entities, camera, HUD. Entities only need update(dt)/draw(ctx).
export class Game {
  constructor(canvas, map, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.map = map;
    this.options = options;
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
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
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
    const how = { headshot: '⊕', grenade: '✸', melee: '✊', fell: '↓' }[cause] ?? '→';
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
    this.camera.follow(p.x, p.y, this.map, dt, Math.cos(p.intent.aim) * look, Math.sin(p.intent.aim) * look * 0.6);
    Sfx.listener.x = p.x; Sfx.listener.y = p.y;
    if (this.input.hit('Escape')) this.quit();
    this.input.endFrame();
  }

  render(alpha = 1) {
    const { ctx, camera, map } = this;
    // Interpolate camera + entities between the last two fixed ticks.
    const cx = camera.x, cy = camera.y;
    if (this.camPrevX !== undefined) { camera.x = lerp(this.camPrevX, cx, alpha); camera.y = lerp(this.camPrevY, cy, alpha); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    map.drawBackground(ctx, this.canvas.width, this.canvas.height, camera);
    camera.apply(ctx);
    map.drawBounds(ctx);
    map.draw(ctx, camera);
    for (const e of this.entities) {
      if (!e.draw) continue;
      const ex = e.x, ey = e.y;
      if (e.prevX !== undefined) { e.x = lerp(e.prevX, ex, alpha); e.y = lerp(e.prevY, ey, alpha); }
      e.draw(ctx);
      e.x = ex; e.y = ey;
    }
    this.drawAim(ctx, alpha);
    camera.x = cx; camera.y = cy;
    this.drawVignette(ctx);
    this.hud.draw(ctx);
    this.touch.draw(ctx);
  }

  drawVignette(ctx) {
    const W = this.canvas.width, H = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const p = this.player;
    if (p.alive && p.hp < 35) { // low health red pulse
      ctx.fillStyle = `rgba(160,0,0,${(0.35 - p.hp / 100) * (0.6 + 0.4 * Math.sin(this.time * 6))})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // Dotted aim line from the player's gun (helps on touch screens).
  drawAim(ctx, alpha = 1) {
    const p = this.player;
    if (!p.alive) return;
    const px = lerp(p.prevX ?? p.x, p.x, alpha), py = lerp(p.prevY ?? p.y, p.y, alpha) - 5;
    const a = p.intent.aim, len = p.arsenal.zoomLevel ? 500 : 140;
    const x0 = px + Math.cos(a) * 45, y0 = py + Math.sin(a) * 45;
    ctx.strokeStyle = 'rgba(255,60,60,.6)'; ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 6]);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + Math.cos(a) * len, y0 + Math.sin(a) * len); ctx.stroke();
    ctx.setLineDash([]);
  }

  quit() { this.onEnd?.(); }

  destroy() { this.input.destroy(); this.touch.destroy(); Sfx.stopAll(); }
}

const lerp = (a, b, t) => a + (b - a) * t;
