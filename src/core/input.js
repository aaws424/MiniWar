// Raw input state for keyboard + mouse. Touch controls (src/ui/touch.js) write
// into the same `virtual` fields so the player controller doesn't care which is used.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set(); // keys pressed since last frame
    this.mouse = { x: 0, y: 0, left: false, right: false, active: false };
    this.virtual = null; // set by touch controls: { moveX, moveY, aimX, aimY, fire }
    this._handlers = [];

    this._on(window, 'keydown', e => {
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    });
    this._on(window, 'keyup', e => this.keys.delete(e.code));
    this._on(window, 'blur', () => { this.keys.clear(); this.mouse.left = this.mouse.right = false; });
    this._on(canvas, 'mousemove', e => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.active = true; this.mouse.moved = true; });
    this._on(canvas, 'wheel', e => { this.pressed.add('Wheel'); e.preventDefault(); }, { passive: false });
    this._on(canvas, 'mousedown', e => {
      if (e.button === 0) { this.mouse.left = true; this.pressed.add('MouseLeft'); }
      if (e.button === 2) { this.mouse.right = true; this.pressed.add('MouseRight'); }
      if (e.button === 1) { this.pressed.add('MouseMiddle'); e.preventDefault(); }
    });
    this._on(window, 'mouseup', e => {
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 2) this.mouse.right = false;
    });
    this._on(canvas, 'contextmenu', e => e.preventDefault());
  }
  _on(target, type, fn, opts) { target.addEventListener(type, fn, opts); this._handlers.push([target, type, fn]); }
  down(...codes) { return codes.some(c => this.keys.has(c)); }
  hit(...codes) { return codes.some(c => this.pressed.has(c)); }
  endFrame() { this.pressed.clear(); }
  destroy() { for (const [t, type, fn] of this._handlers) t.removeEventListener(type, fn); }
}
