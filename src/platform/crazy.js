// CrazyGames SDK v3 wrapper (https://docs.crazygames.com/).
// Every call is safe to make anywhere: off CrazyGames (your own server, LAN,
// offline) the SDK is missing or "disabled" and these just do nothing.
const SAVE_KEYS = ['miniwar.profile.v1', 'miniwar.stats.v1', 'miniwar.settings.v1'];

export const Crazy = {
  on: false,          // SDK usable (crazygames or local test environment)
  env: 'none',        // 'crazygames' | 'local' | 'disabled' | 'none'
  user: null,         // logged-in CrazyGames user ({ username, profilePictureUrl }) or null
  device: null,       // 'desktop' | 'tablet' | 'mobile' (from their device detection)
  muted: false,       // their site-wide mute setting
  chatOff: false,     // their disableChat setting
  adPlaying: false,
  onMute: null, onUser: null, onJoinRoom: null,
  _playing: false,

  async init() {
    const S = window.CrazyGames?.SDK;
    if (!S) return;
    // Only on CrazyGames (and local testing) — elsewhere it's disabled anyway, don't wait for it.
    const h = location.hostname;
    if (!/(^|\.)crazygames\.com$/.test(h) && h !== 'localhost' && h !== '127.0.0.1' && !/useLocalSdk=true/.test(location.search)) return;
    try { await Promise.race([S.init(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 8000))]); } catch { return; }
    this.env = S.environment;
    if (this.env !== 'crazygames' && this.env !== 'local') return;
    this.S = S; this.on = true;
    this._try(() => S.game.loadingStart());
    this.device = S.user.systemInfo?.device?.type ?? null;
    if (this.env === 'crazygames') this._syncSaves(S.data);
    this._settings(S.game.settings);
    this._try(() => S.game.addSettingsChangeListener(s => this._settings(s)));
    try { this.user = S.user.isUserAccountAvailable ? await S.user.getUser() : null; } catch { this.user = null; }
    this._try(() => S.user.addAuthListener(u => { this.user = u; this.onUser?.(u); }));
    this._try(() => S.game.addJoinRoomListener(p => this.onJoinRoom?.(p)));
  },
  _try(fn) { if (!this.on) return; try { return fn(); } catch (e) { console.warn('CrazyGames SDK:', e); } },

  // Progress lives on the player's CrazyGames account (Data module, same API as
  // localStorage). Load it into localStorage before the game reads its saves,
  // and mirror every later save back.
  _syncSaves(data) {
    for (const k of SAVE_KEYS) {
      try {
        const cloud = data.getItem(k), local = localStorage.getItem(k);
        if (cloud != null) localStorage.setItem(k, cloud);
        else if (local != null) data.setItem(k, local);
      } catch { /* ignore */ }
    }
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      orig.call(this, k, v);
      if (this === window.localStorage && SAVE_KEYS.includes(k)) { try { data.setItem(k, v); } catch { /* ignore */ } }
    };
  },
  _settings(s) {
    if (!s) return;
    this.chatOff = !!s.disableChat;
    if (this.muted !== !!s.muteAudio) { this.muted = !!s.muteAudio; this._mute(); }
  },
  _mute() { this.onMute?.(this.muted || this.adPlaying); },

  // ---- game events
  loadingStop() { this._try(() => this.S.game.loadingStop()); },
  gameplayStart() { if (this._playing) return; this._playing = true; this._try(() => this.S.game.gameplayStart()); },
  gameplayStop() { if (!this._playing) return; this._playing = false; this._try(() => this.S.game.gameplayStop()); },
  happytime() { this._try(() => this.S.game.happytime()); },

  // ---- ads. Both resolve when the game may continue (also on errors / no fill / adblock).
  _ad(type) {
    return new Promise(res => {
      if (!this.on) return res(false);
      const wasPlaying = this._playing;
      this.gameplayStop();
      const done = ok => { if (this.adPlaying) { this.adPlaying = false; this._mute(); } if (wasPlaying) this.gameplayStart(); res(ok); };
      try {
        this.S.ad.requestAd(type, {
          adStarted: () => { this.adPlaying = true; this._mute(); },
          adFinished: () => done(true),
          adError: () => done(false),
        });
      } catch { done(false); }
    });
  },
  midgame() { return this._ad('midgame'); },
  rewarded() { return this._ad('rewarded'); },

  // ---- multiplayer: lets CrazyGames show Join / Invite for the player's room
  get inviteRoom() { return this.on ? this._try(() => this.S.game.getInviteParam('room')) ?? null : null; },
  get instantMultiplayer() { return this.on && !!this._try(() => this.S.game.isInstantMultiplayer); },
  roomJoined(code, joinable = true) { this._try(() => this.S.game.updateRoom({ roomId: code, isJoinable: joinable, inviteParams: { room: code } })); },
  roomLeft() { this._try(() => this.S.game.leftRoom()); },
  inviteLink(code) { return this._try(() => this.S.game.inviteLink({ room: code })) ?? null; },
};

// Simple profanity filter for chat (CrazyGames requires moderation).
const BAD = ['fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fag', 'retard', 'whore', 'slut', 'dick', 'pussy', 'rape', 'nazi', 'kys'];
export function cleanChat(t) {
  let s = String(t);
  for (const w of BAD) s = s.replace(new RegExp(w.split('').join('[^a-z]?') + '\\w*', 'gi'), m => '*'.repeat(m.length));
  return s;
}
