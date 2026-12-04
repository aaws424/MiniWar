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
  ak47: {
    front: 17, muzzle: 36,
    draw(ctx) {
      box(ctx, '#7a4a24', -15, -5, 14, 7, 2);    // wood stock
      ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(-13, -2, 11, 1);
      box(ctx, '#5c3a1c', -2, 0, 5, 9, 1.5);     // wood grip
      box(ctx, METAL, -2, -7, 22, 8, 1.5);       // receiver
      hi(ctx, -1, -7, 20);
      ctx.fillStyle = '#26282b';                 // banana mag
      ctx.beginPath(); ctx.moveTo(7, 1); ctx.lineTo(12, 1); ctx.quadraticCurveTo(16, 9, 13, 16); ctx.lineTo(8, 15); ctx.quadraticCurveTo(11, 8, 7, 1); ctx.fill();
      box(ctx, '#8a5428', 16, -6, 10, 6, 2);     // wood handguard
      box(ctx, METAL, 18, -9, 9, 2, 0.5);        // gas tube
      box(ctx, METAL, 25, -4, 11, 2.5, 0.5);     // barrel
      box(ctx, METAL, 33, -7, 2, 4, 0.5);        // front sight
    },
  },
  m4: {
    front: 16, muzzle: 33,
    draw(ctx) {
      box(ctx, '#1d1f22', -14, -5, 12, 7, 2);    // collapsible stock
      box(ctx, '#2a2d31', -6, -3, 5, 3, 0.5);    // buffer tube
      box(ctx, DARK, -2, 0, 5, 9, 1.5);
      box(ctx, '#33373c', -2, -7, 22, 8, 1.5);   // receiver
      hi(ctx, -1, -7, 20);
      box(ctx, '#151617', 7, 1, 5, 11, 1);       // straight mag
      box(ctx, '#2a2d31', 15, -7, 12, 8, 1.5);   // rail handguard
      ctx.fillStyle = 'rgba(255,255,255,.1)'; for (let i = 0; i < 5; i++) ctx.fillRect(16 + i * 2.3, -7, 1, 8);
      box(ctx, METAL, 26, -4, 8, 2.5, 0.5);
      box(ctx, '#111', 2, -12, 9, 4, 1.5);       // red-dot
      ctx.fillStyle = '#f33'; ctx.fillRect(9, -11, 1.5, 2);
    },
  },
  uzi: {
    front: null, muzzle: 19,
    draw(ctx) {
      box(ctx, DARK, -1, 0, 6, 12, 1.5);         // grip + mag in grip
      box(ctx, METAL, -6, -6, 22, 8, 2);         // boxy body
      hi(ctx, -5, -6, 20);
      box(ctx, METAL_HI, 15, -4, 5, 3, 1);       // stub barrel
      box(ctx, '#111', 0, 10, 4, 6, 0.5);        // mag base
      box(ctx, DARK, 6, 2, 4, 3, 1);
    },
  },
  deagle: {
    front: null, muzzle: 19,
    draw(ctx) {
      box(ctx, '#2b2b2b', -2, 0, 7, 9, 1.5);
      box(ctx, '#b9bcc0', -3, -6, 22, 7, 1.5);   // chrome slide
      ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(-2, -6, 20, 1.2);
      ctx.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 4; i++) ctx.fillRect(0 + i * 2, -5, 1, 5);
      box(ctx, '#8d9094', 4, 0, 5, 3, 1);
      ctx.fillStyle = '#111'; ctx.fillRect(17, -4, 2, 2);
    },
  },
  m60: {
    front: 20, muzzle: 44,
    draw(ctx) {
      box(ctx, '#3a3530', -15, -5, 14, 8, 2);    // stock
      box(ctx, DARK, -2, 0, 5, 9, 1.5);
      box(ctx, '#3b4a33', -2, -8, 26, 10, 2);    // big receiver
      hi(ctx, -1, -8, 24);
      box(ctx, '#4a5a32', 4, 2, 12, 9, 1.5);     // ammo box
      ctx.fillStyle = '#c9a227'; for (let i = 0; i < 4; i++) ctx.fillRect(5 + i * 3, -1, 2, 3); // belt
      box(ctx, METAL, 22, -5, 22, 3, 0.5);       // barrel
      box(ctx, METAL, 22, -8, 6, 3, 1);          // carry handle
      ctx.strokeStyle = METAL; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(36, -2); ctx.lineTo(33, 8); ctx.moveTo(36, -2); ctx.lineTo(39, 8); ctx.stroke();
    },
  },
  rocket: {
    front: 16, muzzle: 40,
    draw(ctx) {
      box(ctx, '#4a5a32', -14, -8, 54, 11, 4);   // tube
      ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(-12, -8, 50, 2);
      box(ctx, '#2f3a20', -16, -9, 5, 13, 1.5);  // rear flare
      box(ctx, '#2f3a20', 36, -9, 6, 13, 1.5);   // front flare
      box(ctx, DARK, -1, 2, 5, 8, 1.5);          // grip
      box(ctx, DARK, 12, 2, 5, 7, 1.5);          // front grip
      box(ctx, '#111', 6, -14, 10, 6, 2);        // sight
      ctx.fillStyle = '#c0392b'; ctx.fillRect(28, -8, 3, 11); // warning band
    },
  },
  launcher: {
    front: 14, muzzle: 34,
    draw(ctx) {
      box(ctx, '#3a3530', -14, -4, 12, 7, 2);     // stock
      box(ctx, DARK, -2, 0, 5, 9, 1.5);
      box(ctx, '#4a4a3a', -3, -9, 16, 14, 4);     // revolving drum
      ctx.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 3; i++) ctx.fillRect(-1 + i * 5, -8, 2, 12);
      box(ctx, '#55604a', 12, -7, 22, 9, 3);      // fat barrel
      ctx.fillStyle = '#111'; ctx.fillRect(32, -5, 2, 5);
      box(ctx, DARK, 14, 2, 5, 6, 1.5);
    },
  },
  flamer: {
    front: 16, muzzle: 36,
    draw(ctx) {
      box(ctx, '#7a2a1a', -12, -2, 12, 12, 4);    // fuel tank
      ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(-10, -1, 2, 10);
      box(ctx, DARK, -1, 0, 5, 9, 1.5);
      box(ctx, METAL, -2, -6, 22, 7, 2);
      box(ctx, '#888', 20, -5, 14, 4, 1);         // nozzle
      ctx.fillStyle = '#ff8a20'; ctx.beginPath(); ctx.arc(35, -3, 1.6, 0, 7); ctx.fill(); // pilot light
      box(ctx, DARK, 14, 1, 5, 7, 1.5);
    },
  },
  empgun: {
    front: 14, muzzle: 32,
    draw(ctx) {
      box(ctx, '#2a2d31', -12, -4, 11, 7, 2);
      box(ctx, DARK, -1, 0, 5, 9, 1.5);
      box(ctx, '#2a3f5a', -2, -8, 20, 11, 3);
      for (let i = 0; i < 3; i++) { ctx.fillStyle = '#7fd0ff'; ctx.fillRect(1 + i * 5, -6, 2, 7); } // coils
      box(ctx, METAL, 18, -5, 14, 5, 1);
      ctx.fillStyle = '#bfe8ff'; ctx.beginPath(); ctx.arc(32, -2.5, 2.2, 0, 7); ctx.fill();
      box(ctx, DARK, 12, 2, 5, 7, 1.5);
    },
  },
  machete: {
    front: null, muzzle: 24,
    draw(ctx) {
      box(ctx, '#3b2a1e', -6, -2, 9, 5, 2);       // handle
      ctx.fillStyle = '#cfd6da'; ctx.beginPath(); ctx.moveTo(3, -3); ctx.lineTo(26, -5); ctx.quadraticCurveTo(29, 0, 24, 3); ctx.lineTo(3, 3); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(4, 1, 20, 1.5);
    },
  },
};

