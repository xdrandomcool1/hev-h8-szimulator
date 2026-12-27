"""Az MXA utastere és a kívülről látszó egyszerű fülkebelső. A 2023-09-29_H8_HÉV_utastér.jpg és a Csömöri HÉV belső 1–8 képek alapján (B),
az ülésosztás az ADATLAP szerint 1462 mm. A fülkebelső a CAB csonthoz kötött: fülkenézetben a TrainView elrejti."""
import math
from mxa_geo import rrect, off, srgb
sin, cos, pi = math.sin, math.cos, math.pi
PITCH = 1.462; PO = .93          # ülésosztás; válaszfal távolsága az ajtó közepétől
WI = 1.24; FL = .825; YC = 2.72  # belső félszélesség, padló, párkány alja
AI = .345                        # folyosó félszélessége
BR = srgb(84, 38, 20); BR2 = srgb(70, 32, 18); BLU = srgb(14, 98, 206); PAN = srgb(166, 176, 182); WH = srgb(228, 224, 212); ALS = srgb(206, 208, 206)  # barna fogantyú, barna léc, kék fal, szürke ablakpanel, krém lap, alumínium
def screw(g, K, p, ax, d, r=.006):
    """lencsefejű csavar"""
    K.paint(g, srgb(150, 150, 146), .35, .6); g.lathe([(r, 0), (0, r * .6)], 5, ax, p, d)

