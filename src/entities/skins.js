// Character appearance. A skin is plain data so it can be saved, customised and sent online.
// Drawing functions work in the soldier's facing frame (+x = forward).
export const HEADGEAR = ['helmet', 'swatHelmet', 'cap', 'beret', 'balaclava', 'shemagh', 'bandana', 'none'];
export const FACES = ['goggles', 'visor', 'sunglasses', 'mask', 'beard', 'none'];
export const SKIN_TONES = ['#f1c9a5', '#e3b58e', '#c89a6e', '#a8754a', '#7d5232', '#5a3a22'];

export const PRESETS = {
  swat: {
    label: 'SWAT', outfit: 'swat', uniform: '#1f2a3d', vest: '#15181d', pants: '#1c2333', accent: '#e0e0e0',
    head: 'swatHelmet', headColor: '#14171c', face: 'visor', skinTone: '#e3b58e', patch: 'POLICE',
  },
  insurgent: {
    label: 'Terrorist', outfit: 'insurgent', uniform: '#8a7a55', vest: '#4a4a30', pants: '#5a5240', accent: '#b03030',
    head: 'shemagh', headColor: '#d8d0c0', face: 'beard', skinTone: '#c89a6e', patch: '',
  },
  ranger: {
    label: 'Ranger', outfit: 'army', uniform: '#4b5d3a', vest: '#3a4a2c', pants: '#3b4030', accent: '#c9a227',
    head: 'helmet', headColor: '#3c4a2e', face: 'goggles', skinTone: '#f1c9a5', patch: '',
  },
  ghost: {
    label: 'Ghost', outfit: 'army', uniform: '#d6dbe0', vest: '#9aa3ad', pants: '#b8c0c8', accent: '#ffffff',
    head: 'balaclava', headColor: '#e8ecef', face: 'goggles', skinTone: '#e3b58e', patch: '',
  },
  desert: {
    label: 'Desert Ops', outfit: 'army', uniform: '#c2a46e', vest: '#8a6e44', pants: '#a88a58', accent: '#5a3a1a',
    head: 'shemagh', headColor: '#d9c49a', face: 'sunglasses', skinTone: '#c89a6e', patch: '',
  },
  jungle: {
    label: 'Jungle', outfit: 'army', uniform: '#2f4a22', vest: '#3a2a1a', pants: '#26381c', accent: '#9acd32',
    head: 'bandana', headColor: '#4a6a2a', face: 'none', skinTone: '#a8754a', patch: '',
  },
  crimson: {
    label: 'Crimson Elite', outfit: 'swat', uniform: '#5a1414', vest: '#1a1a1a', pants: '#3a0e0e', accent: '#ff4040',
    head: 'swatHelmet', headColor: '#2a0a0a', face: 'visor', skinTone: '#e3b58e', patch: 'ELITE',
  },
  gold: {
    label: 'Gold Commander', outfit: 'swat', uniform: '#b8902a', vest: '#5a4410', pants: '#8a6a1a', accent: '#fff2a0',
    head: 'beret', headColor: '#d4a92c', face: 'sunglasses', skinTone: '#c89a6e', patch: 'CMDR',
  },
  mercenary: {
    label: 'Mercenary', outfit: 'army', uniform: '#2b2b2b', vest: '#5a4a3a', pants: '#2f2f2f', accent: '#e67e22',
    head: 'cap', headColor: '#111', face: 'sunglasses', skinTone: '#a8754a', patch: '',
  },
};

// Team outfits used in Team Deathmatch (your face/skin tone is kept).
export const TEAMS = [
  { name: 'SWAT', color: '#4da3ff', preset: 'swat' },
  { name: 'Terrorists', color: '#ff3b3b', preset: 'insurgent' },
];

export function teamSkin(base, team) {
  const p = PRESETS[TEAMS[team].preset];
  return { ...p, skinTone: base?.skinTone ?? p.skinTone };
}

export function randomSkin(preset) {
  const p = { ...PRESETS[preset] };
  p.skinTone = SKIN_TONES[(Math.random() * SKIN_TONES.length) | 0];
  if (preset === 'insurgent') {
    p.head = ['shemagh', 'balaclava', 'bandana', 'cap'][(Math.random() * 4) | 0];
    p.face = ['beard', 'beard', 'none', 'sunglasses'][(Math.random() * 4) | 0];
    p.uniform = ['#8a7a55', '#6b6450', '#7a6a4a', '#55604a'][(Math.random() * 4) | 0];
    p.headColor = ['#d8d0c0', '#222', '#6b2a2a', '#3a4a2c'][(Math.random() * 4) | 0];
  }
  return p;
}

const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
const fill = (ctx, c, x, y, w, h, r = 1) => { ctx.fillStyle = c; rr(ctx, x, y, w, h, r); ctx.fill(); };

