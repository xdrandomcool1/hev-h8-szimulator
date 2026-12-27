"""LEW MXA (M és P kocsi) geometriája GLB-be, három részletességgel, csúcsonkénti környezeti takarással.
Futtatás (Mac terminál, projektgyökér):  /opt/homebrew/bin/blender -b -P tools/blender/mxa.py
Kimenet: public/models/mxa.glb. Méretek: reference/ADATLAP.md 3. fejezet + src/vehicle/dims.ts; a nyílások helye a
2009-09-16_Budapest_HEV_R01.jpg (962) és a 2023-10-04_Budapest_M0_felüljáró_H8_HÉV_12.jpg kamerájának visszafejtéséből (B).
Kocsi kerete: X jobbra, Y fel (0 = sínkorona), -Z a kocsi eleje; origó a kocsi közepén."""
import sys, os, math, json, time
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); sys.path.insert(0, HERE)
from mxa_geo import Geo, rrect, off, bake_ao, write_glb, srgb
from mathutils import Vector
sin, cos, pi, ceil = math.sin, math.cos, math.pi, math.ceil
DEC = json.load(open(os.path.join(ROOT, 'src', 'vehicle', 'decals.json')))

# --- méretek (m)
HL = 17.81 / 2; W = 1.34; WI = 1.24; FLOOR = .825; SK = .43; B0 = 1.02; B1 = 1.60; EAVE = 2.955; ROOF = 3.30
FZ = -HL; RAKE = .089; ER = HL - .38            # ER: kocsivég (a kocsik közti hézag fele 0,38; B)
CABR = -7.35; CR = .10                            # fülke hátfala; homloksarok sugara
DW = 1.41; DT = 2.76                              # ajtónyílás szélesség, felső él
WW, WH, WP, WY = 1.0, 1.07, 1.135, 2.195          # utasablak kerete, osztása, közepe
M = dict(doors=[-6.355, -.105, 6.145], groups=[-3.23, 3.02], narrow=[ER - .78], front=FZ)
P = dict(doors=[-6.2, 0, 6.2], groups=[-3.1, 3.1], narrow=[-(ER - .78), ER - .78], front=-ER)
BOG, WB, WR = 4.9, 1.0, .35
# --- színek
GREEN = (1, 1, 1); WHITE = srgb(232, 229, 218); GREY = srgb(150, 157, 170); ALU = srgb(150, 154, 157); RUB = srgb(24, 24, 26); CREAM = srgb(222, 216, 198); CEIL = srgb(206, 209, 205)
CORN = srgb(158, 170, 174); BLUE = srgb(16, 92, 196); BROWN = srgb(74, 34, 20); BLACK = srgb(20, 20, 21); IRON = srgb(58, 52, 47); RUST = srgb(92, 62, 44); RED = srgb(150, 40, 30); LEGS = srgb(150, 152, 150); STEEL = srgb(150, 148, 144)
zf = lambda y: FZ + RAKE * max(0, y - B1)
# csontok (kocsinként 17)
BODY, CAB, BGA, BGB, WA1, WA2, WB1, WB2, DL0, DL1, DR0, DR1, PLA, PLB, PUA, PUB, PHD = range(17)

def paint(g, c=GREEN, rough=.38, metal=0.0, k=1.0):
    g.mat = 'solid'; g.col = tuple(v * k for v in c); g.paint = 0.0 if c is GREEN else 1.0; g.rough = rough; g.metal = metal

def decal(g, name, c, u, v, w, h):
    """matrica: közép, balról jobbra (u) és felfelé (v) mutató egységvektor"""
    x, y, pw, ph = DEC['r'][name]; T = (x / DEC['w'], 1 - (y + ph) / DEC['h'], (x + pw) / DEC['w'], 1 - y / DEC['h']); C, U, V = Vector(c), Vector(u) * w / 2, Vector(v) * h / 2
    m, col, pt, rot, inn = g.mat, g.col, g.paint, g.rough, g.metal; g.mat = 'decal'; g.col = (1, 1, 1); g.paint = 1; g.rough = .45; g.metal = 0
    g.quad(C - U - V, C + U - V, C + U + V, C - U + V, uv=T); g.mat, g.col, g.paint, g.rough, g.metal = m, col, pt, rot, inn
def side_decal(g, name, s, z, y, w, h, x=W + .003): decal(g, name, (s * x, y, z), (0, 0, -s), (0, 1, 0), w, h)
def end_decal(g, name, x, y, z, w, h, s=1): decal(g, name, (x, y, z), (s, 0, 0), (0, 1, 0), w, h) # s=1: +Z felé néz

# ================================================================ szekrény kívül
def roofprof(n=0):
    """tetőprofil fél keresztmetszet: (x, y)"""
    p = [(1.34, 2.985), (1.338, 3.03), (1.325, 3.07), (1.295, 3.11), (1.245, 3.145), (1.17, 3.175), (1.05, 3.202), (.85, 3.232), (.6, 3.262), (.3, 3.288), (0, 3.30)]
    return p if n == 0 else [p[i] for i in (0, 2, 4, 6, 8, 10)] if n == 1 else [p[i] for i in (0, 4, 10)]

def shell(g, C, isM):
    g.noao = 1; shell_(g, C, isM); g.noao = 0 # a külső lemezek nem kapnak csúcsonkénti AO-t
