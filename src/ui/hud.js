import { Crazy } from '../platform/crazy.js';
import { SOLDIER } from '../entities/soldier.js';
import { THROWABLES } from '../weapons/weapons.js';
import { TEAMS } from '../entities/skins.js';

// Screen-space overlay: health, fuel, ammo, scores, kill feed, messages.
export class Hud {
  constructor(game) {
    this.game = game;
    this.feed = [];    // { text, t }
    this.message = null;
  }
  chat(name, text) { (this.chats ??= []).push({ name, text, t: 9 }); if (this.chats.length > 5) this.chats.shift(); }
  kill(text) { this.feed.unshift({ text, t: 5 }); this.feed.length = Math.min(this.feed.length, 5); }
  notify(text, t = 2) { this.message = { text, t }; }
  medal(name) { this.medals = (this.medals || []).concat({ name, t: 1.4 }).slice(-5); }
  tip(text) { this.tipMsg = { text, t: 4.5 }; }

  update(dt) {
    for (const f of this.feed) f.t -= dt;
    this.feed = this.feed.filter(f => f.t > 0);
    if (this.message && (this.message.t -= dt) <= 0) this.message = null;
    if (this.tipMsg && (this.tipMsg.t -= dt) <= 0) this.tipMsg = null;
    if (this.medals?.length && (this.medals[0].t -= dt) <= 0) this.medals.shift(); // one at a time
  }

