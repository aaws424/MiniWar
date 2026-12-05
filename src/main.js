import { Loop } from './core/loop.js';
import { GameMap } from './world/map.js';
import { Game } from './game.js';
import { Sfx } from './audio/sfx.js';
import { Music } from './audio/music.js';
import { Settings } from './settings.js';
import { Profile } from './profile.js';
import { buildSettingsMenu } from './ui/settingsMenu.js';
import { LayoutEditor } from './ui/touch.js';
import { MenuBackground } from './ui/menuBg.js';
import { buildCustomizer, SoldierPreview } from './ui/customizer.js';
import { MODES } from './modes/modes.js';
import { Stats, UNLOCKS, rankName } from './progress.js';
import { ICON } from './ui/icons.js';
import { mapPicker, modePicker, stepper, segmented } from './ui/pickers.js';
import { WEAPONS, THROWABLES } from './weapons/weapons.js';
import { OnlineSession } from './net/session.js';
import { Crazy } from './platform/crazy.js';

// CrazyGames: their mute setting + video ads silence the game; use the player's CG username.
Crazy.onMute = m => { Sfx.setMuted(m); Music.setMuted(m); };
Crazy._mute();
const useCgName = u => { if (u?.username) { Profile.name = u.username.slice(0, 14); Profile.save(); } };
useCgName(Crazy.user);
Crazy.onUser = u => { useCgName(u); const el = document.getElementById('menuName'); if (el) el.textContent = Profile.name; };

const $ = id => document.getElementById(id);
const canvas = $('game');
const menu = $('menu'), pause = $('pause'), settings = $('settings'), scoreboard = $('scoreboard');

let game = null, loop = null, online = null;
let settingsReturn = null;

const bg = new MenuBackground($('menuBg'));
const menuSoldier = new SoldierPreview($('menuSoldier'), { scale: 5, walk: false });

function show(el) {
  for (const o of [menu, pause, settings, scoreboard]) o.classList.toggle('hidden', o !== el);
  const inMenu = el === menu;
  if (inMenu) { renderProfile(); bg.start(); menuSoldier.setSkin(Profile.skin); menuSoldier.start(); $('menuName').textContent = Profile.name; }
  else { bg.stop(); menuSoldier.stop(); }
}

// ---------- tabs ----------
let custPreview = null;
const goHome = on => menu.classList.toggle('at-home', on);
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
  if (b.dataset.tab === 'home') { goHome(true); return; }
  if (b.dataset.tab === 'tab-settings-link') { openSettings(menu); return; }
  goHome(false);
  if (b.dataset.tab === 'tab-stats') renderStats();
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('on', p.id === b.dataset.tab));
  if (b.dataset.tab === 'tab-loadout' && !custPreview) {
    custPreview = buildCustomizer($('customizer'), () => { menuSoldier.setSkin(Profile.skin); $('menuName').textContent = Profile.name; });
  }
}));
// tab icons
document.querySelectorAll('.home-grid [data-go]').forEach(b => {
  const ic = { 'tab-play': 'deploy', 'tab-online': 'online', 'tab-loadout': 'soldier', 'tab-stats': 'stats', 'tab-settings-link': 'settings' }[b.dataset.go];
  b.innerHTML = ICON[ic] + `<span>${b.textContent}</span>`;
  b.addEventListener('click', () => document.querySelector(`.tabs [data-tab="${b.dataset.go}"]`)?.click());
});
$('quickBtn').innerHTML = ICON.play + '<span>PLAY</span>';
$('quickBtn').addEventListener('click', () => {
  Sfx.unlock();
  const pool = ['outpost', 'dunes', 'ruins', 'canyon', 'bridges', 'frostbite'].filter(m => mapIds.includes(m)); if (!pool.length) pool.push(...mapIds);
  const opts = { map: pool[Math.floor(Math.random() * pool.length)], bots: 5, difficulty: Stats.d.matches < 2 ? 'easy' : 'normal', killLimit: 15, mode: 'ffa', team: 0, quick: true };
  (lastOffline ? Crazy.midgame() : Promise.resolve()).then(() => startOffline(opts)).catch(err => alert(err.message));
});
for (const [tab, ic] of [['home', 'back'], ['tab-play', 'deploy'], ['tab-online', 'online'], ['tab-loadout', 'soldier'], ['tab-stats', 'stats'], ['tab-settings-link', 'settings']]) {
  const b = document.querySelector(`[data-tab="${tab}"]`); if (b) b.innerHTML = ICON[ic] + `<span>${b.textContent}</span>`;
}
document.addEventListener('click', e => { if (e.target.closest?.('.tabs button, .menu button.big, .chip')) Sfx.ui(); });

