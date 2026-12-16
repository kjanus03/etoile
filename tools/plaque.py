"""Draws the title plaque, a Paris street sign, as two small pictures: the arch and the plate below it.
Colours matched by eye to a photo of a real one (Chabe01, Wikimedia Commons, CC BY-SA 4.0).
Run: uv run --with pillow python tools/plaque.py"""
import sys
from PIL import Image, ImageDraw
NAVY, NAVY2, GREEN, GREEN2, GREEN3, WHITE, SCREW, SCREW2 = (31, 36, 84), (24, 27, 64), (52, 104, 62), (70, 126, 76), (33, 72, 45), (238, 244, 246), (120, 98, 88), (58, 44, 48)
BIG = {  # 13 high, strokes of two
 'P': ['#######.','########','##...###','##....##','##....##','##...###','########','#######.','##......','##......','##......','##......','##......'],
 'L': ['##.....']*11+['#######']*2,
 'A': ['...###...','...###...','..##.##..','..##.##..','..##.##..','.##...##.','.##...##.','.##...##.','.#######.','#########','##.....##','##.....##','##.....##'],
 'C': ['..#####.','.#######','###...##','##......','##......','##......','##......','##......','##......','##......','###...##','.#######','..#####.'],
 'E': ['#######','#######','##.....','##.....','##.....','######.','######.','##.....','##.....','##.....','##.....','#######','#######'],
 'T': ['########']*2+['...##...']*11,
 'O': ['..#####..','.#######.','###...###','##.....##','##.....##','##.....##','##.....##','##.....##','##.....##','##.....##','###...###','.#######.','..#####..'],
 'I': ['##']*13,
}
MID = {  # 8 high
 'D': ['#####.','##..##','##..##','##..##','##..##','##..##','##..##','#####.'],
 'E': ['#####','##...','##...','####.','##...','##...','##...','#####'],
 'L': ['##...']*7+['#####'], "'": ['##','##','.#','#.'], ' ': ['...'],
}
SMALL = {  # 7 high, strokes of one; e and t are raised
 '8': ['.##.','#..#','#..#','.##.','#..#','#..#','.##.'], '1': ['.#','##','.#','.#','.#','.#','.#'],
 '6': ['.##.','#...','#...','###.','#..#','#..#','.##.'], '7': ['####','...#','...#','..#.','..#.','.#..','.#..'],
 'A': ['.##.','#..#','#..#','####','#..#','#..#','#..#'], 'r': ['...','...','#.#','##.','#..','#..','#..'],
 'e': ['.#.','#.#','###','#..','.##'], 't': ['.#.','###','.#.','.#.','.##'], '.': ['.','.','.','#'], ' ': ['.'],
}
def width(text, font, gap): return sum(len(font[c][0]) + gap for c in text) - gap
def write(im, text, font, x, y, gap=1, colour=WHITE):
    for c in text:
        for j, row in enumerate(font[c]):
            for i, p in enumerate(row):
                if p == '#': im.putpixel((x + i, y + j), colour)
        x += len(font[c][0]) + gap
def rosette(im, cx, cy):
    """A green disc with a dark ring broken on the right and a white one broken on the left, and a screw."""
    for y in range(-6, 7):
        for x in range(-6, 7):
            r = (x * x + y * y) ** .5
            if r > 6.4: continue
            c = GREEN2 if r > 5.4 else GREEN
            if 3.4 < r <= 4.5: c = WHITE if x + y * .4 > 0 else NAVY
            if r <= 1.5: c = SCREW
            if r <= 1.5 and y == 0: c = SCREW2
            im.putpixel((cx + x, cy + y), c)
W, F = 104, 8
def plate():
    H = 73; im = Image.new('RGBA', (W, H)); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W - 1, H - 1), GREEN3); d.rectangle((1, 1, W - 2, H - 2), GREEN); d.line((1, 1, W - 2, 1), GREEN2); d.line((1, 1, 1, H - 2), GREEN2)
    d.rectangle((F, F, W - F - 1, H - F - 1), NAVY); d.line((F, F, W - F - 1, F), NAVY2); d.line((F, F, F, H - F - 1), NAVY2)
    d.line((W - F - 1, F, W - F - 1, H - F - 1), WHITE); d.line((F, H - F - 1, W - F - 1, H - F - 1), WHITE)
    for x in (F, W - F - 1):
        for y in (F, H - F - 1): rosette(im, x, y)
    c = lambda t, f, g: (W - width(t, f, g)) // 2
    write(im, 'PLACE', BIG, c('PLACE', BIG, 2), 13, 2); write(im, "DE L'", MID, c("DE L'", MID, 1), 30, 1)
    x = c('ETOILE', BIG, 2); write(im, 'ETOILE', BIG, x, 46, 2)
    for i, j in ((4, 0), (5, 0), (3, 1), (4, 1), (2, 2), (3, 2)): im.putpixel((x + i, 42 + j), WHITE)
    return im
def arch():
    H, half = 30, 44; im = Image.new('RGBA', (W, H)); cx = W / 2 - .5
    inside = lambda x, y, a, b, base: y <= base and ((x - cx) / a) ** 2 + ((y - base) / b) ** 2 <= 1
    for y in range(H):
        for x in range(W):
            if inside(x, y, half + .5, H - .5, H - 1):
                edge = not inside(x, y, half - .5, H - 1.5, H - 1)
                im.putpixel((x, y), GREEN3 if edge else GREEN)
    nav = lambda x, y: inside(x, y, half - 5, H - 8.5, H - 3)
    for y in range(H):
        for x in range(W):
            if nav(x, y): im.putpixel((x, y), WHITE if y == H - 3 or (not nav(x + 1, y) and y > H - 11) else NAVY)
    rosette(im, W // 2 - 1, 7); rosette(im, W // 2, 7)
    parts = [('8', 0), ('e', 1), ('.', 2), ('1', 0), ('6', 0), ('e', 1), ('.', 2), ('1', 0), ('7', 0), ('e', 1), (' ', 0), ('A', 0), ('r', 0), ('r', 0), ('t', 1)]
    x = (W - sum(len(SMALL[c][0]) + 1 + (2 if k == 2 else 0) for c, k in parts) + 1) // 2
    for c, k in parts:
        x += k == 2; write(im, c, SMALL, x, H - 13 + (0 if k == 0 else -2 if k == 1 else 0)); x += len(SMALL[c][0]) + 1 + (k == 2)
    return im
if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'public'
    arch().save(f'{out}/plaque-arch.png'); plate().save(f'{out}/plaque.png')
    if len(sys.argv) > 2:
        a, p = arch(), plate(); o = Image.new('RGBA', (W, a.height + p.height - 1), (163, 172, 82)); o.alpha_composite(p, (0, a.height - 1)); o.alpha_composite(a, (0, 0)); o.resize((o.width * 8, o.height * 8), 0).save(sys.argv[2])
