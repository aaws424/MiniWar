import { Settings } from '../settings.js';

// Turns keyboard/mouse (or touch, via input.virtual) into a soldier intent.
export class PlayerController {
  constructor(input, game) {
    this.input = input;
    this.game = game;
    this.lastAim = 0;
    this.usingTouch = false;
  }

  think(s, dt) {
    const inp = this.input;
    const v = inp.virtual;
    const it = {};

    // Mouse movement switches back to mouse mode; any touch switches to touch mode.
    if (inp.mouse.moved) { this.usingTouch = false; inp.mouse.moved = false; }
    if (v && v.touching && v.lastTouch !== this._seenTouch) { this.usingTouch = true; this._seenTouch = v.lastTouch; }

    if (this.usingTouch && v) {
      it.moveX = Math.abs(v.moveX) > 0.2 ? v.moveX : 0;
      it.jet = Settings.get('touchJetButton') ? !!v.jetHeld : v.moveY < -0.35;
      it.down = v.moveY > 0.6;
      if (v.aimActive) {
        const target = Math.atan2(v.aimY, v.aimX);
        // sensitivity < 1 smooths the aim so small thumb jitters don't shake the gun
        const k = 1 - Math.exp(-dt * 60 * Settings.num('touchSens') ** 2);
        this.lastAim += angleDiff(this.lastAim, target) * k;
      }
      it.aim = this.lastAim;
      it.fire = v.fire;
      it.reload = v.reload; it.grenade = v.grenade; it.grenadeHold = v.grenadeHeld; it.melee = v.melee; it.swap = v.swap; it.zoom = v.zoom; it.pickup = v.pickup; it.cycle = v.cycle; it.use = v.useHeld; it.dualPick = v.dual;
      v.reload = v.grenade = v.melee = v.swap = v.zoom = v.pickup = v.cycle = v.dual = false; // one-shot buttons
      return it;
    }

    it.moveX = (inp.down('KeyD', 'ArrowRight') ? 1 : 0) - (inp.down('KeyA', 'ArrowLeft') ? 1 : 0);
    it.jet = inp.down('KeyW', 'Space', 'ArrowUp');
    it.down = inp.down('KeyS', 'ArrowDown');
    if (inp.mouse.active) {
      const cam = this.game.camera, dpr = this.game.dpr;
      const m = cam.screenToWorld(inp.mouse.x * dpr, inp.mouse.y * dpr);
      // while a drone flies, aim is measured from the drone so the mouse steers it
      const o = s.arsenal.drone && !s.arsenal.drone.dead ? { x: s.arsenal.drone.x, y: s.arsenal.drone.y } : { x: s.x, y: s.shoulderY };
      this.lastAim = Math.atan2(m.y - o.y, m.x - o.x);
    }
    it.aim = this.lastAim;
    it.fire = inp.mouse.left;
    it.reload = inp.hit('KeyR');
    // Hold G to aim the throw (dotted arc), release to throw.
    const gHeld = inp.down('KeyG');
    it.grenadeHold = gHeld;
    it.grenade = this.gWasHeld && !gHeld;
    this.gWasHeld = gHeld;
    it.melee = inp.hit('KeyF', 'MouseMiddle');
    it.swap = inp.hit('KeyQ', 'Wheel');
    it.zoom = inp.hit('MouseRight', 'KeyZ');
    it.pickup = inp.hit('KeyE');
    it.use = inp.down('KeyE');        // hold: plant / defuse the bomb
    it.dualPick = inp.hit('KeyX');    // pick up a small arm into your other hand
    it.cycle = inp.hit('KeyT');
    return it;
  }
}

function angleDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