// Player card (rank, level, XP) + today's challenges on the Deploy tab.
function renderProfile() {
  const li = Stats.levelInfo(), dl = Stats.daily();
  $('profileCard').innerHTML = `<div class="lvl-badge"><b>${li.level}</b><span>LVL</span></div>
    <div class="pc-main"><div class="pc-name">${esc(Profile.name)} <span class="pc-rank">${rankName(li.level)}</span></div>
    <div class="xpbar big"><i style="width:${(li.into / li.need * 100).toFixed(1)}%"></i></div>
    <div class="pc-sub">${li.into} / ${li.need} XP · ${Stats.d.kills} kills · ${Stats.d.wins} wins</div></div>
    ${Stats.d.streak > 1 ? `<div class="pc-streak" title="Play every day for bigger bonuses">${ICON.fire}<b>${Stats.d.streak}</b><span>day streak</span></div>` : ''}`;
  $('homeProfile').innerHTML = `<div class="lvl-badge"><b>${li.level}</b><span>LVL</span></div><div class="pc-main"><div class="pc-name">${esc(Profile.name)} <span class="pc-rank">${rankName(li.level)}</span></div><div class="xpbar big"><i style="width:${(li.into / li.need * 100).toFixed(1)}%"></i></div></div>`;
  $('dailyBox').innerHTML = `<div class="daily-h">${ICON.target}<span>Daily challenges</span><small>new ones every day</small></div>` +
    dl.list.map(c => `<div class="ch ${c.done ? 'done' : ''}"><span class="ch-t">${c.done ? ICON.check : ''}${esc(Stats.challengeText(c))}</span>
      <span class="ch-bar"><i style="width:${(c.prog / c.goal * 100).toFixed(0)}%"></i></span><span class="ch-n">${c.prog}/${c.goal}</span><span class="ch-xp">+${c.xp}</span></div>`).join('');
}
Stats.onChallenge = c => { if (game) { game.notify(`Challenge complete: ${Stats.challengeText(c)} (+${c.xp} XP)`); Sfx.reward(); } };

// Visual pickers (they drive the hidden selects/inputs the game reads)
modePicker($('modePick'), $('modeSelect'));
modePicker($('onModePick'), $('onMode'));
stepper($('botPick'), $('botCount'), { label: 'Bots' });
stepper($('onBotPick'), $('onBots'), { label: 'Bots' });
segmented($('diffPick'), $('difficulty'), { label: 'Difficulty', options: [['easy', 'Recruit'], ['normal', 'Soldier'], ['hard', 'Veteran']] });
segmented($('killPick'), $('killLimit'), { label: 'Kills to win', options: [10, 20, 30, 50].map(n => [n, n]) });
segmented($('onKillPick'), $('onKills'), { label: 'Kills to win', options: [10, 25, 40, 60].map(n => [n, n]) });
segmented($('teamPick'), $('teamSelect'), { label: 'Your team', options: [['0', '<i class="dot blue"></i>SWAT'], ['1', '<i class="dot red"></i>Terrorists']] });
const syncTeamRow = () => {
  const md = MODES[$('modeSelect').value] ?? {};
  $('teamRow').classList.toggle('hidden', !md.teams);
  $('teamPick').classList.toggle('hidden', !md.teams || md.humanTeam !== undefined);
  $('botPick').classList.toggle('hidden', md.maxBots === 0);
  $('diffPick').classList.toggle('hidden', md.maxBots === 0);
  $('killPick').classList.toggle('hidden', !!md.create); // objective modes have their own win rule
  $('mapPick').classList.toggle('hidden', !!md.map); $('mapPickH').classList.toggle('hidden', !!md.map);
  const bc = $('botCount'); bc.max = md.maxBots ?? 11; if (Number(bc.value) > bc.max) { bc.value = bc.max; bc.dispatchEvent(new Event('change')); }
};
$('modeSelect').addEventListener('change', syncTeamRow); syncTeamRow();

