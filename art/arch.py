"""The arch, seen square on from the Champs-Élysées side, at 3 px per metre across and 2 px per metre up.
Size (44.82 x 49.54 x 22.21 m, main vault 14.62 x 29.19 m) and every band height are measured, the latter on a frontal photo:
commons.wikimedia.org/wiki/File:Arc_de_Triomphe_-_Août_2026.jpg. The roof follows IGN's 2018 aerial photo."""
from PIL import Image, ImageDraw
from palette import PAL, rgb
WD, HT, DP, OV = 134, 99, 50, 6     # front width, height, roof depth, and how far the big cornice sticks out
im = Image.new('RGBA', (WD + 2 * OV, HT + DP + 4), (0, 0, 0, 0)); g = ImageDraw.Draw(im)
L, T = OV, DP + 4; B = T + HT - 1
C = lambda n: rgb(PAL[n]) + (255,)
def box(x0, y0, x1, y1, c): g.rectangle([L + x0, B - y1, L + x1, B - y0], fill=C(c))   # y counts up from the ground
def row(y, x0, x1, c): box(x0, y, x1, y, c)
def dot(x, y, c): im.putpixel((L + x, B - y), C(c))
def art(x, y, rows, key):                                  # x, y = top left corner
    for j, r in enumerate(rows):
        for i, ch in enumerate(r):
            if ch in key: dot(x + i, y - j, key[ch])
K = {'1': 'st1', '2': 'st2', '3': 'st3', '4': 'st4', '5': 'st5', '6': 'st6'}
def group(x, y, rows):                                     # sculpture stands out from the wall: deep creases, and a shadow thrown to its left
    for j, r in enumerate(rows):
        for i, ch in enumerate(r):
            if ch != '.':
                for k in (1, 2): dot(x + i - k, y - j, 'st4')
    art(x, y, rows, {'1': 'st1', '2': 'st3', '4': 'st5'})
side = lambda x, m: WD - 1 - x if m else x

