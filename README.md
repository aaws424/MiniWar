# MiniWar

A small 2D jetpack shooter that runs in the browser on PC and phone. Vanilla JavaScript + Canvas, no build step.

## Run

Browsers block ES modules and `fetch` from `file://`, so serve the folder:

```
run.bat   (or: python -m http.server 8000)
```

Then open http://localhost:8000. On a phone on the same Wi-Fi, open `http://<your-pc-ip>:8000`.

## Online multiplayer

1. Install Node.js, then double-click `run.bat` (or run `node server.js`). It prints this PC's addresses.
2. Open the game, go to **Online**, pick map/mode/bots and press **Host**. Share the 4-letter room code.
3. Friends on the same Wi-Fi open `http://<your-ip>:8000`, enter the code and **Join** (up to 8 players).
4. Over the internet: forward TCP port 8000 on your router to this PC (or use a tunnel such as ngrok/Tailscale) and share that address.

The host's browser runs the real match (bots, damage, pickups); others send their inputs and get snapshots ~30 times a second. Keep the host's game open — if the host leaves, the room closes. Code: `server.js` (relay), `src/net/` (socket, lobby, sync).

## Layout

```
index.html, style.css     page + menu
maps/                     JSON maps (list them in maps/index.json)
src/main.js               boot + menu
src/game.js               world: map, entities, camera, systems
src/core/                 loop, camera, input
src/world/                map loading, collision, raycasts
src/entities/             soldier, projectiles, pickups, effects
src/weapons/              weapon definitions (data only)
src/ai/                   bot brain
src/ui/                   HUD, touch controls
```

## Making a map

Each map is a grid of characters:

| Char | Meaning |
|------|---------|
| `#`  | solid block |
| `=`  | platform you can jump up through |
| `P`  | spawn point |
| `W`  | weapon crate |
| `H`  | health pack |
| `N`  | grenade box |
| `B`  | hedge (soldiers inside are hidden) |
| `D`  | drone crate |
| `.`  | empty |

Save it as `maps/<id>.json` and add `<id>` to `maps/index.json`. Or generate big mirrored maps with `python tools/genmap.py` (edit the `MAPS` list at the top). Themes: forest, desert, snow, night, urban.

## Controls

**PC:** A/D move · W or Space jetpack · S drop through platform · mouse aim, left-click shoot · E pick up weapon · R reload · G grenade · F / middle-click melee · Q / mouse wheel swap · right-click or Z scope · Esc pause

**Phone (landscape):** left stick moves (push up to fly), right stick aims, 🔥 fires, ✋ picks up weapons, plus grenade / reload / melee / swap / scope buttons and ☰ pause. In Settings → Touch controls you can switch to "fire when aim stick pushed", change size/opacity, fix the sticks in place, and drag every button to a new spot with **Edit button layout**.

Hide inside hedges (`B` in maps) and enemies can't see you until you shoot or they get very close.

## Settings

Sound (master / effects / jetpack volume, death screams), graphics (resolution, particles, gore level, screen shake, background layers, vignette, grayscale on death, FPS counter), aiming (laser, crosshair style and colour) and touch controls. They are saved in the browser. Add a new one in `SCHEMA` in `src/settings.js` and the menu picks it up automatically.

## Extending

- **New weapon:** add an entry to `WEAPONS` in `src/weapons/weapons.js`. It shows up in crates automatically.
- **New pickup:** add it to `PICKUPS` in `src/entities/pickup.js` and give it a map character in `MARKERS` (`src/world/map.js`).
- **New entity:** any object with `update(dt)` and `draw(ctx)` can be passed to `game.add()`.
- **New controller:** anything with `think(soldier, dt)` returning an intent (`moveX, jet, down, aim, fire, reload, grenade, melee, swap, zoom`) can drive a soldier. That is how a future online-multiplayer remote player would plug in.
- **Bot tuning:** `DIFFICULTY` in `src/ai/bot.js`; movement tuning in `SOLDIER` (`src/entities/soldier.js`).
