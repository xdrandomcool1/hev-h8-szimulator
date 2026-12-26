"""Az MXA utastere és a kívülről látszó egyszerű fülkebelső. A 2023-09-29_H8_HÉV_utastér.jpg és a Csömöri HÉV belső 1–8 képek alapján (B),
az ülésosztás az ADATLAP szerint 1462 mm. A fülkebelső a CAB csonthoz kötött: fülkenézetben a TrainView elrejti."""
import math
from mxa_geo import rrect, off, srgb
sin, cos, pi = math.sin, math.cos, math.pi
PITCH = 1.462; PO = .93          # ülésosztás; válaszfal távolsága az ajtó közepétől
WI = 1.24; FL = .825; YC = 2.72  # belső félszélesség, padló, párkány alja
AI = .345                        # folyosó félszélessége

def build(g, C, isM, K):
    L = g.lod
    if L == 2: return
    g.inn = 1.0; za = K.CABR if isM else -(K.ER - .07); zb = K.ER - .07; S = .34 if L == 0 else 0
    # padló
    m = g.mat; g.mat = 'floor'; g.col = (1, 1, 1); g.paint = 1; g.rough = .8; g.metal = 0
    for a, b in ((-1.24, -.4), (-.4, .4), (.4, 1.24)): g.quad((a, FL, zb), (b, FL, zb), (b, FL, za), (a, FL, za), (0, 1, 0), (a, -zb, b, -za), sub=S)
    walls(g, C, isM, K, za, zb, S); ceiling(g, C, za, zb, L); seats(g, C, isM, K, zb, L)
    endwall(g, zb, -1, L, K); bulkhead(g, K, L) if isM else endwall(g, za, 1, L, K)
    for i, d in enumerate(C['doors']):
        for q in (-1, 1):
            if isM and i == 0 and q < 0: continue
            for s in (1, -1): partition(g, s, d + q * PO, q, L, K)
        if L == 0: vestibule(g, d, K)
    if isM: g.bone = K.CAB; cab(g, K, L); g.bone = K.BODY
    g.inn = 0.0

