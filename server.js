// MiniWar server: serves the game files and relays multiplayer messages.
// No dependencies - plain Node.js (v16+). Run:  node server.js   (PORT env var optional)
//
// Rooms: one player "hosts" (their browser runs the authoritative simulation),
// others join with a 4-letter code. The server only forwards messages.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const PORT = Number(process.env.PORT) || 8000;
const ROOT = __dirname;
const MAX_PLAYERS = 8;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.md': 'text/plain', '.webmanifest': 'application/manifest+json' };

// ---------- static files ----------
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  if (p === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' }); return res.end('ok'); } // uptime pings
  if (p === '/rooms') { // open rooms on this server (LAN room list)
    const list = [...rooms.entries()].filter(([, r]) => r.host).map(([code, r]) => ({ code, host: r.hostName, players: r.peers.size + 1, started: r.started }));
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache', 'Access-Control-Allow-Origin': '*' });
    return res.end(JSON.stringify(list));
  }
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT) || p.includes('..') || /server\.js$|\.git/.test(file)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

// ---------- minimal WebSocket (RFC 6455) ----------
server.on('upgrade', (req, socket) => {
  if (req.url !== '/ws') return socket.destroy();
  const key = req.headers['sec-websocket-key'];
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  socket.setNoDelay(true);
  const conn = new Conn(socket);
  onConnect(conn);
});

class Conn {
  constructor(socket) {
    this.socket = socket; this.buf = Buffer.alloc(0); this.frag = [];
    this.handlers = {}; this.open = true;
    socket.on('data', d => { this.buf = Buffer.concat([this.buf, d]); this._parse(); });
    socket.on('close', () => this._close());
    socket.on('error', () => this._close());
  }
  on(ev, fn) { this.handlers[ev] = fn; }
  _close() { if (!this.open) return; this.open = false; this.handlers.close?.(); }
  _parse() {
    while (this.buf.length >= 2) {
      const b0 = this.buf[0], b1 = this.buf[1];
      const fin = b0 & 0x80, op = b0 & 0x0f, masked = b1 & 0x80;
      let len = b1 & 0x7f, off = 2;
      if (len === 126) { if (this.buf.length < 4) return; len = this.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (this.buf.length < 10) return; len = Number(this.buf.readBigUInt64BE(2)); off = 10; }
      if (len > 1 << 20) return this.socket.destroy(); // 1 MB cap
      const maskOff = off; if (masked) off += 4;
      if (this.buf.length < off + len) return;
      let payload = this.buf.subarray(off, off + len);
      if (masked) { const m = this.buf.subarray(maskOff, maskOff + 4); payload = Buffer.from(payload); for (let i = 0; i < payload.length; i++) payload[i] ^= m[i & 3]; }
      this.buf = this.buf.subarray(off + len);
      if (op === 0x8) { this.socket.end(); this._close(); return; }
      if (op === 0x9) { this._send(0xA, payload); continue; }
      if (op === 0x1 || op === 0x0) {
        this.frag.push(payload);
        if (fin) { const text = Buffer.concat(this.frag).toString('utf8'); this.frag = []; try { this.handlers.message?.(JSON.parse(text)); } catch { /* bad json */ } }
      }
    }
  }
  _send(op, data) {
    if (!this.open) return;
    const len = data.length;
    let head;
    if (len < 126) head = Buffer.from([0x80 | op, len]);
    else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(len, 2); }
    else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
    this.socket.write(Buffer.concat([head, data]));
  }
  send(obj) { this._send(0x1, Buffer.from(JSON.stringify(obj))); }
}

// ---------- rooms ----------
const rooms = new Map(); // code -> { host, hostName, peers: Map(id -> conn), started, gone: Map(id -> timer) }
const GRACE = 30000; // ms a dropped player has to reconnect
const HOST_GRACE = 10000; // ms a dropped host has before someone else takes over
const tokens = new Map(); // token -> { code, id, isHost }
let nextId = 1;
const newCode = () => { let c; do { c = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]).join(''); } while (rooms.has(c)); return c; };

// Host gone for good during a match: the first remaining player becomes the host.
function migrate(code, r, oldId) {
  const next = r.peers.values().next().value;
  if (!next) { rooms.delete(code); log(`room ${code} closed`); return; }
  r.peers.delete(next.id);
  r.host = next; next.isHost = true; r.hostName = next.name || r.hostName;
  const tk = tokens.get(next.token); if (tk) tk.isHost = true;
  next.send({ t: 'promoted', old: oldId });
  for (const p of r.peers.values()) p.send({ t: 'newhost', id: next.id, old: oldId });
  log(`room ${code}: host ${oldId} -> ${next.id}`);
}