def build(g, C, isM, K):
    L = g.lod
    if L == 2: return
    g.inn = 1.0; za = K.CABR if isM else -(K.ER - .07); zb = K.ER - .07; S = .34 if L == 0 else 0
    # padló
    m = g.mat; g.mat = 'floor'; g.col = (1, 1, 1); g.paint = 1; g.rough = .8; g.metal = 0
    for a, b in ((-1.24, -.4), (-.4, .4), (.4, 1.24)): g.quad((a, FL, zb), (b, FL, zb), (b, FL, za), (a, FL, za), (0, 1, 0), (a, -zb, b, -za), sub=S)
    walls(g, C, isM, K, za, zb, S); ceiling(g, C, za, zb, L, K); seats(g, C, isM, K, zb, L)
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
            K.paint(g, WH, .5); g.quad((WI, FL, cuts[i]), (WI, FL, cuts[i + 1]), (WI, 1.6, cuts[i + 1]), (WI, 1.6, cuts[i]), (-1, 0, 0), sub=S)
            if L == 0: K.paint(g, BR2, .3); g.box(WI - .008, 1.575, (cuts[i] + cuts[i + 1]) / 2, .016, .044, cuts[i + 1] - cuts[i], 'e'); K.paint(g, K.CORN, .5); g.box(WI - .01, FL, (cuts[i] + cuts[i + 1]) / 2, .02, .07, cuts[i + 1] - cuts[i], 'eb')
        o = [(za, 1.6)]
        for d in ds: o += [(d - hd, 1.6), (d - hd, YC), (d + hd, YC), (d + hd, 1.6)]
        o += [(zb, 1.6), (zb, YC), (za, YC)]; H = []; wins = [(c + k * K.WP, K.WY, K.WW, K.WH, .13) for c in C['groups'] for k in (-1, 0, 1)] + [(z, 2.21, .54, .94, .16) for z in C['narrow']]
        for w in wins: H.append(rrect(*w, seg))
        K.paint(g, tuple(c * .87 for c in WH), .5); g.noao = 1; g.poly(o, [[(p[0], p[1]) for p in h] for h in H], lambda a, b: (WI, b, a), (-1, 0, 0)); g.noao = 0 # nagy, ritkán csúcsozott lap: egyenletes fény
        fn = lambda a, b, d: (WI - d, b, a)
        if L == 0:
            for w in wins:
                big = w[2] > .8; o2 = rrect(w[0], w[1], w[2] + (.118 if big else .13), w[3] + .13, w[4] + .05, 4); inn = rrect(*w, 4); K.paint(g, PAN, .34, .12)
                g.ring(inn, [(-.012, -.002), (.0, .014), (.045, .016), (.058, .012), (.062, .0)], fn, (-1, 0, 0)); K.paint(g, K.BLACK, .55); g.ring(inn, [(-.03, -.03), (-.028, .010), (-.016, .017), (-.004, .015)], fn, (-1, 0, 0))
                K.paint(g, ALS, .3, .5); g.ring(inn, [(-.062, -.045), (-.060, -.012), (-.032, -.010), (-.030, -.03)], fn, (-1, 0, 0))
                if big:
                    ym = w[1] - .055; g.box(WI + .028, ym, w[0], .030, .036, w[2] - .07); g.box(WI + .036, ym - .245, w[0], .018, .024, w[2] - .10)
                    for q in (-1, 1): g.tube([fn(w[0] + q * .43, ym + .03, .0), fn(w[0] + q * .425, ym + .085, .012), fn(w[0] + q * .39, ym + .105, .016), fn(w[0] + q * .13, ym + .105, .016)], .0125, 6)
                    g.box(WI - .022, ym + .078, w[0], .032, .046, .27, bev=.010); K.paint(g, srgb(120, 122, 120), .3, .6); g.box(WI - .042, ym + .092, w[0], .014, .016, .20, bev=.005)
                    for q in (-1, 1):
                        for y in (w[1] - .52, w[1] - .18, w[1] + .18, w[1] + .52): screw(g, K, (WI - .016, y, w[0] + q * (w[2] / 2 + .022)), 'x', -1)
        K.paint(g, K.CORN, .45, .1)
        if L: [g.ring(h, [(-.03, -.05), (-.03, .005), (.03, .005)], fn, (-1, 0, 0)) for h in H]
        for d in ds: # ajtókáva és szemöldök
            K.paint(g, K.CORN, .5)
            for q in (-1, 1): g.quad((WI, FL, d + q * hd), (1.285, FL, d + q * hd), (1.285, YC, d + q * hd), (WI, YC, d + q * hd), (0, 0, -q)); g.box(WI - .006, FL, d + q * (hd + .025), .012, YC - FL, .05, 'e') if L == 0 else None
        # poggyásztartó
        for c in C['groups']:
            a, b = c - 1.74, c + 1.74; K.paint(g, srgb(212, 212, 206), .38, .15)
            if L == 0:
                e = [(1.225, 2.715, a), (.93, 2.768, a), (.87, 2.785, a + .02), (.845, 2.79, a + .07), (.84, 2.79, a + .16), (.84, 2.79, b - .16), (.845, 2.79, b - .07), (.87, 2.785, b - .02), (.93, 2.768, b), (1.225, 2.715, b)]
                g.tube(e, 0, prof=[(.024, .012), (.024, -.012), (.010, -.020), (-.020, -.016), (-.024, .0), (-.020, .016), (.010, .020)]); n = 46; dz = (b - a - .06) / n
                for i in range(n):
                    z = a + .03 + (i + .5) * dz; h = dz * .42
                    for up in (1, -1): g.quad((1.215, 2.708 + up * .004, z - h), (.86, 2.778 + up * .004, z - h), (.86, 2.778 + up * .004, z + h), (1.215, 2.708 + up * .004, z + h), (.18 * up, up, 0))
                    for q in (-1, 1): g.quad((1.215, 2.704, z + q * h), (.86, 2.774, z + q * h), (.86, 2.782, z + q * h), (1.215, 2.712, z + q * h), (0, 0, q))
                for z in (a + .55, c, b - .55): g.box(1.03, 2.722, z, .38, .022, .035)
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

