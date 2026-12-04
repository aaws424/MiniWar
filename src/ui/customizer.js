import { Stats, UNLOCKS } from '../progress.js';
import { Soldier } from '../entities/soldier.js';
import { PRESETS, HEADGEAR, FACES, SKIN_TONES } from '../entities/skins.js';
import { Profile } from '../profile.js';
import { WEAPONS } from '../weapons/weapons.js';

// Draws an animated soldier preview into a canvas using the real Soldier renderer.
export class SoldierPreview {
  constructor(canvas, { scale = 3.2, gun = 'rifle', walk = false } = {}) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.scale = scale; this.walk = walk;
    this.s = new Soldier({ name: '', skin: Profile.skin, x: 0, y: 0 });
    this.fake = { time: 0, player: null, map: null };
    this.s.game = this.fake;
    this.s.arsenal.slots[0] = { id: gun, ammo: WEAPONS[gun].mag, reserve: 0 };
    this.s.arsenal.active = 0;
    this.s.onGround = true;
    this.s.spawnShield = 0;
    this.s.drawLabel = () => {};
    this.running = false;
    this._frame = this._frame.bind(this);
  }
  setSkin(skin) { this.s.setSkin(skin); }
  start() { if (!this.running) { this.running = true; requestAnimationFrame(this._frame); } }
  stop() { this.running = false; }
  _frame(now) {
    if (!this.running) return;
    const t = now / 1000, s = this.s;
    this.fake.time = t;
    s.intent.aim = Math.sin(t * 0.7) * 0.25;
    s.vx = this.walk ? 120 : 0;
    s.walkPhase = t * 7;
    s.jetting = Math.sin(t * 0.5) > 0.6; s.thrust = s.jetting ? 1 : 0;
    s.onGround = !s.jetting;
    s.hp = 100;
    const c = this.canvas, dpr = Math.min(devicePixelRatio || 1, 2);
    const W = c.clientWidth, H = c.clientHeight;
    if (c.width !== W * dpr) { c.width = W * dpr; c.height = H * dpr; }
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height);
    const k = dpr * this.scale * Math.min(1, H / 260);
    ctx.setTransform(k, 0, 0, k, c.width / 2, c.height * 0.55 - (s.jetting ? Math.sin(t * 3) * 3 * k : 0));
    // ground shadow
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 22, 16, 3, 0, 0, Math.PI * 2); ctx.fill();
    s.draw(ctx);
    requestAnimationFrame(this._frame);
  }
}

// Customisation panel: presets, name, headgear, face, colours.
export function buildCustomizer(root, onChange) {
  const sk = Profile.skin;
  root.innerHTML = `
    <div class="cust-grid">
      <div class="cust-preview"><canvas id="custCanvas"></canvas></div>
      <div class="cust-controls">
        <label class="field">Callsign <input id="custName" maxlength="14" value=""></label>
        <div class="field"><span>Presets</span><div class="chips" id="custPresets"></div></div>
        <label class="field">Headgear <select id="custHead"></select></label>
        <label class="field">Face <select id="custFace"></select></label>
        <div class="field"><span>Skin</span><div class="chips" id="custTones"></div></div>
        <div class="colors">
          <label>Uniform <input type="color" data-k="uniform"></label>
          <label>Vest <input type="color" data-k="vest"></label>
          <label>Pants <input type="color" data-k="pants"></label>
          <label>Headgear <input type="color" data-k="headColor"></label>
        </div>
        <label class="field">Outfit <select id="custOutfit"><option value="swat">SWAT plate carrier</option><option value="insurgent">Chest rig</option><option value="army">Field uniform</option></select></label>
      </div>
    </div>`;
  const $ = id => root.querySelector('#' + id);
  const preview = new SoldierPreview($('custCanvas'), { scale: 3.6 });
  preview.start();
  const lockTxt = (type, v) => { const u = UNLOCKS.find(u => u.type === type && u.id === v); return u && !Stats.unlocked(type, v) ? ` 🔒 level ${u.level}` : ''; };
  const fillSel = (sel, list, type) => { for (const v of list) { const o = document.createElement('option'); o.value = v; o.textContent = v.replace(/([A-Z])/g, ' $1').toLowerCase() + lockTxt(type, v); o.disabled = !Stats.unlocked(type, v); sel.appendChild(o); } };
  fillSel($('custHead'), HEADGEAR, 'head'); fillSel($('custFace'), FACES, 'face');
  const update = () => {
    $('custName').value = Profile.name;
    $('custHead').value = sk.head; $('custFace').value = sk.face; $('custOutfit').value = sk.outfit;
    root.querySelectorAll('input[type=color]').forEach(i => { i.value = sk[i.dataset.k]; });
    root.querySelectorAll('#custTones button').forEach(b => b.classList.toggle('on', b.dataset.v === sk.skinTone));
    preview.setSkin(sk); Profile.save(); onChange?.();
  };
  for (const [id, p] of Object.entries(PRESETS)) {
    const b = document.createElement('button'); b.className = 'chip'; b.textContent = p.label + lockTxt('preset', id);
    if (!Stats.unlocked('preset', id)) { b.disabled = true; b.classList.add('locked'); }
    b.onclick = () => { Object.assign(sk, PRESETS[id], { skinTone: sk.skinTone }); update(); };
    $('custPresets').appendChild(b);
  }
  for (const tone of SKIN_TONES) {
    const b = document.createElement('button'); b.className = 'swatch'; b.style.background = tone; b.dataset.v = tone;
    b.onclick = () => { sk.skinTone = tone; update(); };
    $('custTones').appendChild(b);
  }
  $('custName').oninput = e => { Profile.name = e.target.value.trim().slice(0, 14) || 'Player'; Profile.save(); onChange?.(); };
  $('custHead').onchange = e => { sk.head = e.target.value; update(); };
  $('custFace').onchange = e => { sk.face = e.target.value; update(); };
  $('custOutfit').onchange = e => { sk.outfit = e.target.value; update(); };
  root.querySelectorAll('input[type=color]').forEach(i => { i.oninput = () => { sk[i.dataset.k] = i.value; update(); }; });
  update();
  return preview;
}
