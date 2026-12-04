// Field of view shared by players (what's drawn) and bots (what they react to).
// You see in a cone around where you aim, plus a small circle around you
// ("you'd hear them"). Everything else is hidden, so you can sneak up on people.
export const FOV = { half: 1.25, near: 90 }; // half-angle (rad ~72 deg), radius always visible

export function inFov(s, x, y) {
  const dx = x - s.x, dy = y - s.y;
  if (dx * dx + dy * dy < FOV.near * FOV.near) return true;
  let d = Math.atan2(dy, dx) - s.intent.aim;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return Math.abs(d) < FOV.half;
}