def ceiling(g, C, za, zb, L, K):
    n = max(1, round((zb - za) / .7)) if L == 0 else 1; Z = [za + (zb - za) * i / n for i in range(n + 1)]
    def strip(pts, col, rough, metal):
        g.mat = 'solid'; g.col = col; g.paint = 1; g.rough = rough; g.metal = metal
        for s in (1, -1):
            nr = []
            for i in range(len(pts)):
                a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]; dx, dy = b[0] - a[0], b[1] - a[1]; nr.append((-s * abs(dy), -abs(dx), 0))
            g.fill(g.grid([[(s * x, y, z) for x, y in pts] for z in Z], [nr] * len(Z), [[(x + y, z) for x, y in pts] for z in Z]))
    CORN = srgb(158, 170, 174); strip([(1.24, 2.72), (1.13, 2.735)], CORN, .45, .15); strip([(1.13, 2.735), (1.075, 2.79)], CORN, .45, .15); strip([(1.075, 2.79), (1.03, 2.935)], srgb(176, 186, 188), .32, .2); strip([(1.03, 2.935), (.99, 2.945)], srgb(90, 88, 84), .6, 0); strip([(.99, 2.945), (.7, 2.995), (.35, 3.035), (.13, 3.05)], srgb(206, 209, 205), .28, .1)
    # lámpasor: trapéz keresztmetszetű, keresztben bordázott műanyag búra szakaszokban
    ln = zb - za - .5; ns = max(1, round(ln / 1.55)) if L == 0 else 1; zs = za + .25
    for i in range(ns):
        a, b = zs + ln * i / ns + (.012 if L == 0 else 0), zs + ln * (i + 1) / ns - (.012 if L == 0 else 0); g.mat = 'lamp'; g.lamp = 2; g.col = srgb(238, 238, 230); g.paint = 1; g.rough = .3; g.metal = 0
        P = [(-.135, 3.045), (-.118, 3.008), (-.09, 2.996), (.09, 2.996), (.118, 3.008), (.135, 3.045)]
        for (x0, y0), (x1, y1) in zip(P, P[1:]): d = math.hypot(x1 - x0, y1 - y0); g.quad((x0, y0, a), (x1, y1, a), (x1, y1, b), (x0, y0, b), ((y1 - y0) / d, -(x1 - x0) / d, 0))
        for z, q in ((a, -1), (b, 1)): g.poly(P, [], lambda x, y: (x, y, z), (0, 0, q))
        g.lamp = 0
    K.paint(g, ALS, .3, .45)
    for s in (1, -1): g.box(s * .150, 3.012, (za + zb) / 2, .024, .045, zb - za - .06, 't')
    if L == 0:
        n = round((zb - za) / 1.0)
        for i in range(1, n): # illesztések félgömbfejű szegecsekkel, szellőzők
            z = za + i * (zb - za) / n; C_ = [(.165, 3.043), (.35, 3.033), (.7, 2.993), (.985, 2.945)]; K.paint(g, srgb(186, 188, 184), .3, .3)
            for s in (1, -1): g.tube([(s * x, y - .001, z) for x, y in C_], 0, prof=[(.005, .013), (.005, -.013), (-.003, -.010), (-.003, .010)])
            for s in (1, -1):
                for x, y in ((.22, 3.038), (.42, 3.025), (.62, 3.003), (.82, 2.972)): screw(g, K, (s * x, y - .003, z), 'y', -1, .005)
            if i % 2: K.paint(g, srgb(22, 22, 22), .6); g.box(-.36 if i % 4 == 1 else .36, 2.996, z + .3, .17, .034, .10, 't', bev=.008)

