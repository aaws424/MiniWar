// Segment (x0,y0)->(x1,y1) vs AABB centred at (cx,cy). Returns t in [0,1] of first hit or null.
export function segmentBox(x0, y0, x1, y1, cx, cy, hw, hh) {
  const dx = x1 - x0, dy = y1 - y0;
  let tmin = 0, tmax = 1;
  for (const [p, d, lo, hi] of [[x0, dx, cx - hw, cx + hw], [y0, dy, cy - hh, cy + hh]]) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return null; continue; }
    let t1 = (lo - p) / d, t2 = (hi - p) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  return tmin;
}

export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
