// On-screen twin-stick controls for phones/tablets. Appears after the first touch.
// Left stick: move (push up to fly, down to drop through platforms).
// Right stick: aim; pushing past the ring fires.
const BUTTONS = [
  { id: 'reload', label: 'R', dx: -70, dy: -190 },
  { id: 'grenade', label: '✸', dx: -150, dy: -150 },
  { id: 'melee', label: '✊', dx: -190, dy: -70 },
  { id: 'swap', label: '⇄', dx: 10, dy: -200 },
  { id: 'zoom', label: '⌕', dx: -230, dy: -210 },
];

export class TouchControls {
  constructor(game) {
    this.game = game;
    this.canvas = game.canvas;
    this.state = { touching: false, moveX: 0, moveY: 0, aimX: 1, aimY: 0, aimActive: false, fire: false,
      reload: false, grenade: false, melee: false, swap: false, zoom: false };
    this.sticks = { left: null, right: null }; // { id, ox, oy, x, y }
    this.radius = 60;
    this.pressedBtn = new Map(); // pointerId -> button id
    this._down = this._down.bind(this); this._move = this._move.bind(this); this._up = this._up.bind(this);
    this.canvas.addEventListener('pointerdown', this._down);
    window.addEventListener('pointermove', this._move);
    window.addEventListener('pointerup', this._up);
    window.addEventListener('pointercancel', this._up);
  }

  get scale() { return Math.max(0.7, Math.min(1.2, Math.min(this.game.viewW, this.game.viewH) / 420)); }

  // Right-hand anchor that the action buttons hang off (CSS pixels).
  anchor() { return { x: this.game.viewW - 90 * this.scale, y: this.game.viewH - 90 * this.scale }; }
  buttonPos(b) { const a = this.anchor(), s = this.scale; return { x: a.x + b.dx * s, y: a.y + b.dy * s, r: 26 * s }; }

  _down(e) {
    if (e.pointerType === 'mouse') return;
    e.preventDefault();
    this.state.touching = true;
    this.game.input.virtual = this.state;
    const x = e.clientX, y = e.clientY;
    for (const b of BUTTONS) {
      const p = this.buttonPos(b);
      if (Math.hypot(x - p.x, y - p.y) < p.r * 1.2) { this.state[b.id] = true; this.pressedBtn.set(e.pointerId, b.id); return; }
    }
    if (x < 60 && y > 44 && y < 90) { this.game.quit?.(); return; } // menu button
    const side = x < this.game.viewW / 2 ? 'left' : 'right';
    if (!this.sticks[side]) this.sticks[side] = { id: e.pointerId, ox: x, oy: y, x, y };
    this._apply();
  }
  _move(e) {
    for (const st of Object.values(this.sticks)) if (st && st.id === e.pointerId) { st.x = e.clientX; st.y = e.clientY; }
    this._apply();
  }
  _up(e) {
    this.pressedBtn.delete(e.pointerId);
    for (const k of ['left', 'right']) if (this.sticks[k]?.id === e.pointerId) this.sticks[k] = null;
    this._apply();
  }

  _vec(st) {
    if (!st) return { x: 0, y: 0, m: 0 };
    const r = this.radius * this.scale;
    let dx = st.x - st.ox, dy = st.y - st.oy;
    const d = Math.hypot(dx, dy);
    if (d > r) { st.ox = st.x - (dx / d) * r; st.oy = st.y - (dy / d) * r; dx = (dx / d) * r; dy = (dy / d) * r; }
    return { x: dx / r, y: dy / r, m: Math.min(1, d / r) };
  }

  _apply() {
    const s = this.state;
    const l = this._vec(this.sticks.left), r = this._vec(this.sticks.right);
    s.moveX = l.x; s.moveY = l.y;
    s.aimActive = r.m > 0.15;
    if (s.aimActive) { s.aimX = r.x; s.aimY = r.y; }
    s.fire = r.m > 0.85;
  }

  draw(ctx) {
    if (!this.state.touching) return;
    const g = this.game, k = g.dpr;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const sc = this.scale, R = this.radius * sc;
    for (const st of Object.values(this.sticks)) {
      if (!st) continue;
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(st.ox, st.oy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.beginPath(); ctx.arc(st.x, st.y, R * 0.45, 0, Math.PI * 2); ctx.fill();
    }
    ctx.font = `${18 * sc}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const b of BUTTONS) {
      const p = this.buttonPos(b);
      const held = [...this.pressedBtn.values()].includes(b.id);
      ctx.fillStyle = held ? 'rgba(255,204,51,.6)' : 'rgba(0,0,0,.35)';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(b.label, p.x, p.y);
    }
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(12, 50, 36, 30);
    ctx.fillStyle = '#fff'; ctx.fillText('☰', 30, 65);
  }

  destroy() {
    this.canvas.removeEventListener('pointerdown', this._down);
    window.removeEventListener('pointermove', this._move);
    window.removeEventListener('pointerup', this._up);
    window.removeEventListener('pointercancel', this._up);
  }
}