PART = [(1.24, 1.985), (1.12, 1.945), (1.0, 1.885), (.86, 1.805), (.72, 1.745), (.62, 1.725), (.52, 1.715), (.52, 1.50), (.395, 1.50), (.368, 1.38), (.352, 1.24), (.345, 1.10)]
def partition(g, s, z, q, L, K):
    """válaszfal z-nél; q: az ajtótól való irány (az ülések q felé vannak). Az ajtó felől kék, az ülések felől krémszínű"""
    g.mirror = s < 0; o = [(1.24, FL + .13)] + PART + [(.345, FL + .13)]; t = .014
    K.paint(g, BLU, .26); g.poly(o, [], lambda a, b: (a, b, z - q * t), (0, 0, -q)); K.paint(g, WH, .5); g.poly(o, [], lambda a, b: (a, b, z + q * t), (0, 0, q))
    K.paint(g, K.CORN, .6); g.box(.79, FL, z, .89, .13, .03, 'b')
    if L == 0:
        K.paint(g, BR2, .2); e = PART[:7]; R_ = [(.013, .026), (.019, .012), (.019, -.012), (.013, -.026), (-.013, -.026), (-.013, .026)]; g.tube([(x, y + .004, z) for x, y in e], 0, prof=R_); K.paint(g, BR, .3); g.tube([(.52, 1.715, z), (.52, 1.53, z), (.50, 1.50, z), (.395, 1.50, z)], .021, 8); g.tube([(x, y, z) for x, y in [(.395, 1.50)] + PART[9:] + [(.345, FL + .01)]], .021, 8)
        g.tube([(.52, 1.50, z), (.52, 1.86, z), (.514, 1.90, z), (.496, 1.923, z), (.462, 1.923, z), (.444, 1.90, z), (.434, 1.86, z), (.395, 1.50, z)], .021, 8)
        [screw(g, K, (x, y + .024, z), 'y', 1) for x, y in ((1.12, 1.945), (.86, 1.805), (.62, 1.725))]
        K.paint(g, srgb(150, 152, 148), .4, .5); g.lathe([(.055, .014), (.055, .022), (.048, .028), (0, .030)], 18, 'z', (1.0, 1.70, z), q); [screw(g, K, (1.0 + cos(a) * .036, 1.70 + sin(a) * .036, z + q * .028), 'z', q) for a in (.8, 2.4, 3.9, 5.5)]
        for x, y in ((.80, 1.70), (.72, 1.66)): g.lathe([(.010, .016), (0, .02)], 8, 'z', (x, y, z), q)
        K.paint(g, srgb(196, 198, 196), .3, .6); w = z - q * .075; f = z - q * .014
        g.tube([(1.0, 1.70, f), (1.0, 1.70, w + q * .02), (1.0, 1.685, w), (1.0, 1.66, w), (1.0, 1.04, w), (1.0, 1.01, w), (1.0, 1.0, w + q * .02), (1.0, 1.0, f)], .014, 6)
        for y in (1.0, 1.70): g.lathe([(.045, .014), (.04, .022), (0, .023)], 12, 'z', (1.0, y, z), -q)
    g.mirror = False
    if L == 0 and s * q > 0: # szemetes és matricája
        K.paint(g, srgb(236, 180, 20), .5); g.box(s * .78, 1.50, z - q * .05, .085, .13, .07, bev=.015); K.decal(g, 'bin', (s * .64, 1.555, z - q * (t + .002)), (-q, 0, 0), (0, 1, 0), .12, .18)

def rr(x0, y0, x1, y1, r, n=3, lean=0, crown=0):
    """lekerekített téglalap (hossz, magasság) oldalnézetben, óramutatóval ellentétesen; lean: a felső él hátrébb, crown: domborítás"""
    o = []
    for cx, cy, a0 in ((x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180), (x1 - r, y0 + r, 270)):
        for i in range(n + 1): t = math.radians(a0 + 90 * i / n); o.append((cx + cos(t) * r, cy + sin(t) * r))
    return [(x + lean * (y - y0) / (y1 - y0), y + crown * sin(pi * max(0, min(1, (x - x0) / (x1 - x0)))) * (1 if y > (y0 + y1) / 2 else 0)) for x, y in o]
