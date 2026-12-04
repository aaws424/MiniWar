// Tile map loaded from JSON (see maps/*.json). Add a map by dropping a JSON file
// in maps/ and listing it in maps/index.json.
export const TILE = { EMPTY: 0, SOLID: 1, PLATFORM: 2 };

const CHAR_TILES = { '#': TILE.SOLID, '=': TILE.PLATFORM };
// Characters that place objects instead of tiles. Extend this to add new markers.
export const MARKERS = { P: 'spawn', W: 'weapon', H: 'health', N: 'grenades' };

export class GameMap {
  static async load(id) {
    const res = await fetch(`maps/${id}.json`);
    if (!res.ok) throw new Error(`Map "${id}" not found`);
    return new GameMap(await res.json());
  }

  constructor(data) {
    this.name = data.name || 'Untitled';
    this.ts = data.tileSize || 32;
    this.background = data.background || ['#223', '#557'];
    const rows = data.tiles;
    this.cols = Math.max(...rows.map(r => r.length));
    this.rows = rows.length;
    this.width = this.cols * this.ts;
    this.height = this.rows * this.ts;
    this.grid = new Uint8Array(this.cols * this.rows);
    this.markers = []; // { type, x, y } in world pixels (centre of tile)
    rows.forEach((row, ty) => {
      for (let tx = 0; tx < this.cols; tx++) {
        const ch = row[tx] ?? '.';
        this.grid[ty * this.cols + tx] = CHAR_TILES[ch] ?? TILE.EMPTY;
        if (MARKERS[ch]) this.markers.push({ type: MARKERS[ch], x: (tx + 0.5) * this.ts, y: (ty + 0.5) * this.ts });
      }
    });
    this.spawns = this.markers.filter(m => m.type === 'spawn');
    if (!this.spawns.length) this.spawns.push({ x: this.width / 2, y: this.ts * 2 });
  }

  tileAt(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) return TILE.SOLID;
    return this.grid[ty * this.cols + tx];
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

  drawBackground(ctx, w, h) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, this.background[0]);
    g.addColorStop(1, this.background[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  draw(ctx, cam) {
    const ts = this.ts;
    const x0 = Math.max(0, Math.floor(cam.x / ts)), y0 = Math.max(0, Math.floor(cam.y / ts));
    const x1 = Math.min(this.cols, Math.ceil((cam.x + cam.worldW) / ts) + 1);
    const y1 = Math.min(this.rows, Math.ceil((cam.y + cam.worldH) / ts) + 1);
    for (let ty = y0; ty < y1; ty++) {
      for (let tx = x0; tx < x1; tx++) {
        const t = this.grid[ty * this.cols + tx];
        if (t === TILE.SOLID) {
          ctx.fillStyle = '#4a4036';
          ctx.fillRect(tx * ts, ty * ts, ts, ts);
          if (this.tileAt(tx, ty - 1) !== TILE.SOLID) {
            ctx.fillStyle = '#5f8a3a';
            ctx.fillRect(tx * ts, ty * ts, ts, 6);
          }
          ctx.strokeStyle = 'rgba(0,0,0,.25)';
          ctx.strokeRect(tx * ts + 0.5, ty * ts + 0.5, ts - 1, ts - 1);
        } else if (t === TILE.PLATFORM) {
          ctx.fillStyle = '#8a6a44';
          ctx.fillRect(tx * ts, ty * ts, ts, 8);
          ctx.fillStyle = 'rgba(0,0,0,.3)';
          ctx.fillRect(tx * ts, ty * ts + 8, ts, 2);
        }
      }
    }
  }
}
