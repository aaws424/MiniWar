# MiniWar

A small 2D jetpack shooter that runs in the browser on PC and phone. Vanilla JavaScript + Canvas, no build step.

## Run

Browsers block ES modules and `fetch` from `file://`, so serve the folder:

```
python -m http.server 8000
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
