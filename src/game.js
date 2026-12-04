import { Camera } from './core/camera.js';

// Owns the world: map, entities, camera. Systems plug in via update/draw.
export class Game {
  constructor(canvas, map) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.map = map;
    this.camera = new Camera();
    this.entities = [];
    this.time = 0;
    this.resize();
    const s = map.spawns[0];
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
    this.baseZoom = Math.max(0.5, Math.min(w / 1100, h / 620)) * dpr;
    this.camera.resize(this.canvas.width, this.canvas.height);
    this.camera.targetZoom = this.camera.zoom = this.baseZoom;
  }

  add(e) { e.game = this; this.entities.push(e); return e; }

  update(dt) {
    this.time += dt;
    for (const e of this.entities) e.update?.(dt);
    this.entities = this.entities.filter(e => !e.dead);
  }

  render() {
    const { ctx, camera, map } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    map.drawBackground(ctx, this.canvas.width, this.canvas.height);
    camera.apply(ctx);
    map.draw(ctx, camera);
    for (const e of this.entities) e.draw?.(ctx);
  }
}
