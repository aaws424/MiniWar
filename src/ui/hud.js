import { Crazy } from '../platform/crazy.js';
import { SOLDIER } from '../entities/soldier.js';
import { THROWABLES } from '../weapons/weapons.js';
import { TEAMS } from '../entities/skins.js';
import { GUN_ART, THROW_ART, GENERIC_GUN } from '../weapons/gunArt.js';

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
  killPop(name, xp, head) { this.kp = { name, xp, head, t: 1.6 }; }
  tip(text) { this.tipMsg = { text, t: 4.5 }; }

  update(dt) {
    for (const f of this.feed) f.t -= dt;
    this.feed = this.feed.filter(f => f.t > 0);
    if (this.message && (this.message.t -= dt) <= 0) this.message = null;
    if (this.tipMsg && (this.tipMsg.t -= dt) <= 0) this.tipMsg = null;
    if (this.kp && (this.kp.t -= dt) <= 0) this.kp = null;
    if (this.fight > 0) this.fight -= dt;
    if (this.medals?.length && (this.medals[0].t -= dt) <= 0) this.medals.shift(); // one at a time
  }

  controlsCard(ctx, w, h, touch) {
    const rows = touch
      ? [['Left stick', 'Move · push up to fly'], ['Right stick', 'Aim & shoot'], ['Buttons', 'Grenade · reload · swap · melee']]
      : [['A / D', 'Move'], ['W / Space', 'Jetpack'], ['Mouse', 'Aim · click to shoot'], ['G / F', 'Grenade · melee'], ['R / Q', 'Reload · swap gun']];
    const bw = 340, bh = 40 + rows.length * 24, x = w / 2 - bw / 2, y = h * 0.5;
    ctx.save(); ctx.fillStyle = 'rgba(10,14,20,.82)'; ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = '#ffcc33'; ctx.strokeRect(x + .5, y + .5, bw - 1, bh - 1);
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffcc33'; ctx.font = 'bold 15px "Black Ops One", sans-serif';
    ctx.fillText('CONTROLS', w / 2, y + 24); ctx.font = 'bold 13px sans-serif';
    rows.forEach(([k, v], i) => { const yy = y + 50 + i * 24; ctx.textAlign = 'right'; ctx.fillStyle = '#7fe0ff'; ctx.fillText(k, w / 2 - 10, yy); ctx.textAlign = 'left'; ctx.fillStyle = '#eee'; ctx.fillText(v, w / 2 + 6, yy); });
    ctx.restore();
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

    // Weapon panel (top-right): big gun picture, bullets left, throwables carried.
    const gun = a.gun, d = a.def;
    const PW = 236, px = w - PW - 8, py = 6;
    ctx.fillStyle = 'rgba(8,12,18,.55)'; ctx.beginPath(); ctx.roundRect?.(px, py, PW, 74, 10) ?? ctx.rect(px, py, PW, 74); ctx.fill();
    const art = GUN_ART[gun.id] ?? GENERIC_GUN;
    ctx.save(); const gs = Math.min(3, 92 / ((art.muzzle ?? 22) + 12)); ctx.translate(px + 14 + 10 * gs, py + 26); ctx.scale(gs, gs); ctx.shadowColor = 'rgba(220,235,255,.9)'; ctx.shadowBlur = 4; art.draw(ctx); ctx.restore();
    const reserve = gun.reserve === Infinity ? '∞' : gun.reserve;
    const low = gun.ammo <= Math.ceil((d.mag ?? 10) * 0.25);
    ctx.textAlign = 'right'; ctx.font = 'bold 26px "Black Ops One", sans-serif';
    ctx.fillStyle = a.reloading > 0 ? '#aaa' : low ? '#ff5a4a' : '#fff'; ctx.fillText(gun.ammo, px + PW - 52, py + 24);
    ctx.font = 'bold 13px sans-serif'; ctx.fillStyle = '#aab'; ctx.textAlign = 'left'; ctx.fillText('/' + reserve, px + PW - 48, py + 28);
    // bullet icons
    const mag = d.mag ?? gun.ammo, bx = px + 12, by = py + 48, bw = PW - 24;
    if (a.reloading > 0) {
      const t = 1 - a.reloading / (d.reloadTime || 1);
      ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(bx, by - 4, bw, 8); ctx.fillStyle = '#ffcc33'; ctx.fillRect(bx, by - 4, bw * t, 8);
      ctx.font = 'bold 10px sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText('RELOADING', bx + bw / 2, by + 13);
    } else if (mag <= 60) {
      const n = mag, step = Math.min(9, bw / n), bwid = Math.max(2, step * 0.62), bh = 12;
      for (let i = 0; i < n; i++) {
        const xx = bx + i * step, full = i < gun.ammo;
        ctx.fillStyle = full ? (low ? '#ff7a5a' : '#e8b54a') : 'rgba(255,255,255,.14)';
        ctx.fillRect(xx, by - bh / 2 + bwid / 2, bwid, bh - bwid / 2);
        ctx.beginPath(); ctx.arc(xx + bwid / 2, by - bh / 2 + bwid / 2, bwid / 2, Math.PI, 0); ctx.fill();
        if (full) { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(xx, by + bh / 2 - 3, bwid, 1.5); }
      }
    } else { // flamer etc.: fuel bar
      ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(bx, by - 4, bw, 8); ctx.fillStyle = low ? '#ff5a4a' : '#ff9a3a'; ctx.fillRect(bx, by - 4, bw * gun.ammo / mag, 8);
    }
    // throwables carried: icon + count, selected one highlighted
    const kinds = Object.keys(THROWABLES).filter(k => a.throwables[k] > 0);
    kinds.forEach((k, i) => {
      const cx = px + 24 + i * 52, cy = py + 96, on = k === a.throwSel;
      ctx.fillStyle = on ? 'rgba(255,204,51,.3)' : 'rgba(8,12,18,.55)'; ctx.beginPath(); ctx.roundRect?.(cx - 22, cy - 16, 46, 32, 8) ?? ctx.rect(cx - 22, cy - 16, 46, 32); ctx.fill();
      if (on) { ctx.strokeStyle = '#ffcc33'; ctx.lineWidth = 1.5; ctx.stroke(); }
      ctx.save(); ctx.translate(cx - 8, cy); ctx.scale(1.4, 1.4); THROW_ART[k]?.(ctx); ctx.restore();
      ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.fillText('×' + a.throwables[k], cx + 3, cy + 1);
    });
    const other = a.slots[a.active === 0 ? 1 : 0];
    if (other) { // second gun, small
      const oa = GUN_ART[other.id] ?? GENERIC_GUN, ox = px + 24 + kinds.length * 52 + 4;
      ctx.globalAlpha = .7; ctx.save(); ctx.translate(ox, py + 96); ctx.scale(1.2, 1.2); ctx.shadowColor = 'rgba(220,235,255,.9)'; ctx.shadowBlur = 3; oa.draw(ctx); ctx.restore(); ctx.globalAlpha = 1;
    }
    if (a.drone) { ctx.fillStyle = '#ff6060'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'right'; ctx.fillText('DRONE: steer with aim · fire to detonate', w - 12, py + 124); }

    // Scoreboard (top-centre)
    ctx.textAlign = 'center';
    if (g.rules?.hud) g.rules.hud(ctx, w, h);
    else {
      const mm = Math.floor(g.time / 60), ss = String(Math.floor(g.time % 60)).padStart(2, '0');
      const panel = (x, y, pw, ph) => { ctx.fillStyle = 'rgba(8,12,18,.6)'; ctx.beginPath(); ctx.roundRect?.(x, y, pw, ph, 8) ?? ctx.rect(x, y, pw, ph); ctx.fill(); };
      if (g.mode === 'tdm') {
        panel(w / 2 - 130, 4, 260, 40);
        ctx.font = 'bold 22px "Black Ops One", sans-serif';
        ctx.fillStyle = TEAMS[0].color; ctx.fillText(g.teamKills[0], w / 2 - 70, 30);
        ctx.fillStyle = TEAMS[1].color; ctx.fillText(g.teamKills[1], w / 2 + 70, 30);
        ctx.font = 'bold 11px sans-serif'; ctx.fillStyle = TEAMS[0].color; ctx.fillText(TEAMS[0].name.toUpperCase(), w / 2 - 70, 41);
        ctx.fillStyle = TEAMS[1].color; ctx.fillText(TEAMS[1].name.toUpperCase(), w / 2 + 70, 41);
      } else {
        const ranked = [...g.soldiers].sort((x, y) => y.kills - x.kills);
        const me = ranked.indexOf(p) + 1, lead = ranked[0];
        panel(w / 2 - 130, 4, 260, 40);
        ctx.font = 'bold 11px sans-serif'; ctx.fillStyle = '#aab';
        ctx.fillText('YOU', w / 2 - 75, 18); ctx.fillText(lead === p ? 'NEXT' : 'LEADER', w / 2 + 75, 18);
        ctx.font = 'bold 18px "Black Ops One", sans-serif'; ctx.fillStyle = '#ffcc33';
        ctx.fillText(`#${me}  ${p.kills}`, w / 2 - 75, 38);
        const other = lead === p ? ranked[1] : lead;
        ctx.fillStyle = '#fff'; ctx.fillText(other ? `${other.kills}` : '–', w / 2 + 75, 38);
      }
      ctx.font = 'bold 16px "Black Ops One", sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(`${mm}:${ss}`, w / 2, 24);
      if (g.killLimit) { ctx.font = 'bold 10px sans-serif'; ctx.fillStyle = '#aab'; ctx.fillText(`FIRST TO ${g.killLimit}`, w / 2, 39); }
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
      ctx.fillText(f.text, w - 12, 132 + i * 16);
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
    if (this.kp) { // ELIMINATED banner
      const k = 1.6 - this.kp.t, sc = k < 0.12 ? 1.5 - k / 0.12 * 0.5 : 1;
      ctx.save(); ctx.translate(w / 2, h * 0.62); ctx.scale(sc, sc); ctx.globalAlpha = Math.min(1, this.kp.t * 3);
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(-150, -22, 300, 44);
      ctx.fillStyle = this.kp.head ? '#ff5a5a' : '#ff8a3a'; ctx.fillRect(-150, -22, 5, 44);
      ctx.textAlign = 'center'; ctx.font = 'bold 13px sans-serif'; ctx.fillStyle = '#ddd';
      ctx.fillText(this.kp.head ? 'HEADSHOT' : 'ELIMINATED', 0, -5);
      ctx.font = 'bold 17px "Black Ops One", sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(this.kp.name.toUpperCase(), -20, 15); ctx.fillStyle = '#ffd94a';
      ctx.fillText(`+${this.kp.xp} XP`, 100, 15);
      ctx.restore();
    }
    if (g.countdown > 0 || this.fight > 0) { // 3, 2, 1, FIGHT
      const n = Math.ceil(g.countdown), fr = g.countdown > 0 ? g.countdown - Math.floor(g.countdown) : this.fight;
      const txt = g.countdown > 0 ? (n > 3 ? 'GET READY' : String(n)) : 'FIGHT!';
      ctx.save(); ctx.translate(w / 2, h * 0.38); const sc = 0.8 + fr * 0.7; ctx.scale(sc, sc);
      ctx.globalAlpha = Math.min(1, fr * 2.5 + 0.2);
      ctx.font = `bold ${n > 3 ? 40 : 84}px "Black Ops One", sans-serif`; ctx.textAlign = 'center';
      ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(txt, 0, 0);
      ctx.fillStyle = txt === 'FIGHT!' ? '#ff5a3a' : '#ffcc33'; ctx.fillText(txt, 0, 0);
      ctx.restore();
      if (g.firstTime && g.countdown > 0) this.controlsCard(ctx, w, h, p.controller?.usingTouch || matchMedia('(pointer: coarse)').matches);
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
