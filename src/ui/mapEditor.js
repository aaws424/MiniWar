import { THEMES } from '../world/map.js';

// In-menu map editor. Custom maps live in localStorage under "custom:<name>" ids
// and work in the map pickers like built-in maps (online, the host sends the
// map data to everyone in the start message).
const KEY = 'miniwar.customMaps';
export const CustomMaps = {
  all() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } },
  get(id) { return this.all()[id.replace(/^custom:/, '')] ?? null; },
  save(data) { const m = this.all(); m[data.name] = data; try { localStorage.setItem(KEY, JSON.stringify(m)); } catch {} },
  remove(name) { const m = this.all(); delete m[name]; try { localStorage.setItem(KEY, JSON.stringify(m)); } catch {} },
  ids() { return Object.keys(this.all()).map(n => 'custom:' + n); },
};

const BRUSHES = [
  ['.', 'Air', '#26324a'], ['#', 'Rock', '#7a5a3e'], ['=', 'Platform', '#c9a46a'], ['B', 'Hedge', '#3f7a2c'],
  ['P', 'Spawn', '#4aa3ff'], ['W', 'Weapon', '#ffcc33'], ['H', 'Health', '#ff5a5a'], ['N', 'Grenades', '#9adf5a'], ['D', 'Drone', '#c07aff'],
];
const COLOR = Object.fromEntries(BRUSHES.map(b => [b[0], b[2]]));

