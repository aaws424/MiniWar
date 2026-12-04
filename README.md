# MiniWar

A small 2D jetpack shooter that runs in the browser on PC and phone. Vanilla JavaScript + Canvas, no build step.

## Run

Browsers block ES modules and `fetch` from `file://`, so serve the folder:

```
run.bat   (or: python -m http.server 8000)
```

Then open http://localhost:8000. On a phone on the same Wi-Fi, open `http://<your-pc-ip>:8000`.

## Game modes

| Mode | Goal |
|---|---|
| Free-for-all | Everyone for themselves, first to the kill limit |
| Team Deathmatch | SWAT vs Insurgents, first team to the kill limit |
| Capture the Flag | Grab the enemy flag (touch it), bring it to your own flag. Your flag must be at home to score. Touch your dropped flag to return it. First to 3 |
| Bomb Defuse | Counter-Strike style. One team attacks with the bomb (teams swap at halftime): carry the bomb to site **A** or **B** and stand still 3s to plant. Insurgents defend, or stand still at a planted bomb 5s to defuse. No respawns in a round, wiping out the other team wins it too. First to 4 rounds |

Flag bases and bomb sites are worked out from each map's spawn points, so every map (including new ones) supports every mode. Mode code lives in `src/modes/modes.js`.

## Online multiplayer

**Same Wi-Fi / LAN (easiest)**
1. Install Node.js (nodejs.org, LTS) on the PC that will host.
2. Double-click `run.bat`. The window prints addresses like `Friends/LAN: http://192.168.1.23:8000`. Keep it open.
3. On the host PC open `http://localhost:8000` → **Online** → choose map/mode/bots → **Host**. You get a 4-letter room code.
4. Friends (PC or phone, same Wi-Fi) open the `Friends/LAN` address, go to **Online**, type the code and press **Join**.
5. When everyone is in the lobby, the host presses **Start**. Up to 8 players.

If friends can't connect, allow Node through Windows Firewall (Windows asks the first time - tick *Private networks*).

**Over the internet**
- Easiest: install [Tailscale](https://tailscale.com) on every device, then friends use the host's Tailscale IP: `http://100.x.y.z:8000`.
- Or a tunnel: `npx localtunnel --port 8000` (or ngrok/cloudflared) and share the https URL it prints.
- Or forward TCP port 8000 on your router to the host PC and share `http://<your-public-ip>:8000`.

The host's browser runs the match (bots, damage, pickups); others send inputs and receive ~30 updates/second. If the host leaves, the room closes. Code: `server.js` (relay), `src/net/` (lobby + sync).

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
