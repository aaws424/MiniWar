// Turns keyboard/mouse (or touch, via input.virtual) into a soldier intent.
export class PlayerController {
  constructor(input, game) {
    this.input = input;
    this.game = game;
    this.lastAim = 0;
  }

  think(s) {
    const inp = this.input;
    const v = inp.virtual;
    const it = {};

    if (v && v.touching) {
      // Touch: left stick moves (pushing up flies), right stick aims and fires.
      it.moveX = Math.abs(v.moveX) > 0.2 ? v.moveX : 0;
      it.jet = v.moveY < -0.35;
      it.down = v.moveY > 0.6;
      if (v.aimActive) this.lastAim = Math.atan2(v.aimY, v.aimX);
      it.aim = this.lastAim;
      it.fire = v.fire;
      it.reload = v.reload; it.grenade = v.grenade; it.melee = v.melee; it.swap = v.swap; it.zoom = v.zoom;
      v.reload = v.grenade = v.melee = v.swap = v.zoom = false; // one-shot buttons
      return it;
    }

    it.moveX = (inp.down('KeyD', 'ArrowRight') ? 1 : 0) - (inp.down('KeyA', 'ArrowLeft') ? 1 : 0);
    it.jet = inp.down('KeyW', 'Space', 'ArrowUp');
    it.down = inp.down('KeyS', 'ArrowDown');
    if (inp.mouse.active) {
      const cam = this.game.camera, dpr = this.game.dpr;
      const m = cam.screenToWorld(inp.mouse.x * dpr, inp.mouse.y * dpr);
      this.lastAim = Math.atan2(m.y - s.eyeY, m.x - s.eyeX);
    }
    it.aim = this.lastAim;
    it.fire = inp.mouse.left;
    it.reload = inp.hit('KeyR');
    it.grenade = inp.hit('KeyG');
    it.melee = inp.hit('KeyF');
    it.swap = inp.hit('KeyQ');
    it.zoom = inp.hit('MouseRight', 'KeyZ');
    return it;
  }
}
