"""Geometriaépítő az MXA-modellhez (a Blender beépített Pythonjával fut: mathutils tesszeláció + BVH).
Minden csúcs: pozíció, normál, uv (méterben), szín (sRGB 0..1), festékjel (0 = a szerelvény zöldje), felület (érdesség, fémesség, belső tér), csont, lámpa."""
import math, json, struct, random
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
from mathutils.bvhtree import BVHTree

def srgb(r, g, b): return (r / 255, g / 255, b / 255)

class Geo:
    def __init__(self, lod=0):
        self.lod = lod; self.parts = {}; self.mat = 'solid'; self.bone = 0; self.col = (1, 1, 1); self.paint = 1.0
        self.rough = .6; self.metal = 0.0; self.inn = 0.0; self.lamp = 0; self.mirror = False; self.off = (0, 0, 0); self.rot = 0; self.noao = 0
    def st(self, **k):
        """állapotváltás a with-hez hasonlóan: visszaadja a régit"""
        old = {q: getattr(self, q) for q in k}
        for q, v in k.items(): setattr(self, q, v)
        return old
    def _p(self):
        return self.parts.setdefault(self.mat, dict(p=[], n=[], uv=[], c=[], s=[], b=[], i=[]))
    def tf(self, p, vec=False):
        x, y, z = p
        if self.rot: x, z = -x, -z
        if self.mirror: x = -x
        if not vec: x += self.off[0]; y += self.off[1]; z += self.off[2]
        return (x, y, z)
    def v(self, p, n, uv=(0, 0)):
        q = self._p(); q['p'].append(self.tf(p)); l = math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) or 1
        q['n'].append(self.tf((n[0] / l, n[1] / l, n[2] / l), True)); q['uv'].append(uv)
        q['c'].append((*self.col, self.paint)); q['s'].append((self.rough, self.metal, self.inn, self.lamp / 255 if self.mat == 'lamp' else self.noao)); q['b'].append(self.bone)
        return len(q['p']) - 1
    def t(self, a, b, c):
        """háromszög; a körüljárást a csúcsnormálokhoz igazítja"""
        q = self._p(); P, N = q['p'], q['n']; A, B, C = P[a], P[b], P[c]
        u = (B[0] - A[0], B[1] - A[1], B[2] - A[2]); w = (C[0] - A[0], C[1] - A[1], C[2] - A[2])
        x = (u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0])
        if x[0] ** 2 + x[1] ** 2 + x[2] ** 2 < 1e-16: return
        d = sum(x[k] * (N[a][k] + N[b][k] + N[c][k]) for k in range(3))
        q['i'] += [a, b, c] if d >= 0 else [a, c, b]
    # --- elemi felületek
    def quad(self, a, b, c, d, n=None, uv=None, sub=0):
        """a,b,c,d körben. sub: legnagyobb élhossz (AO-hoz)"""
        A, B, C, D = map(Vector, (a, b, c, d))
        if n is None:
            n = (B - A).cross(D - A)
            if n.length < 1e-10: n = (C - B).cross(C - D)
        lu, lv = (B - A).length, (D - A).length
        if uv is None: uv = (0, 0, lu, lv)
        nu = nv = 1
        if sub and self.lod == 0: nu, nv = max(1, math.ceil(lu / sub)), max(1, math.ceil(lv / sub))
        g = []
        for j in range(nv + 1):
            r = []
            for i in range(nu + 1):
                s, t = i / nu, j / nv; p = (A * (1 - s) + B * s) * (1 - t) + (D * (1 - s) + C * s) * t
                r.append(self.v(p, n, (uv[0] + (uv[2] - uv[0]) * s, uv[1] + (uv[3] - uv[1]) * t)))
            g.append(r)
        for j in range(nv):
            for i in range(nu): self.t(g[j][i], g[j][i + 1], g[j + 1][i + 1]); self.t(g[j][i], g[j + 1][i + 1], g[j + 1][i])
    def grid(self, rows, nrm=None, uvs=None, closed=False, flip=False):
        """pontrács (sorok listája), sima normálokkal"""
        R, C = len(rows), len(rows[0]); P = [[Vector(p) for p in r] for r in rows]; ids = []
        for j in range(R):
            r = []
            for i in range(C):
                if nrm: n = nrm[j][i]
                else:
                    if closed: a, b = P[j][(i + 1) % (C - 1)], P[j][(i - 1) % (C - 1)]
                    else: a, b = P[j][min(C - 1, i + 1)], P[j][max(0, i - 1)]
                    c, d = P[min(R - 1, j + 1)][i], P[max(0, j - 1)][i]
                    n = (a - b).cross(c - d)
                    if n.length < 1e-12: n = Vector((0, 1, 0))
                    if flip: n = -n
                uv = uvs[j][i] if uvs else (P[j][i].z, P[j][i].y + P[j][i].x)
                r.append(self.v(P[j][i], n, uv))
            ids.append(r)
        return ids
    def fill(self, ids):
        for j in range(len(ids) - 1):
            for i in range(len(ids[0]) - 1): self.t(ids[j][i], ids[j][i + 1], ids[j + 1][i + 1]); self.t(ids[j][i], ids[j + 1][i + 1], ids[j + 1][i])
    def poly(self, outer, holes, fn, n, uvf=None):
        """síkidom lyukakkal; fn(a,b) -> 3D pont, n: normál (vektor)"""
        pl = [[Vector((p[0], p[1], 0)) for p in r] for r in [outer, *holes]]; flat = [q for r in pl for q in r]
        ids = [self.v(fn(q.x, q.y), n, uvf(q.x, q.y) if uvf else (q.x, q.y)) for q in flat]
        for a, b, c in tessellate_polygon(pl): self.t(ids[a], ids[b], ids[c])
    # --- testek
    def box(self, x, y, z, w, h, d, skip='', bev=0.0, sub=0):
        """alsó lap közepe (x,y,z); bev: élletörés (csak közeli LOD)"""
        x0, x1, y0, y1, z0, z1 = x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2
        if bev and self.lod == 0:
            b = min(bev, w / 2.01, h / 2.01, d / 2.01); X = [x0, x0 + b, x1 - b, x1]; Y = [y0, y0 + b, y1 - b, y1]; Z = [z0, z0 + b, z1 - b, z1]
            c = Vector((x, y + h / 2, z)); hx, hy, hz = w / 2 - b, h / 2 - b, d / 2 - b
            def nn(p): # lekerekített doboz normálja
                q = Vector(p) - c; return Vector((q.x - max(-hx, min(hx, q.x)), q.y - max(-hy, min(hy, q.y)), q.z - max(-hz, min(hz, q.z))))
            def face(P, N): # P: 4 pont a lapon (beljebb húzva), mindegyik síknormállal
                i = [self.v(p, N, (p[0] + p[2], p[1])) for p in P]; self.t(i[0], i[1], i[2]); self.t(i[0], i[2], i[3])
            F = {'e': ([(x1, Y[1], Z[1]), (x1, Y[1], Z[2]), (x1, Y[2], Z[2]), (x1, Y[2], Z[1])], (1, 0, 0)), 'w': ([(x0, Y[1], Z[1]), (x0, Y[1], Z[2]), (x0, Y[2], Z[2]), (x0, Y[2], Z[1])], (-1, 0, 0)),
                 't': ([(X[1], y1, Z[1]), (X[2], y1, Z[1]), (X[2], y1, Z[2]), (X[1], y1, Z[2])], (0, 1, 0)), 'b': ([(X[1], y0, Z[1]), (X[2], y0, Z[1]), (X[2], y0, Z[2]), (X[1], y0, Z[2])], (0, -1, 0)),
                 's': ([(X[1], Y[1], z1), (X[2], Y[1], z1), (X[2], Y[2], z1), (X[1], Y[2], z1)], (0, 0, 1)), 'n': ([(X[1], Y[1], z0), (X[2], Y[1], z0), (X[2], Y[2], z0), (X[1], Y[2], z0)], (0, 0, -1))}
            for k, (P, N) in F.items():
                if k not in skip: face(P, N)
            # élek (12) – 1 lapos letörés, simított normállal
            def edge(p, q, r, s, n1, n2):
                i = [self.v(p, n1, (0, 0)), self.v(q, n1, (1, 0)), self.v(r, n2, (1, .01)), self.v(s, n2, (0, .01))]; self.t(i[0], i[1], i[2]); self.t(i[0], i[2], i[3])
            for sx, xa, xi in ((1, x1, X[2]), (-1, x0, X[1])):
                if ('e' if sx > 0 else 'w') in skip: continue
                for sy, ya, yi in ((1, y1, Y[2]), (-1, y0, Y[1])):
                    if ('t' if sy > 0 else 'b') not in skip: edge((xa, yi, Z[1]), (xa, yi, Z[2]), (xi, ya, Z[2]), (xi, ya, Z[1]), (sx, 0, 0), (0, sy, 0))
                for sz, za, zi in ((1, z1, Z[2]), (-1, z0, Z[1])):
                    if ('s' if sz > 0 else 'n') not in skip: edge((xa, Y[1], zi), (xa, Y[2], zi), (xi, Y[2], za), (xi, Y[1], za), (sx, 0, 0), (0, 0, sz))
            for sy, ya, yi in ((1, y1, Y[2]), (-1, y0, Y[1])):
                if ('t' if sy > 0 else 'b') in skip: continue
                for sz, za, zi in ((1, z1, Z[2]), (-1, z0, Z[1])):
                    if ('s' if sz > 0 else 'n') not in skip: edge((X[1], ya, zi), (X[2], ya, zi), (X[2], yi, za), (X[1], yi, za), (0, sy, 0), (0, 0, sz))
            return
        q = self.quad
        if 's' not in skip: q((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1), (0, 0, 1), sub=sub)
        if 'n' not in skip: q((x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0), (0, 0, -1), sub=sub)
        if 'e' not in skip: q((x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (1, 0, 0), sub=sub)
        if 'w' not in skip: q((x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0), (-1, 0, 0), sub=sub)
        if 't' not in skip: q((x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0), (0, 1, 0), sub=sub)
        if 'b' not in skip: q((x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (0, -1, 0), sub=sub)
    def cyl(self, a, b, r0, r1=None, seg=12, caps=True):
        r1 = r0 if r1 is None else r1; A, B = Vector(a), Vector(b); ax = (B - A); L = ax.length; ax.normalize()
        u = (Vector((0, 1, 0)) if abs(ax.y) < .9 else Vector((1, 0, 0))).cross(ax).normalized(); w = ax.cross(u); lo = []; hi = []
        for i in range(seg + 1):
            t = i / seg * 2 * math.pi; d = u * math.cos(t) + w * math.sin(t); n = d + ax * ((r0 - r1) / L)
            lo.append(self.v(A + d * r0, n, (t * r0, 0))); hi.append(self.v(B + d * r1, n, (t * r0, L)))
        for i in range(seg): self.t(lo[i], lo[i + 1], hi[i + 1]); self.t(lo[i], hi[i + 1], hi[i])
        if caps:
            for P, r, s in ((A, r0, -1), (B, r1, 1)):
                if r < 1e-5: continue
                ids = [self.v(P + (u * math.cos(i / seg * 2 * math.pi) + w * math.sin(i / seg * 2 * math.pi)) * r, ax * s) for i in range(seg)]
                for i in range(1, seg - 1): self.t(ids[0], ids[i], ids[i + 1])
    def tube(self, pts, r, seg=6, closed=False, prof=None):
        """cső vagy tetszőleges (a,b) profil pontsoron, csavarodásmentes kerettel"""
        P = [Vector(p) for p in pts]; n = len(P); fr = []; u = None
        for i in range(n):
            a = P[(i - 1) % n] if closed else P[max(0, i - 1)]; b = P[(i + 1) % n] if closed else P[min(n - 1, i + 1)]; t = (b - a).normalized()
            if u is None: u = (Vector((0, 1, 0)) if abs(t.y) < .9 else Vector((1, 0, 0))); u = (u - t * u.dot(t)).normalized()
            else: u = (u - t * u.dot(t)).normalized()
            fr.append((u.copy(), t.cross(u)))
        pr = prof or [(math.cos(k / seg * 2 * math.pi) * r, math.sin(k / seg * 2 * math.pi) * r) for k in range(seg)]; m = len(pr); rows = []; L = 0
        rng = list(range(n)) + ([0] if closed else [])
        for q, i in enumerate(rng):
            if q: L += (P[i] - P[rng[q - 1]]).length
            row = []
            for k in range(m + 1):
                a, b = pr[k % m]; d = fr[i][0] * a + fr[i][1] * b
                row.append(self.v(P[i] + d, d if not prof else d, (L, k / m * 2 * math.pi * (r or .02))))
            rows.append(row)
        self.fill(rows)
        if not closed:
            for i, s in ((0, -1), (-1, 1)):
                t = (P[1] - P[0]) if i == 0 else (P[-1] - P[-2]); ids = [self.v(P[i] + fr[i][0] * a + fr[i][1] * b, t * s) for a, b in pr]
                for k in range(1, m - 1): self.t(ids[0], ids[k], ids[k + 1])
    def lathe(self, prof, seg=16, axis='x', c=(0, 0, 0), sgn=1):
        """forgástest: prof [(r, t)] a tengely mentén t; axis 'x','y','z'"""
        rows = []
        for j, (r, t) in enumerate(prof):
            a = prof[max(0, j - 1)]; b = prof[min(len(prof) - 1, j + 1)]; dr, dt = b[0] - a[0], b[1] - a[1]; nr, nt = dt, -dr; row = []
            for i in range(seg + 1):
                q = i / seg * 2 * math.pi; co, si = math.cos(q), math.sin(q)
                def m(R, T): return {'x': (T * sgn, R * co, R * si), 'y': (R * co, T * sgn, R * si), 'z': (R * co, R * si, T * sgn)}[axis]
                p = m(r, t); row.append(self.v((p[0] + c[0], p[1] + c[1], p[2] + c[2]), m(nr, nt), (q * .35, t + r)))
            rows.append(row)
        self.fill(rows)
    def facet(self, prof, seg=16, axis='x', c=(0, 0, 0), sgn=1):
        """forgástest éles élekkel"""
        for a, b in zip(prof, prof[1:]): self.lathe([a, b], seg, axis, c, sgn)
    def ring(self, path, prof, fn, nz, closed=True):
        """keret egy síkbeli zárt vonal mentén. path: [(a, b, na, nb)] kifelé mutató síknormállal; prof: [(kifelé, mélység)]; fn(a,b,mélység)->3D; nz: a mélység iránya (3D)"""
        O = Vector(fn(0, 0, 0)); ea = Vector(fn(1, 0, 0)) - O; eb = Vector(fn(0, 1, 0)) - O; nzv = Vector(nz); m = len(path)
        for (o0, d0), (o1, d1) in zip(prof, prof[1:]):
            do, dd = o1 - o0, d1 - d0; l = math.hypot(do, dd) or 1; no, nd = -dd / l, do / l # profil balra-normálja
            if nd < 0 or (abs(nd) < 1e-6 and False): pass
            rows = [[], []]
            for i in range(m + (1 if closed else 0)):
                a, b, na, nb = path[i % m]; nn = (ea * na + eb * nb) * no * self.rs + nzv * nd * self.rs
                for k, (o, d) in enumerate(((o0, d0), (o1, d1))): rows[k].append(self.v(fn(a + na * o, b + nb * o, d), nn, (a + b, o + d)))
            self.fill(rows)
    rs = 1

def rrect(cx, cy, w, h, r, seg=4, rt=None):
    """lekerekített téglalap pontjai kifelé mutató normállal, óramutatóval ellentétesen. r alul, rt felül"""
    rt = r if rt is None else rt; o = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        q = rt if sy > 0 else r; x, y = cx + sx * (w / 2 - q), cy + sy * (h / 2 - q)
        for i in range(seg + 1):
            t = math.radians(a0 + 90 * i / seg); o.append((x + math.cos(t) * q, y + math.sin(t) * q, math.cos(t), math.sin(t)))
    return o

def off(path, d): return [(a + na * d, b + nb * d) for a, b, na, nb in path]

# ---------------------------------------------------------------- AO
def bake_ao(targets, occluders, rays=40, reach=1.7, seed=7, ground=-0.12, extra=()):
    """csúcsonkénti környezeti takarás a szín szorzójaként. targets/occluders: Geo-listák"""
    V, T = [], []
    for g in occluders:
        for m, q in g.parts.items():
            if m in ('glass', 'decal', 'lamp'): continue
            o = len(V); V += q['p']; I = q['i']; T += [(I[k] + o, I[k + 1] + o, I[k + 2] + o) for k in range(0, len(I), 3)]
    o = len(V); V += [(-9, ground, -30), (9, ground, -30), (9, ground, 30), (-9, ground, 30)]; T += [(o, o + 1, o + 2), (o, o + 2, o + 3)]
    bvh = BVHTree.FromPolygons(V, T, epsilon=0.0); rnd = random.Random(seed); dirs = []
    for i in range(rays): # Hammersley, koszinusz-súlyozott
        u = (i + .5) / rays; v = 0; k = i; f = .5
        while k: v += f * (k & 1); k >>= 1; f /= 2
        r = math.sqrt(u); dirs.append((r * math.cos(2 * math.pi * v), r * math.sin(2 * math.pi * v), math.sqrt(1 - u)))
    cache = {}; cast = bvh.ray_cast
    for g in targets:
        for m, q in g.parts.items():
            if m in ('glass', 'decal', 'lamp'): continue
            for i, (p, n) in enumerate(zip(q['p'], q['n'])):
                if q['s'][i][3] == 1: continue
                key = (round(p[0], 3), round(p[1], 3), round(p[2], 3), round(n[0], 1), round(n[1], 1), round(n[2], 1)); a = cache.get(key)
                if a is None:
                    N = Vector(n); U = (Vector((0, 1, 0)) if abs(N.y) < .9 else Vector((1, 0, 0))).cross(N).normalized(); W = N.cross(U); O = Vector(p) + N * .012; s = 0
                    if q['s'][i][2] > .5: # utastér: az ablakokon át látszó ég és talaj, plusz a világos falakról szórt fény
                        for dx, dy, dz in dirs:
                            D = U * dx + W * dy + N * dz; h = cast(O, D, 40)
                            s += (1.0 if D.y > -.05 else .5) if h[3] is None else .30 * min(1, h[3] / .8) + (.10 if h[1] is not None and h[0].y > 1.6 else .0)
                        a = cache[key] = max(.05, min(1.0, 1.55 * s / rays))
                    else:
                        for dx, dy, dz in dirs:
                            h = cast(O, U * dx + W * dy + N * dz, reach)
                            if h[3] is not None: s += 1 - h[3] / reach
                        a = cache[key] = max(.12, 1 - s / rays) ** 1.25
                c = q['c'][i]; k = math.sqrt(a) # a szín négyzetesen kódolt (lásd material.ts), ezért gyök
                q['c'][i] = (c[0] * k, c[1] * k, c[2] * k, c[3])
    return len(cache)

# ---------------------------------------------------------------- GLB
def write_glb(path, meshes, extras):
    """meshes: {név: Geo}. Egyszerű GLB: POSITION f32, NORMAL i8n, TEXCOORD_0 f32, COLOR_0 u8n, _SURF u8n, _BONE u8"""
    buf = bytearray(); views, accs, ms, nodes = [], [], [], []
    def add(data, ct, typ, count, norm=False, target=34962, mm=None, stride=None):
        while len(buf) % 4: buf.append(0)
        v = dict(buffer=0, byteOffset=len(buf), byteLength=len(data), target=target)
        if stride: v['byteStride'] = stride
        views.append(v); buf.extend(data); a = dict(bufferView=len(views) - 1, componentType=ct, count=count, type=typ)
        if norm: a['normalized'] = True
        if mm: a['min'], a['max'] = mm
        accs.append(a); return len(accs) - 1
    mats = []
    u8 = lambda v: max(0, min(255, round(v * 255)))
    for name, g in meshes.items():
        prims = []
        for m, q in g.parts.items():
            if not q['i']: continue
            # azonos csúcsok összevonása
            seen, remap = {}, []; P, N, U, C, S, B = [], [], [], [], [], []
            for p, n, uv, c, s, b in zip(q['p'], q['n'], q['uv'], q['c'], q['s'], q['b']):
                k = (round(p[0], 5), round(p[1], 5), round(p[2], 5), round(n[0] * 120), round(n[1] * 120), round(n[2] * 120), round(uv[0], 4), round(uv[1], 4), *map(u8, c), *map(u8, s), b); j = seen.get(k)
                if j is None: j = seen[k] = len(P) // 3; P += p; N += n; U += uv; C += c; S += s; B.append(b)
                remap.append(j)
            I = []
            for k in range(0, len(q['i']), 3):
                a, b, c = (remap[q['i'][k + e]] for e in range(3))
                if a != b and b != c and a != c: I += [a, b, c]
            n = len(B); mm = ([min(P[k::3]) for k in range(3)], [max(P[k::3]) for k in range(3)])
            nb = bytearray()
            for k in range(n): nb += struct.pack('4b', *(max(-127, min(127, round(N[k * 3 + e] * 127))) for e in range(3)), 0)
            at = dict(POSITION=add(struct.pack(f'<{len(P)}f', *P), 5126, 'VEC3', n, mm=mm), NORMAL=add(nb, 5120, 'VEC3', n, True, stride=4), TEXCOORD_0=add(struct.pack(f'<{len(U)}f', *U), 5126, 'VEC2', n),
                      COLOR_0=add(bytes(map(u8, C)), 5121, 'VEC4', n, True), _SURF=add(bytes(map(u8, S)), 5121, 'VEC4', n, True), _BONE=add(b''.join(bytes((b, 0, 0, 0)) for b in B), 5121, 'SCALAR', n, stride=4))
            if m not in mats: mats.append(m)
            ix = add(struct.pack(f'<{len(I)}I', *I), 5125, 'SCALAR', len(I), target=34963) if n > 65535 else add(struct.pack(f'<{len(I)}H', *I), 5123, 'SCALAR', len(I), target=34963)
            prims.append(dict(attributes=at, indices=ix, material=mats.index(m)))
        ms.append(dict(name=name, primitives=prims)); nodes.append(dict(name=name, mesh=len(ms) - 1))
    while len(buf) % 4: buf.append(0)
    js = json.dumps(dict(asset=dict(version='2.0', generator='tools/blender/mxa.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))), extras=extras)], nodes=nodes, meshes=ms, materials=[dict(name=m) for m in mats], accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(buf))]), separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(buf)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(buf), b'BIN\0') + buf)
    return len(buf)