def shell_(g, C, isM):
    L = g.lod; zF = C['front']; seg = [3, 2, 1][L]
    doors = C['doors']; hd = DW / 2
    # --- oldalfal
    for s in (1, -1):
        g.mirror = s < 0
        cuts = [zF + (CR if isM else .03)] + [q for d in doors for q in (d - hd, d + hd)] + [ER - .03]
        for i in range(0, len(cuts), 2):
            a, b = cuts[i], cuts[i + 1]
            paint(g, k=.90); g.quad((W, SK, b), (W, SK, a), (W, .62, a), (W, .62, b), (1, 0, 0)); paint(g, k=.97); g.quad((W, .62, b), (W, .62, a), (W, .862, a), (W, .862, b), (1, 0, 0)); paint(g); g.quad((W, .862, b), (W, .862, a), (W, B0, a), (W, B0, b), (1, 0, 0))
            paint(g, WHITE); g.quad((W, B0, b), (W, B0, a), (W, B1, a), (W, B1, b), (1, 0, 0))
            if L == 0: paint(g, k=.35); g.quad((W + .0012, .858, b), (W + .0012, .858, a), (W + .0012, .863, a), (W + .0012, .863, b), (1, 0, 0))
        paint(g)
        o = [(cuts[0], B1)]
        for d in doors:
            r = .07; o += [(d - hd, B1)] + ([(d - hd + r - r * cos(t * pi / 2 / seg), DT - r + r * sin(t * pi / 2 / seg)) for t in range(seg + 1)] + [(d + hd - r + r * sin(t * pi / 2 / seg), DT - r + r * cos(t * pi / 2 / seg)) for t in range(seg + 1)] if L < 2 else [(d - hd, DT), (d + hd, DT)]) + [(d + hd, B1)]
        o += [(cuts[-1], B1), (cuts[-1], EAVE), ((zf(EAVE) + CR) if isM else cuts[0], EAVE)]
        holes = []
        for c in C['groups']:
            for k in (-1, 0, 1): holes.append(rrect(c + k * WP, WY, WW, WH, .13, seg))
        for z in C['narrow']: holes.append(rrect(z, 2.21, .54, .94, .16, seg))
        if isM: holes.append(rrect(-8.29, 2.215, .72, .98, .09, seg, .09))
        if L < 2: g.poly(o, [[(p[0], p[1]) for p in h] for h in holes], lambda a, b: (W, b, a), (1, 0, 0))
        else:
            g.poly(o, [], lambda a, b: (W, b, a), (1, 0, 0)); paint(g, srgb(34, 40, 44), .15)
            for h in holes:
                a0, a1, b0, b1 = min(p[0] for p in h), max(p[0] for p in h), min(p[1] for p in h), max(p[1] for p in h); g.quad((W + .01, b0, a1), (W + .01, b0, a0), (W + .01, b1, a0), (W + .01, b1, a1), (1, 0, 0))
        # --- ajtónyílás: káva, lábazat, lépcső
        for d in doors:
            if L < 2:
                paint(g, k=.8); x1 = 1.262 if L else 1.262
                e = [(d - hd, SK), (d - hd, DT - .07), (d - hd + .02, DT - .02), (d - hd + .07, DT), (d + hd - .07, DT), (d + hd - .02, DT - .02), (d + hd, DT - .07), (d + hd, SK)]
                for (a0, b0), (a1, b1) in zip(e, e[1:]):
                    n = (0, -(a1 - a0) * 1.0, (b1 - b0) * 1.0); g.quad((W, b0, a0), (W, b1, a1), (x1, b1, a1), (x1, b0, a0), n)
                paint(g, k=.72); g.quad((x1, SK, d + hd), (x1, SK, d - hd), (x1, FLOOR, d - hd), (x1, FLOOR, d + hd), (1, 0, 0))
                paint(g, ALU, .5, .6); g.box(1.27, FLOOR - .012, d, .13, .014, DW - .02, 'b')
                paint(g, k=.85); g.box(1.355, .452, d, .19, .02, DW - .05, 't' if L == 0 else '')
                if L == 0:
                    paint(g, srgb(96, 104, 98), .8, .3); g.quad((1.262, .474, d + .675), (1.45, .474, d + .675), (1.45, .474, d - .675), (1.262, .474, d - .675), (0, 1, 0))
                    paint(g, srgb(64, 70, 66), .8, .3)
                    for i in range(17): g.box(1.36, .474, d - .64 + i * .08, .17, .004, .012, 'bew')
                    paint(g, k=.8)
                    for q in (-.66, .66): g.box(1.33, .43, d + q, .15, .03, .02)
            else: paint(g, GREY, .5); g.quad((W + .005, .83, d + hd), (W + .005, .83, d - hd), (W + .005, DT, d - hd), (W + .005, DT, d + hd), (1, 0, 0)); paint(g, k=.6); g.quad((W, SK, d + hd), (W, SK, d - hd), (W, .83, d - hd), (W, .83, d + hd), (1, 0, 0)); paint(g, srgb(34, 40, 44), .15); [g.quad((W + .012, 1.76, d + q + .23), (W + .012, 1.76, d + q - .23), (W + .012, 2.68, d + q - .23), (W + .012, 2.68, d + q + .23), (1, 0, 0)) for q in (-.35, .35)]
        # --- ablakkeretek
        if L < 2:
            nz = (1, 0, 0); fn = lambda a, b, d: (W + d, b, a)
            for gi, c in enumerate(C['groups']):
                for k in (-1, 0, 1): window(g, c + k * WP, fn, nz, seg, (gi * 3 + k + (5 if s < 0 else 1) + (2 if isM else 0)) % 7)
            for z in C['narrow']:
                paint(g, RUB, .7); g.ring(rrect(z, 2.21, .54, .94, .16, seg), [(-.035, -.05), (-.03, .004), (.0, .008), (.012, 0)] if L == 0 else [(-.03, -.03), (.012, .004)], fn, nz); glass(g, off(rrect(z, 2.21, .54, .94, .16, seg), -.03), 1.305, .30)
            if isM:
                p = rrect(-8.29, 2.215, .72, .98, .09, seg); paint(g, RUB, .7); g.ring(p, [(-.04, -.06), (-.035, .006), (.0, .009), (.014, 0)] if L == 0 else [(-.03, -.03), (.014, .004)], fn, nz)
                ob = g.st(bone=CAB); glass(g, off(p, -.03), 1.30, .22); g.st(**ob)
                if L == 0: # lehúzható alsó ablak kerete
                    paint(g, ALU, .4, .6); z0, z1, y0, y1 = -8.29 - .315, -8.29 + .315, 1.765, 2.17; r = .07
                    pt = [(1.325, y0, z0), (1.325, y1 - r, z0)] + [(1.325, y1 - r + r * sin(t), z0 + r - r * cos(t)) for t in (.5, 1.07)] + [(1.325, y1, z0 + r), (1.325, y1, z1 - r)] + [(1.325, y1 - r + r * cos(t), z1 - r + r * sin(t)) for t in (.5, 1.07)] + [(1.325, y1 - r, z1), (1.325, y0, z1)]
                    g.tube(pt, .015, 6, closed=True)
        # --- jelzőoszlop (narancs, 2 vörös, kék)
        if L < 2:
            zS = -8.12 if isM else -(ER - .78); paint(g, BLACK, .5); yS = 2.715
            g.box(W + .02, yS, zS, .05, .235, .078, 'w', bev=.008)
            if L == 0: paint(g, WHITE, .6); g.box(W + .008, yS, zS + .062, .018, .235, .036, 'w')
            for i, (li, col) in enumerate(((5, srgb(30, 80, 220)), (4, srgb(210, 30, 20)), (4, srgb(210, 30, 20)), (3, srgb(255, 130, 20)))):
                g.mat = 'lamp'; g.lamp = li; g.col = col; g.paint = 1; g.rough = .3; g.metal = 0; g.box(W + .045, yS + .006 + i * .057, zS, .028, .052, .066, 'w', bev=.01)
        g.mirror = False
    # --- kocsivég(ek)
    for s in ((1,) if isM else (1, -1)):
        pr = roofprof(L); z = s * ER; k = .55
        paint(g, k=k); pts = [(-W + .03, SK), (W - .03, SK), (W, SK + .001)] + [(x, y) for x, y in pr] + [(-x, y) for x, y in reversed(pr[:-1])] + [(-W, SK + .001)]
        g.poly(pts, [], lambda a, b: (a, b, z), (0, 0, s))
        for q in (1, -1): # sarok
            for y0, y1, w in ((SK, B0, 0), (B0, B1, 1), (B1, EAVE + .03, 0)):
                paint(g, *((WHITE,) if w else (GREEN,))); g.quad((q * W, y0, s * (ER - .03)), (q * W, y1, s * (ER - .03)), (q * W, y1, z), (q * W, y0, z), (q, 0, 0))
        if L == 0: # kapaszkodók, zárt átjáróajtó körvonala, lefolyó
            paint(g, k=.45); g.box(0, .84, z + s * .006, .74, 2.02, .012, 'b')
            paint(g, k=.5); g.box(0, .9, z + s * .014, .62, 1.9, .01, 'b')
            paint(g, k=.8)
            for q in (1, -1): g.tube([(q * .52, 1.0, z), (q * .52, 1.0, z + s * .06), (q * .52, 2.1, z + s * .06), (q * .52, 2.1, z)], .012, 6)
            for y in (.55, 1.05, 1.55, 2.05, 2.55): g.tube([(.78, y, z), (.78, y, z + s * .07), (1.12, y, z + s * .07), (1.12, y, z)], .011, 4)
    # --- homlok
    if isM: front(g)
    # --- tető
    pr = roofprof(L); X = [(x, y) for x, y in pr] + [(-x, y) for x, y in reversed(pr[:-1])]; rows, Z = [], []
    if isM:
        fl = .24; st = {0: [0, .006, .02, .045, .08, .12, .17, .24], 1: [0, .03, .10, .24], 2: [0, .12, .24]}[L]
        for t in st:
            f = 1 if t >= fl else (1 - (1 - t / fl) ** 2.8) ** (1 / 2.0); xe = W - CR + math.sqrt(max(0, CR * CR - (CR - min(t, CR)) ** 2)); row = []
            for x, y in X: yy = 2.985 + (y - 2.985) * f; row.append((x * xe / W, yy, zf(2.985) + t))
            rows.append(row)
        rows += [[(x, y, z) for x, y in X] for z in ((-7.6, -6.6, 6.0) if L == 0 else (-6.6,))] + [[(x, y, ER) for x, y in X]]
    else: rows = [[(x, y, z) for x, y in X] for z in (-ER, 0, ER)]
    paint(g, rough=.5, k=.96); g.paint = 0.0
    nr = [[None] * len(X) for _ in rows]; ids = g.grid(rows, flip=False)
    q = g._p()
    for r in ids: # a tető normáljai felfelé/kifelé mutassanak
        for i in r:
            n = q['n'][i]; pz = q['p'][i]
            if n[1] < 0 or (n[1] < .2 and n[0] * pz[0] < 0): q['n'][i] = (-n[0], -n[1], -n[2])
    # a tetőközép kopottabb, szürkébb
    for r in ids:
        for j, i in enumerate(r):
            if abs(q['p'][i][0]) < 1.18 and (not isM or q['p'][i][2] > -7): q['c'][i] = (.78, .80, .78, .20)
    g.fill(ids)
    if L == 0:
        paint(g, k=.9); g.paint = .25
        for i in range(15): # keresztbordák
            z = -7.0 + i * 1.08; q = [(x, y + .004, z) for x, y in X[4:-4]]; g.tube(q, 0, prof=[(.004, .014), (.004, -.014), (-.006, 0)])
    # --- csatorna (esővető)
    paint(g, k=.62)
    path = [(W + .012, 2.968, ER)] if L < 2 else []
    if L < 2:
        if isM:
            c = CR + .012; zc = zf(2.968) + CR; path += [(W - CR + c * cos(t * pi / 2 / 4), 2.968, zc - c * sin(t * pi / 2 / 4)) for t in range(5)]; path += [(-x, y, z) for x, y, z in reversed(path)]
            g.tube(path, 0, prof=[(.016, .014), (.016, -.014), (-.012, -.014), (-.012, .014)])
        else:
            for s in (1, -1): g.tube([(s * (W + .012), 2.968, ER), (s * (W + .012), 2.968, -ER)], 0, prof=[(.016, .014), (.016, -.014), (-.012, -.014), (-.012, .014)])