def walls(g, C, isM, K, za, zb, S):
    L = g.lod; hd = K.DW / 2 - .02; seg = 3 if L == 0 else 2; ds = C['doors']
    for s in (1, -1):
        g.mirror = s < 0; cuts = [za] + [q for d in ds for q in (d - hd, d + hd)] + [zb]
        for i in range(0, len(cuts), 2):
            K.paint(g, K.CREAM, .5); g.quad((WI, FL, cuts[i]), (WI, FL, cuts[i + 1]), (WI, 1.6, cuts[i + 1]), (WI, 1.6, cuts[i]), (-1, 0, 0), sub=S)
            if L == 0: K.paint(g, K.BROWN, .4); g.box(WI - .004, 1.585, (cuts[i] + cuts[i + 1]) / 2, .012, .032, cuts[i + 1] - cuts[i], 'e'); K.paint(g, K.CORN, .5); g.box(WI - .01, FL, (cuts[i] + cuts[i + 1]) / 2, .02, .07, cuts[i + 1] - cuts[i], 'eb')
        o = [(za, 1.6)]
        for d in ds: o += [(d - hd, 1.6), (d - hd, YC), (d + hd, YC), (d + hd, 1.6)]
        o += [(zb, 1.6), (zb, YC), (za, YC)]; H = []; wins = [(c + k * K.WP, K.WY, K.WW, K.WH, .13) for c in C['groups'] for k in (-1, 0, 1)] + [(z, 2.21, .54, .94, .16) for z in C['narrow']]
        for w in wins: H.append(rrect(*w, seg))
        K.paint(g, K.CREAM, .5); g.poly(o, [[(p[0], p[1]) for p in h] for h in H], lambda a, b: (WI, b, a), (-1, 0, 0))
        fn = lambda a, b, d: (WI - d, b, a); K.paint(g, K.CORN, .45, .1)
        for h in H: g.ring(h, [(-.032, -.055), (-.03, .004), (.03, .008), (.032, 0)] if L == 0 else [(-.03, -.05), (-.03, .005), (.03, .005)], fn, (-1, 0, 0))
        for d in ds: # ajtókáva és szemöldök
            K.paint(g, K.CORN, .5)
            for q in (-1, 1): g.quad((WI, FL, d + q * hd), (1.285, FL, d + q * hd), (1.285, YC, d + q * hd), (WI, YC, d + q * hd), (0, 0, -q)); g.box(WI - .006, FL, d + q * (hd + .025), .012, YC - FL, .05, 'e') if L == 0 else None
        # poggyásztartó
        for c in C['groups']:
            a, b = c - 1.74, c + 1.74; K.paint(g, srgb(214, 214, 206), .5, .1)
            if L == 0:
                g.tube([(1.20, 2.70, a), (.90, 2.76, a), (.86, 2.765, a + .05), (.86, 2.765, b - .05), (.90, 2.76, b), (1.20, 2.70, b)], .014, 6); n = 44
                for i in range(n):
                    z = a + (i + .5) * (b - a) / n
                    for up in (1, -1): g.quad((1.21, 2.70 + up * .003, z - .024), (.865, 2.765 + up * .003, z - .024), (.865, 2.765 + up * .003, z + .024), (1.21, 2.70 + up * .003, z + .024), (.18 * up, up, 0))
                for z in (a + .25, c, b - .25): g.box(1.05, 2.69, z, .36, .025, .03)
            else: [g.quad((1.21, 2.70, a), (.86, 2.765, a), (.86, 2.765, b), (1.21, 2.70, b), (0, u, 0)) for u in (1, -1)]
        g.mirror = False
    if L == 0:
        for s in (1, -1):
            u = (0, 0, s)
            for c in C['groups']:
                for k in (-.5, .5): K.decal(g, 'pict', (s * (WI - .011), 2.36, c + k * K.WP), u, (0, 1, 0), .072, .157 * 1.6)
            for i, d in enumerate(ds):
                for q in (-1, 1):
                    if not (isM and i == 0 and q < 0) and not (i == len(ds) - 1 and q > 0) and not (not isM and i == 0 and q < 0): K.decal(g, 'frame', (s * (WI - .006), 2.27, d + q * 1.17), u, (0, 1, 0), .24, .34)
                K.decal(g, 'strip', (s * 1.0525, 2.862, d), u, (-s * .29, .957, 0), 1.0, .112)

def ceiling(g, C, za, zb, L):
    n = max(1, round((zb - za) / .7)) if L == 0 else 1; Z = [za + (zb - za) * i / n for i in range(n + 1)]
    def strip(pts, col, rough, metal):
        g.mat = 'solid'; g.col = col; g.paint = 1; g.rough = rough; g.metal = metal
        for s in (1, -1):
            nr = []
            for i in range(len(pts)):
                a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]; dx, dy = b[0] - a[0], b[1] - a[1]; nr.append((-s * abs(dy), -abs(dx), 0))
            g.fill(g.grid([[(s * x, y, z) for x, y in pts] for z in Z], [nr] * len(Z), [[(x + y, z) for x, y in pts] for z in Z]))
    CORN = srgb(158, 170, 174); strip([(1.24, 2.72), (1.13, 2.735)], CORN, .45, .15); strip([(1.13, 2.735), (1.075, 2.79)], CORN, .45, .15); strip([(1.075, 2.79), (1.03, 2.935)], srgb(172, 182, 184), .4, .15); strip([(1.03, 2.935), (.99, 2.945)], srgb(90, 88, 84), .6, 0); strip([(.99, 2.945), (.7, 2.995), (.35, 3.035), (.13, 3.05)], srgb(206, 209, 205), .28, .1)
    # lámpasor
    g.mat = 'lamp'; g.lamp = 2; g.col = srgb(236, 238, 230); g.paint = 1; g.rough = .35; g.metal = 0; g.box(0, 3.025, (za + zb) / 2, .22, .04, zb - za - .5, 't')
    g.mat = 'solid'; g.col = srgb(196, 198, 194); g.rough = .4
    for s in (1, -1): g.box(s * .125, 3.02, (za + zb) / 2, .03, .05, zb - za - .06, 't')
    if L == 0:
        for i in range(int((zb - za) / .73)): # keresztirányú illesztések, szellőzők
            z = za + .6 + i * .73; g.col = srgb(120, 122, 118)
            for s in (1, -1): g.tube([(s * .14, 3.047, z), (s * .35, 3.033, z), (s * .7, 2.993, z), (s * .99, 2.944, z)], 0, prof=[(.003, .005), (.003, -.005), (-.004, 0)])
            if i % 3 == 1: g.col = srgb(26, 26, 26); g.box(-.36 if i % 2 else .36, 3.005, z + .3, .16, .035, .10, 't')

