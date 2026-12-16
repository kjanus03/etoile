"""Real geometry for the scene: kerb lines (Ville de Paris), buildings and trees (OpenStreetMap), in metres from the arch."""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw
RAW = os.environ.get('ETOILE_RAW', os.path.expanduser('~/.cache/etoile-work/probe'))
LAT, LON = 48.87378, 2.29504
def xy(lon, lat): return ((lon - LON) * math.cos(math.radians(LAT)) * 111320, (lat - LAT) * 111200)
HALF, Q = 260, 4  # metres each way, pixels per metre of the plan raster

def kerbs():
    out = []
    for f in json.load(open(f'{RAW}/kerb.json'))['features']:
        c = [xy(*p[:2]) for p in f['geometry']['coordinates']]
        if f['properties']['lib_level'] != 'TROTTOIR': continue
        if any(48 < math.hypot(*p) < 81.5 for p in c): continue  # metro outlines cross the ring underground
        out.append(c)
    return out

def road():
    """Plan raster (row 0 = north): 1 where cars can be, found by flooding the space between kerbs from the ring."""
    n = HALF * 2 * Q
    im = Image.new('L', (n, n), 0); g = ImageDraw.Draw(im)
    px = lambda p: ((p[0] + HALF) * Q, (HALF - p[1]) * Q)
    for c in kerbs(): g.line([px(p) for p in c], fill=255, width=5)
    ImageDraw.floodfill(im, px((70, 0)), 128)
    return np.array(im) == 128

if __name__ == '__main__':
    m = road(); print('road m2', m.sum() / Q / Q)
    Image.fromarray((m * 255).astype('uint8')).resize((1040, 1040)).save(f'{RAW}/road.png')
    at = lambda r, d: m[int((HALF - r * math.sin(math.radians(d))) * Q), int((r * math.cos(math.radians(d)) + HALF) * Q)]
    for a in json.load(open('../data/geometry.json'))['avenues']:
        row = []
        for r in (95, 105, 115, 125, 145, 180):
            c = a['angle']
            best = max(range(-8, 9), key=lambda k: (at(r, c + k / 2), -abs(k))) / 2
            lo = hi = c + best
            while at(r, lo) and c - lo < 25: lo -= .1
            while at(r, hi) and hi - c < 25: hi += .1
            row.append(f'{(lo + hi) / 2:.1f}/{math.radians(hi - lo) * r:.0f}m')
        print(a['name'], a['angle'], row)