def glass(g, path, x, alpha, fn=None, n=(1, 0, 0)):
    """üvegtábla (legyező); a szín: árnyalat, a 'paint' csatorna: átlátszatlanság"""
    o = (g.mat, g.col, g.paint, g.rough, g.metal); g.mat = 'glass'; g.col = srgb(120, 135, 135); g.paint = alpha; g.rough = .04; g.metal = 0
    f = fn or (lambda a, b: (x, b, a)); i = [g.v(f(*p), n, p) for p in path]
    for k in range(1, len(i) - 1): g.t(i[0], i[k], i[k + 1])
    g.mat, g.col, g.paint, g.rough, g.metal = o

def window(g, z, fn, nz, seg, var):
    """utasablak: alukeret, fix felső mező, felhúzható alsó szárny (var: mennyire van felhúzva)"""
    p = rrect(z, WY, WW, WH, .13, seg); paint(g, ALU, .42, .55)
    g.ring(p, [(-.04, -.055), (-.038, .006), (-.03, .014), (-.004, .014), (.004, 0)] if g.lod == 0 else [(-.036, -.03), (.004, .012)], fn, nz)
    glass(g, off(p, -.03), 1.30, .26)
    up = (0, .06, .20, .20, .42, .10, .22)[var]; y0 = WY - WH / 2 + .05 + up; y1 = y0 + .46; z0, z1 = z - WW / 2 + .055, z + WW / 2 - .055; r = .075; x = 1.318
    if g.lod: g.box(x, y1 - .02, z, .02, .035, z1 - z0, 'w'); g.box(x, y0, z, .02, .02, z1 - z0, 'w'); return
    pt = [(x, y0, z0), (x, y1 - r, z0)] + [(x, y1 - r + r * sin(t), z0 + r - r * cos(t)) for t in (.52, 1.05)] + [(x, y1, z0 + r), (x, y1, z1 - r)] + [(x, y1 - r + r * cos(t), z1 - r + r * sin(t)) for t in (.52, 1.05)] + [(x, y1 - r, z1), (x, y0, z1)]
    g.tube(pt, 0, prof=[(.012, .015), (-.012, .015), (-.012, -.015), (.012, -.015)], closed=True)
    g.box(x, y1 - .055, z, .018, .012, z1 - z0 - .02, 'w')

