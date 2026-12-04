// Smooth-follow camera with zoom, clamped to the map bounds.
export class Camera {
  constructor() {
    this.x = 0; this.y = 0;
    this.zoom = 1; this.targetZoom = 1;
    this.viewW = 0; this.viewH = 0;
    this.shake = 0;
    this.kx = 0; this.ky = 0; // recoil offset (world px), springs back
    this.shakeScale = 1;
  }
  kick(x, y) { this.kx += x; this.ky += y; }
  resize(w, h) { this.viewW = w; this.viewH = h; }
  // Visible world width/height at current zoom.
  get worldW() { return this.viewW / this.zoom; }
  get worldH() { return this.viewH / this.zoom; }

  follow(tx, ty, map, dt, lookX = 0, lookY = 0) {
    this.zoom += (this.targetZoom - this.zoom) * (1 - Math.exp(-dt * 7));
    const gx = tx + lookX - this.worldW / 2;
    const gy = ty + lookY - this.worldH / 2;
    const k = 1 - Math.exp(-dt * 6);
    this.x += (gx - this.x) * k;
    this.y += (gy - this.y) * k;
    if (map) {
      this.x = clamp(this.x, 0, Math.max(0, map.width - this.worldW));
      this.y = clamp(this.y, 0, Math.max(0, map.height - this.worldH));
      if (map.width < this.worldW) this.x = (map.width - this.worldW) / 2;
      if (map.height < this.worldH) this.y = (map.height - this.worldH) / 2;
    }
    this.shake = Math.max(0, this.shake - dt * 30);
    const spring = Math.exp(-dt * 12);
    this.kx *= spring; this.ky *= spring;
  }
  apply(ctx) {
    const k = this.shakeScale;
    const sx = (Math.random() - 0.5) * this.shake * k + this.kx * k;
    const sy = (Math.random() - 0.5) * this.shake * k + this.ky * k;
    ctx.setTransform(this.zoom, 0, 0, this.zoom, -(this.x + sx) * this.zoom, -(this.y + sy) * this.zoom);
  }
  screenToWorld(sx, sy) {
    return { x: sx / this.zoom + this.x, y: sy / this.zoom + this.y };
  }
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
