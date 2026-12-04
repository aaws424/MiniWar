import { Loop } from './core/loop.js';
import { GameMap } from './world/map.js';
import { Game } from './game.js';
import { Sfx } from './audio/sfx.js';
import { Settings } from './settings.js';
import { Profile } from './profile.js';
import { buildSettingsMenu } from './ui/settingsMenu.js';
import { LayoutEditor } from './ui/touch.js';
import { MenuBackground } from './ui/menuBg.js';
import { buildCustomizer, SoldierPreview } from './ui/customizer.js';
import { MODES } from './modes/modes.js';
import { OnlineSession } from './net/session.js';

const $ = id => document.getElementById(id);
const canvas = $('game');
const menu = $('menu'), pause = $('pause'), settings = $('settings');

let game = null, loop = null, online = null;
let settingsReturn = null;

const bg = new MenuBackground($('menuBg'));
const menuSoldier = new SoldierPreview($('menuSoldier'), { scale: 5, walk: false });

function show(el) {
  for (const o of [menu, pause, settings]) o.classList.toggle('hidden', o !== el);
  const inMenu = el === menu;
  if (inMenu) { bg.start(); menuSoldier.setSkin(Profile.skin); menuSoldier.start(); $('menuName').textContent = Profile.name; }
  else { bg.stop(); menuSoldier.stop(); }
}

// ---------- tabs ----------
let custPreview = null;
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
  if (b.dataset.tab === 'tab-settings-link') { openSettings(menu); return; }
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('on', p.id === b.dataset.tab));
  if (b.dataset.tab === 'tab-loadout' && !custPreview) {
    custPreview = buildCustomizer($('customizer'), () => { menuSoldier.setSkin(Profile.skin); $('menuName').textContent = Profile.name; });
  }
}));
const syncTeamRow = () => $('teamRow').classList.toggle('hidden', !MODES[$('modeSelect').value]?.teams);
$('modeSelect').addEventListener('change', syncTeamRow); syncTeamRow();

async function init() {
  const ids = await (await fetch('maps/index.json')).json();
  for (const sel of [$('mapSelect'), $('onMap')]) for (const id of ids) {
    const opt = document.createElement('option'); opt.value = id; opt.textContent = id; sel.appendChild(opt);
  }
  online = new OnlineSession({ ui: $, startGame: startOnlineGame, onClosed: msg => { endGame(); if (msg) alert(msg); } });
}

// ---------- running a match ----------
function runGame(g) {
  loop?.stop(); game?.destroy();
  game = g; window.__game = g; // handy for debugging in the console
  game.onEnd = () => { endGame(); };
  game.onPause = () => { if (!game.net) loop.stop(); Sfx.stopAll(); show(pause); };
  loop = new Loop(dt => game.update(dt), a => game.render(a));
  loop.keepAlive = !!game.net;
  show(null);
  loop.start();
}
function endGame() {
  loop?.stop(); game?.destroy(); game = null;
  online?.leaveIfInGame();
  show(menu);
}

async function startOffline() {
  const map = await GameMap.load($('mapSelect').value);
  runGame(new Game(canvas, map, {
    bots: Number($('botCount').value) || 0,
    difficulty: $('difficulty').value,
    killLimit: Number($('killLimit').value) || 20,
    mode: $('modeSelect').value,
    team: Number($('teamSelect').value),
  }));
}

async function startOnlineGame(opts) {
  const map = await GameMap.load(opts.map);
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

$('playBtn').addEventListener('click', () => { Sfx.unlock(); startOffline().catch(err => alert(err.message)); });
$('pauseSettingsBtn').addEventListener('click', () => openSettings(pause));
function resume() { Sfx.unlock(); game.resumedAt = performance.now(); game.input.pressed.clear(); show(null); loop.start(); }
$('resumeBtn').addEventListener('click', resume);
$('quitBtn').addEventListener('click', () => endGame());
window.addEventListener('keydown', e => {
  if (e.code === 'Escape' && game && !pause.classList.contains('hidden')) resume();
});
window.addEventListener('resize', () => game?.resize());
document.addEventListener('pointerdown', () => Sfx.unlock(), { once: true });

show(menu);
init().catch(err => {
  document.querySelector('.hint').textContent = 'Could not load maps. Run run.bat (see README): ' + err.message;
});