def front(g):
    L = g.lod; seg = [4, 2, 1][L]; xi = W - CR; n0 = (0, 0, -1); n1 = Vector((0, RAKE, -1)).normalized(); fu = lambda a, b: (a, b, zf(b))
    # alsó lemez a kapcsoló kivágásával
    paint(g, k=.93); r = .05; nx, ny = .57, .81
    g.poly([(-xi, SK), (-nx, SK), (-nx, ny - r), (-nx + r, ny), (nx - r, ny), (nx, ny - r), (nx, SK), (xi, SK), (xi, B0), (-xi, B0)], [], fu, n0)
    if L == 0:
        paint(g, k=.35); g.quad((-xi, .858, FZ - .0012), (xi, .858, FZ - .0012), (xi, .863, FZ - .0012), (-xi, .863, FZ - .0012), n0)
        paint(g, k=.5); e = [(-nx, SK), (-nx, ny - r), (-nx + r, ny), (nx - r, ny), (nx, ny - r), (nx, SK)]
        for (a0, b0), (a1, b1) in zip(e, e[1:]): g.quad((a0, b0, FZ), (a1, b1, FZ), (a1, b1, FZ + .05), (a0, b0, FZ + .05), (b1 - b0, -(a1 - a0), 0))
    paint(g, WHITE); g.quad((-xi, B0, FZ), (xi, B0, FZ), (xi, B1, FZ), (-xi, B1, FZ), n0)
    # felső lemez a szélvédővel
    scr = rrect(0, 2.17, 2.43, .92, .07, seg, .10); paint(g)
    if L < 2:
        g.poly([(-xi, B1), (xi, B1), (xi, EAVE + .03), (-xi, EAVE + .03)], [[(p[0], p[1]) for p in scr]], fu, n1)
    else: g.quad(fu(-xi, B1), fu(xi, B1), fu(xi, EAVE + .03), fu(-xi, EAVE + .03), n1); paint(g, srgb(48, 58, 66), .12); g.quad((-1.2, 1.72, zf(1.72) - .01), (1.2, 1.72, zf(1.72) - .01), (1.2, 2.62, zf(2.62) - .01), (-1.2, 2.62, zf(2.62) - .01), n1)
    # lekerekített sarkok
    for s in (1, -1):
        for y0, y1, w in ((SK, B0, 0), (B0, B1, 1), (B1, EAVE + .03, 0)):
            paint(g, *((WHITE,) if w else (GREEN,)), k=1 if y0 > SK else .95); m = [6, 3, 1][L]; rows = [[], []]; nr = [[], []]
            for i in range(m + 1):
                t = i / m * pi / 2
                for k, y in enumerate((y0, y1)): rows[k].append((s * (xi + CR * cos(t)), y, zf(y) + CR - CR * sin(t))); nr[k].append((s * cos(t), RAKE * sin(t) if y0 >= B1 else 0, -sin(t)))
            g.fill(g.grid(rows, nr, [[(p[2], p[1]) for p in r] for r in rows]))
    fn = lambda a, b, d: (a, b + RAKE * d, zf(b) - d); nz = n1
    # lámpák: házgyűrű + búra
    for s in (1, -1):
        for x, li, col in ((.79, 0, srgb(235, 238, 240)), (1.04, 1, srgb(150, 10, 12))):
            if L < 2:
                sg = [20, 10][L]; paint(g, srgb(214, 214, 208), .3, .35)
                g.facet([(.100, 0), (.098, .058), (.090, .066), (.082, .062)] if L == 0 else [(.1, 0), (.082, .06)], sg, 'z', (s * x, 1.32, FZ), -1)
                if L == 0: paint(g, srgb(120, 122, 124), .25, .8); g.lathe([(.080, .045), (.0815, .062)][::-1], sg, 'z', (s * x, 1.32, FZ), -1)
            g.mat = 'lamp'; g.lamp = li; g.col = col; g.paint = 1; g.rough = .12; g.metal = 0
            if L < 2: g.lathe([(.081, .046), (.06, .059), (.03, .066), (0, .068)] if L == 0 else [(.082, .05), (0, .06)], [20, 10][L], 'z', (s * x, 1.32, FZ), -1)
            else: g.quad((s * x - .07, 1.25, FZ - .01), (s * x + .07, 1.25, FZ - .01), (s * x + .07, 1.39, FZ - .01), (s * x - .07, 1.39, FZ - .01), n0)
    if L == 2: paint(g, WHITE, .5); g.quad((-.45, 2.72, zf(2.72) - .01), (.45, 2.72, zf(2.72) - .01), (.45, 2.88, zf(2.88) - .01), (-.45, 2.88, zf(2.88) - .01), n1); return
    # szélvédő: gumikeret, két osztó, üveg
    paint(g, RUB, .65)
    g.ring(scr, [(-.045, -.05), (-.04, .004), (-.02, .012), (.005, .012), (.018, 0)] if L == 0 else [(-.04, -.03), (.018, .008)], fn, nz)
    for x in (-.625, .625): g.quad(fn(x - .022, 1.72, .006), fn(x + .022, 1.72, .006), fn(x + .022, 2.62, .006), fn(x - .022, 2.62, .006), n1); (g.quad(fn(x - .022, 1.72, -.04), fn(x - .022, 1.72, .006), fn(x - .022, 2.62, .006), fn(x - .022, 2.62, -.04), (-1, 0, 0)), g.quad(fn(x + .022, 1.72, -.04), fn(x + .022, 1.72, .006), fn(x + .022, 2.62, .006), fn(x + .022, 2.62, -.04), (1, 0, 0))) if L == 0 else None
    ob = g.st(bone=CAB); glass(g, off(scr, -.03), 0, .20, lambda a, b: fn(a, b, -.012), n1); g.st(**ob)
    # viszonylatkijelző
    d = rrect(0, 2.8, .93, .185, .06, seg); paint(g, RUB, .6); g.ring(d, [(-.022, .008), (-.018, .02), (0, .02), (.012, 0)] if L == 0 else [(-.02, .006), (.012, .004)], fn, nz)
    oi = g.st(inn=1.0); decal(g, 'dest', fn(0, 2.8, .010), (1, 0, 0) if False else (-1, 0, 0), (0, 1, RAKE), .90, .160); g.st(**oi)
    decal(g, 'emblem', (0, 1.437, FZ - .006), (-1, 0, 0), (0, 1, 0), .80, .30); decal(g, 'numF', (0, 1.157, FZ - .004), (-1, 0, 0), (0, 1, 0), .32, .137)
    if L: paint(g, BLACK, .8); g.box(0, .30, FZ - .12, .5, .56, .4); return
    # zászlótartó fülek, kapaszkodó a kapcsoló felett
    paint(g, k=.55)
    for x in (-.9, .9): g.box(x, 2.765, zf(2.8) - .02, .022, .075, .05, 's'); g.box(x, 2.765, zf(2.8) - .05, .03, .02, .03)
    paint(g, k=.8); g.box(0, .90, FZ - .012, .11, .012, .03); g.box(-.03, .86, FZ - .012, .012, .07, .026); g.box(.03, .86, FZ - .012, .012, .07, .026)
    # ablaktörlő
    ob = g.st(bone=CAB) # fülkenézetben a fülkemodell a saját (mozgó) törlőjét rajzolja
    paint(g, BLACK, .5, .2); g.cyl((0, 1.625, zf(1.625)), (0, 1.625, zf(1.625) - .05), .022, .018, 10); g.box(0, 1.60, zf(1.6) - .012, .06, .05, .024)
    A = lambda t, d: (-.49 * t, 1.63 + .47 * t, zf(1.63 + .47 * t) - d)
    g.tube([A(0, .045), A(.25, .05), A(.8, .04)], .007, 5); g.tube([A(.12, .052), A(.55, .055), A(.78, .042)], .004, 4); g.tube([A(.32, .022), A(1.0, .022)], 0, prof=[(.014, .004), (-.014, .004), (-.014, -.004), (.014, -.004)]); g.tube([A(.45, .036), A(.7, .045), A(.92, .036)], .005, 4)
    g.st(**ob)
    # külső tükrök
    for s in (1, -1):
        g.mirror = s < 0; paint(g, BLACK, .45); c = (1.475, 2.14, -8.80)
        g.box(1.355, 2.20, -8.74, .03, .20, .035, bev=.006); g.tube([(1.36, 2.36, -8.74), (1.40, 2.33, -8.79), (1.45, 2.25, -8.795)], .009, 6); g.tube([(1.36, 2.21, -8.74), (1.42, 2.10, -8.775), (1.46, 2.12, -8.79)], .009, 6)
        g.box(c[0], 1.945, c[2] + .01, .165, .385, .05, 's', bev=.022); paint(g, srgb(150, 165, 175), .04, 1.0); g.quad((c[0] - .068, 1.965, c[2] + .036), (c[0] + .068, 1.965, c[2] + .036), (c[0] + .068, 2.31, c[2] + .036), (c[0] - .068, 2.31, c[2] + .036), (0, 0, 1))
        g.mirror = False
    coupler(g)

def coupler(g):
    """Scharfenberg-kapcsoló a fotókon látható fekete ponyvával"""
    paint(g, RUST, .75, .3); g.box(0, .56, FZ + .45, 1.02, .16, .10, bev=.01); g.box(0, .50, FZ + .30, .20, .20, .5, bev=.02); paint(g, RED, .7, .2); g.box(.30, .60, FZ + .20, .26, .13, .16, bev=.02); g.box(-.34, .63, FZ + .16, .12, .10, .12, bev=.02)
    paint(g, srgb(34, 33, 34), .62); rows = []; nr = []
    # ponyva: vízszintes gyűrűk, enyhén gyűrött
    lev = [(.893, .22, .17, -.10), (.878, .252, .215, -.11), (.82, .258, .232, -.12), (.74, .250, .225, -.13), (.66, .246, .222, -.14), (.57, .252, .235, -.15), (.48, .270, .245, -.14), (.40, .285, .235, -.12), (.31, .262, .19, -.08)]
    for j, (y, hx, hz, oz) in enumerate(lev):
        row = []
        for i in range(25):
            t = i / 24 * 2 * pi; c, s = cos(t), sin(t); e = .30; x = math.copysign(abs(c) ** e, c) * hx; z = math.copysign(abs(s) ** e, s) * hz; w = (.016 * sin(3 * t + j * .9) + .015 * sin(7 * t - j * 1.3) + .011 * sin(11 * t + j * 2.1)) * min(1, j / 2)
            row.append((x * (1 + w * 2.2), y + (.045 * sin(3 * t + 1) if j == 8 else .012 * sin(4 * t + j) if j > 3 else 0), FZ - .13 + oz + z * (1 + w * 2.2)))
        rows.append(row)
    ids = g.grid(rows, closed=True); q = g._p()
    for r in ids:
        for i in r:
            n, p = q['n'][i], q['p'][i]
            if n[0] * p[0] + n[2] * (p[2] - FZ + .25) + (.5 if p[1] > .885 and n[1] < 0 else 0) < 0: q['n'][i] = (-n[0], -n[1], -n[2])
    g.fill(ids); top = [(.895)]; ct = [g.v(p, (0, 1, 0)) for p in rows[0][:-1]]
    for k in range(1, len(ct) - 1): g.t(ct[0], ct[k], ct[k + 1])
    g.lathe([(.16, -.02), (.125, .02), (.095, .055), (.06, .10), (.03, .125), (0, .13)], 11, 'z', (.03, .59, FZ - .50), -1) # a kapcsolófej kúpja a ponyva alatt
    paint(g, RED, .55, .2); g.box(-.24, .40, FZ - .36, .10, .035, .09, bev=.01); g.tube([(.05, .34, FZ - .30), (.09, .22, FZ - .42), (.13, .19, FZ - .46)], .015, 6)
    paint(g, BLACK, .7)
    for x in (-.42, .42, .36): g.tube([(x, .72, FZ + .28), (x * .9, .52, FZ + .10), (x * .62, .46, FZ - .02), (x * .35, .55, FZ - .05)], .017, 6)