export class MapEditor {
  constructor(root, { onChange, onTest }) {
    this.root = root; this.onChange = onChange; this.onTest = onTest;
    this.brush = '#'; this.size = 1; this.mirror = true; this.cell = 10;
    this.blank(96, 36);
    root.innerHTML = `
      <div class="me-bar">
        <input id="meName" placeholder="Map name" maxlength="24" value="My Map">
        <select id="meTheme">${Object.keys(THEMES).map(t => `<option>${t}</option>`).join('')}</select>
        <label>W <input id="meW" type="number" min="40" max="200" value="96"></label>
        <label>H <input id="meH" type="number" min="20" max="80" value="36"></label>
        <button id="meNew">New</button>
        <select id="meLoad"><option value="">Load…</option></select>
      </div>
      <div class="me-bar" id="meBrushes">${BRUSHES.map(b => `<button data-b="${b[0]}" style="--c:${b[2]}">${b[1]}</button>`).join('')}
        <label><input id="meMirror" type="checkbox" checked> Mirror</label>
        <select id="meSize"><option value="1">1×1</option><option value="2">2×2</option><option value="3">3×3</option></select>
      </div>
      <div class="me-wrap"><canvas id="meCanvas"></canvas></div>
      <div class="me-bar"><button id="meSave" class="big">SAVE</button><button id="meTest">▶ Test</button><button id="meDel" class="secondary">Delete</button><span class="note" id="meMsg"></span></div>`;
    const q = s => root.querySelector(s);
    this.cv = q('#meCanvas'); this.ctx = this.cv.getContext('2d');
    root.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { this.brush = b.dataset.b; this.syncBrushes(); });
    q('#meMirror').onchange = e => this.mirror = e.target.checked;
    q('#meSize').onchange = e => this.size = Number(e.target.value);
    q('#meNew').onclick = () => { this.blank(clamp(+q('#meW').value, 40, 200), clamp(+q('#meH').value, 20, 80)); this.draw(); };
    q('#meLoad').onchange = async e => { const v = e.target.value; e.target.value = ''; if (v) this.load(await fetchMap(v)); };
    q('#meSave').onclick = () => { const d = this.data(); if (!this.check(d)) return; CustomMaps.save(d); this.msg('Saved as custom:' + d.name); this.refreshLoad(); onChange?.(); };
    q('#meTest').onclick = () => { const d = this.data(); if (this.check(d)) onTest?.(d); };
    q('#meDel').onclick = () => { const n = q('#meName').value.trim(); if (CustomMaps.all()[n] && confirm(`Delete "${n}"?`)) { CustomMaps.remove(n); this.msg('Deleted'); this.refreshLoad(); onChange?.(); } };
    const paint = e => {
      const r = this.cv.getBoundingClientRect(), p = e.touches?.[0] ?? e;
      const x = Math.floor((p.clientX - r.left) / r.width * this.W), y = Math.floor((p.clientY - r.top) / r.height * this.H);
      this.paint(x, y); this.draw(); e.preventDefault();
    };
    let down = false;
    this.cv.addEventListener('pointerdown', e => { down = true; this.cv.setPointerCapture(e.pointerId); paint(e); });
    this.cv.addEventListener('pointermove', e => down && paint(e));
    this.cv.addEventListener('pointerup', () => down = false);
    this.syncBrushes(); this.refreshLoad(); this.draw();
  }
  msg(t) { this.root.querySelector('#meMsg').textContent = t; }
  syncBrushes() { this.root.querySelectorAll('[data-b]').forEach(b => b.classList.toggle('on', b.dataset.b === this.brush)); }
  async refreshLoad() {
    let ids = [];
    try { ids = await (await fetch('maps/index.json')).json(); } catch {}
    this.root.querySelector('#meLoad').innerHTML = '<option value="">Load…</option>' + [...ids, ...CustomMaps.ids()].map(i => `<option>${i}</option>`).join('');
  }
  blank(W, H) {
    this.W = W; this.H = H;
    this.g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => x === 0 || y === 0 || x === W - 1 || y >= H - 3 ? '#' : '.'));
  }
  load(d) {
    if (!d) return;
    this.H = d.tiles.length; this.W = Math.max(...d.tiles.map(r => r.length));
    this.g = d.tiles.map(r => Array.from({ length: this.W }, (_, i) => r[i] ?? '.'));
    const q = s => this.root.querySelector(s);
    q('#meName').value = d.name; q('#meTheme').value = d.theme || 'forest'; q('#meW').value = this.W; q('#meH').value = this.H;
    this.draw();
  }
  paint(cx, cy) {
    const o = Math.floor((this.size - 1) / 2);
    for (let dy = 0; dy < this.size; dy++) for (let dx = 0; dx < this.size; dx++) {
      const x = cx - o + dx, y = cy - o + dy;
      this.set(x, y);
      if (this.mirror) this.set(this.W - 1 - x, y);
    }
  }
  set(x, y) {
    if (x <= 0 || y <= 0 || x >= this.W - 1 || y >= this.H - 1) return; // keep the outer wall
    this.g[y][x] = this.brush;
  }
  data() {
    const name = this.root.querySelector('#meName').value.trim().replace(/[^\w \-]/g, '') || 'My Map';
    return { name, tileSize: 32, theme: this.root.querySelector('#meTheme').value, tiles: this.g.map(r => r.join('')) };
  }
  check(d) {
    const spawns = d.tiles.join('').split('P').length - 1;
    if (spawns < 2) { this.msg('Place at least 2 spawn points (P).'); return false; }
    return true;
  }
  draw() {
    const { W, H, cell } = this, c = this.ctx;
    this.cv.width = W * cell; this.cv.height = H * cell;
    c.fillStyle = COLOR['.']; c.fillRect(0, 0, W * cell, H * cell);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const ch = this.g[y][x]; if (ch === '.') continue;
      c.fillStyle = COLOR[ch] ?? '#888';
      if (ch === '=') c.fillRect(x * cell, y * cell, cell, cell / 3);
      else if ('PWHND'.includes(ch)) { c.beginPath(); c.arc((x + 0.5) * cell, (y + 0.5) * cell, cell * 0.45, 0, 7); c.fill(); }
      else c.fillRect(x * cell, y * cell, cell, cell);
    }
    c.strokeStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.moveTo(W * cell / 2, 0); c.lineTo(W * cell / 2, H * cell); c.stroke();
  }
}

async function fetchMap(id) {
  if (id.startsWith('custom:')) return CustomMaps.get(id);
  try { return await (await fetch(`maps/${id}.json`)).json(); } catch { return null; }
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v || a));
