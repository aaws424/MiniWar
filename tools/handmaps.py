# Hand-designed maps (left half drawn with primitives, mirrored to the right so
# both teams get the same layout). Run: python tools/handmaps.py
import json, os

def build(W, H, draw):
    half = W // 2
    g = [['.'] * half for _ in range(H)]
    def rect(x, y, w, h, c='#'):
        for j in range(y, y + h):
            for i in range(x, x + w):
                if 0 <= i < half and 0 <= j < H: g[j][i] = c
    def put(x, y, c): rect(x, y, 1, 1, c)
    draw(rect, put, half, H)
    for y in range(H): g[y][0] = '#'
    # settle markers: up out of rock, then down onto the nearest floor
    for y in range(H):
        for x in range(half):
            c = g[y][x]
            if c not in 'PWHND': continue
            g[y][x] = '.'; ny = y
            while ny > 1 and g[ny][x] == '#': ny -= 1
            while ny < H - 2 and g[ny + 1][x] not in '#=': ny += 1
            if g[ny][x] == '.': g[ny][x] = c
    rows = []
    for r in g:
        right = r[::-1]
        if W % 2: right = ['.'] + right
        rows.append(''.join(r + right))
    rows[0] = '#' * W; rows[-1] = '#' * W
    return rows

def canyon(rect, put, half, H):
    # deep canyon in the middle, high cliffs at the bases, rope bridges (platforms)
    rect(0, H - 4, half, 4)                     # floor
    rect(1, H - 14, 22, 10)                      # base cliff
    rect(22, H - 10, 8, 6)                       # step down
    rect(30, H - 6, 10, 2)                       # canyon ledge
    rect(half - 6, H - 8, 6, 4)                  # canyon middle rock
    rect(18, H - 22, 10, 1, '=')                 # bridge to the middle
    rect(28, H - 22, 36, 1, '=')
    rect(8, H - 24, 6, 1)                        # sniper perch
    rect(8, H - 28, 1, 4)
    rect(34, H - 14, 6, 1, '=')
    rect(44, H - 16, 3, 8)                       # pillar
    for x, y, c in [(4, H - 15, 'P'), (10, H - 15, 'P'), (16, H - 15, 'P'), (10, H - 25, 'W'),
                    (25, H - 11, 'P'), (35, H - 7, 'W'), (half - 3, H - 9, 'H'), (37, H - 15, 'N'),
                    (40, H - 23, 'W'), (half - 2, H - 23, 'D'), (20, H - 15, 'H'), (52, H - 5, 'N')]:
        put(x, y, c)
    rect(30, H - 7, 3, 1, 'B'); rect(48, H - 5, 3, 1, 'B'); rect(12, H - 15, 2, 1, 'B')

def bridges(rect, put, half, H):
    # long river map: low tunnels under a big bridge, towers at both ends
    rect(0, H - 3, half, 3)
    rect(1, H - 18, 10, 15)                      # tower
    rect(4, H - 14, 6, 3, '.')                   # tower rooms
    rect(4, H - 8, 6, 3, '.')
    rect(10, H - 13, 1, 2, '.'); rect(10, H - 7, 1, 2, '.')
    rect(11, H - 12, 6, 1, '=')
    rect(11, H - 18, half - 11, 2)               # the bridge deck
    rect(26, H - 18, 3, 3, '.')                  # holes to drop through
    rect(46, H - 18, 3, 3, '.')
    rect(20, H - 16, 2, 10); rect(40, H - 16, 2, 10)  # bridge legs
    rect(12, H - 6, half - 12, 1)                # tunnel roof
    rect(16, H - 6, 2, 1, '.'); rect(34, H - 6, 2, 1, '.'); rect(52, H - 6, 2, 1, '.')
    rect(28, H - 26, 8, 1, '=')                  # sniper catwalks
    rect(half - 6, H - 30, 6, 1, '=')
    rect(14, H - 24, 4, 1)
    for x, y, c in [(3, H - 19, 'P'), (6, H - 12, 'P'), (6, H - 6, 'P'), (8, H - 19, 'P'),
                    (14, H - 4, 'W'), (24, H - 4, 'H'), (36, H - 4, 'N'), (half - 2, H - 4, 'W'),
                    (16, H - 19, 'W'), (32, H - 19, 'H'), (31, H - 27, 'W'), (half - 3, H - 31, 'D'),
                    (15, H - 25, 'N'), (44, H - 7, 'P')]:
        put(x, y, c)
    rect(36, H - 19, 3, 1, 'B'); rect(28, H - 4, 3, 1, 'B'); rect(48, H - 4, 3, 1, 'B')

def bunker(rect, put, half, H):
    # underground complex: corridors, ladders of platforms, a central hall
    rect(0, 0, half, H)
    rect(2, H - 8, 14, 6, '.')                   # spawn room
    rect(16, H - 5, 14, 3, '.')                  # low corridor
    rect(30, H - 12, 12, 10, '.')                # hall
    rect(42, H - 5, half - 42, 3, '.')           # corridor to middle
    rect(2, H - 20, 26, 5, '.')                  # upper corridor
    rect(8, H - 15, 4, 7, '.')                   # shaft up from spawn
    rect(9, H - 11, 3, 1, '='); rect(8, H - 15, 4, 1, '=')
    rect(28, H - 24, 6, 12, '.')                 # shaft into hall
    rect(29, H - 16, 4, 1, '=')
    rect(34, H - 24, half - 34, 5, '.')          # top corridor to middle
    rect(half - 8, H - 24, 8, 22, '.')           # central atrium
    rect(half - 8, H - 10, 5, 1, '='); rect(half - 6, H - 16, 6, 1, '=')
    rect(33, H - 8, 6, 1, '=')
    rect(2, H - 30, half - 2, 5, '.')            # roof tunnel
    rect(20, H - 25, 3, 5, '.'); rect(48, H - 25, 3, 5, '.')
    rect(21, H - 21, 2, 1, '=')
    for x, y, c in [(4, H - 3, 'P'), (7, H - 3, 'P'), (13, H - 3, 'P'), (5, H - 16, 'P'),
                    (24, H - 3, 'W'), (35, H - 3, 'H'), (37, H - 9, 'N'), (half - 2, H - 3, 'W'),
                    (15, H - 16, 'W'), (40, H - 20, 'H'), (12, H - 26, 'N'), (half - 3, H - 26, 'W'),
                    (half - 4, H - 17, 'D'), (30, H - 26, 'P')]:
        put(x, y, c)
    rect(18, H - 3, 3, 1, 'B'); rect(44, H - 3, 3, 1, 'B'); rect(24, H - 16, 3, 1, 'B')

MAPS = [('canyon', 'Red Canyon', 'desert', 128, 40, canyon),
        ('bridges', 'River Bridges', 'forest', 128, 40, bridges),
        ('bunker', 'Deep Bunker', 'urban', 128, 36, bunker)]

if __name__ == '__main__':
    root = os.path.join(os.path.dirname(__file__), '..', 'maps')
    for mid, name, theme, W, H, fn in MAPS:
        tiles = build(W, H, fn)
        with open(os.path.join(root, mid + '.json'), 'w', encoding='utf8') as f:
            json.dump({"name": name, "tileSize": 32, "theme": theme, "tiles": tiles}, f, indent=1)
        print(mid, sum(r.count('P') for r in tiles), 'spawns')
    p = os.path.join(root, 'index.json'); ids = json.load(open(p))
    for m in MAPS:
        if m[0] not in ids: ids.append(m[0])
    json.dump(ids, open(p, 'w'))