# ================================================================ ajtószárnyak
def doors(g, C):
    L = g.lod
    for s in (1, -1):
        g.mirror = s < 0
        for d in C['doors']:
            for q in (-1, 1):
                g.bone = (DR0 if s > 0 else DL0) + (0 if q < 0 else 1); w = .70; zc = d + q * .3525; y0, y1 = .84, 2.752; xo, xi_ = 1.316, 1.28; hc = zc - q * .012
                h = rrect(hc, 2.215, .505, .955, .075, [3, 1, 1][L], .10); O = [(zc - w / 2, y0), (zc + w / 2, y0), (zc + w / 2, y1), (zc - w / 2, y1)]; H = [[(p[0], p[1]) for p in h]]
                paint(g, GREY, .42); g.noao = 1; g.poly(O, H, lambda a, b: (xo, b, a), (1, 0, 0)); g.noao = 0; paint(g, srgb(168, 180, 186), .5); g.inn = 1; g.poly(O, H, lambda a, b: (xi_, b, a), (-1, 0, 0)); g.inn = 0
                paint(g, GREY, .5); g.quad((xo, y0, zc + w / 2), (xo, y1, zc + w / 2), (xi_, y1, zc + w / 2), (xi_, y0, zc + w / 2), (0, 0, 1)); g.quad((xo, y0, zc - w / 2), (xo, y1, zc - w / 2), (xi_, y1, zc - w / 2), (xi_, y0, zc - w / 2), (0, 0, -1)); g.quad((xo, y0, zc - w / 2), (xo, y0, zc + w / 2), (xi_, y0, zc + w / 2), (xi_, y0, zc - w / 2), (0, -1, 0))
                fo = lambda a, b, dd: (xo + dd, b, a); fi = lambda a, b, dd: (xi_ - dd, b, a)
                paint(g, RUB, .7); g.ring(h, [(-.02, -.018), (-.016, .004), (.0, .006), (.012, 0)] if L == 0 else [(-.018, -.01), (.012, .003)], fo, (1, 0, 0)); g.inn = 1; g.ring(h, [(-.02, -.018), (-.016, .005), (.012, .003)] if L == 0 else [(-.018, -.01), (.012, .003)], fi, (-1, 0, 0)); g.inn = 0
                glass(g, off(h, -.012), 1.298, .26)
                paint(g, RUB, .8); g.box((xo + xi_) / 2, y0, d + q * .006, xo - xi_ + .008, y1 - y0, .012)
                if L == 0:
                    paint(g, srgb(196, 198, 198), .35, .7); g.box(xo + .022, 1.12, d + q * .062, .016, .25, .022, bev=.004); g.box(xo + .008, 1.13, d + q * .062, .02, .03, .018); g.box(xo + .008, 1.33, d + q * .062, .02, .03, .018); g.box(xi_ - .02, 1.12, d + q * .062, .016, .25, .022, bev=.004)
                g.bone = BODY
        g.mirror = False
    for s in (1, -1):
        for d in C['doors']:
            for q in (-1, 1):
                g.bone = (DR0 if s > 0 else DL0) + (0 if q < 0 else 1); side_decal(g, 'leaf', s, d + q * .36, 1.635, .30, .03, 1.318)
                oi = g.st(inn=1.0); decal(g, 'red', (s * 1.277, 2.725, d + q * .35), (0, 0, s), (0, 1, 0), .11, .048); g.st(**oi); g.bone = BODY

# ================================================================ külső matricák
def outer_decals(g, C, isM):
    for s in (1, -1):
        for i, d in enumerate(C['doors']):
            for q in (-1, 1):
                if isM and i == 0 and q < 0 and False: continue
                side_decal(g, 'warn', s, d + q * .86, 1.675, .20, .083); side_decal(g, 'qr', s, d + q * .765, 1.29, .05, .204); side_decal(g, 'red', s, d + q * .765, 1.575, .085, .037)
        if isM:
            side_decal(g, 'side', s, -7.52, 2.20, .42, .46); side_decal(g, 'plate', s, -7.50, .66, .30, .18); side_decal(g, 'sig', s, -8.12 + .062, 2.832, .032, .23, W + .0185); side_decal(g, 'jack', s, -8.35, .50, .12, .04)
        else:
            side_decal(g, 'sideP', s, -7.17, 2.22, .30, .223); side_decal(g, 'icons', s, C['doors'][0] - .86, 1.31, .11, .23); side_decal(g, 'sig', s, -(ER - .78) + .062, 2.832, .032, .23, W + .0185)
        for z in ((-3.3, 1.0, 5.2) if isM else (-5.0, -1.1, 5.0)): side_decal(g, 'jack', s, z, .48, .12, .04)
        for z in ([ER] if isM else [ER, -ER]): decal(g, 'tiny', (s * .95 * (1 if z > 0 else 1), 1.72, z + math.copysign(.003, z)), (1 if z > 0 else -1, 0, 0), (0, 1, 0), .10, .045)

