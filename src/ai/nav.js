import { TILE } from '../world/map.js';

// Tile-grid pathfinding for bots. A soldier (1 tile wide, ~1.3 tall) fits in a
// cell when it and the cell above aren't solid; with the jetpack they can move
// in any direction through such cells. For each goal tile we flood-fill a
// distance map once (cached), then a bot just walks "downhill" toward the goal.
export class Nav {
  constructor(map) {
    this.map = map; this.W = map.cols ?? Math.ceil(map.width / map.ts); this.H = map.rows ?? Math.ceil(map.height / map.ts);
    this.free = new Uint8Array(this.W * this.H);
    for (let y = 1; y < this.H; y++) for (let x = 0; x < this.W; x++)
      this.free[y * this.W + x] = map.tileAt(x, y) !== TILE.SOLID && map.tileAt(x, y - 1) !== TILE.SOLID ? 1 : 0;
    this.cache = new Map();
  }
  cell(px, py) { return [Math.floor(px / this.map.ts), Math.floor(py / this.map.ts)]; }
  // nearest free cell (goals/soldiers can sit right on a boundary)
  snap(cx, cy) {
    const { W, H, free } = this;
    for (let r = 0; r < 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x >= 0 && y >= 0 && x < W && y < H && free[y * W + x]) return [x, y];
    }
    return null;
  }
  field(gx, gy) {
    const key = gy * this.W + gx;
    let f = this.cache.get(key);
    if (f) { this.cache.delete(key); this.cache.set(key, f); return f; } // LRU bump
    const { W, H, free } = this;
    f = new Int32Array(W * H).fill(-1);
    const q = new Int32Array(W * H); let h = 0, t = 0;
    f[key] = 0; q[t++] = key;
    while (h < t) {
      const i = q[h++], x = i % W, y = (i / W) | 0, d = f[i] + 1;
      if (x > 0 && free[i - 1] && f[i - 1] < 0) { f[i - 1] = d; q[t++] = i - 1; }
      if (x < W - 1 && free[i + 1] && f[i + 1] < 0) { f[i + 1] = d; q[t++] = i + 1; }
      if (y > 0 && free[i - W] && f[i - W] < 0) { f[i - W] = d; q[t++] = i - W; }
      if (y < H - 1 && free[i + W] && f[i + W] < 0) { f[i + W] = d; q[t++] = i + W; }
    }
    this.cache.set(key, f);
    if (this.cache.size > 48) this.cache.delete(this.cache.keys().next().value);
    return f;
  }
  // World-space point a few steps along the path from (x,y) toward goal, or null.
  waypoint(x, y, goalX, goalY, steps = 3) {
    const g = this.snap(...this.cell(goalX, goalY)), s = this.snap(...this.cell(x, y));
    if (!g || !s) return null;
    const f = this.field(g[0], g[1]), W = this.W;
    let i = s[1] * W + s[0];
    if (f[i] < 0) return null; // unreachable
    for (let k = 0; k < steps && f[i] > 0; k++) {
      let best = i;
      for (const n of [i - 1, i + 1, i - W, i + W]) if (n >= 0 && n < f.length && f[n] >= 0 && f[n] < f[best]) best = n;
      if (best === i) break;
      i = best;
    }
    const ts = this.map.ts;
    return { x: (i % W + 0.5) * ts, y: (((i / W) | 0) + 0.5) * ts, dist: f[s[1] * W + s[0]] };
  }
}
