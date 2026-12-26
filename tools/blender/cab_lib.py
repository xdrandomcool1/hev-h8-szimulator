# Közös geometriaépítő a fülkéhez (Blender 5.3, bmesh + numpy). A fülke a kocsi keretében épül: x jobbra, y fel, -z előre, méterben.
import bpy, bmesh, numpy as np, math
from mathutils import Matrix, Vector
I4 = Matrix.Identity(4)
def T(x, y, z): return Matrix.Translation((x, y, z))
def R(deg, ax): return Matrix.Rotation(math.radians(deg), 4, ax)
class Prim:
    __slots__ = ('v', 'f', 'wear', 'uv')
    def __init__(s, v, f, wear=None, uv=None): s.v = np.asarray(v, float).reshape(-1, 3); s.f = [tuple(q) for q in f]; s.wear = wear or [0.0]*len(f); s.uv = uv
def from_bm(bm, wearset=()):
    bm.verts.index_update(); v = [tuple(q.co) for q in bm.verts]; f = [tuple(l.vert.index for l in q.loops) for q in bm.faces]; w = [1.0 if q in wearset else 0.0 for q in bm.faces]; bm.free(); return Prim(v, f, w)
def box(sx, sy, sz, r=0.0, seg=2, c=(0, 0, 0), edges=None):
    """tégla középponttal c, élletörés r; edges(mid, dir) szűrő"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation(c) @ Matrix.Diagonal((sx, sy, sz, 1)))
    wf = set()
    if r > 0:
        es = [e for e in bm.edges if edges is None or edges((e.verts[0].co+e.verts[1].co)/2 - Vector(c), (e.verts[1].co-e.verts[0].co).normalized())]
        wf = set(bmesh.ops.bevel(bm, geom=es, offset=min(r, 0.499*min(sx, sy, sz)), segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)['faces'])
    return from_bm(bm, wf)
def prism(poly, h, r=0.0, seg=2, bottom=True, taper=0.0):
    """sokszög az xz síkban (x,z), felfelé (y) kihúzva 0..h; r: a felső perem letörése"""
    bm = bmesh.new(); n = len(poly); b = [bm.verts.new((x, 0, z)) for x, z in poly]; cx = sum(p[0] for p in poly)/n; cz = sum(p[1] for p in poly)/n
    t = [bm.verts.new((x+(cx-x)*taper, h, z+(cz-z)*taper)) for x, z in poly]
    bm.faces.new(t); 
    if bottom: bm.faces.new(b[::-1])
    for i in range(n): bm.faces.new((b[i], b[(i+1) % n], t[(i+1) % n], t[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); 
    if not bottom and bm.faces[:][0].normal.y < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    wf = set()
    if r > 0:
        ts = set(t); es = [e for e in bm.edges if e.verts[0] in ts and e.verts[1] in ts]; wf = set(bmesh.ops.bevel(bm, geom=es, offset=r, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)['faces'])
    return from_bm(bm, wf)
def lathe(prof, n=24, cap0=True, cap1=True, a0=0, a1=360):
    """forgástest az y tengely körül; prof: (r, y) alulról felfelé"""
    v = []; f = []; full = abs(a1-a0) >= 360; m = n if full else n+1
    for r, y in prof:
        for i in range(m): a = math.radians(a0+(a1-a0)*i/n); v.append((math.cos(a)*r, y, -math.sin(a)*r))
    for j in range(len(prof)-1):
        for i in range(n):
            a, b = j*m+i, j*m+(i+1) % m; c, d = a+m, b+m
            if prof[j][0] < 1e-7: f.append((a, d, c))
            elif prof[j+1][0] < 1e-7: f.append((a, b, c))
            else: f.append((a, b, d, c))
    if full and cap0 and prof[0][0] > 1e-7: f.append(tuple(range(m))[::-1])
    if full and cap1 and prof[-1][0] > 1e-7: k = (len(prof)-1)*m; f.append(tuple(range(k, k+m)))
    return Prim(v, f)
def cyl(r, h, n=20, r2=None, bev=0.0, c=(0, 0, 0)):
    r2 = r if r2 is None else r2; p = [(r, 0)]
    if bev > 0: p += [(r2, h-bev), (r2-bev*0.35, h-bev*0.3), (r2-bev, h)]
    else: p += [(r2, h)]
    q = lathe(p, n); q.v += np.array(c); return q
def dome(r, h, n=16, m=5, y0=0.0): return lathe([(r, y0)] + [(r*math.cos(k/m*math.pi/2) if k < m else 0, y0+h*math.sin(k/m*math.pi/2)) for k in range(1, m+1)], n, cap0=False)
def tube(pts, r, n=8, cap=True, closed=False):
    P = [Vector(p) for p in pts]; v = []; f = []; up = None; k = len(P); rr = r if hasattr(r, '__len__') else [r]*k
    for i, p in enumerate(P):
        a = P[i-1] if (i > 0 or closed) else p; b = P[(i+1) % k] if (i < k-1 or closed) else p; t = (b-a).normalized()
        if up is None: up = t.orthogonal().normalized()
        up = (up - t*up.dot(t)).normalized(); s = t.cross(up)
        for j in range(n): an = 2*math.pi*j/n; q = p + (up*math.cos(an)+s*math.sin(an))*rr[i]; v.append(tuple(q))
    for i in range(k if closed else k-1):
        for j in range(n): a, b = i*n+j, i*n+(j+1) % n; c, d = ((i+1) % k)*n+j, ((i+1) % k)*n+(j+1) % n; f.append((a, b, d, c))
    if cap and not closed: f.append(tuple(range(n))[::-1]); f.append(tuple(range((k-1)*n, k*n)))
    return Prim(v, f)
def bez(ctrl, n=24):
    """Catmull–Rom görbe a megadott pontokon át"""
    P = [Vector(p) for p in ctrl]; P = [P[0]*2-P[1]] + P + [P[-1]*2-P[-2]]; o = []
    for i in range(1, len(P)-2):
        for k in range(n):
            t = k/n; a, b, c, d = P[i-1:i+3]; o.append(tuple(0.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3)))
    return o + [tuple(P[-2])]
def rrect(w, h, r, n=5, cx=0, cy=0):
    o = []
    for sx, sy, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n+1): t = math.radians(a+90*i/n); o.append((cx+sx*(w/2-r)+math.cos(t)*r, cy+sy*(h/2-r)+math.sin(t)*r))
    return o
def ringface(outer, inner):
    """két azonos pontszámú zárt görbe (3D pontok) közti szalag"""
    n = len(outer); return Prim(list(outer)+list(inner), [(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)])
def card(w, h, uv, y=0.0):
    """fekvő lap az xz síkban, a felirat teteje -z; uv = [u0,v0,u1,v1]"""
    u0, v0, u1, v1 = uv; return Prim([(-w/2, y, h/2), (w/2, y, h/2), (w/2, y, -h/2), (-w/2, y, -h/2)], [(0, 1, 2, 3)], uv=[[(u0, v0), (u1, v0), (u1, v1), (u0, v1)]])
def disc(r, uv, y=0.0, n=40, r0=0.0, a0=0, a1=360):
    u0, v0, u1, v1 = uv; cu, cv, du, dv = (u0+u1)/2, (v0+v1)/2, (u1-u0)/2, (v1-v0)/2; v = []; f = []; U = []
    P = lambda a, q: ((math.cos(a)*q, y, -math.sin(a)*q), (cu+math.cos(a)*q/r*du, cv+math.sin(a)*q/r*dv))
    for i in range(n):
        a, b = math.radians(a0+(a1-a0)*i/n), math.radians(a0+(a1-a0)*(i+1)/n); k = len(v)
        c = [P(a, r0), P(a, r), P(b, r), P(b, r0)] if r0 > 0 else [P(a, 0), P(a, r), P(b, r)]
        v += [q[0] for q in c]; f.append(tuple(range(k, k+len(c)))); U.append([q[1] for q in c])
    return Prim(v, f, uv=U)
def quad(a, b, c, d, uv=None): return Prim([a, b, c, d], [(0, 1, 2, 3)], uv=[uv] if uv else None)
def merge(*ps):
    v = []; f = []; w = []; k = 0
    for p in ps: v += [tuple(q) for q in p.v]; f += [tuple(i+k for i in q) for q in p.f]; w += p.wear; k += len(p.v)
    return Prim(v, f, w)

class Builder:
    """Alkatrészek gyűjtése: minden laphoz szín, érdesség, fémesség, fajta (kind), lámpaindex, csont, kopás, fénytérkép-súly."""
    def __init__(s, mats, cells): s.mats = mats; s.cells = cells; s.items = []; s.bones = []; s.stack = [I4]; s.group = 'desk'; s.bone = 0
    def push(s, m): s.stack.append(s.stack[-1] @ m); return s
    def pop(s): s.stack.pop(); return s
    @property
    def M(s): return s.stack[-1]
    def add(s, prim, mat, m=I4, lamp=255, color=None, wear=None, kind=None):
        col, ro, me, kd = s.mats[mat]; M = s.M @ m; A = np.array(M); v = prim.v @ A[:3, :3].T + A[:3, 3]; flip = np.linalg.det(A[:3, :3]) < 0
        f = [q[::-1] for q in prim.f] if flip else prim.f; uv = [q[::-1] for q in prim.uv] if (flip and prim.uv) else prim.uv
        s.items.append(dict(v=v, f=f, wear=prim.wear if wear is None else [wear]*len(f), uv=uv, col=color or col, ro=ro, me=me, kind=kd if kind is None else kind, lamp=lamp, bone=s.bone, group=s.group))
    def begin(s, name, m, **anim):
        """új csont: m a forgáspont kerete a szülőkerethez képest; ami ezután készül, a csonthoz tartozik (a helyi keretben)"""
        M = s.M @ m; s.bones.append(dict(name=name, m=[M[r][c] for c in range(4) for r in range(4)], **anim)); s.bone = len(s.bones); s.stack.append(M); s._g = s.group; s.group = 'moving'
    def end(s): s.stack.pop(); s.bone = 0; s.group = s._g