function onConnect(conn) {
  conn.id = 'p' + (nextId++);
  conn.on('message', m => {
    switch (m.t) {
      case 'host': {
        const code = newCode();
        rooms.set(code, { host: conn, hostName: String(m.name || 'Host').slice(0, 14), peers: new Map(), started: false, gone: new Map() });
        conn.room = code; conn.isHost = true; conn.token = crypto.randomBytes(8).toString('hex');
        tokens.set(conn.token, { code, id: conn.id, isHost: true });
        conn.send({ t: 'hosted', code, id: conn.id, token: conn.token });
        log(`room ${code} created by ${conn.id}`);
        break;
      }
      case 'join': {
        const code = String(m.code || '').toUpperCase();
        const r = rooms.get(code);
        if (!r) return conn.send({ t: 'error', msg: 'Room not found' });
        if (r.peers.size + 1 >= MAX_PLAYERS) return conn.send({ t: 'error', msg: 'Room is full' });
        r.peers.set(conn.id, conn); conn.room = code; conn.token = crypto.randomBytes(8).toString('hex');
        tokens.set(conn.token, { code, id: conn.id, isHost: false });
        conn.send({ t: 'joined', code, id: conn.id, hostId: r.host?.id, token: conn.token });
        conn.name = String(m.name || 'Player').slice(0, 14);
        r.host?.send({ t: 'peer', id: conn.id, name: conn.name, skin: m.skin });
        break;
      }
      case 'rejoin': { // reconnect after a dropped connection
        const tk = tokens.get(m.token), r = tk && rooms.get(tk.code);
        if (!r || !r.gone.has(tk.id)) return conn.send({ t: 'error', msg: 'Could not reconnect' });
        clearTimeout(r.gone.get(tk.id)); r.gone.delete(tk.id);
        conn.id = tk.id; conn.room = tk.code; conn.token = m.token; conn.isHost = tk.isHost;
        if (tk.isHost) { r.host = conn; for (const p of r.peers.values()) p.send({ t: 'hostback' }); }
        else { r.peers.set(conn.id, conn); r.host?.send({ t: 'back', id: conn.id }); }
        conn.send({ t: 'rejoined', id: conn.id });
        log(`${conn.id} reconnected to ${tk.code}`);
        break;
      }
      case 'start': { const r = rooms.get(conn.room); if (r && conn.isHost) r.started = true; break; }
      case 'to-host': { const r = rooms.get(conn.room); r?.host?.send({ t: 'from', id: conn.id, d: m.d }); break; }
      case 'broadcast': { const r = rooms.get(conn.room); if (r && conn.isHost) for (const p of r.peers.values()) p.send({ t: 'msg', d: m.d }); break; }
      case 'to': { const r = rooms.get(conn.room); if (r && conn.isHost) r.peers.get(m.id)?.send({ t: 'msg', d: m.d }); break; }
      case 'quit': conn.quit = true; conn.socket.end(); conn._close(); break;
      case 'ping': conn.send({ t: 'pong', ts: m.ts }); break;
    }
  });
  conn.on('close', () => {
    const r = rooms.get(conn.room);
    if (!r) return;
    const code = conn.room;
    if (conn.isHost) {
      if (r.host !== conn) return;
      const closeRoom = () => {
        for (const p of r.peers.values()) p.send({ t: 'closed', msg: 'Host left the room' });
        rooms.delete(code); log(`room ${code} closed`);
      };
      if (!r.started || !r.peers.size) return closeRoom();
      r.host = null;
      if (conn.quit) { tokens.delete(conn.token); return migrate(code, r, conn.id); }
      for (const p of r.peers.values()) p.send({ t: 'hostlost' }); // give the host a moment to come back
      r.gone.set(conn.id, setTimeout(() => { r.gone.delete(conn.id); tokens.delete(conn.token); if (!r.host) migrate(code, r, conn.id); }, HOST_GRACE));
    } else {
      if (r.peers.get(conn.id) !== conn) return;
      r.peers.delete(conn.id);
      const gone = () => { r.gone.delete(conn.id); tokens.delete(conn.token); r.host?.send({ t: 'left', id: conn.id }); };
      if (conn.quit || !r.started) return gone();
      r.gone.set(conn.id, setTimeout(gone, GRACE));
    }
  });
}

const log = (...a) => console.log(new Date().toLocaleTimeString(), ...a);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  MiniWar server running`);
  console.log(`  This PC:      http://localhost:${PORT}`);
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || [])
    if (a.family === 'IPv4' && !a.internal) console.log(`  Friends/LAN:  http://${a.address}:${PORT}`);
  console.log('');
});