PART = [(1.24, 1.985), (1.12, 1.945), (1.0, 1.885), (.86, 1.805), (.72, 1.745), (.62, 1.725), (.52, 1.715), (.52, 1.50), (.395, 1.50), (.368, 1.38), (.352, 1.24), (.345, 1.10)]
def partition(g, s, z, q, L, K):
    """válaszfal z-nél; q: az ajtótól való irány (az ülések q felé vannak). Az ajtó felől kék, az ülések felől krémszínű"""
    g.mirror = s < 0; o = [(1.24, FL + .13)] + PART + [(.345, FL + .13)]; t = .014
    K.paint(g, K.BLUE, .38); g.poly(o, [], lambda a, b: (a, b, z - q * t), (0, 0, -q)); K.paint(g, srgb(214, 209, 196), .5); g.poly(o, [], lambda a, b: (a, b, z + q * t), (0, 0, q))
    K.paint(g, K.CORN, .6); g.box(.79, FL, z, .89, .13, .03, 'b')
    if L == 0:
        K.paint(g, K.BROWN, .28); e = PART[:7]; g.tube([(x, y, z) for x, y in e], .019, 5); g.tube([(.52, 1.715, z), (.52, 1.50, z), (.395, 1.50, z)], .017, 5); g.tube([(x, y, z) for x, y in [(.395, 1.50)] + PART[9:] + [(.345, FL + .01)]], .019, 5)
        g.tube([(.52, 1.50, z), (.52, 1.86, z), (.514, 1.90, z), (.496, 1.923, z), (.462, 1.923, z), (.444, 1.90, z), (.434, 1.86, z), (.395, 1.50, z)], .017, 6)
        K.paint(g, srgb(150, 152, 148), .4, .5); g.lathe([(.05, .02), (.045, .028), (0, .03)], 14, 'z', (1.0, 1.70, z), q)
        for x, y in ((.80, 1.70), (.72, 1.66)): g.lathe([(.010, .016), (0, .02)], 8, 'z', (x, y, z), q)
        K.paint(g, srgb(196, 198, 196), .3, .6); w = z - q * .075; f = z - q * .014
        g.tube([(1.0, 1.70, f), (1.0, 1.70, w + q * .02), (1.0, 1.685, w), (1.0, 1.66, w), (1.0, 1.04, w), (1.0, 1.01, w), (1.0, 1.0, w + q * .02), (1.0, 1.0, f)], .014, 6)
        for y in (1.0, 1.70): g.lathe([(.045, .014), (.04, .022), (0, .023)], 12, 'z', (1.0, y, z), -q)
    g.mirror = False
    if L == 0 and s * q > 0: # szemetes és matricája
        K.paint(g, srgb(236, 180, 20), .5); g.box(s * .78, 1.50, z - q * .05, .085, .13, .07, bev=.015); K.decal(g, 'bin', (s * .64, 1.555, z - q * (t + .002)), (-q, 0, 0), (0, 1, 0), .12, .18)