# ================================================================ tetőberendezés
def roof_gear(g, isM):
    L = g.lod; yr = lambda x: 3.30 - .075 * min(1, abs(x) / .85) ** 1.7
    if isM:
        z0, n = -7.35, 8; G = .72
        for s in (1, -1): # tartósínek a tető szélén
            g.mirror = s < 0; paint(g, k=.66); g.box(.90, 3.275, z0 + 4.25, .15, .035, 9.0); g.box(.985, 3.30, z0 + 4.25, .02, .06, 9.0)
            if L == 0:
                paint(g, k=.5)
                for i in range(16): g.box(.90, 3.215, z0 + i * .58 + .05, .05, .07, .06)
            g.mirror = False
        if L == 0: paint(g, k=.7); g.box(0, 3.33, z0 - .19, 1.9, .03, .16); g.box(0, 3.33, z0 + 8.65, 1.9, .03, .12)
        for i in range(n): # ellenállásszekrények
            z = z0 + .5 + i * 1.0
            if L == 0:
                for s in (1, -1):
                    paint(g, IRON, .8, .4); g.box(s * .30, 3.39, z, .50, .15, .84, 't'); paint(g, RUST, .85, .2)
                    for k in range(5): g.box(s * .30, 3.40, z - .34 + k * .17, .46, .15, .05, 'bew')
                paint(g, srgb(120, 124, 126), .5, .4); g.box(0, 3.565, z, 1.16, .018, .97, bev=.004)
                for s in (1, -1): g.box(s * .585, 3.50, z, .016, .08, .97, bev=.004)
                paint(g, srgb(90, 94, 96), .5, .4); g.box(0, 3.58, z + .485, 1.18, .016, .03); g.box(0, 3.583, z, .035, .012, .95)
                paint(g, srgb(196, 190, 176), .3)
                for s in (1, -1): g.cyl((s * .5, yr(.5) - .02, z + .47), (s * .5, 3.42, z + .47), .035, .028, 8)
            else: paint(g, srgb(96, 100, 102), .6, .3); g.box(0, 3.40, z, 1.18, .18, .97)
        # antennatartó
        if L < 2:
            paint(g, k=.75); g.box(.93, 3.285, -7.93, .16, .02, .56); g.box(.93, 3.18, -8.19, .16, .11, .03); g.box(.93, 3.18, -7.67, .16, .11, .03)
            paint(g, srgb(188, 188, 180), .5); g.cyl((.93, 3.30, -7.86), (.93, 3.60, -7.86), .036, .022, 10); g.box(.93, 3.295, -7.86, .09, .03, .09)
        if L == 0:
            paint(g, k=.7); g.box(-.93, 3.19, -7.6, .12, .06, .2, bev=.01); g.box(-.93, 3.19, -7.1, .10, .05, .1, bev=.01)
            # kábelcsatorna és járórács hátrafelé
            for s in (1, -1):
                g.mirror = s < 0; paint(g, k=.6); g.box(.62, 3.345, 5.0, .16, .02, 6.6)
                for i in range(12): g.box(.62, 3.25, 1.85 + i * .57, .13, .10, .03)
                for i in range(23): g.box(.62, 3.365, 1.8 + i * .29, .16, .01, .06, 'bew')
                g.mirror = False
            paint(g, k=.75)
            for x in (-.33, .33): g.tube([(x, 3.27, 6.3), (x, 3.42, 6.3), (x, 3.45, 6.33), (x, 3.45, 6.72), (x, 3.42, 6.75), (x, 3.27, 6.75)], .012, 6)
            g.box(.3, 3.28, 7.6, .22, .06, .22, bev=.01); paint(g, BLACK, .6); g.tube([(0, 3.32, 1.4), (0, 3.33, 4), (.05, 3.33, 8.3), (.05, 3.2, 8.6), (.05, 2.9, 8.7)], .022, 6)
    else:
        for z, up in ((-5.9, True), (3.6, False)): panto_base(g, z); (panto_static(g, z) if not up else None)
        if L == 0:
            for s in (1, -1):
                g.mirror = s < 0; paint(g, k=.62); g.box(.98, 3.30, .2, .17, .022, 15.4)
                for i in range(27): g.box(.98, 3.19, -7.4 + i * .585, .13, .115, .03, 'tb')
                for i in range(52): g.box(.98, 3.322, -7.45 + i * .296, .17, .01, .06, 'bew')
                g.mirror = False
            paint(g, BLACK, .6); g.tube([(.35, 3.62, -5.2), (.42, 3.42, -4.6), (.42, 3.36, -3.5), (.42, 3.36, 2.2), (.40, 3.5, 2.8)], .022, 6); g.tube([(0, 2.9, -8.7), (.1, 3.2, -8.6), (.1, 3.34, -8.2), (.35, 3.45, -7.0)], .022, 6); g.tube([(0, 2.9, 8.7), (.1, 3.2, 8.6), (.1, 3.34, 8.2), (.3, 3.40, 5.0)], .022, 6)
            paint(g, srgb(120, 122, 122), .5, .3); g.box(0, 3.30, -1.0, .5, .20, .7, bev=.02); g.box(0, 3.30, .4, .42, .14, .5, bev=.02)
            paint(g, srgb(110, 60, 46), .4)
            for z in (-3.5, -2.2, 1.4, 2.2): g.cyl((.42, 3.26, z), (.42, 3.345, z), .035, .03, 8)
        elif L == 1: paint(g, k=.62); g.box(.98, 3.21, .2, .17, .10, 15.4, 'b'); g.box(-.98, 3.21, .2, .17, .10, 15.4, 'b'); paint(g, srgb(120, 122, 122), .5, .3); g.box(0, 3.30, -.5, .5, .2, 1.4)

PY, PB, PL1, PL2, PH = 3.60, .42, 1.15, 1.45, .12   # áramszedő: csukló magassága, féltáv, alsó/felső kar, fej féltáv (C, fotóarány)
PANTO = dict(z=-5.9, y=PY, base=PB, l1=PL1, l2=PL2, head=PH, headTop=.085)
PCOL = srgb(98, 38, 32)
def panto_base(g, z):
    L = g.lod
    if L == 2: return
    paint(g, PCOL, .6, .2)
    for s in (1, -1): g.box(s * .50, 3.545, z, .05, .05, 1.7); g.box(0, 3.545, z + s * PB, 1.05, .05, .05); g.box(0, 3.545, z + s * .82, 1.05, .04, .04)
    paint(g, srgb(118, 60, 44), .35)
    if L == 0:
        for sx in (1, -1):
            for sz in (1, -1): g.facet([(.055, 0), (.055, .03), (.035, .035), (.05, .05), (.035, .065), (.05, .08), (.035, .095), (.05, .11), (.03, .14)], 10, 'y', (sx * .50, 3.40, z + sz * .72)); 
        paint(g, k=.6)
        for sz in (1, -1): g.box(0, 3.33, z + sz * .72, 1.3, .07, .08)
        paint(g, IRON, .6, .4); g.cyl((-.28, 3.63, z), (.28, 3.63, z), .05, seg=10); g.tube([(-.2, 3.66, z - .3), (-.2, 3.66, z + .3)], .02, 6)
def arm_low(g):
    """alsó kar a csukló körül, +Z irányban"""
    r = .022 if g.lod == 0 else .026; q = 6 if g.lod == 0 else 4
    for s in (1, -1): g.tube([(s * .50, 0, 0), (s * .47, 0, PL1)], r, q)
    g.tube([(-.5, 0, 0), (.5, 0, 0)], r, q); g.tube([(-.47, 0, PL1), (.47, 0, PL1)], r * .8, q)
def arm_up(g):
    r = .013 if g.lod == 0 else .018; q = 5 if g.lod == 0 else 3
    for s in (1, -1): g.tube([(s * .47, 0, 0), (s * .30, 0, PL2)], r, q)
    g.tube([(.47, 0, 0), (-.30, 0, PL2)], r * .8, q); g.tube([(-.47, 0, 0), (.30, 0, PL2)], r * .8, q)
def head(g):
    """fej: két csúszóbetét, lehajló szarvak; a helyi y=0 a felső karok csuklója"""
    q = 6 if g.lod == 0 else 4; paint(g, IRON, .5, .5); g.tube([(-.32, 0, -PH), (.32, 0, -PH)], .012, q); g.tube([(-.32, 0, PH), (.32, 0, PH)], .012, q)
    for z in (-.11, .11):
        p = [(-.80, -.14, z), (-.74, -.03, z), (-.68, .035, z), (-.58, .062, z), (-.3, .072, z), (0, .074, z), (.3, .072, z), (.58, .062, z), (.68, .035, z), (.74, -.03, z), (.80, -.14, z)]
        g.tube(p if g.lod == 0 else p[::2], 0, prof=[(.011, .022), (-.011, .022), (-.011, -.022), (.011, -.022)])
    if g.lod == 0:
        for s in (1, -1): g.tube([(s * .56, .06, -.11), (s * .56, .06, .11)], .008, 5); g.tube([(s * .30, 0, -PH), (s * .30, .05, -.05), (s * .30, .05, .05), (s * .30, 0, PH)], .010, 5)
def pose(th):
    """alsó kar szöge → (térd z, térd y, fej y, felső kar szöge)"""
    kz, ky = PB + PL1 * cos(th), PL1 * sin(th); dz = kz - PH; hy = ky + math.sqrt(max(0, PL2 ** 2 - dz ** 2)); return kz, ky, hy, math.atan2(hy - ky, -dz)
def panto_moving(g):
    if g.lod == 2: return
    g.noao = 1; paint(g, PCOL, .6, .2)
    for b, f in ((PLA, arm_low), (PLB, arm_low), (PUA, arm_up), (PUB, arm_up)): g.bone = b; paint(g, PCOL, .6, .2); f(g)
    g.bone = PHD; head(g); g.bone = BODY; g.noao = 0
