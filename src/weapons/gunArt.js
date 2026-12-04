// Vector art for each weapon, drawn in "gun space": +x points down the barrel,
// origin is the rear hand (grip). Each entry also says where the front hand goes
// and where the muzzle is. Add a new gun's look here, keyed by weapon id.
const METAL = '#2a2d31', METAL_HI = '#4a5057', DARK = '#16181a';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
const box = (ctx, c, x, y, w, h, r = 1) => { ctx.fillStyle = c; rr(ctx, x, y, w, h, r); ctx.fill(); };
const hi = (ctx, x, y, w) => { ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(x, y, w, 1); };

export const GUN_ART = {
  pistol: {
    front: null, muzzle: 15,
    draw(ctx) {
      box(ctx, DARK, -2, 0, 6, 8, 1.5);          // grip
      box(ctx, METAL, -3, -5, 18, 6, 1.5);       // slide
      hi(ctx, -2, -5, 16);
      box(ctx, DARK, 4, 0, 5, 3, 1);             // trigger guard
      ctx.fillStyle = '#111'; ctx.fillRect(13, -4, 2, 2);
    },
  },
  smg: {
    front: 12, muzzle: 24,
    draw(ctx) {
      box(ctx, DARK, -10, -4, 9, 4, 1);          // folding stock
      box(ctx, DARK, -2, 0, 5, 8, 1.5);          // grip
      box(ctx, METAL, -3, -6, 22, 8, 2);         // body
      hi(ctx, -2, -6, 20);
      box(ctx, '#111', 6, 2, 4, 12, 1);          // long mag
      box(ctx, METAL_HI, 18, -4, 6, 3, 1);       // barrel
      box(ctx, DARK, 10, 2, 7, 3, 1);            // foregrip
    },
  },
  rifle: {
    front: 16, muzzle: 34,
    draw(ctx) {
      box(ctx, '#3a3226', -14, -5, 13, 7, 2);    // stock
      box(ctx, DARK, -2, 0, 5, 9, 1.5);          // grip
      box(ctx, '#3d4a2b', -2, -7, 24, 9, 2);     // receiver
      hi(ctx, -1, -7, 22);
      ctx.fillStyle = '#111';                    // curved mag
      ctx.beginPath(); ctx.moveTo(6, 2); ctx.lineTo(11, 2); ctx.quadraticCurveTo(13, 9, 10, 14); ctx.lineTo(5, 13); ctx.quadraticCurveTo(8, 8, 6, 2); ctx.fill();
      box(ctx, '#2f3a22', 14, -6, 12, 7, 1.5);   // handguard
      box(ctx, METAL, 24, -4, 10, 3, 0.5);       // barrel
      box(ctx, METAL, 2, -10, 8, 3, 1);          // sight rail
    },
  },
  shotgun: {
    front: 18, muzzle: 34,
    draw(ctx) {
      box(ctx, '#6b4426', -14, -4, 14, 7, 2.5);  // wood stock
      ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(-12, -1, 10, 1);
      box(ctx, METAL, -2, -6, 14, 8, 1.5);       // receiver
      box(ctx, METAL_HI, 10, -6, 24, 3, 1);      // barrel
      box(ctx, METAL, 10, -3, 20, 3, 1);         // tube
      box(ctx, '#7a4e2c', 14, -4, 10, 6, 2);     // pump
      ctx.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 4; i++) ctx.fillRect(15 + i * 2.5, -4, 1, 6);
      box(ctx, DARK, -1, 1, 5, 7, 1.5);          // grip
    },
  },
  sniper: {
    front: 18, muzzle: 46,
    draw(ctx) {
      box(ctx, '#22303a', -16, -5, 15, 8, 2);    // stock
      box(ctx, '#1b252c', -12, -8, 8, 4, 1.5);   // cheek rest
      box(ctx, DARK, -2, 0, 5, 9, 1.5);          // grip
      box(ctx, '#22303a', -2, -6, 26, 8, 2);     // body
      hi(ctx, -1, -6, 24);
      box(ctx, METAL, 22, -4, 24, 3, 0.5);       // long barrel
      box(ctx, METAL, 42, -5, 5, 5, 1);          // muzzle brake
      box(ctx, '#111', 2, -14, 18, 6, 3);        // scope
      ctx.fillStyle = '#6cf'; ctx.fillRect(19, -13, 2, 4); // lens glint
      box(ctx, METAL, 6, -9, 3, 3, 0.5); box(ctx, METAL, 14, -9, 3, 3, 0.5);
      ctx.strokeStyle = METAL; ctx.lineWidth = 1.5;   // bipod
      ctx.beginPath(); ctx.moveTo(30, -1); ctx.lineTo(27, 7); ctx.moveTo(30, -1); ctx.lineTo(33, 7); ctx.stroke();
    },
  },
};

export const GENERIC_GUN = { front: 12, muzzle: 22, draw(ctx) { box(ctx, METAL, -2, -5, 22, 7, 2); box(ctx, DARK, -1, 0, 5, 8, 1.5); } };