// Torso: uniform, vest, belt, pouches. flash = white hit flash.
export function drawTorso(ctx, sk, flash) {
  const W = flash ? '#fff' : null;
  fill(ctx, W || sk.uniform, -9, -12, 18, 19, 5);
  if (sk.outfit === 'swat') {
    fill(ctx, W || sk.vest, -8, -11, 16, 13, 3);                 // plate carrier
    fill(ctx, W || '#22262c', -7, -6, 5, 5, 1); fill(ctx, W || '#22262c', 1, -6, 6, 5, 1); // mag pouches
    if (!flash && sk.patch) { ctx.fillStyle = sk.accent; ctx.font = 'bold 3.6px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(sk.patch, 0, -8.2); }
  } else if (sk.outfit === 'insurgent') {
    fill(ctx, W || sk.vest, -8, -8, 16, 8, 2);                    // chest rig
    for (const x of [-6, -2, 2]) fill(ctx, W || shadeHex(sk.vest, -0.2), x, -7, 3.5, 6, 1);
    ctx.strokeStyle = W || shadeHex(sk.vest, -0.3); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-6, -12); ctx.lineTo(-6, -8); ctx.moveTo(6, -12); ctx.lineTo(6, -8); ctx.stroke();
  } else {
    fill(ctx, W || sk.vest, 2, -9, 6, 5, 1.5);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(-7, -11, 3, 10);
  }
  fill(ctx, W || shadeHex(sk.uniform, -0.4), -9, -1, 18, 4, 1);     // belt
  fill(ctx, W || '#9a8a50', -2, -1, 4, 4, 1);
  ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(-8, -11, 16, 2);
}

// Head with headgear and face. Origin at the neck top; head centre ~(1,-20).
export function drawHead(ctx, sk, flash) {
  const W = flash ? '#fff' : null;
  const skin = W || sk.skinTone, hc = W || sk.headColor;
  fill(ctx, W || shadeHex(sk.skinTone, -0.15), -3, -16, 6, 5, 1);  // neck
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(1, -20, 7, 0, Math.PI * 2); ctx.fill();
  // face details first (under headgear)
  if (sk.face === 'beard' && !flash) {
    ctx.fillStyle = '#2a1d14'; ctx.beginPath(); ctx.arc(2, -17, 6, 0.1, Math.PI - 0.6); ctx.fill();
    ctx.fillRect(2, -17.5, 5, 2);
  }
  ctx.fillStyle = '#1a1a1a'; if (sk.face === 'none' || sk.face === 'beard') ctx.fillRect(5, -22, 1.8, 1.8); // eye
  switch (sk.head) {
    case 'helmet':
      ctx.fillStyle = hc; ctx.beginPath(); ctx.arc(0, -22, 8.5, Math.PI * 1.02, Math.PI * 2.05); ctx.fill();
      ctx.fillRect(-9, -23, 18, 3);
      ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(-4, -29, 6, 2);
      break;
    case 'swatHelmet':
      ctx.fillStyle = hc; ctx.beginPath(); ctx.arc(0, -22, 9, Math.PI * 1.0, Math.PI * 2.1); ctx.fill();
      ctx.fillRect(-9, -23, 19, 4); fill(ctx, hc, -9, -22, 4, 7, 1.5); // ear guard
      ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(-5, -30, 7, 2);
      ctx.fillStyle = '#333'; ctx.fillRect(5, -29, 3, 3);                // NVG mount
      break;
    case 'cap':
      ctx.fillStyle = hc; ctx.beginPath(); ctx.arc(0, -22, 7.5, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillRect(0, -23, 13, 2.5);
      break;
    case 'beret':
      ctx.fillStyle = hc; ctx.beginPath(); ctx.ellipse(-1, -25, 9, 4.5, -0.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c9a227'; ctx.fillRect(3, -27, 2, 2);
      break;
    case 'balaclava':
      ctx.fillStyle = hc; ctx.beginPath(); ctx.arc(1, -20, 7.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = skin; fill(ctx, skin, 1.5, -23.5, 6.5, 3.5, 1.5);
      ctx.fillStyle = '#1a1a1a'; ctx.fillRect(5, -23, 1.8, 1.8);
      break;
    case 'shemagh': {
      ctx.fillStyle = hc; ctx.beginPath(); ctx.arc(1, -21, 8, Math.PI * 0.85, Math.PI * 2.15); ctx.fill();
      ctx.fillRect(-7, -21, 6, 10);                                         // tail down the back
      fill(ctx, hc, 0, -19, 9, 6, 2);                                     // face wrap
      if (!flash) { ctx.fillStyle = 'rgba(150,30,30,.35)'; for (let i = -6; i < 8; i += 3) ctx.fillRect(i, -28, 1, 7); ctx.fillRect(-8, -24, 16, 1); }
      ctx.fillStyle = skin; ctx.fillRect(2, -24, 6, 4);
      ctx.fillStyle = '#1a1a1a'; ctx.fillRect(5, -23, 1.8, 1.8);
      break;
    }
    case 'bandana':
      ctx.fillStyle = hc; ctx.beginPath(); ctx.arc(1, -22, 7.4, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillRect(-9, -24, 4, 2); ctx.fillRect(-10, -22, 3, 4);
      break;
  }
  switch (sk.face) {
    case 'goggles': fill(ctx, '#1a1a1a', 1, -22, 8, 4, 2); ctx.fillStyle = '#7fd4ff'; ctx.fillRect(5, -21, 3, 2); break;
    case 'visor': ctx.fillStyle = 'rgba(40,60,80,.85)'; fill(ctx, 'rgba(30,45,60,.9)', 0, -24, 10, 7, 2); ctx.fillStyle = 'rgba(180,220,255,.45)'; ctx.fillRect(5, -23, 3, 2); break;
    case 'sunglasses': fill(ctx, '#111', 2, -22.5, 7, 2.8, 1); break;
    case 'mask': fill(ctx, '#2a2a2a', 1, -19, 8, 5, 2); ctx.fillStyle = '#555'; ctx.fillRect(6, -18, 2, 3); fill(ctx, '#1a1a1a', 1, -23, 8, 3, 1.5); break;
  }
}

export function shadeHex(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = c => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(f).map(v => v.toString(16).padStart(2, '0')).join('');
}
