import { MODES, ZOMBIE_POOL } from '../modes/modes.js';
import { Socket } from './socket.js';
import { Profile } from '../profile.js';
import { TEAMS, teamSkin, randomSkin } from '../entities/skins.js';
import { Sfx } from '../audio/sfx.js';

const BOT_NAMES = ['Viper', 'Rook', 'Blaze', 'Ghost', 'Tank', 'Echo', 'Fox', 'Nova'];

// Lobby flow for online play. The host's browser runs the real game;
// everyone else mirrors it (see sync.js).
export class OnlineSession {
  constructor({ ui, startGame, onClosed }) {
    this.$ = ui; this.startGame = startGame; this.onClosed = onClosed;
    this.sock = null; this.role = null; this.players = []; this.inGame = false;
    ui('hostBtn').onclick = () => this.host().catch(e => alert(e.message));
    ui('joinBtn').onclick = () => this.join(ui('joinCode').value.trim()).catch(e => alert(e.message));
    ui('leaveBtn').onclick = () => this.leave();
    ui('startOnlineBtn').onclick = () => this.startMatch();
  }

  async _connect() {
    this.sock?.close();
    this.sock = new Socket();
    await this.sock.connect();
    this.sock.on('close', () => { const was = this.role; this._reset(); if (was) this.onClosed('Disconnected from server'); });
    this.sock.on('error', m => alert(m.msg));
    this.sock.on('closed', m => { this._reset(); this.onClosed(m.msg); });
  }

  async host() {
    Sfx.unlock();
    await this._connect();
    this.role = 'host';
    this.sock.on('hosted', m => {
      this.code = m.code; this.myId = m.id;
      this.players = [{ id: m.id, name: Profile.name, skin: Profile.skin, host: true }];
      this._showLobby();
    });
    this.sock.on('peer', m => { this.players.push({ id: m.id, name: m.name, skin: m.skin }); this._sendLobby(); this._showLobby(); });
    this.sock.on('left', m => {
      this.players = this.players.filter(p => p.id !== m.id);
      if (this.inGame) this.game?.sync?.peerLeft(m.id); else { this._sendLobby(); this._showLobby(); }
    });
    this.sock.on('from', m => m.d?.k === 'vote' ? this._vote(m.id, m.d.m) : this.game?.sync?.onPeer(m.id, m.d));
    this.sock.send({ t: 'host', name: Profile.name, skin: Profile.skin });
  }

  async join(code) {
    if (!code) throw new Error('Enter a room code');
    Sfx.unlock();
    await this._connect();
    this.role = 'client';
    this.sock.on('joined', m => { this.code = m.code; this.myId = m.id; this.hostId = m.hostId; this._showLobby(); });
    this.sock.on('msg', m => {
      const d = m.d;
      if (d.k === 'lobby') { this.players = d.players; this.settings = d.settings; this._showLobby(); }
      else if (d.k === 'start') this._clientStart(d);
      else if (d.k === 'votes') { this.tally = d.tally; this.onVotes?.(d.tally); }
      else this.game?.sync?.onHost(d);
    });
    this.sock.send({ t: 'join', code: code.toUpperCase(), name: Profile.name, skin: Profile.skin });
  }

  settingsFromUI() {
    const $ = this.$;
    return { map: $('onMap').value, mode: $('onMode').value, bots: Math.min(7, Number($('onBots').value) || 0), killLimit: Number($('onKills').value) || 25 };
  }
  _sendLobby() { this.sock.send({ t: 'broadcast', d: { k: 'lobby', players: this.players, settings: this.settingsFromUI() } }); }