function fillMapSelects() {
  for (const sel of [$('mapSelect'), $('onMap')]) {
    const cur = sel.value; sel.innerHTML = '';
    for (const id of mapIds) {
      const opt = document.createElement('option'); opt.value = id; opt.textContent = id; sel.appendChild(opt);
    }
    if (cur) sel.value = cur;
  }
}

async function init() {
  const ids = mapIds = await (await fetch('maps/index.json')).json();
  fillMapSelects();
  mapPicker($('mapPick'), $('mapSelect'), ids);
  mapPicker($('onMapPick'), $('onMap'), ids);

  online = new OnlineSession({ ui: $, startGame: startOnlineGame, onClosed: msg => { endGame(); if (msg) alert(msg); } });
  online.onVotes = renderVotes;
  online.onChat = (n, t) => { if (Crazy.chatOff) return; game?.hud.chat(n, t); Sfx.announce('info'); };
  // CrazyGames multiplayer: opened from an invite / "Join" -> straight into that room;
  // opened from their multiplayer page -> straight into a new room of our own.
  const openOnline = () => document.querySelector('[data-tab="tab-online"]')?.click();
  const joinRoom = code => { if (!code) return; if (game) endGame(); else if (online.role) online.leave(); openOnline(); online.join(String(code)).catch(e => alert(e.message)); };
  Crazy.onJoinRoom = p => joinRoom(p?.room);
  if (Crazy.inviteRoom) joinRoom(Crazy.inviteRoom);
  else if (Crazy.instantMultiplayer) { openOnline(); online.host().catch(e => alert(e.message)); }
  Crazy.loadingStop();
  refreshRooms(); setInterval(() => { if ($('tab-online').classList.contains('on') && !online.role && !game) refreshRooms(); }, 4000);
}

// ---------- LAN room list ----------
async function refreshRooms() {
  const list = await OnlineSession.listRooms();
  const ul = $('roomList');
  ul.innerHTML = list.length ? list.map(r => `<li data-code="${esc(r.code)}"><span>${esc(r.host)} · <b>${esc(r.code)}</b></span><span>${r.players} player${r.players > 1 ? 's' : ''}${r.started ? ' · playing — join in' : ''}</span></li>`).join('')
    : '<li class="note">No rooms yet — create one, or ask a friend for their code.</li>';
  ul.querySelectorAll('li[data-code]').forEach(li => li.onclick = () => { $('joinCode').value = li.dataset.code; $('joinBtn').click(); });
}
$('roomsRefresh').addEventListener('click', refreshRooms);

// ---------- chat (online only): Enter / 💬 opens it, 1-5 send quick messages ----------
const chatOpen = () => !$('chatBox').classList.contains('hidden');
function toggleChat(on) {
  $('chatBox').classList.toggle('hidden', !on);
  if (on) { $('chatInput').value = ''; setTimeout(() => $('chatInput').focus(), 0); } else $('chatInput').blur();
}
function sendChat(t) { online?.chat(t); toggleChat(false); }
$('chatBtn').addEventListener('click', () => toggleChat(!chatOpen()));
$('chatSend').addEventListener('click', () => sendChat($('chatInput').value));
$('chatBox').querySelectorAll('[data-q]').forEach(b => b.onclick = () => sendChat(b.dataset.q));
$('chatInput').addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Enter') sendChat(e.target.value);
  if (e.key === 'Escape') toggleChat(false);
});
$('chatInput').addEventListener('keyup', e => e.stopPropagation());
window.addEventListener('keydown', e => {
  if (!game?.net || Crazy.chatOff || document.activeElement?.tagName === 'INPUT') return;
  if (e.key === 'Enter') { e.preventDefault(); toggleChat(!chatOpen()); }
  else if (/^Digit[1-5]$/.test(e.code) && e.altKey === false) {
    const q = [...$('chatBox').querySelectorAll('[data-q]')][Number(e.code.slice(5)) - 1];
    if (q) online.chat(q.dataset.q);
  }
});