BENCH = [(.0, 1.20), (.0, 1.60), (.02, 1.635), (.055, 1.64), (.078, 1.60), (.10, 1.45), (.118, 1.31), (.13, 1.272), (.30, 1.262), (.46, 1.278), (.505, 1.262), (.522, 1.225), (.515, 1.18), (.48, 1.152), (.10, 1.145)]
def bench(g, x0, x1, z, d, L, K, loop=False, foot=True):
    """kétszemélyes pad: hátlapja z-nél, d felé néz"""
    pr = BENCH if L == 0 else [(0, 1.15), (0, 1.63), (.07, 1.63), (.12, 1.27), (.52, 1.27), (.52, 1.15)]; g.mat = 'fabric'; g.col = (1, 1, 1); g.paint = 1; g.rough = .95; g.metal = 0; n = len(pr)
    nx = 2 if L == 0 else 1; X = [x0 + (x1 - x0) * i / nx for i in range(nx + 1)]; u = 0
    for i in range(n):
        a, b = pr[i], pr[(i + 1) % n]; l = math.hypot(b[0] - a[0], b[1] - a[1]); nn = (0, (b[0] - a[0]) / l * 1.0, -(b[1] - a[1]) / l * d)
        g.fill(g.grid([[(x, a[1], z + d * a[0]) for x in X], [(x, b[1], z + d * b[0]) for x in X]], [[nn] * len(X)] * 2, [[(x, u) for x in X], [(x, u + l) for x in X]])); u += l
    for x, sx in ((x0, -1), (x1, 1)): g.poly(pr, [], lambda a, b: (x, b, z + d * a), (sx, 0, 0))
    if L: return
    K.paint(g, K.BROWN, .3); g.box((x0 + x1) / 2, 1.632, z + d * .03, x1 - x0, .02, .05, bev=.006)
    if foot:
        K.paint(g, srgb(196, 196, 190), .5); xa = x0 + .12 if x0 > 0 else x1 - .12; g.box(xa, FL, z + d * .26, .035, .325, .30, 't', bev=.008)
        K.paint(g, srgb(150, 152, 150), .4, .5)
        for k in range(3): g.box((x0 + x1) / 2 + (.06 if x0 > 0 else -.06), FL + .05 + k * .05, z + d * .40, abs(x1 - x0) - .42, .014, .02, 'ew')
        K.paint(g, K.BLACK, .7); g.cyl((xa + (.05 if x0 > 0 else -.05), FL + .15, z + d * .30), (xa + (.20 if x0 > 0 else -.20), FL + .15, z + d * .30), .075, seg=10)

def loop(g, x, z, K):
    """barna kapaszkodó a dupla háttámla folyosói végén"""
    K.paint(g, K.BROWN, .25); g.tube([(x, 1.02, z), (x, 1.69, z)], 0, prof=[(.013, .02), (.013, -.02), (-.013, -.02), (-.013, .02)]); p = rrect(z, 1.815, .235, .25, .055, 3); g.tube([(x, b, a) for a, b, _, _ in p], .019, 5, closed=True)

def seats(g, C, isM, K, zb, L):
    ds = C['doors']
    for s in (1, -1):
        X = (AI + .012, WI - .012) if s > 0 else (-WI + .012, -AI - .012)
        for a, b in zip(ds, ds[1:]):
            p0, p1 = a + PO + .016, b - PO - .016; bench(g, *X, p0, 1, L, K); bench(g, *X, p1, -1, L, K); st = (p1 - p0) / 3
            for k in (1, 2):
                z = p0 + k * st; bench(g, *X, z, 1, L, K); bench(g, *X, z, -1, L, K)
                if L == 0: loop(g, s * (AI + .0), z, K)
        bench(g, *X, ds[-1] + PO + .016, 1, L, K)
        if not isM: bench(g, *X, ds[0] - PO - .016, -1, L, K)
    for z, d in (((zb - .012, -1),) if isM else ((zb - .012, -1), (-zb + .012, 1))): # ötszemélyes pad a kocsivégen
        bench(g, -WI + .012, WI - .012, z, d, L, K, foot=False); K.paint(g, srgb(150, 156, 152), .6); g.quad((-WI, FL, z + d * .42), (WI, FL, z + d * .42), (WI, 1.15, z + d * .42), (-WI, 1.15, z + d * .42), (0, 0, d))
    if L == 0: # keretezett padlófedelek a folyosón
        K.paint(g, srgb(168, 168, 160), .45, .5)
        for i, z in enumerate([a + PO + .75 + k * .95 for a in ds[:-1] for k in range(4)]):
            x, w, h = ((0, .30, .16), (.12, .34, .22), (-.12, .34, .22), (0, .26, .18))[i % 4]
            for q in (-1, 1): g.box(x, FL + .001, z + q * h / 2, w + .03, .004, .03, 'b'); g.box(x + q * w / 2, FL + .001, z, .03, .004, h, 'b')

