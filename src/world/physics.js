import { TILE } from './map.js';

// Moves an axis-aligned box ({x, y, w, h, vx, vy}; x/y = centre) through the tile map.
// Sets body.onGround. Platforms only block when falling onto them and !body.dropDown.
export function moveBody(body, map, dt) {
  const ts = map.ts;
  const hw = body.w / 2, hh = body.h / 2;
  body.onGround = false;
  body.hitWall = false;

  // X axis
  body.x += body.vx * dt;
  {
    const top = Math.floor((body.y - hh + 1) / ts), bot = Math.floor((body.y + hh - 1) / ts);
    if (body.vx > 0) {
      const tx = Math.floor((body.x + hw) / ts);
      for (let ty = top; ty <= bot; ty++) if (map.tileAt(tx, ty) === TILE.SOLID) { body.x = tx * ts - hw; body.vx = 0; body.hitWall = true; break; }
    } else if (body.vx < 0) {
      const tx = Math.floor((body.x - hw) / ts);
      for (let ty = top; ty <= bot; ty++) if (map.tileAt(tx, ty) === TILE.SOLID) { body.x = (tx + 1) * ts + hw; body.vx = 0; body.hitWall = true; break; }
    }
  }

  // Y axis
  const prevBottom = body.y + hh;
  body.y += body.vy * dt;
  {
    const left = Math.floor((body.x - hw + 1) / ts), right = Math.floor((body.x + hw - 1) / ts);
    if (body.vy > 0) {
      const ty = Math.floor((body.y + hh) / ts);
      for (let tx = left; tx <= right; tx++) {
        const t = map.tileAt(tx, ty);
        const platformHit = t === TILE.PLATFORM && !body.dropDown && prevBottom <= ty * ts + 0.01;
        if (t === TILE.SOLID || platformHit) { body.y = ty * ts - hh; body.vy = 0; body.onGround = true; break; }
      }
    } else if (body.vy < 0) {
      const ty = Math.floor((body.y - hh) / ts);
      for (let tx = left; tx <= right; tx++) if (map.tileAt(tx, ty) === TILE.SOLID) { body.y = (ty + 1) * ts + hh; body.vy = 0; break; }
    }
  }
}