// Throwable icons drawn in hand / on pickups (centred on origin).
export const THROW_ART = {
  frag(ctx) {
    ctx.fillStyle = '#3c5a2a'; ctx.beginPath(); ctx.ellipse(0, 0, 5, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(-5, -1, 10, 1.5); ctx.fillRect(-0.75, -6, 1.5, 12);
    ctx.fillStyle = '#999'; ctx.fillRect(-2, -9, 4, 3);
  },
  smoke(ctx) {
    box(ctx, '#8a9096', -4, -7, 8, 14, 2); ctx.fillStyle = '#ddd'; ctx.fillRect(-4, -2, 8, 3);
    ctx.fillStyle = '#666'; ctx.fillRect(-2, -10, 4, 3);
  },
  sticky(ctx) {
    ctx.fillStyle = '#d35400'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2b2b2b'; ctx.fillRect(-6, -1.5, 12, 3);
    ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, Math.PI * 2); ctx.fill();
  },
  emp(ctx) {
    box(ctx, '#2a3f5a', -5, -6, 10, 12, 3); ctx.fillStyle = '#7fd0ff'; ctx.fillRect(-5, -1, 10, 2);
    ctx.fillStyle = '#ffe24a'; ctx.beginPath(); ctx.moveTo(1, -5); ctx.lineTo(-2, 0); ctx.lineTo(1, 0); ctx.lineTo(-1, 5); ctx.lineTo(3, -1); ctx.lineTo(0, -1); ctx.fill();
    ctx.fillStyle = '#666'; ctx.fillRect(-2, -9, 4, 3);
  },
  toxic(ctx) {
    box(ctx, '#5c8a2c', -4, -7, 8, 14, 2); ctx.fillStyle = '#e8f040'; ctx.fillRect(-4, -2, 8, 3);
    ctx.fillStyle = '#666'; ctx.fillRect(-2, -10, 4, 3);
  },
  molotov(ctx) {
    ctx.fillStyle = 'rgba(120,180,90,.85)'; ctx.beginPath(); ctx.ellipse(0, 2, 5, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(200,140,40,.9)'; ctx.fillRect(-4, 2, 8, 5);
    box(ctx, 'rgba(120,180,90,.85)', -1.5, -9, 3, 6, 1);
    ctx.fillStyle = '#e8d8b0'; ctx.fillRect(-1, -13, 2, 5);
    ctx.fillStyle = '#ffb030'; ctx.beginPath(); ctx.arc(0, -14, 2.5 + Math.random(), 0, Math.PI * 2); ctx.fill();
  },
  knife(ctx) {
    ctx.fillStyle = '#d9dee2'; ctx.beginPath(); ctx.moveTo(-1, -2); ctx.lineTo(12, 0); ctx.lineTo(-1, 2); ctx.fill();
    ctx.fillStyle = '#9aa3a8'; ctx.fillRect(-1, -0.5, 12, 1);
    box(ctx, '#3b2a1e', -8, -2, 7, 4, 1.5); ctx.fillStyle = '#777'; ctx.fillRect(-2, -3, 2, 6);
  },
  drone(ctx) {
    box(ctx, '#555c66', -8, -3, 16, 6, 2);
    ctx.fillStyle = '#222'; ctx.fillRect(-12, -5, 6, 1.5); ctx.fillRect(6, -5, 6, 1.5);
    ctx.fillStyle = '#e33'; ctx.beginPath(); ctx.arc(0, 0, 1.5, 0, Math.PI * 2); ctx.fill();
  },
};

export const GENERIC_GUN = { front: 12, muzzle: 22, draw(ctx) { box(ctx, METAL, -2, -5, 22, 7, 2); box(ctx, DARK, -1, 0, 5, 8, 1.5); } };