def endwall(g, z, d, L, K):
    """kocsivégi belső fal; d: merre néz"""
    K.paint(g, srgb(222, 214, 186), .45); g.quad((-WI, FL, z), (WI, FL, z), (WI, 2.44, z), (-WI, 2.44, z), (0, 0, d), sub=.4 if L == 0 else 0)
    K.paint(g, srgb(214, 214, 206), .4); g.poly([(-WI, 2.44), (WI, 2.44), (WI, 2.74), (1.03, 2.94), (.5, 3.02), (0, 3.055), (-.5, 3.02), (-1.03, 2.94), (-WI, 2.74)], [], lambda a, b: (a, b, z), (0, 0, d))
    if L: return
    K.paint(g, K.BROWN, .4); g.box(0, 2.425, z + d * .006, 2.46, .03, .012)
    for x in (-.32, .32, -1.2, 1.2): g.box(x, 1.63, z + d * .006, .026, .80, .012)
    for x in (-.62, .62): g.box(x, 2.45, z + d * .006, .022, .5, .01)
    u = (d, 0, 0); K.decal(g, 'posterA', (-d * .74, 2.06, z + d * .014), u, (0, 1, 0), .46, .33); K.decal(g, 'posterB', (d * .74, 2.06, z + d * .014), u, (0, 1, 0), .46, .33); K.decal(g, 'nosmoke', (0, 2.02, z + d * .008), u, (0, 1, 0), .17, .31); K.decal(g, 'exit', (0, 2.36, z + d * .008), u, (0, 1, 0), .09, .09)

def bulkhead(g, K, L):
    """fülke hátfala az utastér felől: kék, középen ajtó"""
    z = K.CABR; n = (0, 0, 1); K.paint(g, srgb(20, 74, 160), .4); g.quad((-WI, FL, z), (WI, FL, z), (WI, 2.62, z), (-WI, 2.62, z), n, sub=.4 if L == 0 else 0)
    K.paint(g, srgb(206, 208, 202), .4); g.poly([(-WI, 2.62), (WI, 2.62), (WI, 2.74), (1.03, 2.94), (.5, 3.02), (0, 3.055), (-.5, 3.02), (-1.03, 2.94), (-WI, 2.74)], [], lambda a, b: (a, b, z), n)
    if L: return
    K.paint(g, K.CORN, .5)
    for x in (-.36, .36): g.box(x, FL, z + .01, .035, 1.80, .02)
    g.box(0, 2.62, z + .01, 2.46, .03, .02); K.paint(g, srgb(22, 80, 172), .4); g.box(0, FL + .02, z + .008, .66, 1.76, .014)
    K.paint(g, K.CORN, .5); g.box(0, 2.10, z + .02, .46, .40, .012); K.paint(g, srgb(26, 30, 34), .08); g.box(0, 2.13, z + .024, .40, .34, .012)
    K.paint(g, srgb(150, 152, 150), .4, .4); g.box(0, 1.0, z + .02, .30, .09, .012); g.box(-.27, 1.72, z + .03, .03, .16, .03, bev=.006)
    K.decal(g, 'exit', (0, 2.42, z + .033), (1, 0, 0), (0, 1, 0), .10, .10); K.decal(g, 'nosmoke', (0, 1.78, z + .018), (1, 0, 0), (0, 1, 0), .16, .29)
    K.decal(g, 'posterA', (-.76, 2.24, z + .006), (1, 0, 0), (0, 1, 0), .44, .316); K.decal(g, 'posterB', (.76, 2.24, z + .006), (1, 0, 0), (0, 1, 0), .44, .316)

