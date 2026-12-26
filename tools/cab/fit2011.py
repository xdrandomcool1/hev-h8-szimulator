# A 2011-es csepeli fülkefotó (2918x2189, 5 mm, 1/2,3") kamerájának és a jobb pultrész síkjának illesztése. Előfeltétel: fit2023.py.
#   /Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13 tools/cab/fit2011.py
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, fit2023 as F
W, H = 2918, 2189; ZG, YB, YD, RX, RZ = F.ZG, F.YB, 1.724, 0.374, -8.824
def proj(p, P):
    q = F.rot(*p[3:6]).T @ (np.array(P) - p[:3]); return np.array([W/2 + p[6]*q[0]/-q[2], H/2 - p[6]*q[1]/-q[2]])
G = [[(748,903),(892,895),(900,1103),(741,1110)],[(911,892),(1060,884),(1074,1088),(914,1093)],[(1076,883),(1224,871),(1243,1071),(1089,1081)],[(1240,868),(1368,862),(1409,1057),(1262,1067)]]
SW = [(375,1222),(1417,1145),(1440,1288),(360,1362)]
def plane(p, z): return p[7] + p[8]*(z + 8.55)
def panel(p, x, z): return (x, plane(p, z), z)
P23 = np.load('/Users/mac/Desktop/hev/out/fulke/fit2023b.npy'); _pr = F.proj
def F23(P): return _pr(P23, P)
def res(p):
    r = []; wz = lambda y: ZG + 0.07*(y - YB)
    for s, foot, pts in [(-1,(150,815),[(181,700),(20,130)]),(1,(1522,742),[(1516,620),(1549,30)])]:
        a, b = proj(p, (s*RX, YD, RZ)), proj(p, (s*RX, 2.3, RZ+0.02)); r += list((a-foot)*0.3)
        for m in pts: r.append(F.line(a, b, np.array(m)))
    for x, pts in [(0.625,[(1975,0),(1875,630)]),(1.215,[(2850,0),(2690,480)])]:
        a, b = proj(p, (x, YB, wz(YB))), proj(p, (x, 2.3, wz(2.3)))
        for m in pts: r.append(F.line(a, b, np.array(m))*0.7)
    a, b = proj(p, (-0.3, YB, ZG)), proj(p, (0.8, YB, ZG))
    for m in [(300,709),(1300,648),(1800,627)]: r.append(F.line(a, b, np.array(m)))
    x0, pit, w, z0, z1 = p[9:14]
    for k in range(4):
        for (x, z), m in zip([(0,z0),(w,z0),(w,z1),(0,z1)], G[k]): r += list(0.5*(proj(p, panel(p, x0+k*pit+x, z)) - m))
    a0, a1, b0, b1 = p[14:18]
    for (x, z), m in zip([(a0,b0),(a1,b0),(a1,b1),(a0,b1)], SW): r += list(0.5*(proj(p, panel(p, x, z)) - m))
    r.append((p[6]-2365)/60)
    # a pultfedél sarkai MINDKÉT fotón (háromszögelés a 2023-as kamerával), ez rögzíti a sík távolságát
    xl, xr, zf, zb = p[18:22]
    for (x, z), m, q in [((xl,zf),(213,1412),(619,419)), ((xr,zf),(1565,1303),(622,339)), ((xr,zb),(1426,765),(526,310)), ((xl,zb),(345,880),None)]:
        P = panel(p, x, z); r += list(0.5*(proj(p, P) - m))
        if q is not None: r += list(2*(F23(P) - q))
    # az elefántcsont kar talpa a középső (vízszintes) lapon
    r += list(0.3*(proj(p, (-0.422, YD, -8.582)) - (100, 1020)))
    return np.array(r)
F.res = res
best = None
for sl in (0, -0.2, -0.4):
    for cx in (-0.1, 0.2):
        p0 = [cx, 2.2, -7.9, 0.1, -0.4, 0, 2365, 1.72, sl, -0.1, .07, .06, -8.6, -8.5, -.3, .15, -8.42, -8.36, -.42, .06, -8.34, -8.7]
        p, r, c = F.lm(p0); print(round(c,1), np.round(p, 3))
        if best is None or c < best[2]: best = (p, r, c)
p, r, c = best; print('kamera', np.round(p[:3],3), 'fok', np.round(np.degrees(p[3:6]),2), 'f', p[6], 'vfov', np.degrees(2*np.arctan(H/2/p[6])))
print('panel y(-8.55)', p[7], 'lejtés', p[8], 'műszer x0,osztás,szél,z0,z1', np.round(p[9:14],4), 'kapcsolósor', np.round(p[14:18],4), 'fedél xl,xr,zf,zb', np.round(p[18:22],3), 'y elöl/hátul', plane(p,p[20]), plane(p,p[21])); print(np.round(r,1))
np.save('/Users/mac/Desktop/hev/out/fulke/fit2011.npy', p)
