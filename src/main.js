import { Loop } from './core/loop.js';
import { GameMap } from './world/map.js';
import { Game } from './game.js';
import { Sfx } from './audio/sfx.js';
import { Settings } from './settings.js';
import { buildSettingsMenu } from './ui/settingsMenu.js';
import { LayoutEditor } from './ui/touch.js';

const $ = id => document.getElementById(id);
const canvas = $('game');
const menu = $('menu'), pause = $('pause'), settings = $('settings');
const mapSelect = $('mapSelect');

let game = null, loop = null;
let settingsReturn = null; // overlay to go back to

const show = el => { for (const o of [menu, pause, settings]) o.classList.toggle('hidden', o !== el); };

async function init() {
  const ids = await (await fetch('maps/index.json')).json();
  for (const id of ids) {
    const opt = document.createElement('option');
    opt.value = id; opt.textContent = id;
    mapSelect.appendChild(opt);
  }
}

async function start() {
  const map = await GameMap.load(mapSelect.value);
  loop?.stop();
  game?.destroy();
  game = new Game(canvas, map, {
    bots: Number($('botCount').value) || 0,
    difficulty: $('difficulty').value,
    killLimit: Number($('killLimit').value) || 20,
  });
  game.onEnd = () => { loop.stop(); game.destroy(); game = null; show(menu); };
  game.onPause = () => { loop.stop(); Sfx.stopAll(); show(pause); };
  loop = new Loop(dt => game.update(dt), a => game.render(a));
  show(null);
  loop.start();
}

function openSettings(from) {
  settingsReturn = from;
  buildSettingsMenu(settings, {
    close: () => show(settingsReturn),
    resetLayout: () => { Settings.set('touchLayout', null); alert('Touch layout reset.'); },
    editLayout: () => {
      show(null);
      new LayoutEditor(canvas, () => {
        if (game) { game.resize(); game.render(1); }
        openSettings(settingsReturn);
      });
    },
  });
  show(settings);
}

$('playBtn').addEventListener('click', () => { Sfx.unlock(); start().catch(err => alert(err.message)); });
$('settingsBtn').addEventListener('click', () => openSettings(menu));
$('pauseSettingsBtn').addEventListener('click', () => openSettings(pause));
function resume() { Sfx.unlock(); game.resumedAt = performance.now(); game.input.pressed.clear(); show(null); loop.start(); }
$('resumeBtn').addEventListener('click', resume);
$('quitBtn').addEventListener('click', () => game?.onEnd());
window.addEventListener('keydown', e => {
  if (e.code === 'Escape' && game && !pause.classList.contains('hidden')) resume();
});
window.addEventListener('resize', () => game?.resize());
init().catch(err => {
  menu.querySelector('.hint').textContent = 'Could not load maps. Run run.bat (see README): ' + err.message;
});