def panto_static(g, z):
    """leeresztett áramszedő (a kocsi testéhez kötve)"""
    if g.lod == 2: return
    kz, ky, hy, a2 = pose(math.radians(3)); t = Geo(g.lod)
    def put(f, yaw, ang, oy, oz):
        t.parts = {}; f(t); q = t.parts['solid']; k = g._p() if g.mat == 'solid' else None; o = len(k['p']); ca, sa = cos(ang), sin(ang); e = 1 if yaw == 0 else -1
        def R(p): y, zz = p[1] * ca + p[2] * sa, -p[1] * sa + p[2] * ca; return (p[0], y, zz * e)
        for i in range(len(q['p'])):
            p = R(q['p'][i]); k['p'].append((p[0], p[1] + oy, p[2] + z + oz * e)); k['n'].append(R(q['n'][i])); k['uv'].append(q['uv'][i]); k['c'].append((*PCOL, 1) if f is not head else q['c'][i]); k['s'].append((.6, .2, 0, 1)); k['b'].append(0)
        I = q['i']
        for i in range(0, len(I), 3): g.t(o + I[i], o + I[i + 1], o + I[i + 2])
    g.mat = 'solid'
    for y in (0, 1): put(arm_low, y, math.radians(3), PY, PB); put(arm_up, y, a2, PY + ky, kz)
    put(head, 0, 0, PY + hy, 0)

# ================================================================ alváz, forgóvázak
def under(g, isM):
    L = g.lod
    if L == 2: paint(g, IRON, .9); g.box(0, .2, 0, 2.2, .6, 6.2, 't'); return
    paint(g, IRON, .9, .2); zF = (FZ if isM else -ER) + .25
    g.quad((-1.3, .80, zF), (1.3, .80, zF), (1.3, .80, ER - .05), (-1.3, .80, ER - .05), (0, -1, 0), sub=1.0)
    for s in (1, -1): g.quad((s * 1.325, SK, zF), (s * 1.325, SK, ER - .05), (s * 1.325, .80, ER - .05), (s * 1.325, .80, zF), (-s, 0, 0), sub=1.2); g.box(s * .52, .60, (zF + ER) / 2, .10, .2, ER - zF - .3, 't')
    if isM and L == 0: # ferde kábelek és homokoló, pályakotró
        paint(g, RUST, .85, .3); g.box(0, .20, FZ + .75, 1.9, .10, .05, bev=.01); [g.box(s * .82, .22, FZ + .72, .10, .36, .06, bev=.01) for s in (1, -1)]; paint(g, srgb(70, 62, 54), .85); [g.box(s * 1.0, .20, FZ + .45, .22, .15, .10, bev=.01) for s in (1, -1)]
    bx = [(-1.0, -2.0, .55, .95, .30), (-1.0, -.85, .55, .9, .26), (-1.0, .55, .55, 1.2, .22), (-1.0, 1.95, .5, 1.0, .30), (1.0, -1.7, .55, 1.4, .24), (1.0, .15, .5, .9, .30), (1.0, 1.75, .55, 1.3, .26)] if isM else [(-1.0, -1.2, .55, 1.3, .26), (1.0, -1.6, .55, .8, .30), (1.0, 1.1, .5, 1.5, .24)]
    for x, z, w, d, y in bx:
        paint(g, srgb(62, 64, 62), .8, .2); x *= .90; g.box(x, y, z, w, .78 - y, d, 't', bev=.015)
        if L == 0: paint(g, srgb(48, 50, 49), .8, .2); [g.box(x + math.copysign(w / 2 + .006, x), y + .08, z + k * d / 4, .012, .22, d / 2 - .06) for k in (-1, 1)]
    paint(g, srgb(70, 72, 70), .6, .3); sg = [14, 8][L]
    for x, z, l, r in (((.25, -1.4, 1.3, .17), (-.25, -1.4, 1.3, .17), (.1, 1.2, 1.0, .20)) if isM else ((-1.0, 1.5, 1.4, .18), (.2, 0, 1.4, .18))):
        prof = [(0, 0), (r * .6, .015), (r * .92, .05), (r, .10), (r, l - .10), (r * .92, l - .05), (r * .6, l - .015), (0, l)] if L == 0 else [(0, 0), (r, .06), (r, l - .06), (0, l)]
        g.lathe(prof, sg, 'z', (x, .50, z - l / 2))
    if L == 0:
        paint(g, BLACK, .7); [g.tube([(x, y, -3.4), (x, y, 3.4)], .014, 5) for x, y in ((.7, .62), (.62, .66), (-.62, .64), (-.7, .60))]
    # rövidkapcsolás a kocsivégen: vonórúd, tömlők, kábelek
    for s in ((1,) if isM else (1, -1)):
        paint(g, RUST, .8, .3); g.box(0, .52, s * (ER + .12), .12, .14, .52); g.box(0, .48, s * (ER + .30), .20, .22, .16, bev=.02)
        if L == 0:
            paint(g, BLACK, .7)
            for x, y in ((-.45, .60), (.38, .62), (.5, .66)): g.tube([(x, y, s * (ER - .05)), (x, y - .10, s * (ER + .15)), (x, y - .17, s * (ER + .38))], .02, 6)
            for x in (-.85, .85): g.tube([(x, 2.6, s * (ER)), (x, 2.45, s * (ER + .14)), (x, 2.36, s * (ER + .38))], .022, 6)

def bogie(g, zc, isM, bf, w1, w2):
    """forgóváz a saját keretében (origó: forgócsap a sínkorona szintjén); C: a rugózás és a keret alakja becslés"""
    L = g.lod; g.bone = bf
    if L == 2:
        paint(g, IRON, .9)
        for s in (1, -1): g.box(s * .78, .02, 0, .14, .62, 2.6)
        g.bone = BODY; return
    b = .02
    paint(g, srgb(96, 86, 76), .85, .25)
    for s in (1, -1):
        g.mirror = s < 0
        g.box(1.0, .50, 0, .13, .16, 1.30, bev=b); [g.box(1.0, .56, q * .98, .13, .13, .72, bev=b) for q in (1, -1)]
        for q in (1, -1): # tengelyágy, csavarrugók, kengyel
            paint(g, srgb(108, 96, 84), .8, .3); g.box(1.02, .235, q * WB, .19, .23, .24, bev=.03); g.cyl((1.10, .35, q * WB), (1.145, .35, q * WB), .085, .078, [14, 8][L])
            if L == 0:
                paint(g, srgb(120, 108, 94), .7, .3)
                for k in (-1, 1):
                    zz = q * WB + k * .20; h = [(1.02 + .05 * cos(t * pi / 3), .275 + t * .015, zz + .05 * sin(t * pi / 3)) for t in range(0, 19)]; g.tube(h, .012, 3); g.box(1.02, .245, zz, .14, .03, .14, bev=.008)
            paint(g, srgb(96, 86, 76), .85, .25)
        # középső rugózás (bölcső)
        for q in (1, -1): paint(g, BLACK, .8); g.cyl((.96, .40, q * .17), (.96, .56, q * .17), .10, seg=[12, 7][L]); paint(g, srgb(96, 86, 76), .85, .25)
        g.box(.98, .335, 0, .22, .07, .62, bev=b)
        if L == 0:
            paint(g, srgb(116, 106, 94), .7, .3); g.cyl((1.10, .36, -.42), (1.10, .68, -.42), .022, seg=8); g.cyl((1.10, .52, -.42), (1.10, .69, -.42), .034, seg=8); g.tube([(1.08, .30, -.95), (1.08, .27, 0), (1.08, .30, .95)], .012, 5)
            for q in (1, -1): paint(g, RUST, .8, .3); [g.box(.748, .24, q * WB + k * .375, .10, .26, .05, bev=.012) for k in (1, -1)]; g.tube([(.75, .52, q * WB - .37), (.75, .60, q * WB), (.75, .52, q * WB + .37)], .016, 5) # féktuskók
        paint(g, srgb(96, 86, 76), .85, .25); g.mirror = False
    g.box(0, .44, 0, 2.0, .14, .34, bev=b); [g.box(0, .50, q * .42, 2.0, .08, .10) for q in (1, -1)]
    if isM:
        for q in (1, -1): paint(g, srgb(50, 52, 50), .75, .3); g.cyl((-.42, .36, q * .60), (.42, .36, q * .60), .21, seg=[14, 8][L]); g.box(.50, .20, q * .80, .14, .32, .50, bev=.03)
    for bn, q in ((w1, -1), (w2, 1)):
        g.bone = bn; g.rot = 0; wheelset(g)
    g.bone = BODY

