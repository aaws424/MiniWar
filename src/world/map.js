import { Chunked } from './chunks.js';
// Tile map loaded from JSON (see maps/*.json). Add a map by dropping a JSON file
// in maps/ and listing it in maps/index.json.
// Art is generated procedurally once at load into offscreen canvases.
export const TILE = { EMPTY: 0, SOLID: 1, PLATFORM: 2 };

const CHAR_TILES = { '#': TILE.SOLID, '=': TILE.PLATFORM };
// Characters that place objects instead of tiles. Extend this to add new markers.
export const MARKERS = { P: 'spawn', W: 'weapon', H: 'health', N: 'grenades', D: 'drone' };
// Hedge/bush: soldiers inside are hidden from enemies (drawn in front of everything).
export const BUSH_CHAR = 'B';

// Visual themes; a map picks one with "theme" in its JSON.
export const THEMES = {
  forest: {
    sky: ['#1d2b4a', '#4b6a9a', '#e8a873'], sun: '#ffd9a0',
    far: '#3a4a6a', mid: '#2b3a50', near: '#1e2a38',
    dirt: ['#5b4332', '#4a3628', '#6b4f3a'], deep: '#2e2119', grass: ['#4e8a2e', '#6aad3a', '#3a6e22'],
    rock: '#6f6a64', wood: ['#8a5f38', '#6d4a2b'],
    bush: ['#2f5a22', '#3f7a2c', '#5a9a3a', '#24461b'],
  },
  desert: {
    sky: ['#3a2440', '#b0606a', '#f4c27a'], sun: '#fff0c0',
    far: '#7a4a52', mid: '#5c3a40', near: '#3e2a30',
    dirt: ['#b08850', '#9a7444', '#c49a5c'], deep: '#6a4c2c', grass: ['#c8a860', '#d8bc70', '#a88c48'],
    rock: '#8c7c6a', wood: ['#7a5a3a', '#5e4428'],
    bush: ['#6a7a30', '#7d8f3a', '#98a84a', '#4f5a22'],
  },
  snow: {
    sky: ['#5d7fa3', '#a9c4dc', '#e6eef5'], sun: '#ffffff',
    far: '#8fa6bd', mid: '#6f879f', near: '#4f6378',
    dirt: ['#6b6f78', '#5d616a', '#757a84'], deep: '#3c4047', grass: ['#f4f8fb', '#ffffff', '#cfdbe6'],
    rock: '#9aa3ad', wood: ['#7a5a3a', '#5e4428'],
    bush: ['#2c4a3a', '#3a5c48', '#e8f0f4', '#1f3a2c'], snowfall: true,
  },
  night: {
    sky: ['#05070f', '#111a33', '#26304d'], sun: '#dfe8ff', moon: true,
    far: '#141c30', mid: '#0f1626', near: '#0a0f1a',
    dirt: ['#3a2e26', '#30261f', '#43362c'], deep: '#1a140f', grass: ['#2e5a2a', '#3d7034', '#244a20'],
    rock: '#4f4b47', wood: ['#5e432a', '#4a341f'],
    bush: ['#1c3a18', '#264a20', '#33602a', '#132a10'], dark: 0.2,
  },
  urban: {
    sky: ['#3d3f47', '#7a7470', '#c49a72'], sun: '#ffcf9a',
    far: '#4a4a52', mid: '#3a3a42', near: '#2b2b32',
    dirt: ['#77736c', '#6b6761', '#827e76'], deep: '#3f3c38', grass: ['#8a857c', '#a39d92', '#6d6962'],
    rock: '#55524d', wood: ['#6d5a48', '#54463a'],
    bush: ['#3d5a2a', '#4d6e34', '#62843f', '#2c4420'], skyline: true,
  },
};

export class GameMap {
  static async load(id, data) {
    if (data) return new GameMap(data);
    if (id.startsWith('custom:')) {
      const d = JSON.parse(localStorage.getItem('miniwar.customMaps') || '{}')[id.slice(7)];
      if (!d) throw new Error(`Custom map "${id.slice(7)}" not found`);
      return new GameMap(d);
    }
    const res = await fetch(`maps/${id}.json`);
    if (!res.ok) throw new Error(`Map "${id}" not found`);
    return new GameMap(await res.json());
  }

