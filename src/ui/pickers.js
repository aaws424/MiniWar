// Visual menu controls. The hidden <select>/<input> elements stay the source of
// truth (the rest of the game reads them); these cards just drive them.
import { THEMES } from '../world/map.js';
import { MODES } from '../modes/modes.js';
import { MODE_ICON, MODE_INFO, ICON } from './icons.js';
import { Sfx } from '../audio/sfx.js';

const mapCache = new Map(); // id -> { name, theme, cols, rows, spawns, url }

// Small picture of a map, drawn straight from its tile layout.
export async function mapInfo(id) {
  if (mapCache.has(id)) return mapCache.get(id);
  const p = (async () => {
    const d = await (await fetch(`maps/${id}.json`)).json();
    const tiles = d.tiles, rows = tiles.length, cols = Math.max(...tiles.map(r => r.length));
    const th = THEMES[d.theme] ?? THEMES.forest;
    const k = 3, c = document.createElement('canvas');
    c.width = cols * k; c.height = rows * k;
    const x = c.getContext('2d');
    const sky = x.createLinearGradient(0, 0, 0, c.height);
    th.sky.forEach((col, i) => sky.addColorStop(i / (th.sky.length - 1), col));
    x.fillStyle = sky; x.fillRect(0, 0, c.width, c.height);
    // far hills for depth
    x.fillStyle = th.far; x.globalAlpha = .7;
    x.beginPath(); x.moveTo(0, c.height);
    for (let i = 0; i <= 12; i++) x.lineTo(i / 12 * c.width, c.height * (.45 + .12 * Math.sin(i * 1.7)));
    x.lineTo(c.width, c.height); x.fill(); x.globalAlpha = 1;
    let spawns = 0;
    for (let ty = 0; ty < rows; ty++) for (let tx = 0; tx < cols; tx++) {
      const ch = tiles[ty][tx];
      if (ch === '#') {
        const top = ty > 0 && tiles[ty - 1][tx] !== '#';
        x.fillStyle = top ? th.grass[0] : ty > 0 && tiles[ty - 2]?.[tx] !== '#' ? th.dirt[0] : th.deep;
        x.fillRect(tx * k, ty * k, k, k);
      } else if (ch === '=') { x.fillStyle = th.wood[0]; x.fillRect(tx * k, ty * k, k, k - 1); }
      else if (ch === 'B') { x.fillStyle = th.bush[1]; x.fillRect(tx * k, ty * k - 1, k, k + 1); }
      else if (ch === 'P') spawns++;
    }
    if (th.dark) { x.fillStyle = `rgba(0,0,20,${th.dark})`; x.fillRect(0, 0, c.width, c.height); }
    return { id, name: d.name ?? id, theme: d.theme ?? 'forest', cols, rows, spawns, url: c.toDataURL() };
  })();
  mapCache.set(id, p);
  return p;
}

const sizeLabel = cols => cols >= 140 ? 'Large' : cols >= 100 ? 'Medium' : 'Small';
const click = () => Sfx.ui?.();

function setVal(el, v) { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }

// Horizontal strip of map cards with previews.
export async function mapPicker(root, select, ids) {
  root.innerHTML = '<div class="pick-row maps"></div>';
  const row = root.firstChild;
  const infos = await Promise.all(ids.map(id => mapInfo(id).catch(() => null)));
  const cards = [];
  infos.forEach((m, i) => {
    if (!m) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'map-card'; b.dataset.id = m.id;
    b.innerHTML = `<img alt="" src="${m.url}"><span class="mc-name">${m.name}</span><span class="mc-meta">${sizeLabel(m.cols)} · ${m.cols >= 140 ? '6–12' : m.cols >= 100 ? '4–10' : '2–6'} players</span>`;
    b.onclick = () => { setVal(select, m.id); click(); };
    row.appendChild(b); cards.push(b);
  });
  const sync = () => cards.forEach(c => { const on = c.dataset.id === select.value; c.classList.toggle('on', on); if (on && (c.offsetLeft < row.scrollLeft || c.offsetLeft + c.offsetWidth > row.scrollLeft + row.clientWidth)) row.scrollLeft = c.offsetLeft - 8; }); // sideways only
  select.addEventListener('change', sync); sync();
}

// Grid of mode cards (icon, name, one-liner).
export function modePicker(root, select, { exclude = [] } = {}) {
  root.innerHTML = '<div class="pick-row modes"></div>';
  const row = root.firstChild, cards = [];
  for (const o of select.options) {
    const id = o.value; if (exclude.includes(id)) continue;
    const info = MODE_INFO[id] ?? {};
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'mode-card'; b.dataset.id = id; b.title = info.desc ?? '';
    b.innerHTML = `${MODE_ICON[id] ?? ''}<span class="md-name">${MODES[id]?.name ?? o.textContent}</span><span class="md-tag">${info.tag ?? ''}</span>`;
    b.onclick = () => { setVal(select, id); click(); };
    row.appendChild(b); cards.push(b);
  }
  const desc = document.createElement('p'); desc.className = 'md-desc'; root.appendChild(desc);
  const sync = () => { cards.forEach(c => c.classList.toggle('on', c.dataset.id === select.value)); desc.textContent = MODE_INFO[select.value]?.desc ?? ''; };
  select.addEventListener('change', sync); sync();
}

// − N + with a row of little bot heads.
export function stepper(root, input, { label, icon = ICON.bot, max = Number(input.max) || 11, min = Number(input.min) || 0, heads = true } = {}) {
  root.innerHTML = `<div class="stepper"><span class="st-label">${label}</span><button type="button" class="st-b">−</button><b class="st-v"></b><button type="button" class="st-b">+</button><span class="st-heads"></span></div>`;
  const [minus, plus] = root.querySelectorAll('.st-b'), v = root.querySelector('.st-v'), hd = root.querySelector('.st-heads');
  const sync = () => {
    const n = Math.max(min, Math.min(Number(input.max) || max, Number(input.value) || 0));
    v.textContent = n;
    if (heads) hd.innerHTML = Array.from({ length: n }, () => icon).join('');
  };
  minus.onclick = () => { setVal(input, Math.max(min, Number(input.value) - 1)); click(); };
  plus.onclick = () => { setVal(input, Math.min(Number(input.max) || max, Number(input.value) + 1)); click(); };
  input.addEventListener('change', sync); input.addEventListener('input', sync); sync();
  return sync;
}

// Segmented buttons for a <select> or a fixed list of values for an <input>.
export function segmented(root, el, { label, options }) {
  options ??= [...el.options].map(o => [o.value, o.textContent]);
  root.innerHTML = `<div class="seg"><span class="st-label">${label}</span><div class="seg-b"></div></div>`;
  const box = root.querySelector('.seg-b'), btns = [];
  for (const [val, text] of options) {
    const b = document.createElement('button'); b.type = 'button'; b.innerHTML = text; b.dataset.v = val;
    b.onclick = () => { setVal(el, val); click(); };
    box.appendChild(b); btns.push(b);
  }
  const sync = () => btns.forEach(b => b.classList.toggle('on', String(b.dataset.v) === String(el.value)));
  el.addEventListener('change', sync); sync();
}
