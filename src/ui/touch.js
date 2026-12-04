import { Settings } from '../settings.js';
import { GUN_ART, THROW_ART } from '../weapons/gunArt.js';

const buzz = ms => { try { if (Settings.get('vibrate') !== false) navigator.vibrate?.(ms); } catch { /* ignore */ } };

// Vector icons for the round buttons (no emoji: they look different on every phone).
function drawIcon(ctx, id, e, x, y, r) {
  const k = r / 24; // icons are drawn on a ~24px grid
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const arrow = (x1, y1, x2, y2) => { const a = Math.atan2(y2 - y1, x2 - x1); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.moveTo(x2 - 5 * Math.cos(a - .6), y2 - 5 * Math.sin(a - .6)); ctx.lineTo(x2, y2); ctx.lineTo(x2 - 5 * Math.cos(a + .6), y2 - 5 * Math.sin(a + .6)); ctx.stroke(); };
  switch (e.icon ?? id) {
    case 'reload': ctx.beginPath(); ctx.arc(0, 0, 9, -2.6, 1.9); ctx.stroke(); arrow(-6, 8.5, -8.5, 6.6); ctx.beginPath(); ctx.moveTo(-9, -11); ctx.lineTo(-8, -4.5); ctx.lineTo(-1.5, -6); ctx.stroke(); break;
    case 'swap': arrow(-10, -4, 10, -4); arrow(10, 5, -10, 5); break;
    case 'cycle': arrow(-4, 8, -4, -9); arrow(4, -8, 4, 9); break;
    case 'menu': for (const yy of [-6, 0, 6]) { ctx.beginPath(); ctx.moveTo(-8, yy); ctx.lineTo(8, yy); ctx.stroke(); } break;
    case 'melee': // combat knife
      ctx.rotate(-0.7); ctx.fillStyle = '#e8edf0'; ctx.beginPath(); ctx.moveTo(-2, -3); ctx.lineTo(14, -1); ctx.lineTo(16, 1); ctx.lineTo(-2, 3); ctx.fill();
      ctx.fillStyle = '#9aa3a8'; ctx.fillRect(-2, 0, 15, 1.2); ctx.fillStyle = '#bbb'; ctx.fillRect(-4, -5, 2.5, 10);
      ctx.fillStyle = '#4a3324'; ctx.beginPath(); ctx.roundRect?.(-14, -2.6, 10, 5.2, 2) ?? ctx.rect(-14, -2.6, 10, 5.2); ctx.fill(); break;
    case 'pickup': // the gun on the floor if there is one, else a grabbing hand
      if (e.gun && GUN_ART[e.gun]) { ctx.scale(0.9, 0.9); ctx.translate(-8, 1); GUN_ART[e.gun].draw(ctx); }
      else { ctx.beginPath(); ctx.moveTo(-7, 10); ctx.lineTo(-7, -2); for (const fx of [-7, -2.5, 2, 6.5]) { ctx.moveTo(fx, 0); ctx.lineTo(fx, -9); } ctx.moveTo(6.5, 0); ctx.lineTo(6.5, 6); ctx.quadraticCurveTo(6, 11, 0, 11); ctx.lineTo(-7, 10); ctx.moveTo(-7, 2); ctx.lineTo(-11, -2); ctx.stroke(); }
      break;
    case 'grenade': if (e.drone) { ctx.fillStyle = '#ff5a3a'; for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(2, -12); ctx.lineTo(-2, -12); ctx.fill(); } ctx.beginPath(); ctx.arc(0, 0, 5, 0, 7); ctx.fill(); }
      else { ctx.scale(1.5, 1.5); THROW_ART[e.throwKind]?.(ctx); } break;
    case 'zoom': ctx.beginPath(); ctx.arc(0, -2, 8, 0, 7); ctx.moveTo(0, -12); ctx.lineTo(0, 8); ctx.moveTo(-10, -2); ctx.lineTo(10, -2); ctx.stroke();
      ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(e.label, 7, 9); ctx.fillText(e.label, 7, 9); break;
    case 'jet': ctx.fillStyle = '#ffb030'; ctx.beginPath(); ctx.moveTo(0, -12); ctx.quadraticCurveTo(10, 0, 0, 12); ctx.quadraticCurveTo(-10, 0, 0, -12); ctx.fill(); ctx.fillStyle = '#fff4c0'; ctx.beginPath(); ctx.ellipse(0, 4, 3, 6, 0, 0, 7); ctx.fill(); break;
    default: ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(e.label, 0, 1);
  }
  ctx.restore();
}


// On-screen controls for phones/tablets (no mouse needed).
// - Move stick: left/right to walk, up to fly with the jetpack, down to drop through platforms.
// - Aim stick: points the gun. In "auto" mode pushing it to the edge also fires.
// - Fire button + action buttons. Positions/sizes come from the saved layout
//   (Settings.touchLayout) and can be changed in the layout editor.

