// A big image split into 512px tiles. Mobile GPUs (especially iOS) choke on
// canvases larger than ~4096px or that cover the whole map; small tiles keep
// drawing fast at full screen resolution. Only visible tiles are drawn.
const CH = 512;
export class Chunked {
  constructor(width, height) { this.w = width; this.h = height; this.cols = Math.ceil(width / CH); this.rows = Math.ceil(height / CH); this.tiles = new Map(); }
  static from(src) { // split an existing canvas, dropping empty tiles
    const c = new Chunked(src.width, src.height);
    const sctx = src.getContext('2d');
    for (let j = 0; j < c.rows; j++) for (let i = 0; i < c.cols; i++) {
      const w = Math.min(CH, src.width - i * CH), h = Math.min(CH, src.height - j * CH);
      const data = sctx.getImageData(i * CH, j * CH, w, h).data;
      let any = false; for (let k = 3; k < data.length; k += 16) if (data[k]) { any = true; break; }
      if (!any) continue;
      const t = c.tile(i, j); t.getContext('2d').drawImage(src, i * CH, j * CH, w, h, 0, 0, w, h);
    }
    src.width = src.height = 1; // free the big canvas
    return c;
  }
  tile(i, j, create = true) {
    const k = j * this.cols + i;
    let t = this.tiles.get(k);
    if (!t && create) { t = document.createElement('canvas'); t.width = CH; t.height = CH; this.tiles.set(k, t); }
    return t;
  }
  // Draw the world rect (x, y, w, h) at the same world position.
  draw(ctx, x, y, w, h) {
    const i0 = Math.max(0, Math.floor(x / CH)), i1 = Math.min(this.cols - 1, Math.floor((x + w) / CH));
    const j0 = Math.max(0, Math.floor(y / CH)), j1 = Math.min(this.rows - 1, Math.floor((y + h) / CH));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const t = this.tile(i, j, false); if (t) ctx.drawImage(t, i * CH, j * CH);
    }
  }
  // Run fn(ctx) on every tile touching the world rect, with world coordinates.
  paint(x, y, w, h, fn) {
    const i0 = Math.max(0, Math.floor(x / CH)), i1 = Math.min(this.cols - 1, Math.floor((x + w) / CH));
    const j0 = Math.max(0, Math.floor(y / CH)), j1 = Math.min(this.rows - 1, Math.floor((y + h) / CH));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = this.tile(i, j).getContext('2d');
      c.save(); c.translate(-i * CH, -j * CH); fn(c); c.restore();
    }
  }
}