  constructor(data) {
    this.name = data.name || 'Untitled';
    this.ts = data.tileSize || 32;
    this.theme = THEMES[data.theme] || THEMES.forest;
    const rows = data.tiles;
    this.cols = Math.max(...rows.map(r => r.length));
    this.rows = rows.length;
    this.width = this.cols * this.ts;
    this.height = this.rows * this.ts;
    this.grid = new Uint8Array(this.cols * this.rows);
    this.markers = []; // { type, x, y } in world pixels (centre of tile)
    this.bushGrid = new Uint8Array(this.cols * this.rows);
    rows.forEach((row, ty) => {
      for (let tx = 0; tx < this.cols; tx++) {
        const ch = row[tx] ?? '.';
        this.grid[ty * this.cols + tx] = CHAR_TILES[ch] ?? TILE.EMPTY;
        if (ch === BUSH_CHAR) this.bushGrid[ty * this.cols + tx] = 1;
        if (MARKERS[ch]) this.markers.push({ type: MARKERS[ch], x: (tx + 0.5) * this.ts, y: (ty + 0.5) * this.ts });
      }
    });
    this.spawns = this.markers.filter(m => m.type === 'spawn');
    if (!this.spawns.length) this.spawns.push({ x: this.width / 2, y: this.ts * 2 });

    this.seed = hashStr(this.name);
    this.tileCanvas = Chunked.from(this._renderTiles());
    this.bgLayers = this._renderBackground();
    this.bushCanvas = Chunked.from(this._renderBushes());
    // Blood/scorch decals, clipped to solid tiles when stamped.
    this.decals = new Chunked(this.width, this.height);
  }

