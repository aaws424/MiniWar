import { Loop } from './core/loop.js';
import { GameMap } from './world/map.js';
import { Game } from './game.js';
import { Sfx } from './audio/sfx.js';

const canvas = document.getElementById('game');
const menu = document.getElementById('menu');
const mapSelect = document.getElementById('mapSelect');
const botCount = document.getElementById('botCount');

let game = null, loop = null;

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
  game = new Game(canvas, map, { bots: Number(botCount.value) || 0, difficulty: document.getElementById('difficulty').value, killLimit: Number(document.getElementById('killLimit').value) || 20 });
  game.onEnd = () => { loop.stop(); menu.classList.remove('hidden'); };
  loop = new Loop(dt => game.update(dt), a => game.render(a));
  menu.classList.add('hidden');
  loop.start();
}

document.getElementById('playBtn').addEventListener('click', () => {
  Sfx.unlock();
  start().catch(err => alert(err.message));
});
window.addEventListener('resize', () => game?.resize());
init().catch(err => {
  menu.querySelector('.hint').textContent = 'Could not load maps. Run a local server (see README): ' + err.message;
});
