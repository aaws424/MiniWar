// Thin WebSocket wrapper talking to server.js.
import { SERVER_URL } from '../config.js';
export class Socket {
  constructor() { this.ws = null; this.handlers = {}; }
  connect() {
    return new Promise((resolve, reject) => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = this.ws = new WebSocket(SERVER_URL ? SERVER_URL.replace(/^http/, 'ws').replace(/\/$/, '') + '/ws' : `${proto}://${location.host}/ws`);
      ws.onopen = () => resolve();
      ws.onerror = () => reject(new Error('Could not reach the game server. ' + (SERVER_URL ? 'It may be offline — try again in a minute.' : 'Start it with run.bat (Node.js needed) and open the game from that address.')));
      ws.onclose = () => this.handlers.close?.();
      ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } this.handlers[m.t]?.(m); this.handlers['*']?.(m); };
    });
  }
  on(t, fn) { this.handlers[t] = fn; }
  send(obj) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(obj)); }
  close() { this.handlers.close = null; this.ws?.close(); this.ws = null; }
  get open() { return this.ws?.readyState === 1; }
}
