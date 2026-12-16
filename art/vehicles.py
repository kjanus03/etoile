"""Vehicle sprites: small box models turned to 32 headings and drawn with the scene's projection, light and palette.
Writes layers/<type>.png (rows: body colours, then the same rows with brake lights on) and vehicles.json."""
import json, math
import numpy as np
from PIL import Image
from palette import PAL, rgb
from scene_math import R, U, PX, PY, PZ, SUN
N = 32
B = {'white': ('wh1', 'wh2', 'wh3'), 'silver': ('sv1', 'sv2', 'sv3'), 'black': ('bk1', 'bk2', 'bk3'), 'blue': ('bu1', 'bu2', 'bu3'), 'red': ('rd1', 'rd2', 'rd3'), 'green': ('gn1', 'gn2', 'gn3')}
GL, WH = ('ws1', 'ws2', 'ws2'), ('bk3', 'bk3', 'bk3')
# x forward, y left, z up: (x0, x1, y0, y1, z0, z1, colours)
def car(b):
    return [(-2.1, 2.1, -.85, .85, .3, .85, b), (-1.5, .95, -.78, .78, .85, 1.35, GL), (-1.25, .5, -.74, .74, 1.35, 1.5, b)] + \
           [(x, x + .62, y, y + .16, 0, .45, WH) for x in (-1.6, 1.0) for y in (-.87, .71)]
def van(b):
    return [(-2.75, 1.9, -1, 1, .35, 2.3, b), (1.9, 2.75, -.98, .98, .35, 1.2, b), (1.6, 2.3, -.95, .95, 1.2, 2.0, GL), (-2.6, 1.6, -.9, .9, 2.3, 2.4, b)] + \
           [(x, x + .7, y, y + .18, 0, .5, WH) for x in (-2.0, 1.4) for y in (-1.02, .84)]
def bus(b):
    w = B['white']
    return [(-6, 6, -1.25, 1.25, .35, 1.25, b), (-5.95, 5.95, -1.22, 1.22, 1.25, 2.45, GL), (-6, 6, -1.25, 1.25, 2.45, 2.95, w), (-3.8, -1.2, -.8, .8, 2.95, 3.2, B['silver']), (1.4, 3.4, -.8, .8, 2.95, 3.2, B['silver'])] + \
           [(x, x + .12, y, y + .03, 1.25, 2.45, w) for x in (-4, -2, 0, 2, 4) for y in (-1.25, 1.22)] + \
           [(x, x + 1, y, y + .2, 0, .5, WH) for x in (-4, 3.4) for y in (-1.27, 1.07)]
def moto(b):
    return [(-1.05, 1.05, -.14, .14, .1, .6, WH), (-.6, .7, -.22, .22, .55, .95, b), (-.45, .15, -.27, .27, .9, 1.5, B['black']), (-.3, .15, -.19, .19, 1.5, 1.85, b)]
TYPES = {'car': (car, ['black', 'white', 'silver', 'blue', 'red', 'green'], 22, 20, 2.1, .85, .7), 'motorbike': (moto, ['black', 'red', 'white', 'blue'], 12, 14, 1.05, .12, .75),
         'van': (van, ['white', 'silver', 'blue', 'black'], 28, 26, 2.75, 1, 1.0), 'bus': (bus, ['green', 'blue'], 48, 44, 6, 1.25, .9)}
FACES = [(0, 1), (0, -1), (1, 1), (1, -1), (2, 1)]

def draw(boxes, h, w, hh, brake):
    S = 5; buf = np.full((hh * S, w * S), -1e9); idx = np.full((hh * S, w * S), -1); cols = []
    ch, sh = math.cos(h), math.sin(h); cx, cy = w / 2, hh * .62
    for x0, x1, y0, y1, z0, z1, c in boxes + brake:
        lo, hi = (x0, y0, z0), (x1, y1, z1)
        for ax, sg in FACES:
            n = [0, 0, 0]; n[ax] = sg
            wn = (n[0] * ch - n[1] * sh, n[0] * sh + n[1] * ch)
            if ax < 2 and math.cos(math.atan2(wn[1], wn[0]) - U) >= 0: continue  # faces away from us
            lit = 0 if ax == 2 else (1 if math.cos(math.atan2(wn[1], wn[0]) - SUN) > .35 else 2)
            if c is GL and ax == 2: lit = 0
            cols.append(rgb(PAL[c[lit] if len(c) == 3 else c[0]])); k = len(cols) - 1
            o = [a for a in range(3) if a != ax]
            g = [np.arange(lo[a] + .02, hi[a], .05) for a in o]; A, C = np.meshgrid(*g, indexing='ij')
            q = [None] * 3; q[ax] = np.full(A.shape, hi[ax] if sg > 0 else lo[ax]); q[o[0]], q[o[1]] = A, C
            X, Y = q[0] * ch - q[1] * sh, q[0] * sh + q[1] * ch
            fw = X * math.cos(U) + Y * math.sin(U)
            sx = ((cx + (X * math.cos(R) + Y * math.sin(R)) * PX) * S).astype(int); sy = ((cy - fw * PY - q[2] * PZ) * S).astype(int); d = -fw * 1 + q[2] * 1.2 + (.02 if (x0, x1, y0, y1, z0, z1, c) in brake else 0)
            for a, b, e in zip(sx.ravel(), sy.ravel(), d.ravel()):
                if 0 <= a < w * S and 0 <= b < hh * S and e > buf[b, a]: buf[b, a] = e; idx[b, a] = k
    im = Image.new('RGBA', (w, hh), (0, 0, 0, 0)); tail = rgb(PAL['tail'])
    for y in range(hh):
        for x in range(w):
            cell = idx[y * S:(y + 1) * S, x * S:(x + 1) * S]; m = cell[cell >= 0]
            if len(m) < S * S * .45: continue
            v, n = np.unique(m, return_counts=True); cnt = {}
            for a, b in zip(v, n): cnt[cols[a]] = cnt.get(cols[a], 0) + int(b) * (4 if cols[a] == tail else 1)
            im.putpixel((x, y), max(cnt, key=cnt.get) + (255,))
    return im

if __name__ == '__main__':
    meta = {}
    for name, (make, colours, w, h, hl, hw, tz) in TYPES.items():
        sheet = Image.new('RGBA', (w * N, h * len(colours) * 2), (0, 0, 0, 0))
        for i, c in enumerate(colours):
            for on in (0, 1):
                lamps = [(-hl - .05, -hl + .02, s * hw - (.42 if s > 0 else 0), s * hw + (0 if s > 0 else .42), tz - .25, tz + .2, ('tail',)) for s in (1, -1)] if on else []
                for k in range(N):
                    sheet.paste(draw(make(B[c]), 2 * math.pi * k / N, w, h, lamps), (k * w, (i + on * len(colours)) * h))
        sheet.save(f'layers/{name}.png'); meta[name] = {'w': w, 'h': h, 'ax': w / 2, 'ay': h * .62, 'colours': len(colours)}
        print(name, sheet.size)
    json.dump({'headings': N, 'types': meta}, open('layers/vehicles.json', 'w'))
