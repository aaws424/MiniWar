# MiniWar

A small 2D jetpack shooter that runs in the browser on PC and phone. Vanilla JavaScript + Canvas, no build step.

## Run

Browsers block ES modules and `fetch` from `file://`, so serve the folder:

```
run.bat   (or: python -m http.server 8000)
```

Then open http://localhost:8000. On a phone on the same Wi-Fi, open `http://<your-pc-ip>:8000`.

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
| `.`  | empty |

Save it as `maps/<id>.json` and add `<id>` to `maps/index.json`.

## Controls

**PC:** A/D move · W or Space jetpack · S drop through platform · mouse aim, left-click shoot · R reload · G grenade · F melee · Q swap weapon · right-click or Z scope · Esc menu

**Phone (landscape):** left thumb = move (push up to fly), right thumb = aim (push to the edge to fire), round buttons for reload / grenade / melee / swap / scope, ☰ for menu.

## Extending

- **New weapon:** add an entry to `WEAPONS` in `src/weapons/weapons.js`. It shows up in crates automatically.
- **New pickup:** add it to `PICKUPS` in `src/entities/pickup.js` and give it a map character in `MARKERS` (`src/world/map.js`).
- **New entity:** any object with `update(dt)` and `draw(ctx)` can be passed to `game.add()`.
- **New controller:** anything with `think(soldier, dt)` returning an intent (`moveX, jet, down, aim, fire, reload, grenade, melee, swap, zoom`) can drive a soldier. That is how a future online-multiplayer remote player would plug in.
- **Bot tuning:** `DIFFICULTY` in `src/ai/bot.js`; movement tuning in `SOLDIER` (`src/entities/soldier.js`).