  _showLobby() {
    const $ = this.$;
    $('onlineHome').classList.add('hidden'); $('lobby').classList.remove('hidden');
    $('roomCode').textContent = this.code || '…';
    const st = this.role === 'host' ? this.settingsFromUI() : this.settings;
    $('lobbyInfo').textContent = this.role === 'host'
      ? `Tell friends to open ${location.host} and join with this code. ${MODES[st.mode]?.name ?? st.mode} on ${st.map}.`
      : st ? `Waiting for host… ${MODES[st.mode]?.name ?? st.mode} on ${st.map}` : 'Waiting for host…';
    $('lobbyList').innerHTML = this.players.map(p => `<li><span>${esc(p.name)}</span><span>${p.host ? '★ host' : ''}</span></li>`).join('');
    $('startOnlineBtn').classList.toggle('hidden', this.role !== 'host');
  }

  // Host: build the roster (humans + bots, teams, spawn) and tell everyone to start.
  // End-of-match map vote. Host counts; everyone sees the tally.
  vote(m) {
    this.myVote = m;
    if (this.role === 'host') this._vote(this.myId, m); else this.sendToHost({ k: 'vote', m });
  }
  _vote(id, m) {
    (this.votes ??= {})[id] = m;
    const tally = {}; for (const v of Object.values(this.votes)) tally[v] = (tally[v] || 0) + 1;
    this.tally = tally; this.broadcast({ k: 'votes', tally }); this.onVotes?.(tally);
  }
  winningMap() {
    const t = this.tally ?? {}; let best = this.lastStart?.map, n = 0;
    for (const [m, c] of Object.entries(t)) if (c > n) { n = c; best = m; }
    return best;
  }

  startMatch(mapOverride) {
    if (this.role !== 'host') return;
    const st = this.settingsFromUI();
    if (mapOverride) st.map = mapOverride;
    this.votes = {}; this.tally = {}; this.myVote = null;
    const roster = this.players.map((p, i) => ({ id: p.id, name: p.name, skin: p.skin, team: MODES[st.mode]?.teams ? (MODES[st.mode].humanTeam ?? i % 2) : null, human: true }));
    const mm = MODES[st.mode] ?? {};
    for (let i = 0; i < Math.min(st.bots, mm.maxBots ?? 11) && roster.length < 12; i++) {
      const team = mm.humanTeam ?? MODES[st.mode]?.teams ? [0, 1].sort((a, b) => roster.filter(r => r.team === a).length - roster.filter(r => r.team === b).length)[0] : null;
      roster.push({ id: 'b' + i, name: BOT_NAMES[i], skin: randomSkin(team !== null ? TEAMS[team].preset : i % 2 ? 'insurgent' : 'swat'), team, bot: true });
    }
    if (mm.zombies) for (let i = 0; i < ZOMBIE_POOL; i++) roster.push({ id: 'z' + i, name: 'Zombie', skin: randomSkin('insurgent'), team: 1, bot: true, zombie: true });
    for (const r of roster) if (r.team !== null && r.human) r.skin = teamSkin(r.skin, r.team);
    const start = { k: 'start', ...st, roster, seed: Math.random() };
    if (st.map.startsWith('custom:')) start.mapData = JSON.parse(localStorage.getItem('miniwar.customMaps') || '{}')[st.map.slice(7)];
    this.sock.send({ t: 'start' });
    this.sock.send({ t: 'broadcast', d: start });
    this._launch(start);
  }

  _clientStart(d) { this._launch(d); }

  async _launch(d) {
    this.inGame = true; this.lastStart = d; this.myVote = null; this.tally = {};
    const g = await this.startGame({
      map: d.map, mapData: d.mapData, mode: d.mode, killLimit: d.killLimit, bots: 0,
      net: { role: this.role, myId: this.myId, roster: d.roster, session: this },
    });
    void g;
  }

  // Called by sync.js
  sendToHost(d) { this.sock?.send({ t: 'to-host', d }); }
  broadcast(d) { this.sock?.send({ t: 'broadcast', d }); }

  leaveIfInGame() { if (this.inGame) this.leave(); }
  leave() {
    this.sock?.close();
    this._reset();
  }
  _reset() {
    this.role = null; this.inGame = false; this.players = []; this.game = null;
    this.$('onlineHome').classList.remove('hidden'); this.$('lobby').classList.add('hidden');
  }
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