// Default layout: x/y are fractions of the screen, r is radius in CSS px (before size setting).
export const DEFAULT_LAYOUT = {
  move:    { x: 0.14, y: 0.72, r: 62, kind: 'stick', label: 'MOVE' },
  aim:     { x: 0.80, y: 0.72, r: 58, kind: 'stick', label: 'AIM' },
  grenade: { x: 0.66, y: 0.88, r: 30, kind: 'button', label: 'G' },
  cycle:   { x: 0.58, y: 0.92, r: 20, kind: 'button', label: '' },
  reload:  { x: 0.95, y: 0.88, r: 27, kind: 'button', label: '' },
  melee:   { x: 0.67, y: 0.55, r: 28, kind: 'button', label: '' },
  swap:    { x: 0.80, y: 0.40, r: 27, kind: 'button', label: '' },
  zoom:    { x: 0.95, y: 0.42, r: 24, kind: 'button', label: '⌕' },
  pickup:  { x: 0.56, y: 0.72, r: 31, kind: 'button', label: '' },
  dual:    { x: 0.47, y: 0.72, r: 22, kind: 'button', label: '2×' },
  menu:    { x: 0.04, y: 0.24, r: 20, kind: 'button', label: '' },
  jet:     { x: 0.30, y: 0.86, r: 32, kind: 'button', label: '' }, // only with the 'Separate jetpack button' setting
};

export function getLayout() {
  const saved = Settings.get('touchLayout') || {};
  const out = {};
  for (const [id, d] of Object.entries(DEFAULT_LAYOUT)) out[id] = { ...d, ...(saved[id] || {}) };
  if (!Settings.get('touchJetButton')) delete out.jet;
  return out;
}