// ---------- running a match ----------
function runGame(g) {
  loop?.stop(); game?.destroy();
  game = g; window.__game = g; // handy for debugging in the console
  $('chatBtn').classList.toggle('hidden', !g.net || Crazy.chatOff);
  Crazy.gameplayStart();
  Music.play('match');
  game.onEnd = () => showScoreboard();
  game.onPause = () => { if (!game.net) loop.stop(); Sfx.stopAll(); show(pause); Crazy.gameplayStop(); };
  loop = new Loop(dt => game.update(dt), a => game.render(a));
  loop.keepAlive = !!game.net;
  show(null);
  loop.start();
}
function endGame() {
  toggleChat(false); $('chatBtn').classList.add('hidden');
  loop?.stop(); game?.destroy(); game = null; Crazy.gameplayStop();
  online?.leaveIfInGame();
  show(menu); Music.play('menu');
}

// ---------- end of match ----------
let lastOffline = null, mapIds = [];
function showScoreboard() {
  const g = game;
  loop?.stop(); Sfx.stopAll(); Crazy.gameplayStop();
  if (!g._xpDone) $('sbReward').classList.add('hidden');
  const w = g.winner, me = g.player;
  const won = w && (w === me || (w.team !== undefined && w.team !== null && w.team === me.team));
  $('sbTitle').textContent = won ? 'VICTORY' : 'DEFEAT';
  $('sbSub').textContent = `${w?.name ?? 'Nobody'} win${g.teams ? '' : 's'} · ${MODES[g.mode]?.name} on ${g.map.name ?? ''}`;
  const rows = g.soldiers.map(s => ({ s, score: s.kills * 100 + (s.headshots || 0) * 25 - s.deaths * 20 })).sort((a, b) => b.score - a.score);
  const mvp = rows[0]?.s;
  $('sbRows').innerHTML = rows.map(({ s, score }) => `<tr class="${s === me ? 'me' : ''}"><td class="mvp">${s === mvp ? 'MVP' : ''}</td>` +
    `<td style="color:${s.team !== null ? ['#4da3ff', '#ff3b3b'][s.team] : '#eee'}">${esc(s.name)}</td><td>${s.kills}</td><td>${s.deaths}</td><td>${s.headshots || 0}</td><td>${score}</td></tr>`).join('');
  // XP + lifetime stats (training doesn't count)
  if (g.mode !== 'training' && !g._xpDone) {
    g._xpDone = true;
    const r = Stats.endMatch({ kills: me.kills, deaths: me.deaths, headshots: me.headshots || 0, won: !!won, seconds: Math.round(g.time) });
    const chDone = [...Stats.track('matches'), ...(won ? Stats.track('wins') : []), ...(won && ['ctf', 'bomb', 'koth'].includes(g.mode) ? Stats.track('objective') : [])];
    if (chDone.length) { r.xp += chDone.reduce((a, c) => a + c.xp, 0); Sfx.reward(); }
    const li = Stats.levelInfo();
    $('sbXp').innerHTML = `<b>+${r.xp} XP</b> · Level ${li.level} <span class="xpbar"><i style="width:${(li.into / li.need * 100).toFixed(0)}%"></i></span> ${li.into}/${li.need}` +
      (r.after > r.before ? `<div class="lvlup">LEVEL UP! ${r.unlocked.length ? 'Unlocked: ' + r.unlocked.map(u => u.label).join(', ') : ''}</div>` : '') +
      chDone.map(c => `<div class="sb-ch">✔ Challenge: ${esc(Stats.challengeText(c))} +${c.xp} XP</div>`).join('');
    if (r.after > r.before) { Sfx.announce('medal'); Crazy.happytime(); }
    // optional rewarded ad: double this match's XP (once per match, CrazyGames only)
    if (Crazy.on) { g._rewardXp = r.xp; const b = $('sbReward'); b.classList.remove('hidden'); b.disabled = false; b.textContent = `📺 Watch ad: +${r.xp} XP`; }
  } else if (g.mode === 'training') $('sbXp').textContent = '';
  const isOnline = !!g.net;
  $('sbVote').classList.toggle('hidden', !isOnline);
  $('sbWait').textContent = '';
  $('sbAgain').classList.toggle('hidden', isOnline && online.role !== 'host');
  $('sbAgain').textContent = isOnline ? 'NEXT MATCH' : 'PLAY AGAIN';
  if (isOnline) {
    if (online.role !== 'host') $('sbWait').textContent = 'Waiting for the host to start the next match…';
    const cur = online.lastStart?.map;
    let seed = Math.floor((online.lastStart?.seed ?? Math.random()) * 2 ** 31) || 1; // same choices for everyone in the room
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const choices = [cur, ...mapIds.filter(m => m !== cur).map(m => [rnd(), m]).sort((a, b) => a[0] - b[0]).map(x => x[1])].filter(Boolean).slice(0, 3);
    online.voteChoices = choices;
    renderVotes({});
  }
  show(scoreboard);
}
function renderVotes(tally) {
  const choices = online?.voteChoices ?? [];
  $('sbMaps').innerHTML = choices.map(m => `<button class="secondary${online.myVote === m ? ' voted' : ''}" data-m="${m}">${m} (${tally[m] || 0})</button>`).join('');
  $('sbMaps').querySelectorAll('button').forEach(b => b.onclick = () => { online.vote(b.dataset.m); renderVotes(online.tally ?? {}); });
}
$('sbAgain').addEventListener('click', () => {
  if (game?.net) online.startMatch(online.winningMap());
  else if (lastOffline) { Sfx.unlock(); Crazy.midgame().then(() => startOffline(lastOffline)).catch(err => alert(err.message)); }
});
$('sbMenu').addEventListener('click', () => endGame());
$('sbReward').addEventListener('click', async () => {
  const b = $('sbReward'), g = game; if (!g?._rewardXp || b.disabled) return;
  b.disabled = true; b.textContent = 'Loading ad…';
  const ok = await Crazy.rewarded();
  if (!ok) { b.textContent = 'No ad available right now — try again later'; b.disabled = false; return; }
  const xp = g._rewardXp; g._rewardXp = 0; b.classList.add('hidden');
  const r = Stats.bonusXp(xp), li = Stats.levelInfo();
  $('sbXp').innerHTML = `<b>+${xp * 2} XP</b> (ad bonus +${xp}) · Level ${li.level} <span class="xpbar"><i style="width:${(li.into / li.need * 100).toFixed(0)}%"></i></span> ${li.into}/${li.need}` +
    (r.after > r.before ? `<div class="lvlup">LEVEL UP! ${r.unlocked.length ? 'Unlocked: ' + r.unlocked.map(u => u.label).join(', ') : ''}</div>` : '');
  if (r.after > r.before) { Sfx.announce('medal'); Crazy.happytime(); }
});
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function startOffline(opts) {
  opts ??= {
    map: $('mapSelect').value,
    bots: Number($('botCount').value) || 0,
    difficulty: $('difficulty').value,
    killLimit: Number($('killLimit').value) || 20,
    mode: $('modeSelect').value,
    team: Number($('teamSelect').value),
  };
  if (MODES[opts.mode]?.map) opts.map = MODES[opts.mode].map;
  lastOffline = opts;
  const map = await GameMap.load(opts.map, opts.mapData);
  runGame(new Game(canvas, map, opts));
}