def vestibule(g, d, K):
    """ajtótér: függő kapaszkodókeret, narancs ajtólámpa, küszöb"""
    K.paint(g, srgb(196, 200, 198), .25, .7); x, h, y = .56, .52, 2.60; r = .013
    g.tube([(-x + .03, y, d - h), (x - .03, y, d - h), (x, y, d - h + .03), (x, y, d + h - .03), (x - .03, y, d + h), (-x + .03, y, d + h), (-x, y, d + h - .03), (-x, y, d - h + .03)], r, 6, closed=True)
    for sx in (1, -1):
        for sz in (1, -1): g.tube([(sx * x, y, d + sz * (h - .06)), (sx * x, 3.01, d + sz * (h - .06))], r, 5); g.cyl((sx * x, 2.985, d + sz * (h - .06)), (sx * x, 3.015, d + sz * (h - .06)), .032, seg=10)
        g.mat = 'lamp'; g.lamp = 3; g.col = srgb(230, 110, 40); g.rough = .3; g.metal = 0; g.lathe([(.028, 0), (.026, .02), (.015, .032), (0, .035)], 10, 'y', (sx * 1.16, 2.733, d), -1); K.paint(g, srgb(160, 162, 160), .4, .5); g.box(sx * WI, FL, d, .06, .008, 1.36, 'b')

def cab(g, K, L):
    """egyszerű fülkebelső, csak kívülről nézve"""
    z0, z1 = K.FZ + .07, K.CABR - .03; B = srgb(18, 78, 176); S = .4 if L == 0 else 0
    K.paint(g, B, .45); g.quad((-WI, FL, z1), (WI, FL, z1), (WI, 2.95, z1), (-WI, 2.95, z1), (0, 0, -1), sub=S)
    K.paint(g, srgb(60, 62, 64), .8); g.quad((-WI, FL, z0), (WI, FL, z0), (WI, FL, z1), (-WI, FL, z1), (0, 1, 0)); K.paint(g, srgb(210, 210, 204), .5); g.quad((-WI, 2.95, z0), (WI, 2.95, z0), (WI, 2.95, z1), (-WI, 2.95, z1), (0, -1, 0))
    for s in (1, -1): K.paint(g, B, .45); h = rrect(-8.29, 2.215, .72, .98, .09, 2); g.poly([(z0 + .02, FL), (z1, FL), (z1, 2.95), (z0 + .12, 2.95)], [[(p[0], p[1]) for p in h]], lambda a, b: (s * WI, b, a), (-s, 0, 0))
    K.paint(g, B, .4); g.box(0, 1.24, z0 + .27, 2.42, .30, .50, bev=.02); g.box(0, FL, z0 + .16, 2.3, .42, .2); K.paint(g, srgb(196, 198, 196), .5); g.box(-.55, 1.54, z0 + .26, .8, .012, .36); g.box(.62, 1.54, z0 + .26, .7, .012, .36)
    K.paint(g, K.BLACK, .5); g.box(0, 1.54, z0 + .12, .42, .13, .12, bev=.01); g.box(-.95, 1.54, z0 + .2, .22, .16, .2, bev=.01); g.box(.35, 1.54, z0 + .3, .05, .12, .05); g.box(0, 1.25, z0 + 1.0, .46, .10, .44, bev=.03); g.box(0, 1.35, z0 + 1.22, .44, .56, .09, bev=.03); g.cyl((0, FL, z0 + 1.0), (0, 1.25, z0 + 1.0), .05, seg=8)
    f = lambda x, y, d: (x, y, K.zf(y) + d); K.paint(g, srgb(222, 206, 206), .7) # napellenző rolók
    for a, b in ((-1.17, -.65), (-.60, .60), (.65, 1.17)):
        for n in (-1, 1): g.quad(f(a, 2.33, .07), f(b, 2.33, .07), f(b, 2.62, .07), f(a, 2.62, .07), (0, 0, n))
    if L == 0:
        K.paint(g, srgb(225, 225, 222), .4)
        for x in (-.36, .36): g.tube([f(x, 1.72, .06), f(x, 2.62, .06)], .008, 5)
        K.paint(g, srgb(12, 50, 120), .4); g.box(-.75, FL + .1, z1 - .02, .7, 1.7, .02); g.box(.75, FL + .1, z1 - .02, .7, 1.7, .02)
