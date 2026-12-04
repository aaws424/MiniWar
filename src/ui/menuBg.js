// Animated battlefield behind the main menu: burning skyline, searchlights,
// distant explosions, embers, a passing helicopter and barbed wire.
export class MenuBackground {
  constructor(canvas) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.t = 0; this.running = false;
    this.embers = Array.from({ length: 90 }, () => this._ember(true));
    this.blasts = [];
    this.heli = { x: -300, y: 0.22, dir: 1 };
    const rnd = mulberry(7);
    this.layers = [0.35, 0.55, 0.8].map((depth, i) => {
      const b = []; let x = 0;
      while (x < 3000) { const w = 40 + rnd() * 90; b.push({ x, w, h: (60 + rnd() * 220) * (1 - i * 0.25), broken: rnd() < 0.5, win: rnd() }); x += w + rnd() * 30; }
      return { depth, b, color: ['#2a1a1c', '#1c1214', '#0e0a0b'][i] };
    });
    this._frame = this._frame.bind(this);
  }
  _ember(init) {
    return { x: Math.random(), y: init ? Math.random() : 1.05, v: 0.02 + Math.random() * 0.06, s: 1 + Math.random() * 2.5, w: Math.random() * 6 };
  }
  start() { if (!this.running) { this.running = true; this.last = performance.now(); requestAnimationFrame(this._frame); } }
  stop() { this.running = false; }
  _frame(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.t += dt;
    this.draw(dt);
    requestAnimationFrame(this._frame);
  }
  draw(dt) {
    const c = this.c, ctx = this.ctx, dpr = Math.min(devicePixelRatio || 1, 2);
    const W = innerWidth, H = innerHeight;
    if (c.width !== W * dpr || c.height !== H * dpr) { c.width = W * dpr; c.height = H * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // sky: smoky dusk with a burning horizon
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b0d12'); g.addColorStop(0.45, '#2a1c1e'); g.addColorStop(0.75, '#7a3a1e'); g.addColorStop(1, '#1a0e0a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // horizon fire glow pulsing
    const glow = ctx.createRadialGradient(W * 0.6, H * 0.8, 0, W * 0.6, H * 0.8, W * 0.7);
    glow.addColorStop(0, `rgba(255,110,30,${0.35 + Math.sin(this.t * 1.3) * 0.05})`); glow.addColorStop(1, 'rgba(255,60,0,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

    // distant explosions
    if (Math.random() < dt * 0.9) this.blasts.push({ x: Math.random() * W, y: H * (0.62 + Math.random() * 0.12), t: 0, r: 30 + Math.random() * 60 });
    for (const b of this.blasts) {
      b.t += dt;
      const k = Math.max(0, 1 - b.t / 1.2);
      const gr = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * (1 + b.t * 2));
      gr.addColorStop(0, `rgba(255,220,150,${k * 0.9})`); gr.addColorStop(0.4, `rgba(255,120,40,${k * 0.5})`); gr.addColorStop(1, 'rgba(255,60,0,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * (1 + b.t * 2), 0, Math.PI * 2); ctx.fill();
    }
    this.blasts = this.blasts.filter(b => b.t < 1.2);

    // searchlights
    for (let i = 0; i < 3; i++) {
      const bx = W * (0.15 + i * 0.35), by = H * 0.85;
      const a = -Math.PI / 2 + Math.sin(this.t * (0.3 + i * 0.12) + i * 2) * 0.55;
      ctx.save(); ctx.translate(bx, by); ctx.rotate(a);
      const lg = ctx.createLinearGradient(0, 0, H * 1.2, 0);
      lg.addColorStop(0, 'rgba(255,250,220,.22)'); lg.addColorStop(1, 'rgba(255,250,220,0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(H * 1.2, -H * 0.14); ctx.lineTo(H * 1.2, H * 0.14); ctx.lineTo(0, 4); ctx.fill();
      ctx.restore();
    }

    // helicopter silhouette
    const h = this.heli;
    h.x += h.dir * dt * 90;
    if (h.x > W + 300) { h.dir = -1; h.y = 0.12 + Math.random() * 0.2; }
    if (h.x < -300) { h.dir = 1; h.y = 0.12 + Math.random() * 0.2; }
    this._heli(ctx, h.x, H * h.y, h.dir);

    // ruined skyline layers (parallax drift)
    for (const L of this.layers) {
      ctx.fillStyle = L.color;
      const off = (this.t * 12 * L.depth) % 3000;
      for (const b of L.b) {
        let x = b.x - off; if (x + b.w < 0) x += 3000;
        if (x > W) continue;
        const top = H * (0.5 + L.depth * 0.35) - b.h;
        ctx.beginPath(); ctx.moveTo(x, H);
        ctx.lineTo(x, top);
        if (b.broken) { ctx.lineTo(x + b.w * 0.3, top - 15); ctx.lineTo(x + b.w * 0.5, top + 10); ctx.lineTo(x + b.w * 0.8, top - 6); }
        ctx.lineTo(x + b.w, top); ctx.lineTo(x + b.w, H); ctx.fill();
        if (L.depth < 0.6) { // burning windows
          ctx.fillStyle = `rgba(255,150,60,${0.25 + 0.15 * Math.sin(this.t * 3 + b.x)})`;
          for (let wy = top + 12; wy < H; wy += 18) for (let wx = x + 6; wx < x + b.w - 8; wx += 14) if (((wx * 7 + wy * 3) | 0) % 5 === 0) ctx.fillRect(wx, wy, 5, 7);
          ctx.fillStyle = L.color;
        }
      }
    }

    // smoke columns
    for (let i = 0; i < 4; i++) {
      const sx = (W * (0.2 + i * 0.22) + Math.sin(this.t * 0.2 + i) * 20);
      for (let k = 0; k < 8; k++) {
        const p = ((this.t * 0.05 + k / 8 + i * 0.13) % 1);
        ctx.fillStyle = `rgba(30,25,25,${0.25 * (1 - p)})`;
        ctx.beginPath(); ctx.arc(sx + p * 80, H * 0.75 - p * H * 0.6, 30 + p * 90, 0, Math.PI * 2); ctx.fill();
      }
    }

    // embers
    for (const e of this.embers) {
      e.y -= e.v * dt; e.x += Math.sin(this.t + e.w) * 0.0006;
      if (e.y < -0.05) Object.assign(e, this._ember(false));
      ctx.fillStyle = `rgba(255,${140 + (e.w * 15 | 0)},60,${0.5 + 0.5 * Math.sin(this.t * 5 + e.w)})`;
      ctx.fillRect(e.x * W, e.y * H, e.s, e.s);
    }

    // barbed wire + ground
    ctx.fillStyle = '#070505'; ctx.fillRect(0, H * 0.93, W, H * 0.07);
    ctx.strokeStyle = '#1a1414'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x < W + 40; x += 40) { ctx.moveTo(x, H * 0.93); ctx.lineTo(x, H * 0.86); }
    ctx.stroke();
    ctx.lineWidth = 1.2; ctx.beginPath();
    for (let x = 0; x < W; x += 6) { const y = H * 0.885 + Math.sin(x * 0.15) * 6; x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.stroke();
    // vignette
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.7)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }
  _heli(ctx, x, y, dir) {
    ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
    ctx.fillStyle = '#0a0808';
    ctx.beginPath(); ctx.ellipse(0, 0, 34, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-80, -4, 60, 6); ctx.fillRect(-84, -14, 6, 16);
    ctx.fillRect(-20, 12, 40, 3); ctx.fillRect(-12, 8, 3, 6); ctx.fillRect(10, 8, 3, 6);
    const r = 60 * Math.abs(Math.sin(this.t * 40));
    ctx.fillRect(-r, -16, r * 2, 2);
    ctx.fillStyle = 'rgba(255,60,40,' + (Math.sin(this.t * 8) > 0 ? 0.9 : 0.1) + ')';
    ctx.fillRect(-82, -16, 3, 3);
    ctx.restore();
  }
}

function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
