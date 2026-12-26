# A fülke hálójának lezárása: normálok, fénytérkép-UV, Cycles-sütés, bináris kimenet.
import bpy, os, json, math, numpy as np
from mathutils import Matrix, Vector
def lin(c): c = np.asarray(c, float); return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
WEIGHT = {'instr': 2.6, 'desk': 1.9, 'moving': 1.7, 'walls': .75, 'under': .45}
def write(ROOT, B, glass, disp, mirr, meta, bake=True, samples=96, preview=False):
    items = B.items; bpy.ops.wm.read_factory_settings(use_empty=True); scn = bpy.context.scene
    V, F, src = [], [], []; k = 0
    for i, it in enumerate(items):
        V.append(it['v']); F += [tuple(q+k for q in f) for f in it['f']]; src += [(i, j) for j in range(len(it['f']))]; k += len(it['v'])
    V = np.vstack(V); me = bpy.data.meshes.new('cab'); me.from_pydata(V.tolist(), [], F); me.update(); ob = bpy.data.objects.new('cab', me); scn.collection.objects.link(ob)
    assert len(me.polygons) == len(F), 'elveszett lap'
    nf = len(F); src = np.array(src); grp = [items[i]['group'] for i, _ in src]; print('lap', nf, 'csúcs', len(V), 'elem', len(items))
    # --- normálok: szögkorlátos, területtel súlyozott sarok-normál elemenként (hegesztett helyzet szerint)
    A = np.array([p.area for p in me.polygons]); N = np.array([tuple(p.normal) for p in me.polygons]); ls = np.array([p.loop_start for p in me.polygons]); lt = np.array([p.loop_total for p in me.polygons]); lv = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', lv)
    fl = np.repeat(np.arange(nf), lt); itf = src[:, 0]; key = {}; q = np.round(V*2e4).astype(np.int64)
    adj = {}
    for l in range(len(lv)): adj.setdefault((itf[fl[l]],) + tuple(q[lv[l]]), []).append(fl[l])
    cn = np.empty((len(lv), 3)); ct = math.cos(math.radians(52))
    for l in range(len(lv)):
        f = fl[l]; fs = np.array(adj[(itf[f],) + tuple(q[lv[l]])]); w = A[fs]*(N[fs]@N[f] > ct); n = (N[fs]*w[:, None]).sum(0); L = np.linalg.norm(n); cn[l] = n/L if L > 1e-12 else N[f]
    # --- UV0: atlasz vagy méteres vetület
    uv0 = np.empty((len(lv), 2)); wu = B.cells['white']; wc = ((wu[0]+wu[2])/2, (wu[1]+wu[3])/2)
    for f in range(nf):
        i, j = src[f]; it = items[i]; r = range(ls[f], ls[f]+lt[f])
        if it['uv']: uv0[list(r)] = it['uv'][j]
        elif it['kind'] in (1, 2):
            a = np.abs(N[f]); ax = (2, 1) if a[0] >= max(a[1], a[2]) else (0, 2) if a[1] >= a[2] else (0, 1); off = (i*.37 % 1, i*.61 % 1) if len(it['f']) > 6 and it['group'] == 'moving' else (0, 0)
            for l in r: p = V[lv[l]]; uv0[l] = (p[ax[0]]+off[0], p[ax[1]]+off[1])
        else: uv0[list(r)] = wc
    # --- UV1: fénytérkép
    lm = me.uv_layers.new(name='light'); me.uv_layers.active = lm; bpy.context.view_layer.objects.active = ob; ob.select_set(True); uv1 = np.empty(len(lv)*2)
    P2 = lambda: uv1.reshape(-1, 2)
    for g in sorted(set(grp)):
        sel = np.array([x == g for x in grp]); me.polygons.foreach_set('select', sel); me.update(); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE'); bpy.ops.object.mode_set(mode='OBJECT'); me.polygons.foreach_set('select', sel); bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0, area_weight=0, correct_aspect=False, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT'); lm = me.uv_layers['light']; lm.data.foreach_get('uv', uv1); u = P2(); a = 0.0
        for f in np.nonzero(sel)[0]: p = u[ls[f]:ls[f]+lt[f]]; a += abs(np.sum(p[:, 0]*np.roll(p[:, 1], -1)-p[:, 1]*np.roll(p[:, 0], -1)))/2
        sc = WEIGHT[g]*math.sqrt(A[sel].sum()/max(a, 1e-9))*.1; m = sel[fl]; u[m] *= sc; lm.data.foreach_set('uv', uv1); print(g, 'terület', round(A[sel].sum(), 2), 'skála', round(sc, 3))
    me.polygons.foreach_set('select', np.ones(nf, bool)); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0011, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT'); lm = me.uv_layers['light']; lm.data.foreach_get('uv', uv1); u1 = P2().copy(); print('uv tartomány', u1.min(0), u1.max(0))
    SZ = 1536
    if bake: do_bake(ROOT, B, ob, me, src, V, SZ, samples, meta)
    elif os.path.exists(ROOT + '/out/fulke/light.npy'): L = np.load(ROOT + '/out/fulke/light.npy'); meta['light'] = encode(ROOT, [L[..., i] for i in range(3)], SZ)
    if preview: return
    # --- háromszögek, hegesztés, kimenet
    me.calc_loop_triangles(); tl = np.empty(len(me.loop_triangles)*3, int); me.loop_triangles.foreach_get('loops', tl); tp = np.empty(len(me.loop_triangles), int); me.loop_triangles.foreach_get('polygon_index', tp)
    col = np.array([[*it['col'], 0] for it in items])[itf]; col[:, 3] = [items[i]['wear'][j] for i, j in src]; mat = np.array([[it['ro'], it['me'], it['lamp']/255, it['kind']/255] for it in items])[itf]; bone = np.array([it['bone'] for it in items])[itf]
    # A kopás-súlyt az élletörés laphoz tartozó sarkain adjuk; a szomszéd sík lapok sarkain 0
    os.makedirs(ROOT + '/public/models', exist_ok=True); out = open(ROOT + '/public/models/cab.bin', 'wb'); off = [0]; js = dict(meta=meta, bones=B.bones, atlas='tex/cab/atlas.webp', light='tex/cab/light.webp', meshes={}, mirrors=mirr)
    def buf(a): b = a.tobytes(); o = off[0]; out.write(b); off[0] += len(b); pad = -off[0] % 4; out.write(b'\0'*pad); off[0] += pad; return [o, a.size]
    def emit(name, tri):
        L = tl[tri].reshape(-1); f = fl[L]; ar = np.zeros(len(L), dtype=[('p', '<f4', 3), ('n', 'i1', 4), ('u', '<f4', 2), ('l', '<u2', 2), ('c', 'u1', 4), ('m', 'u1', 4), ('b', 'u1', 4)])
        ar['p'] = V[lv[L]]; ar['n'][:, :3] = np.round(cn[L]*127); ar['u'] = uv0[L]; ar['l'] = np.round(np.clip(u1[L], 0, 1)*65535); ar['c'] = np.round(col[f]*255); ar['m'] = np.round(mat[f]*255); ar['b'][:, 0] = np.maximum(bone[f]-1, 0)
        ur, inv = np.unique(ar.view(f'V{ar.itemsize}').ravel(), return_inverse=True); ur = ur.view(ar.dtype).ravel(); js['meshes'][name] = dict(verts=len(ur), tris=len(L)//3, pos=buf(ur['p']), nrm=buf(ur['n']), uv=buf(ur['u']), lm=buf(ur['l']), col=buf(ur['c']), mat=buf(ur['m']), bone=buf(ur['b']), idx=buf(inv.astype('<u4').ravel())); print(name, len(ur), 'csúcs', len(L)//3, 'háromszög')
    mv = bone[tp] > 0; T3 = np.arange(len(tp)*3).reshape(-1, 3); emit('fix', T3[~mv].ravel()); emit('mozgo', T3[mv].ravel())
    # találati dobozok csontonként (a csont keretében)
    for bi, b in enumerate(B.bones):
        M = np.array(b['m']).reshape(4, 4).T; Mi = np.linalg.inv(M); p = np.vstack([it['v'] for it in items if it['bone'] == bi+1]); p = p@Mi[:3, :3].T+Mi[:3, 3]; b['box'] = [np.round(p.min(0), 4).tolist(), np.round(p.max(0), 4).tolist()]; b['m'] = [round(x, 6) for x in b['m']]
    def simple(name, L, extra):
        P, U, K, I = [], [], [], []
        for g in L:
            k = len(P); n = len(g['v']); P += [tuple(q) for q in g['v']]; U += g.get('uv4') or [(0, 0)]*n; K += [g.get('kind', 0)]*n; I += [(k, k+i, k+i+1) for i in range(1, n-1)]
        js['meshes'][name] = dict(verts=len(P), tris=len(I), pos=buf(np.array(P, '<f4')), uv=buf(np.array(U, '<f4')), kind=buf(np.array(K, '<f4')), idx=buf(np.array(I, '<u4')))
    for g in glass:
        if len(g['v']) == 4: g['uv4'] = [(0, 0), (1, 0), (1, 1), (0, 1)]
    for d in disp: a, b, c, e = d['uv']; d['uv4'] = [(a, b), (c, b), (c, e), (a, e)]
    simple('uveg', glass, 0); simple('kijelzo', disp, 0); out.close(); json.dump(js, open(ROOT + '/public/models/cab.json', 'w'), separators=(',', ':')); print('cab.bin', off[0]//1024, 'kB')
def do_bake(ROOT, B, ob, me, src, V, SZ, samples, meta):
    scn = bpy.context.scene; scn.render.engine = 'CYCLES'; cy = scn.cycles; cy.device = 'CPU'; scn.render.threads_mode = 'FIXED'; scn.render.threads = 7; cy.samples = samples; cy.use_denoising = False; cy.max_bounces = 6; cy.diffuse_bounces = 6; cy.sample_clamp_indirect = 4
    items = B.items; ca = me.attributes.new('alb', 'FLOAT_COLOR', 'FACE'); alb = np.array([[*np.minimum(lin(it['col'])*(1 if it['uv'] is None else .35), .8), 1] for it in items])[src[:, 0]]; ca.data.foreach_set('color', alb.astype(np.float32).ravel())
    mat = bpy.data.materials.new('b'); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear(); at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'alb'; bs = nt.nodes.new('ShaderNodeBsdfDiffuse'); o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(at.outputs['Color'], bs.inputs[0]); nt.links.new(bs.outputs[0], o.inputs[0]); im = nt.nodes.new('ShaderNodeTexImage'); img = bpy.data.images.new('lm', SZ, SZ, float_buffer=True, alpha=True); im.image = img; nt.nodes.active = im; me.materials.append(mat)
    # nyugalmi állás a sütéshez: a vászon 1 m hosszra van modellezve
    vs = np.concatenate([np.full(len(it['v']), it['bone']) for it in items]); W = V.copy()
    for i, b in enumerate(B.bones):
        m = vs == i+1; o3 = np.array(b['m'][12:15])
        if b['type'] == 'rolo' and b['name'] == 'rolo_vaszon': W[m] = o3+(W[m]-o3)*np.array([1, .42, 1])
        elif b['type'] == 'rolo': W[m] -= np.array([0, .42, 0])
        elif b['type'] == 'wiper': W[m] += np.array([0, -1.5, -1])
        elif b['name'].startswith('n_') and b['type'] == 'slide': W[m] += np.array([0, 0, 0])
    me.vertices.foreach_set('co', W.astype(np.float32).ravel()); me.update()
    w = bpy.data.worlds.new('w'); scn.world = w; w.use_nodes = True; n = w.node_tree; tc = n.nodes.new('ShaderNodeTexCoord'); sp = n.nodes.new('ShaderNodeSeparateXYZ'); mr = n.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -.06; mr.inputs[2].default_value = .06; mr.inputs[3].default_value = .52; mr.inputs[4].default_value = 1.18; n.links.new(tc.outputs['Generated'], sp.inputs[0]); n.links.new(sp.outputs[1], mr.inputs[0]); bg = [q for q in n.nodes if q.type == 'BACKGROUND'][0]; n.links.new(mr.outputs[0], bg.inputs[0])
    L = bpy.data.lights.new('l', 'AREA'); L.shape = 'RECTANGLE'; L.size = .34; L.size_y = .11; L.energy = 6; lo = bpy.data.objects.new('l', L); lo.location = (-.02, 2.845, -8.20); lo.rotation_euler = (math.radians(-90), 0, 0); scn.collection.objects.link(lo)
    il = []
    for x, y, z, sx, sz, tilt in [(.08, 1.722, -8.527, .32, .11, 15), (-.69, 1.752, -8.54, .10, .23, 0), (-.208, 1.722, -8.545, .05, .06, 15), (1.12, 1.81, -8.60, .08, .08, -40)]:
        q = bpy.data.lights.new('i', 'AREA'); q.shape = 'RECTANGLE'; q.size = sx; q.size_y = sz; q.energy = 40*sx*sz; r = bpy.data.objects.new('i', q); r.location = (x, y, z); r.rotation_euler = (math.radians(90+tilt), 0, 0); scn.collection.objects.link(r); il.append(r)
    res = []; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; scn.render.bake.margin = 5; scn.render.bake.use_clear = True
    for k in ('sky', 'lamp', 'instr'):
        bg.inputs[1].default_value = 1.0 if k == 'sky' else 0.0; lo.hide_render = k != 'lamp'
        for r in il: r.hide_render = k != 'instr'
        cy.samples = samples if k == 'sky' else max(32, samples//2); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}); a = np.empty(SZ*SZ*4, np.float32); img.pixels.foreach_get(a); res.append(a.reshape(SZ, SZ, 4)[..., 0].copy()); print('sütve', k, res[-1].mean(), np.percentile(res[-1], 99))
    me.vertices.foreach_set('co', V.astype(np.float32).ravel()); me.update()
    np.save(ROOT + '/out/fulke/light.npy', np.stack(res, -1)); meta['light'] = encode(ROOT, res, SZ)
def encode(ROOT, res, SZ):
    """gyökös kódolás: textúra = sqrt(érték/skála); a világos végét levágjuk"""
    import subprocess; sc = [1.0, 6.0, 1.5]; a = np.zeros((SZ, SZ, 3), np.uint8)
    for i, r in enumerate(res):
        r = np.nan_to_num(r); p = np.pad(r, 1, mode='edge'); med = np.median(np.stack([p[1+dy:SZ+1+dy, 1+dx:SZ+1+dx] for dy in (-1, 0, 1) for dx in (-1, 0, 1)]), 0); r = np.where(np.abs(r-med) > .35*med+.004, med, r); a[..., i] = np.round(np.sqrt(np.clip(r/sc[i], 0, 1))*255)
    with open(ROOT + '/out/fulke/light.raw', 'wb') as f: f.write(a[::-1].tobytes())
    subprocess.check_call(['node', ROOT + '/tools/cab/encode.mjs', ROOT + '/out/fulke/light.raw', ROOT + '/public/tex/cab/light.webp', str(SZ)]); return sc