async function startOnlineGame(opts) {
  const map = await GameMap.load(opts.map, opts.mapData);
  runGame(new Game(canvas, map, opts));
}

function openSettings(from) {
  settingsReturn = from;
  buildSettingsMenu(settings, {
    close: () => show(settingsReturn),
    resetLayout: () => { Settings.set('touchLayout', null); alert('Touch layout reset.'); },
    editLayout: () => {
      show(null);
      new LayoutEditor(canvas, () => { if (game) { game.resize(); game.render(1); } openSettings(settingsReturn); });
    },
  });
  show(settings);
}

$('playBtn').addEventListener('click', () => { Sfx.unlock(); (lastOffline ? Crazy.midgame() : Promise.resolve()).then(() => startOffline()).catch(err => alert(err.message)); });
$('pauseSettingsBtn').addEventListener('click', () => openSettings(pause));
function resume() { Crazy.gameplayStart(); Sfx.unlock(); game.resumedAt = performance.now(); game.input.pressed.clear(); show(null); loop.start(); }
$('resumeBtn').addEventListener('click', resume);
$('quitBtn').addEventListener('click', () => endGame());
window.addEventListener('keydown', e => {
  if (e.code === 'Escape' && game && !pause.classList.contains('hidden')) resume();
});
window.addEventListener('resize', () => game?.resize());
// Audio may only start inside a tap/click (iOS Safari needs touchend or click, not pointerdown).
for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) document.addEventListener(ev, () => Sfx.unlock(), { passive: true, capture: true });

