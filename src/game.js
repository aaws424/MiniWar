import { Camera } from './core/camera.js';
import { Input } from './core/input.js';
import { Soldier } from './entities/soldier.js';
import { PlayerController } from './controllers/player.js';

// Owns the world: map, entities, camera. Systems plug in via update/draw.
export class Game {
  constructor(canvas, map, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.map = map;
    this.options = options;
    this.camera = new Camera();
    this.input = new Input(canvas);
    this.entities = [];
    this.soldiers = [];
    this.time = 0;
    this.resize();

    const s = this.pickSpawn();
    this.player = this.addSoldier(new Soldier({
      name: 'You', color: '#3a8ee6', x: s.x, y: s.y,
      controller: new PlayerController(this.input, this),
    }));
    this.camera.x = s.x - this.camera.worldW / 2;
    this.camera.y = s.y - this.camera.worldH / 2;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.dpr = dpr;
    this.viewW = w; this.viewH = h;
    // Base zoom keeps roughly the same amount of world visible on phones and PCs.
    this.baseZoom = Math.max(0.45, Math.min(w / 1100, h / 620)) * dpr;
    this.camera.resize(this.canvas.width, this.canvas.height);
    this.camera.targetZoom = this.camera.zoom = this.baseZoom;
  }

  add(e) { e.game = this; this.entities.push(e); return e; }
  addSoldier(s) { this.soldiers.push(s); return this.add(s); }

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

  update(dt) {
    this.time += dt;
    for (const e of this.entities) e.update?.(dt);
    this.entities = this.entities.filter(e => !e.dead);
    const p = this.player;
    // Look ahead toward the aim direction so you can see where you shoot.
    const look = 120 / (this.camera.zoom / this.baseZoom);
    this.camera.follow(p.x, p.y, this.map, dt, Math.cos(p.intent.aim) * look, Math.sin(p.intent.aim) * look * 0.6);
    this.input.endFrame();
  }

  render() {
    const { ctx, camera, map } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    map.drawBackground(ctx, this.canvas.width, this.canvas.height);
    camera.apply(ctx);
    map.draw(ctx, camera);
    for (const e of this.entities) e.draw?.(ctx);
  }

  destroy() { this.input.destroy(); }
}