box(0, 0, WD - 1, HT - 1, 'st2')
for y in range(6, 64, 4):                                  # stone courses, barely there
    for x in range((y // 4 % 2) * 5 + 2, WD, 10): box(x, y, min(WD - 1, x + 3), y, 'st1')

# ---- main vault: from this high we look down through it, onto a shaded floor and the square behind
vx0, vx1, vh = 45, 88, 58; rad = (vx1 - vx0 + 1) / 2; mid = (vx0 + vx1) / 2
def inside(x, y, grow=0):
    top = vh - rad
    return vx0 - grow <= x <= vx1 + grow and (y <= top or (x - mid) ** 2 + (y - top) ** 2 < (rad + grow) ** 2)
box(38, 41, 95, 65, 'st3')                                 # framed panel around the arch, with a flying figure in each corner
for x, y0, y1 in ((38, 44, 65), (95, 44, 65)): box(x, y0, x, y1, 'st1')
row(65, 38, 95, 'st1')
left = ['..1...11............', '.121.1221..11.......', '.1411221.1221.......', '..412221221.........', '..1.1422241.........', '.12.4122141.........', '..1..42214..........', '.....1421...........', '....1241............', '...1241.............', '...141..............', '..141...............', '..11................']
art(40, 63, left, K); art(93 - 19, 63, [r[::-1] for r in left], K)
for x in range(38, 96):
    for y in range(40, 66):
        if inside(x, y, 5) and not inside(x, y, 1): dot(x, y, 'st1' if inside(x, y, 5) and not inside(x, y, 4) else 'st2' if inside(x, y, 3) and not inside(x, y, 2) else 'st4' if (x + y) % 2 and inside(x, y, 4) and not inside(x, y, 3) else 'st3')
        elif inside(x, y, 1) and not inside(x, y): dot(x, y, 'st5')
for x in range(vx0, vx1 + 1):
    for y in range(0, vh + 1):
        if not inside(x, y): continue
        if y >= 46: c = 'st7' if inside(x, y) and not inside(x, y + 3) else 'P'
        elif x - vx0 < 2 or vx1 - x < 2: c = 'st7'
        else:
            c = 'st6' if y % 8 == 0 or (x - vx0 + (y // 8 % 2) * 7) % 14 == 0 else 'st5'
            if y < 26 and x > 62 + y: c = 'st3' if c == 'st5' else 'st4'    # the morning sun reaches in from the right
        im.putpixel((L + x, B - y), rgb(PAL['plaza'][1]) + (255,) if c == 'P' else C(c))
box(61, 25, 72, 29, 'st7'); box(62, 26, 71, 28, 'st4'); box(63, 27, 70, 27, 'st6')     # the tomb of the unknown soldier
box(66, 28, 67, 30, 'gl1'); dot(66, 31, 'br1')                                         # and its flame
box(65, 57, 68, 65, 'st1'); box(65, 57, 65, 65, 'st3'); box(68, 57, 68, 64, 'st4'); row(57, 65, 68, 'st5')   # keystone

# ---- piers
for m in (0, 1):
    a = lambda x0, y0, x1, y1, c: box(min(side(x0, m), side(x1, m)), y0, max(side(x0, m), side(x1, m)), y1, c)
    a(0, 0, 43, 2, 'st3'); a(0, 0, 43, 0, 'st5'); a(0, 3, 43, 3, 'st1')                # plinth
    a(0, 11, 40, 11, 'st4'); a(0, 12, 40, 12, 'st1')                                   # string course at pedestal height
    a(42, 4, 43, 40, 'st1'); a(41, 4, 41, 40, 'st4')                                   # the corner of the vault
    x0 = 9 if m == 0 else 102
    box(x0, 3, x0 + 22, 11, 'st2'); box(x0, 3, x0, 11, 'st4'); box(x0 - 1, 12, x0 + 23, 13, 'st1'); row(11, x0, x0 + 22, 'st4'); row(3, x0, x0 + 22, 'st3'); box(x0 - 2, 2, x0 - 1, 11, 'st4')
    a(-2, 41, 43, 41, 'st4'); a(0, 40, 41, 40, 'st3'); a(0, 42, 42, 42, 'st3'); a(-2, 44, 43, 45, 'st1'); a(-2, 43, 43, 43, 'st2')   # impost band
    for x in range(1, 41, 2): dot(side(x, m), 42, 'st1')
    a(4, 48, 35, 61, 'st1'); a(5, 49, 34, 60, 'st4'); a(6, 50, 33, 59, 'st3'); a(7, 50, 32, 58, 'st5')       # relief, double frame
# Left relief: the battle of Aboukir. Right relief: the funeral of General Marceau.
art(7, 58, ['....1.......1.....1.......', '..1.21..1..121..1.21..1...', '.12112.121.1221.21121121..', '.2112212211221121122121221', '12142112421142112421421124', '.4214214241421424142142142', '12421142142142114214211421', '4.42.4.2.4.42.4.42.4.4.2.4', '44444444444444444444444444'], K)
art(101, 58, ['..1....1...1..1....1...1..', '.121..121.121.21..121.121.', '.121.11211121122111211121.', '.424.12211222222112214.421', '.121.22222222222222224.121', '1421.4211222222112214.1421', '.424.42142144421421424.424', '.4.4.42.42.4.4.42.42.4.4.4', '44444444444444444444444444'], K)
# Left group: the Triumph of 1810. Napoleon stands crowned, a trumpeting figure above him.
group(10, 37, ['.......4411........', '.....4411221144....', '..1144221122114421.', '.12114121121142114.', '4111111211114211441', '.44411221221411144.', '..4122112211442111.', '.41221122144.44114.', '.4411222114...4114.', '...44411144.44441..', '....4412144.141....',
                '.141.41214412114...', '.1214122214212144..', '.4214212224122142..', '.4.21212224122144..', '.14421212212422142.', '.12142212212421241.', '41214212212142142..', '42142121212142124..', '42121421142142114..', '41212412141421242..', '4214244.1.42142142.', '.442144.4.44214214.', '4444444444444444444'])
# Right group: the Departure of 1792, "La Marseillaise". The winged figure points the way with her sword.
group(101, 39, ['...........411......1..', '..........4112.....14..', '.........41121.11..12..', '...14.4..4121.1214121..', '..1421414121.4121.21144', '..4142142112.4112.1221.4'[:23], '...41421421.421112212214', '.1111.1142114111221122114'[:23], '4...4111111111122112214.', '.....44.4211111221122144', '......441421122112211144', '....4.142.412221122144..',
                 '....14.421.4411221444...', '...1214.121.4124.114....', '...1214142114121.12144..', '..42114212114121412124..', '..4214421121421142121 4.'.replace(' ', ''), '.42112142112142114212 4.'.replace(' ', ''), '.1424211421121421421214.', '...421421421421142142 4.'.replace(' ', ''), '...4214.42.4214.4214214.', '...421..42..421..421214.', '...4214.421..42..421424.', '...21...142..12..4212 4.'.replace(' ', ''), '.4444444444444444444444.'])

# ---- entablature: string, frieze of marching soldiers, dentils, the big cornice
box(0, 64, 37, 65, 'st2'); box(96, 64, WD - 1, 65, 'st2'); row(66, 0, WD - 1, 'st4'); row(67, -1, WD, 'st1')
box(0, 68, WD - 1, 73, 'st4')
for x in range(1, WD - 1):
    k, h = x % 3, (4, 5, 4, 5, 5, 3, 4)[(x // 3) % 7]
    if k < 2:
        for y in range(68, 68 + h): dot(x, y, 'st1' if k == 0 and y > 69 else 'st2' if y > 68 else 'st3')
row(74, -1, WD, 'st2')
for x in range(-2, WD + 2): box(x, 75, x, 76, 'st1' if x % 4 < 2 else 'st5')
row(77, -4, WD + 3, 'st5'); box(-5, 78, WD + 4, 80, 'st1'); row(78, -5, WD + 4, 'st3'); row(81, -4, WD + 3, 'st2'); row(82, -2, WD + 1, 'st4')
for x in range(1, WD, 12): box(x, 80, x + 1, 81, 'st4')    # lion heads on the cornice
# ---- attic: eleven round shields on this side, each between two upright swords
box(0, 83, WD - 1, 92, 'st2'); row(83, -1, WD, 'st1'); row(84, 0, WD - 1, 'st4')
for i in range(12):
    x = 1 + i * 12 - (i > 5) * 0
    if x < WD - 2: box(x, 85, min(WD - 1, x + 2), 92, 'st1'); dot(x + 1, 90, 'st5'); box(x + 1, 86, x + 1, 89, 'st4')
for i in range(11):
    x = 5 + i * 12
    art(x, 91, ['.111.', '12224', '12324', '12224', '.444.'], K)
row(93, 0, WD - 1, 'st4'); box(-2, 94, WD + 1, 95, 'st1'); row(94, -2, WD + 1, 'st3')
for x in range(WD):                                        # crest of palms and masks
    k = x % 12
    box(x, 96, x, 96, 'st2'); dot(x, 97, 'st1' if x % 2 else 'st4')
    if k in (1, 2, 3): dot(x, 98, 'st1'); dot(x, 97, 'st3' if k == 2 else 'st1')

# ---- roof: terrace around a raised stone platform with a shallow round dome
y0 = T - DP
g.rectangle([L, y0, L + WD - 1, T - 1], fill=C('st3'))
g.rectangle([L, y0, L + WD - 1, y0 + 1], fill=C('st1')); g.line([L + 1, y0 + 2, L + WD - 2, y0 + 2], fill=C('st5')); g.line([L, y0, L, T - 1], fill=C('st1')); g.line([L + 1, y0 + 2, L + 1, T - 1], fill=C('st4')); g.line([L + WD - 1, y0, L + WD - 1, T - 1], fill=C('st1')); g.line([L + WD - 2, y0 + 3, L + WD - 2, T - 1], fill=C('st2'))
for x in range(L + 2, L + WD - 2, 2): im.putpixel((x, T - 1), C('zn4')); im.putpixel((x, T - 2), C('zn1'))   # the railing
for y in range(y0 + 7, T - 3, 8): g.line([L + 3, y, L + 10, y], fill=C('st4')); g.line([L + WD - 11, y, L + WD - 4, y], fill=C('st4'))
g.polygon([(L + 9, y0 + 5), (L + 119, y0 + 5), (L + 122, y0 + 8), (L + 122, y0 + 36), (L + 9, y0 + 36)], fill=C('st5'))    # its shadow, up and to the left
g.rectangle([L + 12, y0 + 8, L + 121, y0 + 34], fill=C('st2')); g.rectangle([L + 12, y0 + 35, L + 121, y0 + 39], fill=C('st1')); g.line([L + 12, y0 + 34, L + 121, y0 + 34], fill=C('st4')); g.line([L + 12, y0 + 40, L + 121, y0 + 40], fill=C('st4'))
for x in range(L + 20, L + 118, 14): g.line([x, y0 + 36, x, y0 + 39], fill=C('st3'))
g.rectangle([L + 15, y0 + 10, L + 118, y0 + 32], outline=C('st3'))
g.ellipse([L + 46, y0 + 9, L + 87, y0 + 32], fill=C('st4')); g.ellipse([L + 47, y0 + 10, L + 88, y0 + 33], fill=C('st1')); g.ellipse([L + 50, y0 + 11, L + 84, y0 + 30], fill=C('st2')); g.ellipse([L + 56, y0 + 13, L + 84, y0 + 29], fill=C('st1'))
g.ellipse([L + 64, y0 + 18, L + 71, y0 + 22], fill=C('st3')); im.putpixel((L + 67, y0 + 20), C('st5')); im.putpixel((L + 68, y0 + 20), C('st5'))
for x, y in ((22, 14), (100, 14), (108, 26), (28, 26)): g.rectangle([L + x, y0 + y, L + x + 5, y0 + y + 3], fill=C('st6')); g.line([L + x, y0 + y + 4, L + x + 5, y0 + y + 4], fill=C('st1'))
for i, (x, y) in enumerate([(5, 14), (6, 30), (14, 45), (21, 44), (37, 45), (49, 44), (63, 45), (83, 44), (88, 45), (104, 45), (112, 44), (127, 41), (126, 22), (127, 12)]):  # visitors
    c = ('bu2', 'rd2', 'bk2', 'wh2', 'gn2')[i % 5]; im.putpixel((L + x, y0 + y), C(c)); im.putpixel((L + x, y0 + y - 1), C(c)); im.putpixel((L + x, y0 + y - 2), C('skin')); im.putpixel((L + x - 1, y0 + y - 1), C('st5'))
X0, Y0 = 640 - WD // 2 - L, 445 - B
if __name__ == '__main__':
    im.save('layers/arch.png'); print(im.size, 'at', X0, Y0)