  isPlatformAt(x, y) { return this.tileAt(Math.floor(x / this.ts), Math.floor(y / this.ts)) === TILE.PLATFORM; }
  tileAt(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) return TILE.SOLID;
    return this.grid[ty * this.cols + tx];
  }
  isBushAt(x, y) {
    const tx = Math.floor(x / this.ts), ty = Math.floor(y / this.ts);
    return tx >= 0 && ty >= 0 && tx < this.cols && ty < this.rows && this.bushGrid[ty * this.cols + tx] === 1;
  }
  isSolidAt(x, y) { return this.tileAt(Math.floor(x / this.ts), Math.floor(y / this.ts)) === TILE.SOLID; }

  // Line-of-sight / bullet ray against solid tiles. Returns hit point or null.
  raycast(x0, y0, x1, y1, step = 4) {
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    const n = Math.ceil(len / step);
    for (let i = 1; i <= n; i++) {
      const x = x0 + (dx * i) / n, y = y0 + (dy * i) / n;
      if (this.isSolidAt(x, y)) return { x, y };
    }
    return null;
  }

  // Paint a decal (blood/scorch) onto walls. Only lands on solid tiles near the point.
  stampDecal(x, y, r, color, alpha = 0.8) {
    const ts = this.ts;
    const tx = Math.floor(x / ts), ty = Math.floor(y / ts);
    const solid = [];
    for (let j = ty - 1; j <= ty + 1; j++) for (let i = tx - 1; i <= tx + 1; i++) if (this.tileAt(i, j) === TILE.SOLID) solid.push([i * ts, j * ts]);
    if (!solid.length) return;
    const blobs = Array.from({ length: 4 }, () => [x + (Math.random() - 0.5) * r, y + (Math.random() - 0.5) * r, r * (0.3 + Math.random() * 0.5)]);
    this.decals.paint((tx - 1) * ts, (ty - 1) * ts, ts * 3, ts * 3, c => {
      c.beginPath(); for (const [sx, sy] of solid) c.rect(sx, sy, ts, ts); c.clip();
      c.globalAlpha = alpha; c.fillStyle = color;
      for (const [bx, by, br] of blobs) { c.beginPath(); c.arc(bx, by, br, 0, Math.PI * 2); c.fill(); }
    });
  }

  // ---------- procedural art ----------
  _renderTiles() {
    const { ts, theme: th } = this;
    const cv = document.createElement('canvas');
    cv.width = this.width; cv.height = this.height + ts;
    const c = cv.getContext('2d');
    const rnd = mulberry(this.seed);
    const solid = (i, j) => this.tileAt(i, j) === TILE.SOLID;

    // Soft drop shadow cast down-right by every solid tile and plank (gives the level depth).
    const sh = document.createElement('canvas'); sh.width = cv.width; sh.height = cv.height;
    const sc = sh.getContext('2d'); sc.fillStyle = '#000';
    for (let ty = 0; ty < this.rows; ty++) for (let tx = 0; tx < this.cols; tx++) {
      const t = this.grid[ty * this.cols + tx];
      if (t === TILE.SOLID) sc.fillRect(tx * ts + 7, ty * ts + 10, ts, ts);
      else if (t === TILE.PLATFORM) sc.fillRect(tx * ts + 5, ty * ts + 8, ts, 9);
    }
    c.globalAlpha = 0.3; c.drawImage(sh, 0, 0); c.globalAlpha = 1;

    for (let ty = 0; ty < this.rows; ty++) for (let tx = 0; tx < this.cols; tx++) {
      const t = this.grid[ty * this.cols + tx];
      const x = tx * ts, y = ty * ts;
      if (t === TILE.SOLID) {
        // depth from the surface: interior tiles get darker
        let depth = 0;
        while (depth < 4 && solid(tx, ty - depth - 1)) depth++;
        const base = depth >= 3 ? th.deep : th.dirt[(tx * 7 + ty * 3) % 3];
        c.fillStyle = base;
        c.fillRect(x, y, ts, ts);
        // speckles + pebbles
        for (let k = 0; k < 10; k++) {
          c.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.06)';
          const s = 1 + rnd() * 3;
          c.fillRect(x + rnd() * ts, y + rnd() * ts, s, s);
        }
        if (rnd() < 0.18) {
          c.fillStyle = th.rock;
          c.beginPath(); c.ellipse(x + 6 + rnd() * (ts - 12), y + 8 + rnd() * (ts - 14), 3 + rnd() * 4, 2 + rnd() * 3, rnd() * 3, 0, Math.PI * 2); c.fill();
          c.fillStyle = 'rgba(255,255,255,.15)';
          c.fillRect(x + 6 + rnd() * (ts - 12), y + 8 + rnd() * (ts - 14), 2, 1);
        }
        // edge shading on exposed sides
        const grad = (x0, y0, x1, y1, col) => { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); return g; };
        if (!solid(tx - 1, ty)) { c.fillStyle = grad(x, 0, x + 8, 0, 'rgba(255,255,255,.12)'); c.fillRect(x, y, 8, ts); }
        if (!solid(tx + 1, ty)) { c.fillStyle = grad(x + ts, 0, x + ts - 10, 0, 'rgba(0,0,0,.35)'); c.fillRect(x + ts - 10, y, 10, ts); }
        if (!solid(tx, ty + 1)) { c.fillStyle = grad(0, y + ts, 0, y + ts - 10, 'rgba(0,0,0,.45)'); c.fillRect(x, y + ts - 10, ts, 10); }
        // crisp dark outline on exposed sides (cartoon look, reads well when small)
        c.fillStyle = 'rgba(14,9,6,.85)';
        if (!solid(tx - 1, ty)) c.fillRect(x, y, 2, ts);
        if (!solid(tx + 1, ty)) c.fillRect(x + ts - 2, y, 2, ts);
        if (!solid(tx, ty + 1)) c.fillRect(x, y + ts - 2, ts, 2);
        // grass cap
        if (!solid(tx, ty - 1)) {
          c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(x, y + 7, ts, 5); // shade under the turf
          c.fillStyle = 'rgba(14,9,6,.85)'; c.fillRect(x - (solid(tx - 1, ty) ? 0 : 2), y - 2, ts + (solid(tx - 1, ty) ? 0 : 2) + (solid(tx + 1, ty) ? 0 : 2), 2);
          c.fillStyle = th.grass[2]; c.fillRect(x, y, ts, 7);
          c.fillStyle = th.grass[0]; c.fillRect(x, y, ts, 5);
          c.fillStyle = th.grass[1]; c.fillRect(x, y, ts, 2);
          for (let k = 0; k < 7; k++) {
            const gx = x + rnd() * ts, gh = 3 + rnd() * 6;
            c.strokeStyle = th.grass[(k % 2)]; c.lineWidth = 1.5;
            c.beginPath(); c.moveTo(gx, y + 2); c.lineTo(gx + (rnd() - 0.5) * 4, y - gh); c.stroke();
          }
          // drips of grass over the edges
          if (!solid(tx - 1, ty)) { c.fillStyle = th.grass[0]; c.fillRect(x - 2, y, 4, 9); }
          if (!solid(tx + 1, ty)) { c.fillStyle = th.grass[0]; c.fillRect(x + ts - 2, y, 4, 9); }
        }
      } else if (t === TILE.PLATFORM) {
        const left = this.tileAt(tx - 1, ty) === TILE.PLATFORM, right = this.tileAt(tx + 1, ty) === TILE.PLATFORM;
        // plank
        c.fillStyle = th.wood[1]; c.fillRect(x, y + 2, ts, 9);
        c.fillStyle = th.wood[0]; c.fillRect(x, y, ts, 8);
        c.fillStyle = 'rgba(255,255,255,.15)'; c.fillRect(x, y, ts, 2);
        c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(x + 0.5, y); c.lineTo(x + 0.5, y + 10); c.stroke();
        for (let k = 0; k < 2; k++) { c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x + rnd() * ts, y + 3 + rnd() * 4, 6 + rnd() * 8, 1); }
        // nails
        c.fillStyle = '#bbb'; c.fillRect(x + 4, y + 3, 2, 2); c.fillRect(x + ts - 6, y + 3, 2, 2);
        // support struts at the ends
        if (!left || !right) {
          const sx = !left ? x + 4 : x + ts - 8;
          c.fillStyle = th.wood[1];
          c.save(); c.translate(sx + 2, y + 10); c.rotate(!left ? 0.5 : -0.5); c.fillRect(-2, 0, 4, 16); c.restore();
          c.fillStyle = '#555'; c.fillRect(sx, y + 8, 4, 4);
        }
      }
    }
    return cv;
  }

  _renderBushes() {
    const { ts, theme: th } = this;
    const cv = document.createElement('canvas');
    cv.width = this.width; cv.height = this.height;
    const c = cv.getContext('2d');
    const rnd = mulberry(this.seed + 99);
    const leaf = th.bush || ['#2f5a22', '#3f7a2c', '#5a9a3a', '#24461b'];
    for (let pass = 0; pass < 3; pass++) {
      for (let ty = 0; ty < this.rows; ty++) for (let tx = 0; tx < this.cols; tx++) {
        if (!this.bushGrid[ty * this.cols + tx]) continue;
        const x = tx * ts, y = ty * ts;
        const n = pass === 0 ? 5 : 7;
        for (let k = 0; k < n; k++) {
          const bx = x + rnd() * ts, by = y + ts * (pass === 0 ? 0.55 : 0.25) + rnd() * ts * 0.75;
          const r = (pass === 0 ? 14 : 9) + rnd() * 8;
          c.fillStyle = pass === 0 ? leaf[3] : leaf[(pass + k) % 3];
          c.beginPath(); c.arc(bx, by - (pass === 2 ? 6 : 0), r, 0, Math.PI * 2); c.fill();
        }
        if (pass === 2) {
          for (let k = 0; k < 10; k++) { // leaf highlights
            c.fillStyle = 'rgba(200,255,150,.15)';
            c.beginPath(); c.ellipse(x + rnd() * ts, y + rnd() * ts, 3, 1.5, rnd() * 3, 0, Math.PI * 2); c.fill();
          }
          if (rnd() < 0.3) { c.fillStyle = rnd() < 0.5 ? '#e05a7a' : '#f0e060'; c.beginPath(); c.arc(x + rnd() * ts, y + rnd() * ts, 2, 0, Math.PI * 2); c.fill(); }
        }
      }
    }
    return cv;
  }

  drawBushes(ctx, cam) {
    const x = Math.max(0, cam.x - this.ts), y = Math.max(0, cam.y - this.ts);
    const w = Math.min(this.width - x, cam.worldW + this.ts * 2), h = Math.min(this.height - y, cam.worldH + this.ts * 2);
    if (w > 0 && h > 0) this.bushCanvas.draw(ctx, x, y, w, h);
  }

  _renderBackground() {
    const th = this.theme, rnd = mulberry(this.seed + 7);
    // Each layer is a horizontally tiling strip drawn once.
    const W = 2048, H = 600;
    const layer = (color, base, amp, rough, extra) => {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const c = cv.getContext('2d');
      c.fillStyle = color; c.beginPath(); c.moveTo(0, H);
      const pts = 64, ph = rnd() * 10;
      for (let i = 0; i <= pts; i++) {
        const x = (i / pts) * W;
        const a = (i / pts) * Math.PI * 2;
        // sum of sines with integer frequencies so the strip tiles seamlessly
        const y = base - amp * (0.5 * Math.sin(a * 2 + ph) + 0.3 * Math.sin(a * 5 + ph * 2) + rough * Math.sin(a * 13 + ph * 3));
        c.lineTo(x, y);
      }
      c.lineTo(W, H); c.closePath(); c.fill();
      extra?.(c, W, H);
      return cv;
    };
    const trees = (c, W, H, color, count, y0) => {
      c.fillStyle = color;
      for (let i = 0; i < count; i++) {
        const x = rnd() * W, h = 40 + rnd() * 60, y = y0 + rnd() * 30;
        c.beginPath(); c.moveTo(x, y - h); c.lineTo(x - h * 0.3, y); c.lineTo(x + h * 0.3, y); c.fill();
        c.fillRect(x - 2, y, 4, 10);
      }
    };
    const city = (c, W, H, color, y0, count, maxH) => {
      c.fillStyle = color;
      let x = 0;
      for (let i = 0; i < count && x < W; i++) {
        const w = 40 + rnd() * 70, h = 60 + rnd() * maxH;
        c.fillRect(x, y0 - h, w, h + 200);
        // broken top
        c.beginPath(); c.moveTo(x, y0 - h); for (let k = 0; k <= 6; k++) c.lineTo(x + (w * k) / 6, y0 - h - rnd() * 18); c.lineTo(x + w, y0 - h); c.fill();
        c.fillStyle = 'rgba(255,200,120,.12)';
        for (let wy = y0 - h + 12; wy < y0 - 10; wy += 16) for (let wx = x + 6; wx < x + w - 8; wx += 12) if (rnd() < 0.25) c.fillRect(wx, wy, 5, 7);
        c.fillStyle = color;
        x += w + rnd() * 25;
      }
    };
    const deco = th.skyline ? city : (c, W, H, color, y0, n) => trees(c, W, H, color, n, y0);
    return [
      { cv: layer(th.far, 330, 140, 0.15), speed: 0.1 },
      { cv: layer(th.mid, 420, 90, 0.25, (c, W, H) => deco(c, W, H, th.mid, 430, 40, 160)), speed: 0.25 },
      { cv: layer(th.near, 500, 50, 0.3, (c, W, H) => deco(c, W, H, th.near, 500, 30, 90)), speed: 0.45 },
    ];
  }

  // Screen-space sky + parallax. camX/camY in world px, zoom in canvas px per world px.
  drawBackground(ctx, w, h, cam) {
    const th = this.theme;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, th.sky[0]); g.addColorStop(0.6, th.sky[1]); g.addColorStop(1, th.sky[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    if (th.moon) { // stars
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      for (let i = 0; i < 80; i++) { const x = (i * 9301 + 49297) % 233280 / 233280 * w, y = (i * 4021 + 1013) % 10007 / 10007 * h * 0.6; ctx.fillRect(x, y, 1.5, 1.5); }
    }
    // sun / moon glow
    const sx = w * 0.75, sy = h * 0.3;
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, h * 0.5);
    sg.addColorStop(0, th.sun); sg.addColorStop(0.08, th.sun + 'aa'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h);
    // clouds
    const t = performance.now() / 1000;
    ctx.fillStyle = 'rgba(255,255,255,.07)';
    for (let i = 0; i < 6; i++) {
      const cx = ((i * 397 + t * (6 + i) - (cam?.x ?? 0) * 0.05) % (w + 400) + w + 400) % (w + 400) - 200;
      const cy = h * (0.1 + (i % 3) * 0.08);
      for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.ellipse(cx + k * 40, cy + Math.sin(k) * 8, 60, 18, 0, 0, Math.PI * 2); ctx.fill(); }
    }
    if (th.moon) { ctx.fillStyle = '#e8eeff'; ctx.beginPath(); ctx.arc(sx, sy, h * 0.05, 0, Math.PI * 2); ctx.fill(); }
    if (!cam) return;
    const scale = h / 600 * 1.1;
    for (const L of this.bgLayers) {
      const lw = L.cv.width * scale, lh = L.cv.height * scale;
      const ox = -((cam.x * cam.zoom * L.speed) % lw + lw) % lw;
      const vy = (cam.y / Math.max(1, this.height - cam.worldH)) || 0;
      const oy = h - lh + (1 - vy) * 60 * L.speed * 4 - 40;
      for (let x = ox; x < w; x += lw) ctx.drawImage(L.cv, x, oy, lw + 1, lh);
      ctx.fillStyle = getCtxFill(L.cv);
      ctx.fillRect(0, oy + lh - 1, w, h);
    }
  }

  // Weather/lighting drawn over the world in screen space.
  drawOverlay(ctx, w, h, t) {
    const th = this.theme;
    if (th.snowfall) {
      ctx.fillStyle = 'rgba(255,255,255,.8)';
      for (let i = 0; i < 120; i++) {
        const x = ((i * 137.5 + t * (20 + (i % 7) * 6)) % (w + 40)) - 20 + Math.sin(t + i) * 12;
        const y = ((i * 71.3 + t * (40 + (i % 5) * 15)) % (h + 20)) - 10;
        ctx.fillRect(x, y, 2 + (i % 3), 2 + (i % 3));
      }
    }
    if (th.dark) { ctx.fillStyle = `rgba(5,10,30,${th.dark})`; ctx.fillRect(0, 0, w, h); }
  }

  draw(ctx, cam) {
    // draw the visible slice of the pre-rendered tiles
    const x = Math.max(0, cam.x - this.ts), y = Math.max(0, cam.y - this.ts);
    const w = Math.min(this.width - x, cam.worldW + this.ts * 2), h = Math.min(this.height - y, cam.worldH + this.ts * 2);
    if (w <= 0 || h <= 0) return;
    this.tileCanvas.draw(ctx, x, y, w, h);
    this.decals.draw(ctx, x, y, w, h);
  }

  // Dark area outside the playable map so edges don't show sky.
  drawBounds(ctx) {
    ctx.fillStyle = this.theme.deep;
    const P = 4000;
    ctx.fillRect(-P, -P, P, this.height + P * 2);
    ctx.fillRect(this.width, -P, P, this.height + P * 2);
    ctx.fillRect(0, this.height, this.width, P);
  }
}

function getCtxFill(cv) {
  // colour of the bottom row of a layer, cached
  if (!cv._fill) {
    const d = cv.getContext('2d').getImageData(cv.width / 2, cv.height - 1, 1, 1).data;
    cv._fill = `rgb(${d[0]},${d[1]},${d[2]})`;
  }
  return cv._fill;
}

function hashStr(s) { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