def wheelset(g):
    """kerékpár a tengely közepe körül (y=0 a tengely)"""
    L = g.lod; sg = [22, 12][L]
    for s in (1, -1):
        paint(g, STEEL, .28, .9)
        # futófelület: sugár 0,350 m az x = ±0,75 síkban, nyomkarima belül
        g.facet([(.378, .684), (.378, .698), (.356, .716), (WR + .0005, .735), (WR, .75), (WR - .002, .815)] if L == 0 else [(.378, .69), (WR, .73), (WR, .815)], sg, 'x', (0, 0, 0), s)
        paint(g, srgb(126, 114, 102), .6, .4); g.facet([(WR - .002, .815), (.31, .815), (.30, .795), (.14, .778), (.11, .83), (.09, .835), (0, .835)] if L == 0 else [(WR, .815), (0, .80)], sg, 'x', (0, 0, 0), s)
        paint(g, IRON, .8, .3); g.facet([(0, .66), (.12, .66), (.30, .70), (.378, .684)] if L == 0 else [(0, .68), (.378, .69)], sg, 'x', (0, 0, 0), s)
        if L == 0: # furatok a tárcsán: a forgás látszódjon
            paint(g, BLACK, .9)
            for k in range(6): t = k * pi / 3; g.cyl((s * .780, .215 * cos(t), .215 * sin(t)), (s * .797, .215 * cos(t), .215 * sin(t)), .036, seg=6)
    paint(g, IRON, .7, .4); g.cyl((-.95, 0, 0), (.95, 0, 0), .07, seg=[10, 6][L], caps=False)

# ================================================================ utastér
SEAT_Y, AISLE = 1.265, .345
def saloon(g, C, isM):
    from mxa_saloon import build
    build(g, C, isM, sys.modules[__name__])

# ================================================================ árnyékvető
def shadow(g, C, isM):
    """egyszerű árnyékvető: falvastagság közepén, ablaknyílásokkal, hogy a nap besüssön"""
    zF = (FZ + .06) if isM else -ER + .05; zE = ER - .05; x = 1.29; g.mat = 'shadow'; g.paint = 1
    for s in (1, -1):
        g.mirror = s < 0; o = [(zF, .47)]
        for d in C['doors']: o += [(d - .7, .47), (d - .7, DT), (d + .7, DT), (d + .7, .47)]
        o += [(zE, .47), (zE, 3.0), (zF + (.1 if isM else 0), 3.0)]
        H = [[(z - .46, 1.70), (z + .46, 1.70), (z + .46, 2.69), (z - .46, 2.69)] for c in C['groups'] for z in (c - WP, c, c + WP)] + [[(z - .23, 1.78), (z + .23, 1.78), (z + .23, 2.64), (z - .23, 2.64)] for z in C['narrow']] + ([[(-8.61, 1.77), (-7.97, 1.77), (-7.97, 2.66), (-8.61, 2.66)]] if isM else [])
        g.poly(o, H, lambda a, b: (x, b, a), (1, 0, 0))
        for d in C['doors']:
            for q in (-1, 1): g.bone = (DR0 if s > 0 else DL0) + (0 if q < 0 else 1); z = d + q * .3525; g.poly([(z - .35, .84), (z + .35, .84), (z + .35, 2.75), (z - .35, 2.75)], [[(z - .23, 1.76), (z + .23, 1.76), (z + .23, 2.67), (z - .23, 2.67)]], lambda a, b: (1.298, b, a), (1, 0, 0)); g.bone = BODY
        g.quad((x, 3.0, zF), (x, 3.0, zE), (1.1, 3.17, zE), (1.1, 3.17, zF + .1), (1, 1, 0)); g.quad((1.1, 3.17, zF + .1), (1.1, 3.17, zE), (0, 3.28, zE), (0, 3.28, zF + .1), (0, 1, 0)); g.mirror = False
    g.quad((-x, .79, zF), (x, .79, zF), (x, .79, zE), (-x, .79, zE), (0, -1, 0)); g.poly([(-x, .47), (x, .47), (x, 3.0), (0, 3.28), (-x, 3.0)], [], lambda a, b: (a, b, zE), (0, 0, 1))
    if isM: g.poly([(-x, .47), (x, .47), (x, 3.0), (0, 3.25), (-x, 3.0)], [[(-1.17, 1.76), (1.17, 1.76), (1.17, 2.58), (-1.17, 2.58)]], lambda a, b: (a, b, zf(b) + .05), (0, 0, -1)); g.box(0, 3.37, -3.35, 1.18, .13, 8.0, 'b')
    else: g.poly([(-x, .47), (x, .47), (x, 3.0), (0, 3.28), (-x, 3.0)], [], lambda a, b: (a, b, zF), (0, 0, -1))
    g.box(0, .25, 0, 2.0, .5, 5.0, 't')
    for b in (BGA, BGB):
        g.bone = b
        for s in (1, -1): g.box(s * .78, .03, WB, .13, .62, .55); g.box(s * .78, .03, -WB, .13, .62, .55); g.box(s * 1.0, .45, 0, .13, .2, 2.4)
    g.bone = BODY

# ================================================================ összeállítás
def car(lod, isM):
    C = M if isM else P; g = Geo(lod); shell(g, C, isM)
    if lod < 2: doors(g, C); outer_decals(g, C, isM)
    roof_gear(g, isM); under(g, isM); saloon(g, C, isM)
    if not isM: panto_moving(g)
    return g
def bogies(lod, isM):
    """a forgóvázak saját (csont) keretben készülnek"""
    g = Geo(lod); bogie(g, 0, isM, BGA, WA1, WA2); return g
def copy_bogie(dst, src, shift):
    for m, q in src.parts.items():
        d = dst.parts.setdefault(m, dict(p=[], n=[], uv=[], c=[], s=[], b=[], i=[])); o = len(d['p'])
        for k in ('p', 'n', 'uv', 'c', 's'): d[k] += q[k]
        d['b'] += [{BGA: BGB, WA1: WB1, WA2: WB2}[b] if shift else b for b in q['b']]; d['i'] += [i + o for i in q['i']]

def main():
    t0 = time.time(); out = {}
    for lod in (0, 1, 2):
        for isM in (True, False):
            g = car(lod, isM); bg = bogies(lod, isM); name = 'MP'[0 if isM else 1] + str(lod)
            if lod < 2:
                # AO: a forgóváz a helyére tolva takar és takarásban van
                occ = [g]; tmp = []
                for z in (-BOG, BOG):
                    t = Geo(lod); copy_bogie(t, bg, False)
                    for q in t.parts.values(): q['p'] = [(p[0], p[1] + (WR if b in (WA1, WA2) else 0), p[2] + z + ({WA1: -WB, WA2: WB}.get(b, 0))) for p, b in zip(q['p'], q['b'])]
                    tmp.append(t)
                n = bake_ao([g, tmp[0]], [g, *tmp], rays=36 if lod == 0 else 24)
                for m, q in bg.parts.items(): q['c'] = tmp[0].parts[m]['c']
                print(name, 'AO-pontok', n, round(time.time() - t0, 1), 's', flush=True)
            copy_bogie(g, bg, False); copy_bogie(g, bg, True); out[name] = g
            print(name, {m: len(q['i']) // 3 for m, q in g.parts.items()}, 'összesen', sum(len(q['i']) for q in g.parts.values()) // 3, flush=True)
    for isM in (True, False): g = Geo(1); shadow(g, M if isM else P, isM); out['MP'[0 if isM else 1] + 's'] = g
    extras = dict(panto=PANTO, bogie=BOG, wheelbase=WB * 2, wheelRadius=WR, doorTravel=.66, end=ER, doorsM=M['doors'], doorsP=P['doors'])
    n = write_glb(os.path.join(ROOT, 'public', 'models', 'mxa.glb'), out, extras); print('GLB', round(n / 1e6, 2), 'MB', round(time.time() - t0, 1), 's')
if __name__ == '__main__': main()
