# A 2023-as gödöllői fülkefotó (1280x960) kamerájának és a pult méreteinek illesztése (Mac terminál):
#   /Applications/Blender.app/Contents/Resources/5.3/python/bin/python3* tools/cab/fit2023.py
# Ismertnek vett: a szélvédő nyílása (src/vehicle/dims.ts FRONT). A lapok mérete SZABAD, ezzel ellenőrizhető a méretarány.
import numpy as np
from math import sin, cos, pi
W, H = 1280, 960
ca = lambda x, y: (120 + x / 2.4, 560 + y / 2.4)
plates = {
 'P1': [ca(226,543), ca(409,543), ca(287,768), ca(90,765)], 'P2': [ca(622,538), ca(803,538), ca(748,775), ca(540,765)],
 'P3': [ca(375,327), ca(527,325), ca(432,490), ca(268,490)], 'P4': [ca(710,323), ca(862,322), ca(822,490), ca(650,487)],
 'P5': [ca(1050,323), ca(1203,322), ca(1200,487), ca(1028,485)], 'P6': [ca(1073,157), ca(1207,158), ca(1203,277), ca(1057,275)],
 'P7': [ca(780,160), ca(912,159), ca(880,283), ca(733,280)], 'P8': [ca(828,30), ca(946,30), ca(920,126), ca(790,124)],
 'P9': [ca(502,42), ca(703,42), ca(622,185), ca(440,185)]}
N = list(plates); XH, YB = 0.625, 1.71; ZG = -8.86
def rot(yaw, pitch, roll):
    cy, sy, cp, sp, cr, sr = cos(yaw), sin(yaw), cos(pitch), sin(pitch), cos(roll), sin(roll)
    Ry = np.array([[cy,0,-sy],[0,1,0],[sy,0,cy]]); Rx = np.array([[1,0,0],[0,cp,-sp],[0,sp,cp]]); Rz = np.array([[cr,-sr,0],[sr,cr,0],[0,0,1]])
    return Ry @ Rx @ Rz      # kamera -> kocsi; yaw + = jobbra
def proj(p, P):
    C = np.array(p[:3]); R = rot(*p[3:6]); q = R.T @ (np.array(P) - C); f = p[6]
    return np.array([W/2 + f*q[0]/-q[2], H/2 - f*q[1]/-q[2]])
def desk(p, x, z): return (x, p[7] + p[8]*(z - ZG), z)   # pult síkja: y(z)
def line(a, b, m):  # m távolsága az a-b képi egyenestől
    d = b - a; return (d[0]*(m[1]-a[1]) - d[1]*(m[0]-a[0]))/np.hypot(*d)
def res(p, full=False):
    r = []
    wz = lambda y: ZG + p[9]*(y - YB)
    P = lambda x, y: proj(p, (x, y, wz(y)))
    r += list((P(-XH, YB) - (268, 470))*0.5)
    for y1,y2,pts,x in [(YB,2.3,[(115,0),(190,235)],-XH),(YB,2.2,[(471,141),(477,262)],XH),(YB,2.2,[(507,140),(511,238)],1.215)]:
        a, b = P(x, y1), P(x, y2)
        for m in pts: r.append(line(a, b, np.array(m))*0.7)
    a, b = P(-XH, YB), P(1.0, YB)
    for m in [(300,440),(400,355),(470,297)]: r.append(line(a, b, np.array(m)))
    # rolórudak (talp a pulton, x = ±p[10], z = p[11])
    for s, foot, up in [(-1,(361,398),(300,145)),(1,(462,298),(452,145))]:
        a, b = proj(p, desk(p, s*p[10], p[11])), proj(p, (s*p[10], 2.3, p[11]))
        r += list(a - foot); r.append(line(a, b, np.array(up)))
    # oldalablak: függőleges élek és alsó él, x = 1.30 síkban
    for z, pts in [(p[12],[(566,40),(563,200)]),(p[13],[(732,20),(726,200)])]:
        a, b = proj(p, (1.30, 1.8, z)), proj(p, (1.30, 2.4, z))
        for m in pts: r.append(line(a, b, np.array(m)))
    a, b = proj(p, (1.30, p[14], -8.6)), proj(p, (1.30, p[14], -8.0))
    for m in [(620,250),(690,247)]: r.append(line(a, b, np.array(m)))
    k = 15
    for i, n in enumerate(N):
        x, z = p[k+2*i], p[k+2*i+1]; h = p[k+2*len(N)+i]/2
        # a lap teteje ~8 mm-rel a pult felett; a kép bal széle a kocsi eleje
        for (dx, dz), m in zip([(1,-1),(1,1),(-1,1),(-1,-1)], plates[n]):
            q = desk(p, x+dx*h, z+dz*h); q = (q[0], q[1]+0.008, q[2]); r += list(proj(p, q) - np.array(m))
    return np.array(r)
def lm(p):
    p = np.array(p, float); l = 1e-2; r = res(p); c = r@r
    for it in range(400):
        J = np.empty((len(r), len(p)))
        for i in range(len(p)): d = p.copy(); e = 1e-5*max(1, abs(p[i])); d[i] += e; J[:, i] = (res(d)-r)/e
        A = J.T@J; g = J.T@r
        while True:
            s = np.linalg.solve(A + l*np.diag(np.diag(A)+1e-9), -g); q = p+s; rq = res(q); cq = rq@rq
            if cq < c: done = c-cq < 1e-9*c; p, r, c = q, rq, cq; l = max(l/4, 1e-9); break
            l *= 4
            if l > 1e8: return p, r, c
        if done: break
    return p, r, c
if __name__ == '__main__':
    best = None
    for f0 in (450, 600, 800):
        for cz in (-8.2, -8.4):
            p0 = [-1.3, 2.25, cz, 1.3, -0.5, 0, f0, 1.68, 0.0, 0.0, 0.38, -8.78, -8.7, -8.0, 1.75]
            for i, n in enumerate(N): p0 += [-0.7 + 0.1*(i//3), -8.4]
            p0 += [0.06]*len(N)
            try: p, r, c = lm(p0)
            except Exception as e: print('hiba', e); continue
            print(f0, cz, round(c, 1), np.round(p[:15], 3))
            if best is None or c < best[2]: best = (p, r, c)
    p, r, c = best
    print('kamera', np.round(p[:3], 3), 'yaw/pitch/roll fok', np.round(np.degrees(p[3:6]), 2), 'f', round(p[6]), 'vfov', round(np.degrees(2*np.arctan(480/p[6])), 1))
    print('pult y', round(p[7], 3), 'lejtés', round(p[8], 3), 'szélvédő dőlés', round(p[9], 3), 'rúd x,z', np.round(p[10:12], 3), 'oldalablak', np.round(p[12:15], 3))
    for i, n in enumerate(N): print(n, 'x,z', np.round(p[15+2*i:17+2*i], 3), 'méret mm', round(1000*p[15+2*len(N)+i], 1))
    print('rms px', round(float(np.sqrt(np.mean(r**2))), 2), 'max', round(float(np.abs(r).max()), 1)); print(np.round(r[:32], 1))
    np.save('/Users/mac/Desktop/hev/out/fulke/fit2023.npy', p)
