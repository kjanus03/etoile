"""Draws the fixed background from real geometry, one PNG per layer. Aseprite holds the layers (art/etoile.aseprite).
Run: ETOILE_RAW=<folder with kerb.json and osm.json> uv run --with pillow --with numpy python art/scene.py"""
import json, math, os, random
import numpy as np
from PIL import Image, ImageDraw
from geo import RAW, HALF, Q, road, xy
from palette import PAL, rgb

from scene_math import W, H, CX, CY, PX, PY, PZ, U, R, SUN, ALT
random.seed(8)

def P(x, y, z=0.0):
    return CX + (x * math.cos(R) + y * math.sin(R)) * PX, CY - (x * math.cos(U) + y * math.sin(U)) * PY - z * PZ
SHX = -math.cos(SUN - R) / math.tan(ALT) * PX; SHY = -math.cos(SUN - U) / math.tan(ALT) * PY  # shadow tip per metre of height, on screen

yy, xx = np.mgrid[0:H, 0:W]
a = (xx + .5 - CX) / PX; f = (CY - yy - .5) / PY
wx = a * math.cos(R) + f * math.cos(U); wy = a * math.sin(R) + f * math.sin(U)
rr = np.hypot(wx, wy); th = np.degrees(np.arctan2(wy, wx)) % 360
hash_ = ((xx * 73856093) ^ (yy * 19349663) ^ ((xx * yy) * 83492791)) % 1009 / 1009
hash2 = (((xx // 2) * 73856093) ^ (yy * 49979693)) % 997 / 997

traffic = json.load(open('../src/data/traffic.json'))
AV = [(v['angle'], v['lanesIn'], v['lanesOut'], v['key']) for v in traffic['avenues']]

# ------------------------------------------------------------------ ground
plan = road()
ix = np.clip(((wx + HALF) * Q).astype(int), 0, HALF * 2 * Q - 1); iy = np.clip(((HALF - wy) * Q).astype(int), 0, HALF * 2 * Q - 1)
isroad = plan[iy, ix] | ((rr > 46) & (rr < 82))
def off_axis(ang):
    t = math.radians(ang); return np.abs(-wx * math.sin(t) + wy * math.cos(t))
for lo, hi in ((96.3, 122.0), (213.0, 244.6)):  # two blocks whose kerb lines have gaps in the city data
    isroad &= ~((th > lo) & (th < hi) & (rr > 83.5) & (rr < 160) & (off_axis(lo) > 6.6) & (off_axis(hi) > 6.6))
block = ~isroad
isroad &= rr > 57

tone = np.full((H, W), 'pave', dtype=object)
tone[(hash2 < .10)] = 'pave2'; tone[(hash2 > .95)] = 'pave3'
near_road = np.zeros((H, W), bool)
for dx, dy in ((14, 0), (-14, 0), (0, 10), (0, -10), (10, 7), (-10, 7), (10, -7), (-10, -7)): near_road |= np.roll(isroad, (dy, dx), (0, 1))
garden = block & (rr > 113) & (rr < 166) & ~near_road
tone[garden] = 'grass'; tone[garden & (hash2 < .14)] = 'grass2'
edge = garden & ~(np.roll(garden, 1, 0) & np.roll(garden, -1, 0) & np.roll(garden, 1, 1) & np.roll(garden, -1, 1) & np.roll(garden, 2, 1) & np.roll(garden, -2, 1))
tone[edge] = 'hedge'
tone[isroad] = 'road'; tone[isroad & (hash2 < .05)] = 'road2'; tone[isroad & (hash2 > .955)] = 'road3'
# the twelve-pointed star is laid in the roadway itself, in darker setts: one point towards the middle of each avenue
axes = [v[0] for v in AV]
star = np.zeros((H, W), bool)
for k, ang in enumerate(axes):
    prev, nxt = axes[k - 1], axes[(k + 1) % 12]
    for other in (prev, nxt):
        half = ((other - ang + 180) % 360 - 180) / 2; d = (th - ang + 180) % 360 - 180
        star |= (d * half >= 0) & (np.abs(d) <= np.abs(half)) & (rr < 83 - 27 * np.abs(d / half) ** .85)
tone[isroad & star & (rr < 84)] = 'star'; tone[isroad & star & (rr < 84) & (hash2 < .06)] = 'star2'
# the island: the old square inside 45 m, the strip won back from cars in 2024 around it
isl = rr <= 57
tone[isl] = 'plaza'; tone[isl & (hash2 < .06)] = 'plaza2'
new = isl & (rr > 45.5); tone[new] = 'plaza3'; tone[new & ((np.floor(th / 3) + np.floor(rr / 3)) % 2 == 0) & (hash_ < .5)] = 'plaza'
tone[isl & (np.abs(rr - 45) < .5)] = 'kerb'; tone[isl & (np.abs(rr - 44.2) < .4)] = 'plaza2'
for c in (-9, 9): tone[isl & (rr < 45) & (np.abs(a - c) < .25)] = 'plaza3'; tone[isl & (rr < 45) & (np.abs(a - c - .5) < .17)] = 'plaza2'
# kerbs: a light lip where pavement meets road, a dark gutter on the road below it
lip = ~isroad & (np.roll(isroad, 1, 0) | np.roll(isroad, -1, 0) | np.roll(isroad, 1, 1) | np.roll(isroad, -1, 1))
tone[lip] = 'kerb'
gut = isroad & np.roll(lip, 1, 0); tone[gut] = 'gutter'
# crossings and stop lines
for ang, nin, nout, _ in AV:
    t = math.radians(ang); along = wx * math.cos(t) + wy * math.sin(t); across = -wx * math.sin(t) + wy * math.cos(t)
    here = isroad & (along > 80)
    zebra = here & (along > 115.8) & (along < 119.4) & (np.floor(across / 1.25) % 2 == 0); tone[zebra] = 'line'
    if nin: tone[here & (np.abs(along - 121.3) < .34) & (across > .2) & (across < nin * 3 + .6)] = 'line'
    if nout: tone[here & (np.abs(along - 113.9) < .34) & (across < -.2) & (across > -nout * 3 - .6)] = 'line'
    tone[here & (np.abs(across) < .2) & (along > 122)] = 'line'
    for side, n in ((1, nin), (-1, nout)):
        for l in range(1, n): tone[here & (np.abs(across - side * (.4 + l * 3)) < .17) & (along > 123) & (along % 5 < 2)] = 'line'

# ------------------------------------------------------------------ solids
osm = json.load(open(f'{RAW}/osm.json'))['elements']
ways = {}
raw = json.load(open(f'{RAW}/map.json'))['elements']
node = {e['id']: (e['lon'], e['lat']) for e in raw if e['type'] == 'node'}
for e in raw:
    if e['type'] == 'way': ways[e['id']] = [xy(*node[i]) for i in e['nodes'] if i in node]
def area(p): return sum(p[i][0] * p[i - 1][1] - p[i - 1][0] * p[i][1] for i in range(len(p))) / -2
def ccw(p):
    if p[0] == p[-1]: p = p[:-1]
    p = [q for i, q in enumerate(p) if math.dist(q, p[i - 1]) > .4]
    return p if area(p) > 0 else p[::-1]
builds = []
for e in osm:
    t = e['tags']
    if 'building' not in t or t['building'] in ('transportation', 'triumphal_arch', 'roof'): continue
    if t.get('location') == 'underground': continue
    if e['type'] == 'way': outer, inner = [ways[e['id']]], []
    else:
        outer = [ways[m['ref']] for m in e['members'] if m['role'] != 'inner' and m['ref'] in ways]
        inner = [ways[m['ref']] for m in e['members'] if m['role'] == 'inner' and m['ref'] in ways]
    for o in outer:
        if len(o) < 4 or o[0] != o[-1]: continue
        o = ccw(o)
        if len(o) < 3 or abs(area(o)) < 25: continue
        r = min(math.hypot(*p) for p in o)
        if r < 80: continue
        lv = float(t.get('building:levels', 0) or 0)
        h = float(t.get('height', '0').split()[0]) if t.get('height', '0')[0].isdigit() and t.get('height', '0') != '0' else lv * 3.3 + 1 if lv else (15.5 if max(math.hypot(*p) for p in o) < 172 else 20)
        h = min(h, 23) if r > 170 else min(h, 16)
        if abs(area(o)) < 90: h = 4
        builds.append((o, [ccw(i) for i in inner if len(i) > 3], h))

tall = Image.new('RGBA', (W, H), (0, 0, 0, 0)); td = ImageDraw.Draw(tall)
C = lambda n: rgb(PAL[n]) + (255,)
shadow = Image.new('L', (W, H), 0); sd = ImageDraw.Draw(shadow)
def cast(poly, h, z0=0):
    pts = [P(*p) for p in poly]
    for s in range(0, int(h * 3) + 1):
        z = z0 + (h - z0) * s / max(1, int(h * 3))
        sd.polygon([(x + SHX * z, y - SHY * z) for x, y in pts], fill=255)

LIGHT = [('st1', 'st2', 'st3', 'gl3'), ('st2', 'st3', 'st4', 'gl3'), ('st4', 'st5', 'st6', 'gl4')]
def wall(p0, p1, h, seed):
    ex, ey = p1[0] - p0[0], p1[1] - p0[1]; L = math.hypot(ex, ey); n = math.atan2(-ex, ey)  # outward normal of a ccw polygon
    if math.cos(n - U) >= -.03: return
    sun = math.cos(n - SUN); hi, mid, lo, glass = LIGHT[0 if sun > .62 else 1 if sun > .1 else 2]
    (xa, ya), (xb, yb) = P(*p0), P(*p1)
    if xa > xb: xa, ya, xb, yb = xb, yb, xa, ya
    x0, x1 = round(xa), round(xb)
    if x1 <= x0: return
    bays = max(1, round(L / 2.7)); w = (x1 - x0) / bays; rows = round(h * PZ)
    px = tall.load()
    for x in range(max(0, x0), min(W, x1)):
        base = ya + (yb - ya) * (x + .5 - xa) / (xb - xa); k = int((x - x0) / w); u = x - round(x0 + k * w)
        ww = max(1, round(w * .42)); ws = (round(x0 + (k + 1) * w) - round(x0 + k * w) - ww) // 2
        win = w >= 3.4 and ws <= u < ws + ww
        for j in range(rows):
            y = round(base) - 1 - j
            if not (0 <= y < H): continue
            c = mid
            if h < 6: c = mid if j < rows - 1 else hi
            elif j >= rows - 1: c = hi
            elif j == rows - 2: c = lo
            elif j < 8:
                if win and 1 <= j < 6: c = glass
                elif j == 7: c = lo
                elif j == 0: c = lo
            else:
                fl, q = divmod(j - 8, 7)
                if win and 1 <= q < 5 and j < rows - 3:
                    c = glass
                    if q == 4 and (k * 7 + fl * 3 + seed) % 11 == 0: c = 'gl2'
                elif win and q == 5 and j < rows - 3: c = hi
                elif q == 0 and fl in (0, 3): c = lo
                elif w >= 3.4 and u == 0 and (k + seed) % 5 == 0: c = hi
            px[x, y] = C(c)

def inset(p, d):
    out = []
    for i in range(len(p)):
        a0, b0, c0 = p[i - 1], p[i], p[(i + 1) % len(p)]
        n1 = math.atan2(-(b0[0] - a0[0]), b0[1] - a0[1]); n2 = math.atan2(-(c0[0] - b0[0]), c0[1] - b0[1])
        bx, by = math.cos(n1) + math.cos(n2), math.sin(n1) + math.sin(n2); m = math.hypot(bx, by)
        if m < .5: out.append(b0); continue
        s = min(2.0, 2 / m) * d / m; out.append((b0[0] - bx * s, b0[1] - by * s))
    return out

def building(o, inner, h, seed):
    n = len(o)
    order = sorted(range(n), key=lambda i: -(o[i][0] + o[(i + 1) % n][0]) * math.cos(U) - (o[i][1] + o[(i + 1) % n][1]) * math.sin(U))
    if h < 6:
        for i in order: wall(o[i], o[(i + 1) % n], h, seed)
        td.polygon([P(*p, h) for p in o], fill=C('zn2'), outline=C('zn1')); return
    for i in order: wall(o[i], o[(i + 1) % n], h, seed)
    top = inset(o, 2.2); z = 4.0
    ok = abs(area(top)) > 20 and area(top) > 0
    td.polygon([P(*p, h) for p in o], fill=C('zn4'))
    if not ok:
        td.polygon([P(*p, h) for p in o], fill=C('zn2'), outline=C('zn3')); return
    for i in order:
        p0, p1, q0, q1 = o[i], o[(i + 1) % n], top[i], top[(i + 1) % n]
        nn = math.atan2(-(p1[0] - p0[0]), p1[1] - p0[1]); sun = math.cos(nn - SUN)
        if math.cos(nn - U) > .25: continue
        td.polygon([P(*p0, h), P(*p1, h), P(*q1, h + z), P(*q0, h + z)], fill=C('zn2' if sun > .62 else 'zn3' if sun > .1 else 'zn5'))
        L = math.dist(p0, p1); k = int(L / 5.4)
        if abs(P(*p1)[0] - P(*p0)[0]) > 14 and math.cos(nn - U) < -.25:
            for j in range(k):  # dormer windows
                t = (j + .5) / k; x, y = P(p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, h + 1.0); x, y = round(x), round(y)
                td.rectangle([x - 1, y - 4, x + 1, y - 1], fill=C('st2' if sun > .1 else 'st4')); td.rectangle([x, y - 3, x, y - 1], fill=C('gl4')); td.line([x - 1, y - 5, x + 1, y - 5], fill=C('zn1'))
    tp = [P(*p, h + z) for p in top]
    td.polygon(tp, fill=C('zn2')); td.line(tp + tp[:1], fill=C('zn1'))
    for hole in inner:
        if len(hole) > 2:
            hp = [P(*p, h + z) for p in hole]; td.polygon(hp, fill=C('zn5')); td.line(hp + hp[:1], fill=C('zn3'))
    rnd = random.Random(seed)
    for i in range(n):  # chimney stacks along the party walls
        p0, p1 = top[i], top[(i + 1) % n]; L = math.dist(p0, p1)
        if L < 9 or rnd.random() < .35: continue
        for _ in range(1 + (L > 22)):
            t = rnd.uniform(.2, .8); cx, cy = p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t
            x, y = P(cx, cy, h + z); x, y = round(x), round(y); m = rnd.choice((3, 4, 5))
            td.rectangle([x, y - 4, x + m, y], fill=C('st3')); td.line([x, y - 4, x, y], fill=C('st5')); td.line([x, y - 5, x + m, y - 5], fill=C('st1'))
            for j in range(0, m + 1, 2): td.point((x + j, y - 6), fill=C('br1'))

def crown(seed, w, h):
    """A plane tree: overlapping clumps of leaves, each lit from the lower right and from above."""
    r = random.Random(seed); g = [[0] * w for _ in range(h + 3)]; cx, cy = w / 2 - .5, h / 2 - .5
    clumps = [(cx, cy, w * .36, h * .36)]
    for k in range(9):
        t = k / 9 * 6.283 + r.uniform(-.25, .25); clumps.append((cx + math.cos(t) * w * .27, cy + math.sin(t) * h * .25, w * r.uniform(.19, .25), h * r.uniform(.2, .26)))
    clumps.sort(key=lambda c: c[1])
    for X, Y, A, B in clumps:
        for y in range(h):
            for x in range(w):
                u, v = (x - X) / A, (y - Y) / B; d = u * u + v * v
                if d > 1: continue
                whole = ((x - cx) * .35 + (cy - y) * .8) / (h * .5)   # the crown as one round form
                lit = (u * .45 - v * .75) * .75 + whole * .95 + (.22 if (x * 7 + y * 13 + x * y) % 5 == 0 else 0)
                g[y][x] = 1 + sum(lit < q for q in (.85, .35, -.15, -.6, -1.05))
    for y in (h - 1, h, h + 1, h + 2): 
        for x in (w // 2 - 1, w // 2): g[y][x] = g[y][x] or 7
    return g
TREES = [crown(s, w, h) for s, w, h in ((3, 21, 18), (5, 19, 17), (8, 23, 19), (13, 18, 15), (21, 22, 18), (34, 17, 15))]
KEY = ['', 'gr1', 'gr2', 'gr3', 'gr4', 'gr5', 'gr6', 'tk']
def tree(x, y, k):
    g = TREES[k % len(TREES)]; w = len(g[0]); sx, sy = (round(v) for v in P(x, y)); px = tall.load()
    for j, r in enumerate(g):
        for i, c in enumerate(r):
            X, Y = sx - w // 2 + i, sy - len(g) + 1 + j
            if c and 0 <= X < W and 0 <= Y < H: px[X, Y] = C(KEY[c])
def tree_shadow(x, y):
    sx, sy = P(x, y)
    for z, r in ((1, 1), (2, 2), (3.5, 8), (5, 10), (6.5, 9), (8, 6)):
        X, Y = sx + SHX * z, sy - SHY * z; sd.ellipse([X - r, Y - r * .75, X + r, Y + r * .75], fill=255)

things = []
fwd = lambda p: p[0] * math.cos(U) + p[1] * math.sin(U)
for i, (o, inner, h) in enumerate(builds):
    ys = [P(*p)[1] for p in o]; xs = [P(*p)[0] for p in o]
    if max(xs) < -80 or min(xs) > W + 80 or max(ys) < -20 or min(ys) > H + 80: continue
    cast(o, h + (3 if h > 6 else 0)); things.append((sum(map(fwd, o)) / len(o), 'b', (o, inner, h, i)))
for k, e in enumerate(e for e in osm if e['tags'].get('natural') == 'tree'):
    p = xy(e['lon'], e['lat']); X, Y = P(*p)
    if not (-20 < X < W + 20 and -10 < Y < H + 30) or math.hypot(*p) < 84: continue
    i, j = int(min(max(X, 0), W - 1)), int(min(max(Y, 0), H - 1))
    if isroad[j, i]: continue
    tree_shadow(*p); things.append((fwd(p), 't', (*p, k * 7 + int(X))))
arch = [(-11, -22.4), (11, -22.4), (11, 22.4), (-11, 22.4)]
aw = [(x * math.cos(U) - y * math.sin(U), x * math.sin(U) + y * math.cos(U)) for x, y in arch]
cast(aw, 49.5)
for _, k, args in sorted(things, key=lambda t: -t[0]): (building if k == 'b' else tree)(*args)

sh = np.array(shadow) > 0
img = np.zeros((H, W, 3), 'uint8')
for name, v in PAL.items():
    if isinstance(v, tuple):
        m = tone == name; img[m & ~sh] = rgb(v[0]); img[m & sh] = rgb(v[1])
ground = Image.fromarray(img)
gd = ImageDraw.Draw(ground)
for k in range(157):  # bollards, 157 installed
    t = k / 157 * 2 * math.pi; x, y = (int(v) for v in P(56.6 * math.cos(t), 56.6 * math.sin(t))); s = sh[y, x]
    ground.putpixel((x, y - 2), rgb(PAL['st2' if s else 'st1'])); ground.putpixel((x, y - 1), rgb(PAL['st6' if s else 'st5'])); ground.putpixel((x, y), rgb(PAL['st7' if s else 'st6']))
os.makedirs('layers', exist_ok=True)
ground.save('layers/ground.png'); tall.save('layers/city.png')
import arch; arch.im.save('layers/arch.png'); tall.alpha_composite(arch.im, (arch.X0, arch.Y0))
Image.fromarray((sh * 255).astype('uint8')).save('layers/shade.png')
np.save(f'{RAW}/isroad.npy', isroad)
out = ground.convert('RGBA'); out.alpha_composite(tall); out.save(f'{RAW}/scene.png')
print(len(builds), 'buildings', sum(t[1] == 't' for t in things), 'trees')