def pillow(g, pr, x0, x1, z, d, r=.028):
    """párna: az oldalnézeti profil végigfut a szélességen, a két végén lekerekítve"""
    cx = sum(p[0] for p in pr) / len(pr); cy = sum(p[1] for p in pr) / len(pr); n = len(pr); w = x1 - x0; S = [(0, r), (r * .3, r * .3), (r, 0)]; xs = [(x0 + a, k) for a, k in S] + [(x0 + w * .5, -.003)] + [(x1 - a, k) for a, k in S[::-1]]; rows = []; ns = []; uv = []; L_ = [0]
    for i in range(n): a, b = pr[i], pr[(i + 1) % n]; L_.append(L_[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    for q, (x, k) in enumerate(xs):
        row, nr, ur = [], [], []; e = {0: .92, 1: .6, len(xs) - 1: .92, len(xs) - 2: .6}.get(q, 0) * (-1 if q < 3 else 1)
        for i in range(n + 1):
            a, b, c = pr[(i - 1) % n], pr[i % n], pr[(i + 1) % n]; l = math.hypot(b[0] - cx, b[1] - cy) or 1; ox, oy = (b[0] - cx) / l, (b[1] - cy) / l; tx, ty = c[0] - a[0], c[1] - a[1]; tl = math.hypot(tx, ty) or 1; nx, ny = ty / tl, -tx / tl; m = math.sqrt(1 - e * e)
            row.append((x, b[1] - oy * k, z + d * (b[0] - ox * k))); nr.append((e, ny * m, nx * m * d)); ur.append((x, L_[i]))
        rows.append(row); ns.append(nr); uv.append(ur)
    g.fill(g.grid(rows, ns, uv))
    for x, sx, k in ((x0, -1, r), (x1, 1, r)):
        f = [(cx + (p[0] - cx) * (1 - k / (math.hypot(p[0] - cx, p[1] - cy) or 1)), cy + (p[1] - cy) * (1 - k / (math.hypot(p[0] - cx, p[1] - cy) or 1))) for p in pr]; g.poly(f, [], lambda a, b: (x, b, z + d * a), (sx, 0, 0))
SEAT_ = rr(.10, 1.135, .555, 1.282, .045, 3, 0, .012); BACK_ = rr(.012, 1.215, .118, 1.632, .040, 3, -.022, 0)
def bench(g, x0, x1, z, d, L, K, loop=False, foot=True):
    """kétszemélyes pad: hátlapja z-nél, d felé néz"""
    g.mat = 'fabric'; g.col = (1, 1, 1); g.paint = 1; g.rough = .95; g.metal = 0
    if L:
        pr = [(0, 1.15), (0, 1.63), (.07, 1.63), (.12, 1.27), (.52, 1.27), (.52, 1.15)]; n = len(pr); u = 0
        for i in range(n):
            a, b = pr[i], pr[(i + 1) % n]; l = math.hypot(b[0] - a[0], b[1] - a[1]); nn = (0, (b[0] - a[0]) / l, -(b[1] - a[1]) / l * d); g.fill(g.grid([[(x, a[1], z + d * a[0]) for x in (x0, x1)], [(x, b[1], z + d * b[0]) for x in (x0, x1)]], [[nn] * 2] * 2, [[(x, u) for x in (x0, x1)], [(x, u + l) for x in (x0, x1)]])); u += l
        for x, sx in ((x0, -1), (x1, 1)): g.poly(pr, [], lambda a, b: (x, b, z + d * a), (sx, 0, 0))
        return
    pillow(g, BACK_, x0, x1, z, d); pillow(g, SEAT_, x0, x1, z, d)
    K.paint(g, BR2, .2); g.box((x0 + x1) / 2, 1.618, z + d * .028, x1 - x0 + .004, .034, .062, bev=.011); K.paint(g, srgb(188, 188, 182), .5); g.box((x0 + x1) / 2, 1.115, z + d * .28, x1 - x0 - .03, .03, .46, bev=.006)
    for x in (x0 + .12, (x0 + x1) / 2, x1 - .12): screw(g, K, (x, 1.652, z + d * .028), 'y', 1)
    if foot:
        K.paint(g, srgb(204, 204, 198), .45); out = 1 if x0 > 0 else -1; xa = x0 + .10 if x0 > 0 else x1 - .10; g.box(xa, FL, z + d * .30, .030, .30, .26, 't', bev=.008); g.box(xa + out * .62, FL, z + d * .30, .030, .30, .26, 't', bev=.008)
        K.paint(g, srgb(176, 178, 174), .35, .5)
        for k in range(4): g.tube([(xa + out * .10, FL + .06 + k * .055, z + d * .44), (xa + out * .60, FL + .06 + k * .055, z + d * .44)], .008, 5)
        K.paint(g, K.BLACK, .7); g.cyl((xa + out * .03, FL + .15, z + d * .30), (xa + out * .16, FL + .15, z + d * .30), .085, seg=14)

def loop(g, x, z, K):
    """barna, lekerekített kapaszkodó a dupla háttámla folyosói végén, oszlopon, csavarokkal"""
    K.paint(g, BR, .3); g.tube([(x, 1.10, z), (x, 1.70, z)], 0, prof=[(.012, .026), (.018, .018), (.018, -.018), (.012, -.026), (-.012, -.026), (-.018, -.018), (-.018, .018), (-.012, .026)])
    p = rrect(z, 1.822, .225, .245, .075, 5); g.tube([(x, b, a) for a, b, _, _ in p], 0, closed=True, prof=[(.020, .009), (.012, .019), (-.012, .019), (-.020, .009), (-.020, -.009), (-.012, -.019), (.012, -.019), (.020, -.009)])
    for y in (1.62, 1.585, 1.55, 1.30): [screw(g, K, (x + q * .018, y, z), 'x', q, .0055) for q in (-1, 1)]

def seats(g, C, isM, K, zb, L):
    ds = C['doors']
    for s in (1, -1):
        X = (AI + .012, WI - .012) if s > 0 else (-WI + .012, -AI - .012)
        for a, b in zip(ds, ds[1:]):
            p0, p1 = a + PO + .016, b - PO - .016; bench(g, *X, p0, 1, L, K); bench(g, *X, p1, -1, L, K); st = (p1 - p0) / 3
            for k in (1, 2):
                z = p0 + k * st; bench(g, *X, z, 1, L, K); bench(g, *X, z, -1, L, K)
                if L == 0: loop(g, s * (AI - .008), z, K)
        bench(g, *X, ds[-1] + PO + .016, 1, L, K)
        if not isM: bench(g, *X, ds[0] - PO - .016, -1, L, K)
    for z, d in (((zb - .012, -1),) if isM else ((zb - .012, -1), (-zb + .012, 1))): # ötszemélyes pad a kocsivégen
        bench(g, -WI + .012, WI - .012, z, d, L, K, foot=False); K.paint(g, srgb(150, 156, 152), .6); g.quad((-WI, FL, z + d * .42), (WI, FL, z + d * .42), (WI, 1.15, z + d * .42), (-WI, 1.15, z + d * .42), (0, 0, d))
    if L == 0: # keretezett padlófedelek a folyosón
        K.paint(g, srgb(196, 196, 188), .4, .35)
        for i, z in enumerate([a + PO + .75 + k * .95 for a in ds[:-1] for k in range(4)]):
            x, w, h = ((0, .30, .16), (.12, .34, .22), (-.12, .34, .22), (0, .26, .18))[i % 4]
            for q in (-1, 1): g.box(x, FL + .001, z + q * h / 2, w + .03, .004, .03, 'b'); g.box(x + q * w / 2, FL + .001, z, .03, .004, h, 'b'); [screw(g, K, (x + q * w / 2, FL + .005, z + e * h / 2), 'y', 1, .0045) for e in (-1, 1)]

def endwall(g, z, d, L, K):
    """kocsivégi belső fal; d: merre néz"""
    K.paint(g, WH, .42); g.quad((-WI, FL, z), (WI, FL, z), (WI, 2.44, z), (-WI, 2.44, z), (0, 0, d), sub=.4 if L == 0 else 0)
    K.paint(g, srgb(214, 214, 206), .4); g.poly([(-WI, 2.44), (WI, 2.44), (WI, 2.74), (1.03, 2.94), (.5, 3.02), (0, 3.055), (-.5, 3.02), (-1.03, 2.94), (-WI, 2.74)], [], lambda a, b: (a, b, z), (0, 0, d))
    if L: return
    K.paint(g, K.BROWN, .4); g.box(0, 2.425, z + d * .006, 2.46, .03, .012)
    for x in (-.32, .32, -1.2, 1.2): g.box(x, 1.63, z + d * .006, .026, .80, .012)
    for x in (-.62, .62): g.box(x, 2.45, z + d * .006, .022, .5, .01)
    u = (d, 0, 0); K.decal(g, 'posterA', (-d * .74, 2.06, z + d * .014), u, (0, 1, 0), .46, .33); K.decal(g, 'posterB', (d * .74, 2.06, z + d * .014), u, (0, 1, 0), .46, .33); K.decal(g, 'nosmoke', (0, 2.02, z + d * .008), u, (0, 1, 0), .17, .31); K.decal(g, 'exit', (0, 2.36, z + d * .008), u, (0, 1, 0), .09, .09)

def bulkhead(g, K, L):
    """fülke hátfala az utastér felől: kék, középen ajtó"""
    z = K.CABR; n = (0, 0, 1); K.paint(g, BLU, .28); g.quad((-WI, FL, z), (WI, FL, z), (WI, 2.62, z), (-WI, 2.62, z), n, sub=.4 if L == 0 else 0)
    K.paint(g, srgb(206, 208, 202), .4); g.poly([(-WI, 2.62), (WI, 2.62), (WI, 2.74), (1.03, 2.94), (.5, 3.02), (0, 3.055), (-.5, 3.02), (-1.03, 2.94), (-WI, 2.74)], [], lambda a, b: (a, b, z), n)
    if L: return
    K.paint(g, K.CORN, .5)
    for x in (-.36, .36): g.box(x, FL, z + .01, .035, 1.80, .02)
    g.box(0, 2.62, z + .01, 2.46, .03, .02); K.paint(g, BLU, .26); g.box(0, FL + .02, z + .008, .66, 1.76, .014)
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