  draw(ctx) {
    const g = this.game, p = g.player, a = p.arsenal;
    const s = g.dpr * Math.max(0.75, Math.min(1.2, g.viewW / 1000));
    const W = g.canvas.width, H = g.canvas.height;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    const w = W / s, h = H / s;
    ctx.textBaseline = 'middle';

    // Health + fuel bars (top-left)
    bar(ctx, 12, 12, 160, 14, p.hp / SOLDIER.maxHp, '#4c4', 'HP ' + Math.ceil(p.hp));
    bar(ctx, 12, 30, 160, 10, p.fuel, p.empT > 0 ? '#555' : '#4af', p.empT > 0 ? `⚡ JETPACK DOWN ${Math.ceil(p.empT)}s` : '');
    if (p.armor > 0 || p.helmet) {
      ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#9fd0ff';
      ctx.fillText(`${p.armor > 0 ? '🛡 ' + Math.ceil(p.armor) : ''}${p.helmet ? '  ⛑ helmet' : ''}${p.arsenal.machete ? '  🔪 machete' : ''}`, 178, 24);
    } else if (p.arsenal.machete) { ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ddd'; ctx.fillText('🔪 machete', 178, 24); }

    // Zoom indicator: magnifier + current level, pips for each level
    const zs = a.def.zooms, zl = a.zoomLevel;
    const zx = 12, zy = 52;
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(zx, zy, 60 + zs.length * 6, 22);
    ctx.strokeStyle = zl ? '#ffcc33' : '#ddd'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(zx + 11, zy + 10, 5.5, 0, Math.PI * 2); ctx.moveTo(zx + 15, zy + 14); ctx.lineTo(zx + 19, zy + 18); ctx.stroke();
    ctx.fillStyle = zl ? '#ffcc33' : '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`${zs[zl]}x`, zx + 24, zy + 11);
    zs.forEach((_, i) => { ctx.fillStyle = i <= zl ? '#ffcc33' : 'rgba(255,255,255,.3)'; ctx.fillRect(zx + 56 + i * 6, zy + 7, 4, 8); });

    // Weapon + ammo (top-right)
    const gun = a.gun, d = a.def;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff'; ctx.font = 'bold 18px sans-serif';
    const reserve = gun.reserve === Infinity ? '∞' : gun.reserve;
    ctx.fillText(a.reloading > 0 ? `${d.name}  reloading…` : `${d.name}  ${gun.ammo} / ${reserve}`, w - 12, 20);
    ctx.font = '14px sans-serif';
    const other = a.slots[a.active === 0 ? 1 : 0];
    const th = THROWABLES[a.throwSel];
    const inv = Object.keys(THROWABLES).filter(k => a.throwables[k] > 0).map(k => (k === a.throwSel ? '▶' : '') + THROWABLES[k].icon + a.throwables[k]).join(' ');
    ctx.fillText(`${inv || 'no throwables'}${other ? '   [Q] ' + g.weaponName(other.id) : ''}`, w - 12, 42);
    if (a.drone) { ctx.fillStyle = '#ff6060'; ctx.fillText('DRONE: steer with aim · fire to detonate', w - 12, 60); }
    void th;

    // Scoreboard (top-centre)
    ctx.textAlign = 'center';
    if (g.rules?.hud) g.rules.hud(ctx, w, h);
    else if (g.mode === 'tdm') {
      ctx.font = 'bold 18px sans-serif';
      ctx.fillStyle = TEAMS[0].color; ctx.fillText(`${TEAMS[0].name} ${g.teamKills[0]}`, w / 2 - 70, 16);
      ctx.fillStyle = '#aaa'; ctx.fillText(':', w / 2, 16);
      ctx.fillStyle = TEAMS[1].color; ctx.fillText(`${g.teamKills[1]} ${TEAMS[1].name}`, w / 2 + 75, 16);
      ctx.font = '12px sans-serif'; ctx.fillStyle = '#aaa'; ctx.fillText(`First to ${g.killLimit}`, w / 2, 34);
    } else {
    const ranked = [...g.soldiers].sort((x, y) => y.kills - x.kills).slice(0, 3);
    ctx.font = '13px sans-serif';
    ranked.forEach((o, i) => {
      ctx.fillStyle = o === p ? '#ffcc33' : '#ddd';
      ctx.fillText(`${i + 1}. ${o.name}  ${o.kills}/${o.deaths}`, w / 2, 14 + i * 16);
    });
    if (g.killLimit) { ctx.fillStyle = '#aaa'; ctx.fillText(`First to ${g.killLimit}`, w / 2, 14 + ranked.length * 16); }
    }

    // Chat (left, above the bottom) + ping
    if (this.chats?.length) {
      ctx.textAlign = 'left'; ctx.font = '13px sans-serif';
      this.chats = this.chats.filter(c => (c.t -= 1 / 60) > 0);
      this.chats.forEach((c, i) => {
        const y = h * 0.62 + i * 17; ctx.globalAlpha = Math.min(1, c.t);
        ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(10, y - 13, ctx.measureText(c.name + ': ' + c.text).width + 10, 17);
        ctx.fillStyle = '#ffcc33'; ctx.fillText(c.name + ':', 15, y);
        ctx.fillStyle = '#fff'; ctx.fillText(c.text, 20 + ctx.measureText(c.name + ':').width, y);
      });
      ctx.globalAlpha = 1;
    }
    if (g.captions?.length) { // sound captions
      ctx.textAlign = 'center'; ctx.font = 'bold 13px sans-serif';
      g.captions = g.captions.filter(c => (c.t -= 1 / 60) > 0);
      g.captions.forEach((c, i) => {
        const y = h * 0.78 - i * 18; ctx.globalAlpha = Math.min(1, c.t * 2);
        const tw = ctx.measureText(c.label).width + 12;
        ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(w / 2 - tw / 2, y - 9, tw, 18);
        ctx.fillStyle = '#fff'; ctx.fillText(c.label, w / 2, y);
      });
      ctx.globalAlpha = 1;
    }
    const ping = g.net?.session?.ping;
    if (ping != null) { ctx.textAlign = 'right'; ctx.font = '11px sans-serif'; ctx.fillStyle = ping < 80 ? '#7f7' : ping < 160 ? '#fc3' : '#f66'; ctx.fillText(`ping ${ping} ms`, w - 12, h - 8); }

    // Kill feed (right)
    ctx.textAlign = 'right'; ctx.font = '12px sans-serif';
    this.feed.forEach((f, i) => {
      ctx.globalAlpha = Math.min(1, f.t);
      ctx.fillStyle = '#fff';
      ctx.fillText(f.text, w - 12, 66 + i * 16);
    });
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    const md = this.medals?.[0];
    if (md) { // medal pop: scales in, gold with dark outline
      const k = 1.4 - md.t, sc = k < 0.15 ? 0.6 + k / 0.15 * 0.6 : k < 0.3 ? 1.2 - (k - 0.15) / 0.15 * 0.2 : 1;
      ctx.save(); ctx.translate(w / 2, h * 0.2); ctx.scale(sc, sc); ctx.globalAlpha = Math.min(1, md.t * 3);
      ctx.font = 'bold 30px "Black Ops One", sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(md.name.toUpperCase(), 0, 0);
      ctx.fillStyle = md.name === 'Headshot' ? '#ff5a5a' : '#ffcc33'; ctx.fillText(md.name.toUpperCase(), 0, 0);
      ctx.restore();
    }
    if (this.message) {
      ctx.fillStyle = '#ffcc33'; ctx.font = 'bold 16px sans-serif';
      ctx.fillText(this.message.text, w / 2, h * 0.3);
    }
    if (this.tipMsg) { // personal hint, bottom-centre
      ctx.font = 'bold 15px sans-serif';
      const tw = ctx.measureText(this.tipMsg.text).width + 24;
      ctx.globalAlpha = Math.min(1, this.tipMsg.t * 2);
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(w / 2 - tw / 2, h * 0.72 - 14, tw, 28);
      ctx.fillStyle = '#7fe0ff'; ctx.fillText(this.tipMsg.text, w / 2, h * 0.72);
      ctx.globalAlpha = 1;
    }
    if (!p.alive) {
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(0, h / 2 - 30, w, 60);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 22px sans-serif';
      if (p.respawnIn > 0) ctx.fillText(`Respawning in ${Math.ceil(p.respawnIn)}…`, w / 2, h / 2);
      const dc = g.deathCam, sp = g.spectating;
      ctx.font = 'bold 15px sans-serif';
      if (dc?.killer && sp === dc.killer && g.time - dc.t < 2.5) {
        ctx.fillStyle = '#ff6b5a';
        ctx.fillText(`Killed by ${dc.killer.name}${dc.weapon ? ' with ' + dc.weapon : ''}`, w / 2, h / 2 + 22);
      } else if (sp && sp !== p) {
        ctx.fillStyle = '#bfe3ff';
        ctx.fillText(`Spectating ${sp.name} — ${(Crazy.device ? Crazy.device !== 'desktop' : matchMedia('(pointer: coarse)').matches) ? 'tap' : 'click / Space'} to switch`, w / 2, h / 2 + 22);
      }
    }
    if (g.winner) {
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, h / 2 - 40, w, 80);
      ctx.fillStyle = '#ffcc33'; ctx.font = 'bold 30px sans-serif';
      const won = g.winner === p || (g.winner.team !== undefined && g.winner.team === p.team && g.teams);
      ctx.fillText(won ? (g.teams ? `${g.winner.name} win — VICTORY!` : 'You win!') : `${g.winner.name} win${g.teams ? '' : 's'}`, w / 2, h / 2);
    }
  }
}

function bar(ctx, x, y, w, h, k, color, label) {
  ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color; ctx.fillRect(x, y, w * Math.max(0, k), h);
  if (label) { ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left'; ctx.fillText(label, x + 4, y + h / 2 + 1); }
}
