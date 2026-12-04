import { BotController } from './bot.js';

// Zombies: always know where the nearest human is (rules.botGoal), rush in and
// claw (melee). They never shoot, throw or pick anything up.
export class ZombieController extends BotController {
  constructor(level) { super(level); this.rush = true; }
  think(s, dt) {
    const it = super.think(s, dt);
    it.fire = false; it.grenade = false; it.grenadeHold = false; it.pickup = false; it.dualPick = false; it.reload = false; it.cycle = false; it.zoom = false;
    let near = Infinity;
    for (const o of s.game.soldiers) if (o.alive && s.isEnemy(o)) near = Math.min(near, Math.hypot(o.x - s.x, o.y - s.y));
    it.melee = near < 46;
    return it;
  }
}