// Shared drawing for the game and the editor.
function drawElement(ctx, id, e, px, py, r, alpha, active, knob) {
  ctx.globalAlpha = alpha;
  if (e.kind === 'stick') {
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.stroke();
    const kx = knob ? knob.x : px, ky = knob ? knob.y : py;
    ctx.fillStyle = active ? 'rgba(255,204,51,.85)' : 'rgba(255,255,255,.55)';
    ctx.beginPath(); ctx.arc(kx, ky, r * 0.45, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = `bold ${Math.round(r * 0.22)}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (!knob) ctx.fillText(e.label, px, py + r * 0.72);
  } else {
    ctx.fillStyle = active ? 'rgba(255,204,51,.8)' : id === 'fire' ? 'rgba(200,40,30,.55)' : 'rgba(0,0,0,.45)';
    ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.stroke();
    drawIcon(ctx, id, e, px, py, r);
  }
  ctx.globalAlpha = 1;
}

export class TouchControls {
  constructor(game) {
    this.game = game;
    this.canvas = game.canvas;
    this.state = { touching: false, moveX: 0, moveY: 0, aimX: 1, aimY: 0, aimActive: false, fire: false,
      reload: false, grenade: false, melee: false, swap: false, zoom: false, pickup: false, cycle: false };
    this.sticks = { move: null, aim: null }; // { id, ox, oy, x, y }
    this.held = new Map(); // pointerId -> button id
    this.layout = getLayout();
    this.unsub = Settings.onChange(k => { if (k === 'touchLayout' || k === 'touchJetButton') this.layout = getLayout(); });
    this._down = this._down.bind(this); this._move = this._move.bind(this); this._up = this._up.bind(this);
    this.canvas.addEventListener('pointerdown', this._down);
    window.addEventListener('pointermove', this._move);
    window.addEventListener('pointerup', this._up);
    window.addEventListener('pointercancel', this._up);
  }

  get size() { return Settings.num('touchSize') * Math.max(0.75, Math.min(1.25, Math.min(this.game.viewW, this.game.viewH) / 420)); }
  pos(id) {
    const e = this.layout[id];
    return { x: e.x * this.game.viewW, y: e.y * this.game.viewH, r: e.r * this.size };
  }

  _down(e) {
    if (e.pointerType === 'mouse') return;
    e.preventDefault();
    if (!this.state.touching) { this.state.touching = true; this.game.input.virtual = this.state; }
    this.state.lastTouch = performance.now();
    const x = e.clientX, y = e.clientY;
    // buttons first
    for (const [id, el] of Object.entries(this.layout)) {
      if (el.kind !== 'button' || this._hidden(id)) continue;
      const p = this.pos(id);
      if (Math.hypot(x - p.x, y - p.y) < p.r * 1.25) {
        if (id === 'menu') { this.game.quit?.(); return; }
        this.held.set(e.pointerId, id);
        if (id === 'fire') this.state.fireBtn = true; else if (id === 'grenade') this.state.grenadeHeld = true; else this.state[id] = true;
        if (id === 'pickup') this.state.useHeld = true;
        if (id === 'jet') this.state.jetHeld = true;
        buzz(8); this._apply(); return;
      }
    }
    // sticks: fixed mode = must touch near the stick; floating = whole screen half
    const fixed = Settings.get('fixedSticks');
    for (const id of ['move', 'aim']) {
      if (this.sticks[id]) continue;
      const p = this.pos(id);
      const near = Math.hypot(x - p.x, y - p.y) < p.r * 1.6;
      const side = id === 'move' ? x < this.game.viewW * 0.45 : x >= this.game.viewW * 0.45;
      if (near || side) {
        const o = fixed || near ? p : { x, y };
        this.sticks[id] = { id: e.pointerId, ox: o.x, oy: o.y, x, y };
        this._apply(); return;
      }
    }
  }
  _move(e) {
    for (const st of Object.values(this.sticks)) if (st && st.id === e.pointerId) { st.x = e.clientX; st.y = e.clientY; }
    this._apply();
  }
  _up(e) {
    const b = this.held.get(e.pointerId);
    if (b === 'fire') this.state.fireBtn = false;
    if (b === 'pickup') this.state.useHeld = false;
    if (b === 'jet') this.state.jetHeld = false;
    if (b === 'grenade' && this.state.grenadeHeld) { this.state.grenadeHeld = false; this.state.grenade = true; } // release = throw
    this.held.delete(e.pointerId);
    for (const k of ['move', 'aim']) if (this.sticks[k]?.id === e.pointerId) this.sticks[k] = null;
    this._apply();
  }

  _vec(id) {
    const st = this.sticks[id];
    if (!st) return { x: 0, y: 0, m: 0 };
    const r = this.pos(id).r;
    let dx = st.x - st.ox, dy = st.y - st.oy;
    const d = Math.hypot(dx, dy);
    if (d > r && !Settings.get('fixedSticks')) { st.ox = st.x - (dx / d) * r; st.oy = st.y - (dy / d) * r; }
    const m = Math.min(1, d / r);
    return { x: d ? (dx / d) * m : 0, y: d ? (dy / d) * m : 0, m };
  }

  _apply() {
    const s = this.state;
    const l = this._vec('move'), r = this._vec('aim');
    s.moveX = l.x; s.moveY = l.y;
    s.aimActive = r.m > 0.2;
    if (s.aimActive) { s.aimX = r.x; s.aimY = r.y; }
    const auto = true; // like Mini Militia: push the aim stick to the edge to shoot
    const was = s.fire; s.fire = auto && s.aimActive && r.m > 0.8;
    if (s.fire && !was) buzz(12);
  }

  // Grenade buttons only show when there is something to throw (or a drone to detonate).
  _hidden(id) {
    if (id !== 'grenade' && id !== 'cycle') return false;
    const a = this.game.player?.arsenal; if (!a) return false;
    const drone = a.drone && !a.drone.dead, kinds = Object.values(a.throwables).filter(n => n > 0).length;
    return id === 'cycle' ? drone || kinds < 2 : !kinds && !drone;
  }
  draw(ctx) {
    if (!this.state.touching) return;
    const g = this.game, k = g.dpr;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const alpha = Settings.num('touchOpacity');
    const heldIds = new Set(this.held.values());
    const canPick = !!g.player.nearbyPickup;
    for (const [id, el] of Object.entries(this.layout)) {
      const st = this.sticks[id];
      const p = st ? { x: st.ox, y: st.oy, r: this.pos(id).r } : this.pos(id);
      let a = alpha;
      if (id === 'pickup') a = canPick ? Math.min(1, alpha + 0.3) : alpha * 0.35;
      if (id === 'grenade' || id === 'cycle') { // only shown when you have something to throw (or a drone to blow up)
        if (this._hidden(id)) continue;
        const a2 = g.player.arsenal;
        if (id === 'grenade') { el.drone = !!(a2.drone && !a2.drone.dead); el.throwKind = a2.throwSel; }
      }
      if (id === 'zoom' && g.player) el.label = g.player.arsenal.zoom + 'x';
      if (id === 'pickup') el.gun = g.player.nearbyPickup?.type === 'weapon' ? g.player.nearbyPickup.item : null;
      drawElement(ctx, id, el, p.x, p.y, p.r, a, heldIds.has(id) || (id === 'pickup' && canPick && Math.sin(g.time * 8) > 0), st ? { x: p.x + this._vec(id).x * p.r, y: p.y + this._vec(id).y * p.r } : null);
      if (id === 'aim') { // fire zone: push the knob past this ring to shoot
        ctx.globalAlpha = this.state.fire ? 0.9 : alpha * 0.8; ctx.strokeStyle = this.state.fire ? '#ff4030' : 'rgba(255,90,60,.7)';
        ctx.lineWidth = this.state.fire ? 4 : 2; ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.8, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      }
    }
  }

  destroy() {
    this.unsub();
    this.canvas.removeEventListener('pointerdown', this._down);
    window.removeEventListener('pointermove', this._move);
    window.removeEventListener('pointerup', this._up);
    window.removeEventListener('pointercancel', this._up);
  }
}

// Full-screen drag-and-drop editor for the touch layout. Works with mouse or touch.
export class LayoutEditor {
  constructor(canvas, onDone) {
    this.canvas = canvas; this.onDone = onDone;
    this.layout = getLayout();
    this.drag = null;
    this.selected = null;
    this.ctx = canvas.getContext('2d');
    this.bar = document.createElement('div');
    this.bar.className = 'editor-bar';
    this.bar.innerHTML = `<span>Drag buttons to move them. Tap one, then resize:</span>
      <button data-a="smaller">−</button><button data-a="bigger">+</button>
      <button data-a="reset">Reset</button><button data-a="done">Save</button>`;
    document.body.appendChild(this.bar);
    this.bar.onclick = e => this._action(e.target.dataset.a);
    this._down = this._down.bind(this); this._move = this._move.bind(this); this._up = this._up.bind(this);
    canvas.addEventListener('pointerdown', this._down);
    window.addEventListener('pointermove', this._move);
    window.addEventListener('pointerup', this._up);
    this._raf = requestAnimationFrame(() => this.draw());
  }
  get W() { return window.innerWidth; } get H() { return window.innerHeight; }
  get size() { return Settings.num('touchSize') * Math.max(0.75, Math.min(1.25, Math.min(this.W, this.H) / 420)); }
  _hit(x, y) {
    let best = null, bd = Infinity;
    for (const [id, e] of Object.entries(this.layout)) {
      const d = Math.hypot(x - e.x * this.W, y - e.y * this.H);
      if (d < e.r * this.size * 1.2 && d < bd) { bd = d; best = id; }
    }
    return best;
  }
  _down(e) {
    e.preventDefault();
    const id = this._hit(e.clientX, e.clientY);
    this.selected = id;
    if (id) this.drag = { id, pid: e.pointerId, dx: this.layout[id].x * this.W - e.clientX, dy: this.layout[id].y * this.H - e.clientY };
  }
  _move(e) {
    if (!this.drag || this.drag.pid !== e.pointerId) return;
    const el = this.layout[this.drag.id];
    el.x = Math.max(0.02, Math.min(0.98, (e.clientX + this.drag.dx) / this.W));
    el.y = Math.max(0.04, Math.min(0.96, (e.clientY + this.drag.dy) / this.H));
  }
  _up() { this.drag = null; }
  _action(a) {
    if (!a) return;
    const sel = this.selected && this.layout[this.selected];
    if (a === 'bigger' && sel) sel.r = Math.min(110, sel.r * 1.12);
    if (a === 'smaller' && sel) sel.r = Math.max(14, sel.r / 1.12);
    if (a === 'reset') this.layout = JSON.parse(JSON.stringify(DEFAULT_LAYOUT));
    if (a === 'done') {
      const save = {};
      for (const [id, e] of Object.entries(this.layout)) save[id] = { x: e.x, y: e.y, r: e.r };
      Settings.set('touchLayout', save);
      this.close();
    }
  }
  close() {
    cancelAnimationFrame(this._raf);
    this.canvas.removeEventListener('pointerdown', this._down);
    window.removeEventListener('pointermove', this._move);
    window.removeEventListener('pointerup', this._up);
    this.bar.remove();
    this.onDone?.();
  }
  draw() {
    const c = this.ctx, dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = this.W * dpr; this.canvas.height = this.H * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = c.createLinearGradient(0, 0, 0, this.H);
    g.addColorStop(0, '#24324d'); g.addColorStop(1, '#4b3a3a');
    c.fillStyle = g; c.fillRect(0, 0, this.W, this.H);
    c.fillStyle = 'rgba(255,255,255,.06)';
    for (let x = 0; x < this.W; x += 40) c.fillRect(x, 0, 1, this.H);
    for (let y = 0; y < this.H; y += 40) c.fillRect(0, y, this.W, 1);
    for (const [id, e] of Object.entries(this.layout)) {
      const px = e.x * this.W, py = e.y * this.H, r = e.r * this.size;
      drawElement(c, id, e, px, py, r, Settings.num('touchOpacity') + 0.2, id === this.selected, null);
      c.fillStyle = '#ffcc33'; c.font = '11px sans-serif'; c.textAlign = 'center';
      c.fillText(id, px, py - r - 8);
    }
    this._raf = requestAnimationFrame(() => this.draw());
  }
}
