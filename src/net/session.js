import { MODES, ZOMBIE_POOL } from '../modes/modes.js';
import { Socket } from './socket.js';
import { Profile } from '../profile.js';
import { TEAMS, teamSkin, randomSkin } from '../entities/skins.js';
import { Sfx } from '../audio/sfx.js';
import { SERVER_URL } from '../config.js';
import { Crazy, cleanChat } from '../platform/crazy.js';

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
    ui('inviteBtn').onclick = async () => {
      if (!this.code) return;
      const link = Crazy.inviteLink(this.code) ?? `${location.origin}${location.pathname}?room=${this.code}`;
      let ok = false; try { await navigator.clipboard.writeText(link); ok = true; } catch { /* blocked */ }
      ui('inviteBtn').textContent = ok ? 'Link copied!' : link;
      setTimeout(() => { ui('inviteBtn').textContent = 'Copy invite link'; }, 2500);
    };
    ui('startOnlineBtn').onclick = () => this.startMatch();
  }

  async _connect() {
    this.sock?.close();
    this.sock = new Socket();
    await this.sock.connect();
    this._common();
  }
  // Handlers every connection needs (also re-added after a reconnect).
  _common() {
    const sk = this.sock;
    sk.on('close', () => this._dropped());
    sk.on('error', m => alert(m.msg));
    sk.on('closed', m => { this._reset(); this.onClosed(m.msg); });
    sk.on('pong', m => { this.ping = Date.now() - m.ts; });
    sk.on('hostlost', () => this.game?.notify('Host connection lost — waiting for them to come back…'));
    sk.on('hostback', () => this.game?.notify('Host reconnected'));
    sk.on('promoted', m => this._becomeHost(m.old));
    sk.on('newhost', m => { this.hostId = m.id; this.game?.notify(`${this.players.find(p => p.id === m.id)?.name ?? this.game?.byId(m.id)?.name ?? 'Another player'} is now hosting`); });
    sk.on('back', m => this.game?.notify(`${this.players.find(p => p.id === m.id)?.name ?? 'A player'} reconnected`));
    clearInterval(this._pinger);
    this._pinger = setInterval(() => sk.send({ t: 'ping', ts: Date.now() }), 2000);
    if (this.role) this._roleHandlers?.();
  }
  // Lost the server connection: during a match, try to get back in for ~30s.
  async _dropped() {
    clearInterval(this._pinger);
    const was = this.role;
    if (!was) return;
    if (!this.inGame || !this.token) { this._reset(); this.onClosed('Disconnected from server'); return; }
    this.game?.notify('Connection lost — reconnecting…');
    for (let i = 0; i < 12 && this.role; i++) {
      await new Promise(r => setTimeout(r, 2500));
      if (!this.role) return;
      try {
        const sk = new Socket(); await sk.connect();
        const ok = await new Promise(res => {
          sk.on('rejoined', () => res(true)); sk.on('error', () => res(false));
          sk.send({ t: 'rejoin', token: this.token }); setTimeout(() => res(false), 4000);
        });
        if (!ok) { sk.close(); continue; }
        this.sock = sk; this._common();
        this.game?.notify('Reconnected!');
        return;
      } catch { /* server still unreachable */ }
    }
    this._reset(); this.onClosed('Lost connection to the server');
  }

  async host() {
    Sfx.unlock();
    this.role = 'host';
    this._roleHandlers = () => this._hostHandlers();
    try { await this._connect(); } catch (e) { this.role = null; throw e; }
    this.sock.send({ t: 'host', name: Profile.name, skin: Profile.skin });
  }
  _hostHandlers() {
    this.sock.on('hosted', m => {
      this.code = m.code; this.myId = m.id; this.token = m.token;
      this.players = [{ id: m.id, name: Profile.name, skin: Profile.skin, host: true }];
      this._showLobby(); Crazy.roomJoined(m.code);
    });
    this.sock.on('peer', m => {
      this.players.push({ id: m.id, name: m.name, skin: m.skin });
      if (this.inGame && this.game?.sync && this.lastStart) return this._joinMidMatch(m);
      this._sendLobby(); this._showLobby();
    });
    this.sock.on('left', m => {
      this.players = this.players.filter(p => p.id !== m.id);
      if (this.lastStart) this.lastStart.roster = this.lastStart.roster.filter(r => r.id !== m.id);
      if (this.inGame) this.game?.sync?.peerLeft(m.id); else { this._sendLobby(); this._showLobby(); }
    });
    this.sock.on('from', m => m.d?.k === 'vote' ? this._vote(m.id, m.d.m) : m.d?.k === 'chat' ? this._chat(m.id, m.d.t) : this.game?.sync?.onPeer(m.id, m.d));
  }

  // Host: someone joined while the match is running. Put them on the smaller
  // team, add their soldier, send them the match, tell everyone else.
  _joinMidMatch(m) {
    const st = this.lastStart, mm = MODES[st.mode] ?? {}, roster = st.roster;
    const team = mm.teams ? (mm.humanTeam ?? [0, 1].sort((a, b) => roster.filter(r => r.team === a).length - roster.filter(r => r.team === b).length)[0]) : null;
    const entry = { id: m.id, name: m.name, skin: team !== null ? teamSkin(m.skin, team) : m.skin, team, human: true };
    roster.push(entry);
    const s = this.game.sync.addMember(entry);
    s.alive = false; s.respawnIn = 0.5; // spawns properly (rules, loadout) a moment later
    this.sock.send({ t: 'to', id: m.id, d: { ...st, roster, mid: 1 } });
    this.broadcast({ k: 'addp', r: entry });
    this.game.notify(`${m.name} joined the match`);
  }

  // The host left mid-match and the server picked us: take over the simulation.
  _becomeHost(oldId) {
    if (this.role === 'host') return;
    this.role = 'host';
    this._roleHandlers = () => this._hostHandlers();
    this._hostHandlers();
    const roster = (this.lastStart?.roster ?? []).filter(r => r.id !== oldId);
    if (this.lastStart) this.lastStart.roster = roster;
    this.players = roster.filter(r => r.human).map(r => ({ id: r.id, name: r.name, skin: r.skin, host: r.id === this.myId }));
    this.game?.sync?.promote(oldId, roster);
    this.game?.notify('The host left — you are now hosting');
  }

  async join(code) {
    if (!code) throw new Error('Enter a room code');
    Sfx.unlock();
    this.role = 'client';
    this._roleHandlers = () => this._clientHandlers();
    try { await this._connect(); } catch (e) { this.role = null; throw e; }
    this.sock.send({ t: 'join', code: code.toUpperCase(), name: Profile.name, skin: Profile.skin });
  }
  _clientHandlers() {
    this.sock.on('joined', m => { this.code = m.code; this.myId = m.id; this.hostId = m.hostId; this.token = m.token; this._showLobby(); Crazy.roomJoined(m.code); });
    this.sock.on('msg', m => {
      const d = m.d;
      if (d.k === 'lobby') { this.players = d.players; this.settings = d.settings; this._showLobby(); }
      else if (d.k === 'start') this._clientStart(d);
      else if (d.k === 'addp') { if (this.game?.sync && !this.game.byId(d.r.id)) { this.game.sync.addMember(d.r); this.lastStart?.roster.push(d.r); this.game.notify(`${d.r.name} joined the match`); } }
      else if (d.k === 'votes') { this.tally = d.tally; this.onVotes?.(d.tally); }
      else if (d.k === 'chat') this.onChat?.(d.n, d.t);
      else this.game?.sync?.onHost(d);
    });
  }

  // Chat: clients send to the host, the host stamps the name and tells everyone.
  chat(text) {
    text = String(text).trim().slice(0, 80); if (!text) return;
    if (this.role === 'host') this._chat(this.myId, text); else this.sendToHost({ k: 'chat', t: text });
  }
  _chat(id, t) {
    const n = this.game?.byId(id)?.name ?? this.players.find(p => p.id === id)?.name ?? 'Player';
    t = cleanChat(String(t).slice(0, 80));
    this.broadcast({ k: 'chat', n, t }); this.onChat?.(n, t);
  }

  // Rooms open on this server (same Wi-Fi / LAN).
  static async listRooms() {
    try { return await (await fetch(SERVER_URL ? SERVER_URL.replace(/\/$/, '') + '/rooms' : 'rooms', { cache: 'no-store' })).json(); } catch { return []; }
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
      ? `${Crazy.on ? 'Use Invite friends below the game' : `Tell friends to open ${location.host}`}, or share this code. ${MODES[st.mode]?.name ?? st.mode} on ${st.map}.`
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
      net: { role: this.role, myId: this.myId, roster: d.roster, session: this, mid: !!d.mid },
    });
    void g;
  }

  // Called by sync.js
  sendToHost(d) { this.sock?.send({ t: 'to-host', d }); }
  broadcast(d) { this.sock?.send({ t: 'broadcast', d }); }

  leaveIfInGame() { if (this.inGame) this.leave(); }
  leave() {
    this.sock?.send({ t: 'quit' });
    this.sock?.close();
    this._reset();
  }
  _reset() {
    if (this.code) Crazy.roomLeft();
    clearInterval(this._pinger); this.token = null; this.code = null; this.ping = null;
    this.role = null; this.inGame = false; this.players = []; this.game = null;
    this.$('onlineHome').classList.remove('hidden'); this.$('lobby').classList.add('hidden');
  }
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