show(menu); Music.play('menu');
init().catch(err => {
  document.querySelector('.hint').textContent = 'Could not load maps. Run run.bat (see README): ' + err.message;
});

// Installable app (PWA). Service workers need https or localhost.
if ('serviceWorker' in navigator && window.isSecureContext && Crazy.env !== 'crazygames') navigator.serviceWorker.register('sw.js').catch(() => {});

// Phones: go fullscreen + landscape on the first touch so the browser bars don't eat the screen.
function goFullscreen() {
  const el = document.documentElement;
  if (document.fullscreenElement || !el.requestFullscreen) return;
  el.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {});
}
if (matchMedia('(pointer: coarse)').matches && Crazy.env !== 'crazygames') { // CrazyGames does fullscreen itself
  window.addEventListener('touchend', goFullscreen, { passive: true });
  document.addEventListener('fullscreenchange', () => setTimeout(() => game?.resize(), 200));
}

// ---------- lifetime stats tab ----------
function renderStats() {
  const d = Stats.d, li = Stats.levelInfo();
  const fav = Object.entries(d.weapons).sort((a, b) => b[1] - a[1]);
  const wname = id => WEAPONS[id]?.name ?? THROWABLES[id]?.name ?? { grenade: 'Explosives', fire: 'Fire', melee: 'Knife', machete: 'Machete', emp: 'EMP' }[id] ?? id;
  const t = d.time, hrs = Math.floor(t / 3600), mins = Math.floor(t % 3600 / 60);
  const cell = (k, v) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`;
  $('tab-stats').innerHTML = `
    <h2>Level ${li.level}</h2>
    <div class="sb-xp"><span class="xpbar big"><i style="width:${(li.into / li.need * 100).toFixed(0)}%"></i></span> ${li.into} / ${li.need} XP to level ${li.level + 1}</div>
    <div class="stats-grid">
      ${cell('Kills', d.kills)}${cell('Deaths', d.deaths)}${cell('K/D', (d.kills / Math.max(1, d.deaths)).toFixed(2))}
      ${cell('Headshots', d.headshots)}${cell('Accuracy', d.shots ? Math.round(d.hits / d.shots * 100) + '%' : '–')}${cell('Matches', d.matches)}
      ${cell('Wins', d.wins)}${cell('Win rate', d.matches ? Math.round(d.wins / d.matches * 100) + '%' : '–')}${cell('Play time', `${hrs}h ${mins}m`)}
      ${cell('Favourite weapon', fav[0] ? `${esc(wname(fav[0][0]))} (${fav[0][1]})` : '–')}
    </div>
    ${fav.length > 1 ? `<p class="note">Kills by weapon: ${fav.slice(0, 8).map(([k, n]) => `${esc(wname(k))} ${n}`).join(' · ')}</p>` : ''}
    <h3>Unlocks</h3>
    <ul class="unlocks">${UNLOCKS.map(u => `<li class="${li.level >= u.level ? 'got' : ''}">${li.level >= u.level ? '✔' : '🔒'} Level ${u.level} — ${u.label}</li>`).join('')}</ul>
    <p class="note">XP per match: 100 + 100 per kill + 25 per headshot + 500 for a win. Unlocked outfits appear in the 🪖 Soldier tab.</p>`;
}
