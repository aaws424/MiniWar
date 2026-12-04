"""Procedural map generator for MiniWar.

Usage:  python tools/genmap.py            (regenerates every map in MAPS below)
Maps are mirrored left/right so both teams get the same layout.
Characters: # solid, = platform, B hedge, P spawn, W weapon, H health, N throwables, D drone.
"""
import json, random, os

MAPS = [
    # id,          name,           theme,    width, height, seed, style
    ("outpost",    "Outpost",      "forest", 112, 46, 11, "islands"),
    ("dunes",      "Dune Valley",  "desert", 130, 48, 23, "hills"),
    ("frostbite",  "Frostbite",    "snow",   120, 52, 37, "caves"),
    ("nightops",   "Night Ops",    "night",  136, 54, 41, "islands"),
    ("ruins",      "City Ruins",   "urban",  124, 50, 53, "city"),
]

def generate(W, H, seed, style):
    rnd = random.Random(seed)
    half = W // 2
    g = [['.'] * half for _ in range(H)]

    def put(x, y, c):
        if 1 <= x < half and 1 <= y < H - 1: g[y][x] = c

    def rect(x, y, w, h, c='#'):
        for yy in range(y, y + h):
            for xx in range(x, x + w): put(xx, yy, c)

    # border
    for y in range(H): g[y][0] = '#'
    for x in range(half): g[0][x] = '#'; g[H - 1][x] = '#'

    # ground: rolling terrain
    base = H - 5 if style != 'hills' else H - 8
    h = base
    for x in range(1, half):
        if style == 'hills':
            h += rnd.choice([-1, 0, 0, 1]) if x % 3 == 0 else 0
            h = max(H - 14, min(H - 4, h))
        else:
            if x % 6 == 0: h = base + rnd.choice([0, 0, -1, 1, -2])
        for y in range(h, H - 1): g[y][x] = '#'

    # pits/tunnels in the ground for caves style
    if style == 'caves':
        for _ in range(4):
            cx, cy = rnd.randint(6, half - 10), rnd.randint(H - 12, H - 6)
            rect(cx, cy, rnd.randint(6, 12), 2, '.')

    # floating islands and platforms in bands
    top = 5
    bands = list(range(top, base - 4, 6))
    for by in bands:
        x = rnd.randint(2, 8)
        while x < half - 4:
            kind = rnd.random()
            w = rnd.randint(4, 11)
            y = by + rnd.randint(-1, 2)
            if kind < 0.45:
                rect(x, y, w, rnd.randint(1, 2), '#')
            elif kind < 0.85:
                for xx in range(x, x + w): put(xx, y, '=')
            x += w + rnd.randint(4, 9)

    # structures
    if style == 'city':
        x = 6
        while x < half - 10:
            bw, bh = rnd.randint(8, 13), rnd.randint(8, 18)
            gy = next(y for y in range(H) if g[y][min(x + 2, half - 1)] == '#' and y > H / 2)
            y0 = gy - bh
            # walls with 3-tile doorways at street level on both sides
            rect(x, y0, bw, 1, '#'); rect(x, y0, 1, bh - 3, '#'); rect(x + bw - 1, y0, 1, bh - 3, '#')
            for fy in range(y0 + 5, gy - 1, 5):
                for xx in range(x + 1, x + bw - 1): put(xx, fy, '=')
            # broken roof / windows
            for xx in range(x + 2, x + bw - 2):
                if rnd.random() < 0.3: put(xx, y0, '.')
            for yy in range(y0 + 2, gy - 2, 3): put(x, yy, '.')
            x += bw + rnd.randint(4, 8)
    else:
        for _ in range(2):  # bunkers
            bx = rnd.randint(8, half - 16)
            by = rnd.choice(bands[1:] or bands) + 1
            bw, bh = rnd.randint(9, 13), 5
            rect(bx, by, bw, 1); rect(bx, by + bh, bw, 1)
            # short walls hanging from the roof, leaving 3-tile doorways on both sides
            rect(bx, by, 1, bh - 3); rect(bx + bw - 1, by, 1, bh - 3)
            for yy in range(by + 1, by + bh): 
                for xx in range(bx + 1, bx + bw - 1): put(xx, yy, '.')

    # keep a clear centre column so the mirror seam isn't a wall
    for y in range(1, H - 1):
        if g[y][half - 1] == '#' and g[y][half - 2] != '#' : g[y][half - 1] = '.'

    # surfaces: empty cell with solid/platform below and 2 free cells above
    def surfaces():
        out = []
        for y in range(2, H - 1):
            for x in range(2, half - 1):
                if g[y][x] == '.' and g[y - 1][x] == '.' and g[y + 1][x] in '#=':
                    out.append((x, y))
        return out

    surf = surfaces()
    rnd.shuffle(surf)
    used = []
    def place(c, n, mindist):
        k = 0
        for (x, y) in surf:
            if k >= n: break
            if g[y][x] != '.': continue
            if any(abs(x - ux) < mindist and abs(y - uy) < 4 for ux, uy in used): continue
            g[y][x] = c; used.append((x, y)); k += 1
    place('P', 7, 6)
    place('W', 5, 8)
    place('H', 3, 10)
    place('N', 3, 10)
    place('D', 1, 20)

    # hedges: 3-wide clusters on solid ground
    k = 0
    for (x, y) in surf:
        if k >= 7: break
        if all(0 < x + i < half - 1 and g[y][x + i] == '.' and g[y + 1][x + i] == '#' for i in range(3)) and \
           not any(abs(x - ux) < 5 and abs(y - uy) < 3 for ux, uy in used):
            for i in range(3): g[y][x + i] = 'B'
            if g[y - 1][x + 1] == '.' and rnd.random() < 0.5: g[y - 1][x + 1] = 'B'
            used.append((x, y)); k += 1

    # Remove spawns/pickups a soldier can't reach. A soldier (1x2 tiles) can be at
    # (x,y) if both (x,y) and (x,y-1) aren't solid; the jetpack lets you go anywhere
    # connected, so keep only the biggest connected open region.
    free = lambda x, y: 0 < x < half and 0 < y < H - 1 and g[y][x] != '#' and g[y - 1][x] != '#'
    comp, best = {}, None
    for sy in range(1, H - 1):
        for sx in range(1, half):
            if (sx, sy) in comp or not free(sx, sy): continue
            cid = len(set(comp.values())); stack = [(sx, sy)]; comp[(sx, sy)] = cid; n = 0
            while stack:
                x, y = stack.pop(); n += 1
                for nx, ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
                    if (nx, ny) not in comp and free(nx, ny): comp[(nx, ny)] = cid; stack.append((nx, ny))
            if best is None or n > best[1]: best = (cid, n)
    removed = 0
    for y in range(H):
        for x in range(half):
            if g[y][x] in 'PWHND' and comp.get((x, y)) != best[0]: g[y][x] = '.'; removed += 1
    if removed: print(f"  removed {removed} unreachable markers")

    # mirror to full width
    rows = []
    for r in g:
        right = r[::-1]
        if W % 2: right = ['.'] + right
        rows.append(''.join(r + right))
    rows[0] = '#' * W; rows[-1] = '#' * W
    rows = [r[:-1] + '#' for r in rows]
    return rows

if __name__ == '__main__':
    root = os.path.join(os.path.dirname(__file__), '..', 'maps')
    for mid, name, theme, W, H, seed, style in MAPS:
        tiles = generate(W, H, seed, style)
        data = {"name": name, "tileSize": 32, "theme": theme, "tiles": tiles}
        with open(os.path.join(root, mid + '.json'), 'w', encoding='utf8') as f:
            json.dump(data, f, indent=1)
        print(f"{mid}: {W}x{H}, spawns={sum(r.count('P') for r in tiles)}")
    ids = [m[0] for m in MAPS] + ['towers']
    with open(os.path.join(root, 'index.json'), 'w', encoding='utf8') as f:
        json.dump(ids, f)
