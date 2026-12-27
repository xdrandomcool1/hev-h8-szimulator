// Utak rajzolása: burkolat, csomóponti lekerekítés, szegély, járda, burkolati jelek, zebra, hidak, aluljárókapuk, burkolt felületek.
import type { V3 } from '../../../core/mesh.ts';
import type { LayerInput } from '../../context.ts';
import { env, type Env } from './env.ts';
import type { RNode, Road } from './roadnet.ts';
import { clipRect, inRing, obb, type P2, ringArea, toRing } from './geo.ts';
import { TEX, type TexName, uvBase } from './tex.ts';
import { planar, tbox, tcyl, tq, tqm } from './tb.ts';
import { hash, rng } from '../../../core/rng.ts';
import { ShapeUtils, Vector2 } from 'three';

/** a vágánytengelytől ennyin belül a burkolat csak kiépített átjáróban folytatódik */
const GAP = 2.7;
/** a szakasz a vágány közelében van: finom osztás kell, hogy a burkolat a sínkorona síkját kövesse */
const nearTrack = (e: Env, r: Road, k: number): boolean => { for (let j = 0; j <= 4; j++) { const x = r.x[k] + ((r.x[k + 1] - r.x[k]) * j) / 4, y = r.y[k] + ((r.y[k + 1] - r.y[k]) * j) / 4; if (dGap(e, x, y).d < GAP + 1.4 + r.hw) return true; } return false; };
/** távolság a burkolatot érintő vágánytól: átjáróban a mellékvágányok is számítanak */
const dGap = (e: Env, x: number, y: number): { d: number; deck: boolean } => { const deck = e.roads.deck(x, y); return { d: e.dTrack(x, y, 10, !deck), deck }; };
/** a rétegsorrendet adó emelés a síneknél elfogy, különben az aszfalt eltakarná a sínkoronát */
const flush = (d: number): number => { const t = Math.max(0, Math.min(1, (d - 2) / 3)); return t * t * (3 - 2 * t); };
/** a burkolat árnyalata utanként; a sarkok és foltok ugyanazt kapják, mint az útjuk */
const toneOf = (r: Road): number => (r.c.rank >= 8 ? 0.82 : 0.84 + (hash(r.way.i) % 100) / 700);
export const lift = (r: Road): number => 0.015 + r.c.rank * 0.0035;
/** Félszélesség az út mentén: ahol egy keskenyebb útszakasz folytatja, a szélesebb 18 m-en át szűkül rá, nem lépcsővel. */
function taper(r: Road): (s: number) => number {
  const L = r.s[r.s.length - 1], end = (k: number): number => {
    if (!isCar(r) || r.c.rank < 5 || r.bridge || r.tunnel) return r.hw; const last = r.x.length - 1, i = k ? last : 0, j = k ? last - 1 : 1, nd = r.nodes[r.v[i]], ux = r.x[j] - r.x[i], uy = r.y[j] - r.y[i], ul = Math.hypot(ux, uy) || 1; let w = r.hw, n = 0;
    for (const { road: q, i: a } of nd.arms) { if (q === r || !isCar(q) || q.tunnel) continue; for (const d of [-1, 1]) { const b = a + d; if (b < 0 || b >= q.x.length) continue; const vx = q.x[b] - q.x[a], vy = q.y[b] - q.y[a], vl = Math.hypot(vx, vy) || 1; if ((ux * vx + uy * vy) / ul / vl < -0.9 && Math.abs(q.c.rank - r.c.rank) < 3) { n++; w = q.hw; } } }
    return n === 1 ? Math.min(w, r.hw) : r.hw;
  }, a = end(0), b = end(1), T = Math.min(18, L * 0.7), k = (d: number) => { const t = Math.max(0, Math.min(1, d / T)); return t * t * (3 - 2 * t); };
  return (s) => Math.min(a + (r.hw - a) * k(s), b + (r.hw - b) * k(L - s));
}
interface Edges { lx: number[]; ly: number[]; lh: number[]; rx: number[]; ry: number[]; rh: number[] }
const EDGE = new WeakMap<Road, Edges>();
/** a burkolat két széle pontonként, sarkoknál szögfelezővel */
export function edges(e: Env, r: Road): Edges {
  let q = EDGE.get(r); if (q) return q; q = { lx: [], ly: [], lh: [], rx: [], ry: [], rh: [] }; const n = r.x.length, W = taper(r);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let ax = r.x[i] - r.x[a], ay = r.y[i] - r.y[a], bx = r.x[b] - r.x[i], by = r.y[b] - r.y[i]; const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); if (la) { ax /= la; ay /= la; } if (lb) { bx /= lb; by /= lb; } let tx = ax + bx, ty = ay + by; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const k = W(r.s[i]) / Math.max(0.6, la && lb ? ax * tx + ay * ty : 1), c = e.roads.base(r.x[i], r.y[i]);
    const o = r.h[i] - c, L: P2 = [r.x[i] - ty * k, r.y[i] + tx * k], R: P2 = [r.x[i] + ty * k, r.y[i] - tx * k]; q.lx.push(L[0]); q.ly.push(L[1]); q.rx.push(R[0]); q.ry.push(R[1]); q.lh.push(r.bridge ? r.h[i] : e.roads.base(L[0], L[1]) + o); q.rh.push(r.bridge ? r.h[i] : e.roads.base(R[0], R[1]) + o);
  }
  EDGE.set(r, q); return q;
}
const isCar = (r: Road) => r.c.car && r.c.rank >= 4;

export interface Fillet { cx: number; cy: number; /** sarokpont és ívpontok */ px: number; py: number; pts: P2[]; off: number; tex: TexName; tone: number; lift: number; kerb: boolean; walk: number }
const FIL = new WeakMap<Env, Fillet[]>();
/** csomóponti sarkok lekerekítése (szegélysugár), egyszer az egész hálózatra */
function fillets(e: Env): Fillet[] {
  let F = FIL.get(e); if (F) return F; F = [];
  for (const nd of e.roads.nodes.values()) {
    const A: { road: Road; dx: number; dy: number; a: number; len: number; i: number; dir: number }[] = [];
    for (const { road: r, i } of nd.arms) { if (!isCar(r) || r.bridge || r.tunnel) continue; for (const d of [-1, 1]) { const j = i + d; if (j < 0 || j >= r.x.length) continue; let k = j; while (k + d >= 0 && k + d < r.x.length && r.v[k] < 0) k += d; const dx = r.x[k] - nd.x, dy = r.y[k] - nd.y, l = Math.hypot(dx, dy); if (l < 0.5) continue; A.push({ road: r, dx: dx / l, dy: dy / l, a: Math.atan2(dy, dx), len: l, i, dir: d }); } }
    if (A.length < 3) continue; A.sort((p, q) => p.a - q.a);
    A.forEach((p, k) => {
      const q = A[(k + 1) % A.length]; let th = q.a - p.a; if (th <= 0) th += 2 * Math.PI; if (th < 0.35 || th > 2.85) return;
      // p bal széle és q jobb széle metszi egymást
      const hp = p.road.hw, hq = q.road.hw, s = Math.sin(th), tp = (hq + hp * Math.cos(th)) / s, tq2 = (hp + hq * Math.cos(th)) / s, px = nd.x + p.dx * tp - p.dy * hp, py = nd.y + p.dy * tp + p.dx * hp, main = Math.min(p.road.c.rank, q.road.c.rank);
      const T = Math.tan(th / 2), R = Math.min(main >= 8 ? 9 : main >= 5 ? 5 : 3, T * Math.max(0, Math.min(p.len - tp, q.len - tq2, 11))); if (R < 0.6) return; const d = R / T, m = R / Math.sin(th / 2), bx = p.dx + q.dx, by = p.dy + q.dy, bl = Math.hypot(bx, by) || 1, cx = px + (bx / bl) * m, cy = py + (by / bl) * m;
      const a0 = Math.atan2(py + p.dy * d - cy, px + p.dx * d - cx), a1 = Math.atan2(py + q.dy * d - cy, px + q.dx * d - cx); let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; const n = 5, pts: P2[] = []; for (let i = 0; i <= n; i++) pts.push([cx + Math.cos(a0 + (da * i) / n) * R, cy + Math.sin(a0 + (da * i) / n) * R]);
      const lead = p.road.c.rank >= q.road.c.rank ? p.road : q.road, minor = lead === p.road ? q.road : p.road;
      F!.push({ cx, cy, px, py, pts, off: 0, tex: minor.tex, tone: toneOf(minor), lift: lift(minor), kerb: p.road.kerb || q.road.kerb, walk: Math.max(p.road.walkL, p.road.walkR, q.road.walkL, q.road.walkR) });
      const cut = (o: typeof p, left: boolean, len: number) => { const s0 = o.road.s[o.i], side = left === o.dir > 0 ? o.road.trimL : o.road.trimR; side.push(o.dir > 0 ? [s0, s0 + len] : [s0 - len, s0]); };
      cut(p, true, tp + d); cut(q, false, tq2 + d);
    });
  }
  FIL.set(e, F); return F;
}

export function roads(i: LayerInput): void {
  const { chunk, world, b } = i, e = env(world), { ox, oy, oh } = chunk, x0 = chunk.x0!, y0 = chunk.y0!, x1 = x0 + chunk.size!, y1 = y0 + chunk.size!, own = (x: number, y: number) => x >= x0 && x < x1 && y >= y0 && y < y1, V = (x: number, y: number, h: number): V3 => [x - ox, h - oh, -(y - oy)], F = fillets(e), net = e.roads;
  /** vízszintes háromszöglista (legyező) világkoordinátákkal */
  const fan = (t: TexName, P: P2[], H: number[]) => { const xs = P.map((p) => p[0] - ox), zs = P.map((p) => -(p[1] - oy)), uv = planar(t, xs, zs), ids = P.map((p, k) => b.vert([xs[k], H[k] - oh, zs[k]], [0, 1, 0], uv[k][0], uv[k][1])), A = ringArea(P.flat()); for (let k = 1; k < P.length - 1; k++) if (A > 0) b.idx(ids[0], ids[k], ids[k + 1]); else b.idx(ids[0], ids[k + 1], ids[k]); };
  const near = world.osm.in(world.osm.file.ways, x0 - 30, y0 - 30, x1 + 30, y1 + 30, 'touch'), R: Road[] = [], byWay = roadByWay(e); for (const w of near) { const r = byWay.get(w.i); if (r) R.push(r); }
  const blocked = (x: number, y: number, r: Road, rank: number) => { for (const q of net.seg.at(x, y)) { if (q.road === r || q.road.c.rank < rank || q.road.tunnel || !q.road.c.car) continue; const t = Math.max(0, Math.min(1, ((x - q.x) * q.dx + (y - q.y) * q.dy) / q.l2)); if ((x - q.x - q.dx * t) ** 2 + (y - q.y - q.dy * t) ** 2 < (q.hw - 0.05) ** 2) return true; } return false; };

  // --- burkolat ---
  for (const r of R) {
    if (r.tunnel) continue; const E = edges(e, r), z = lift(r), [bu, bv] = uvBase(r.tex), T = TEX[r.tex].w; b.use('env_road', r.c.rank >= 5 || r.bridge ? [0, 1e9] : [0, 1300], false); const tone = toneOf(r); b.color(tone);
    const brick = r.tex === 'paver' || r.tex === 'slabs';
    for (let k = 0; k < r.x.length - 1; k++) {
      if (!own((r.x[k] + r.x[k + 1]) / 2, (r.y[k] + r.y[k + 1]) / 2)) continue; const A = V(E.rx[k], E.ry[k], E.rh[k] + z), B = V(E.rx[k + 1], E.ry[k + 1], E.rh[k + 1] + z), C = V(E.lx[k + 1], E.ly[k + 1], E.lh[k + 1] + z), D = V(E.lx[k], E.ly[k], E.lh[k] + z);
      if (r.c.rank === 1 && r.way.t.highway === 'steps') { steps(i, r, k); continue; }
      // a vágány közelében finom rács: a burkolat simán fut a sínkorona síkjára, a síneknél lepel nélküli anyaggal (nem takarhatja a sínfejet)
      const fine = !r.bridge && nearTrack(e, r, k);
      if (fine || (!r.bridge && (net.ramp(r.x[k], r.y[k]) || net.ramp(r.x[k + 1], r.y[k + 1])))) {
        const m = Math.max(1, Math.ceil((r.s[k + 1] - r.s[k]) / (fine ? 0.4 : 2.1))), n = Math.max(1, Math.ceil((2 * r.hw) / (fine ? 0.8 : 1.9))), o0 = r.h[k] - net.base(r.x[k], r.y[k]), o1 = r.h[k + 1] - net.base(r.x[k + 1], r.y[k + 1]), foot = !r.c.car;
        const G = Array.from({ length: m + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, q) => { const t = j / m, u = q / n, rx = E.rx[k] + (E.rx[k + 1] - E.rx[k]) * t, ry = E.ry[k] + (E.ry[k + 1] - E.ry[k]) * t, x = rx + (E.lx[k] + (E.lx[k + 1] - E.lx[k]) * t - rx) * u, y = ry + (E.ly[k] + (E.ly[k + 1] - E.ly[k]) * t - ry) * u, g = dGap(e, x, y); return { x, y, ...g, p: V(x, y, net.base(x, y) + o0 + (o1 - o0) * t + z * flush(g.d)) }; }));
        for (let j = 0; j < m; j++) {
          for (let q = 0; q < n; q++) {
            const c = [G[j][q], G[j + 1][q], G[j + 1][q + 1], G[j][q + 1]], d = Math.min(...c.map((v) => v.d)), deck = c.some((v) => v.deck); if (!deck && c.reduce((a, v) => a + v.d, 0) / 4 < GAP) continue;
            const tex: TexName = foot && deck && d < 2.1 ? 'slabs' : r.tex; b.use(d < 3.4 ? 'env' : 'env_road', r.c.rank >= 5 ? [0, 1e9] : [0, 1300], false).color(tex === r.tex ? tone : 0.78); const P = c.map((v) => v.p), w = planar(tex, P.map((p) => p[0]), P.map((p) => p[2])), v = P.map((p, i) => b.vert(p, [0, 1, 0], w[i][0], w[i][1])); b.idx(v[0], v[1], v[2]); b.idx(v[0], v[2], v[3]);
          }
          // a burkolat széle a zúzottkőig zárva
          for (const q of [0, n]) { const a = G[j][q], c = G[j + 1][q]; if (Math.min(a.d, c.d) > 4.6 || !(a.deck || c.deck)) continue; b.use('env', [0, 420], false).color(0.62); const A0: V3 = [a.p[0], a.p[1] - 0.95, a.p[2]], C0: V3 = [c.p[0], c.p[1] - 0.95, c.p[2]]; if (q) tqm(b, 'concrete', C0, A0, a.p, c.p); else tqm(b, 'concrete', A0, C0, c.p, a.p); }
        }
        b.use('env_road', r.c.rank >= 5 ? [0, 1e9] : [0, 1300], false).color(tone); continue;
      }
      const L = r.s[k + 1] - r.s[k], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = D[0] - A[0], wy = D[1] - A[1], wz = D[2] - A[2]; let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const uv: [number, number][] = brick ? [[0, 0], [L / T, 0], [L / T, (2 * r.hw) / T], [0, (2 * r.hw) / T]].map(([u, v]) => [bu + 1 + u + ((r.s[k] / T) % 1), bv + 1 + v]) : planar(r.tex, [A[0], B[0], C[0], D[0]], [A[2], B[2], C[2], D[2]]), n: V3 = [nx, ny, nz];
      const a = b.vert(A, n, ...uv[0]), c = b.vert(B, n, ...uv[1]), d = b.vert(C, n, ...uv[2]), f = b.vert(D, n, ...uv[3]); b.idx(a, c, d); b.idx(a, d, f);
    }
  }
  /** sarok vagy folt a vágány mellett: apróra bontva követi a sínkorona síkját; kiépítetlen helyen a vágányt szabadon hagyja */
  const facet = (t: TexName, A: P2, B: P2, C: P2, H: (x: number, y: number) => number, z: number, deep = 0): void => {
    const l = [Math.hypot(B[0] - A[0], B[1] - A[1]), Math.hypot(C[0] - B[0], C[1] - B[1]), Math.hypot(A[0] - C[0], A[1] - C[1])], m = Math.max(...l), g = [A, B, C].map((p) => dGap(e, p[0], p[1])), d = Math.min(...g.map((q) => q.d));
    if (m > 0.75 && d < 5 + m && deep < 12) { const k = l.indexOf(m), [p, q, w] = k === 0 ? [A, B, C] : k === 1 ? [B, C, A] : [C, A, B], M: P2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; facet(t, p, M, w, H, z, deep + 1); facet(t, M, q, w, H, z, deep + 1); return; }
    const deck = g.some((q) => q.deck); if (!deck && (g[0].d + g[1].d + g[2].d) / 3 < GAP) return; b.use(d < 3.4 ? 'env' : 'env_road', [0, 1300], false); const P = [A, B, C].map((p, k) => V(p[0], p[1], H(p[0], p[1]) + z * flush(g[k].d))), w = planar(t, P.map((p) => p[0]), P.map((p) => p[2])), v = P.map((p, k) => b.vert(p, [0, 1, 0], w[k][0], w[k][1])); b.idx(v[0], v[1], v[2]);
  };
  /** legyező: távol egyben, vágány mellett bontva */
  const pave = (t: TexName, P: P2[], H: (x: number, y: number) => number, z: number) => { if (P.every((p) => dGap(e, p[0], p[1]).d > 12)) { b.use('env_road', [0, 1300], false); fan(t, P, P.map(([x, y]) => H(x, y) + z)); return; } const ccw = ringArea(P.flat()) > 0; for (let k = 1; k < P.length - 1; k++) if (ccw) facet(t, P[0], P[k], P[k + 1], H, z); else facet(t, P[0], P[k + 1], P[k], H, z); };
  // csomóponti sarkok és hézagok
  for (const f of F) { if (!own(f.px, f.py)) continue; b.color(f.tone); const o = offAt(e, f.px, f.py); pave(f.tex, [[f.px, f.py], ...f.pts], (x, y) => net.base(x, y) + o, f.lift); }
  b.use('env_road', [0, 1300], false).color(0.95);
  for (const nd of nodesIn(e, x0, y0, x1, y1)) { let big: Road | null = null, ends = 0; for (const { road: r } of nd.arms) { if (r.tunnel || r.bridge) continue; ends++; if (!big || r.hw < big.hw) big = r; } if (!big || ends < 2 || big.way.t.highway === 'steps' || (!net.deck(nd.x, nd.y) && e.dTrack(nd.x, nd.y, 10, true) < GAP + big.hw)) continue; const w = big.hw, h = off(nd), P: P2[] = [], z = lift(big) - 0.002; for (let k = 0; k < 10; k++) P.push([nd.x + Math.cos((k * Math.PI) / 5) * w, nd.y + Math.sin((k * Math.PI) / 5) * w]); b.color(toneOf(big)); pave(big.tex, P, (x, y) => net.base(x, y) + h, z); }

  // --- szegély, járda, padkafal ---
  for (const r of R) {
    if (r.tunnel || r.bridge) continue; const E = edges(e, r);
    for (const left of [true, false]) {
      const X = left ? E.lx : E.rx, Y = left ? E.ly : E.ry, H = left ? E.lh : E.rh, trim = left ? r.trimL : r.trimR, walk = left ? r.walkL : r.walkR, sg = left ? 1 : -1;
      for (let k = 0; k < r.x.length - 1; k++) {
        if (!own((r.x[k] + r.x[k + 1]) / 2, (r.y[k] + r.y[k + 1]) / 2)) continue; const dx = X[k + 1] - X[k], dy = Y[k + 1] - Y[k], L = Math.hypot(dx, dy); if (L < 0.05) continue; const nx = (-dy / L) * sg, ny = (dx / L) * sg;
        // a burkolat széle alatti rés lezárása (töltés, átjáró)
        const g0 = e.surf(X[k] + nx * 0.5, Y[k] + ny * 0.5), g1 = e.surf(X[k + 1] + nx * 0.5, Y[k + 1] + ny * 0.5), z = lift(r);
        if (Math.max(H[k] - g0, H[k + 1] - g1) > 0.16 && Math.min(e.dTrack(X[k], Y[k], 10), e.dTrack(X[k + 1], Y[k + 1], 10)) > GAP + 0.6) { b.use('env_road', [0, 700], false).color(0.8); const lo = Math.min(g0 - H[k], g1 - H[k + 1], -0.2) - 0.25, a = V(X[k], Y[k], H[k] + lo), c = V(X[k + 1], Y[k + 1], H[k + 1] + lo), zt = (q: number) => z * flush(dGap(e, X[q], Y[q]).d) - 0.004, d = V(X[k + 1], Y[k + 1], H[k + 1] + zt(k + 1)), f = V(X[k], Y[k], H[k] + zt(k)); if (left) tqm(b, 'concrete', c, a, f, d); else tqm(b, 'concrete', a, c, d, f); }
        if (!r.kerb) continue;
        const n = Math.max(1, Math.round(L / 2)); let st = -1; const reach = walk ? 0.15 + walk : 0.45; const ok = (t: number) => { const s = r.s[k] + (r.s[k + 1] - r.s[k]) * t, x = X[k] + dx * t + nx * 0.2, y = Y[k] + dy * t + ny * 0.2; return !trim.some(([p, q]) => s > p && s < q) && !blocked(x, y, r, 4) && e.dTrack(x, y, 10) > 3.4 && e.dTrack(x + nx * reach, y + ny * reach, 10) > 2.85; };
        for (let m = 0; m <= n; m++) { const good = m < n && ok((m + 0.5) / n); if (good && st < 0) st = m; if (!good && st >= 0) { kerb(i, [X[k] + (dx * st) / n, Y[k] + (dy * st) / n, H[k] + ((H[k + 1] - H[k]) * st) / n], [X[k] + (dx * m) / n, Y[k] + (dy * m) / n, H[k] + ((H[k + 1] - H[k]) * m) / n], nx, ny, walk, left); st = -1; } }
      }
    }
  }
  for (const f of F) if (f.kerb && own(f.px, f.py)) { const o = offAt(e, f.px, f.py); for (let k = 0; k < f.pts.length - 1; k++) { const [a, c] = [f.pts[k], f.pts[k + 1]], L = Math.hypot(c[0] - a[0], c[1] - a[1]), mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2, rl = Math.hypot(f.cx - mx, f.cy - my) || 1; if (L < 0.05 || e.dTrack(mx, my, 10) < 3.6 || net.edge(mx + ((f.cx - mx) / rl) * 0.4, my + ((f.cy - my) / rl) * 0.4, 4) < 0.15) continue; // a szegély mögött nem lehet úttest: az átfutó ív elmarad
      let nx = f.cx - (a[0] + c[0]) / 2, ny = f.cy - (a[1] + c[1]) / 2; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; const left = (c[0] - a[0]) * ny - (c[1] - a[1]) * nx > 0; kerb(i, [a[0], a[1], net.base(a[0], a[1]) + o], [c[0], c[1], net.base(c[0], c[1]) + o], nx, ny, f.walk && Math.hypot(f.cx - a[0], f.cy - a[1]) > f.walk + 0.5 ? f.walk : 0, left); } }

  // --- burkolati jelek ---
  const strip = (r: Road, s0: number, s1: number, d: number, w: number) => { // út menti sáv s0..s1, d: jobbra, w: szélesség
    for (let k = 0; k < r.s.length - 1; k++) { const a = Math.max(s0, r.s[k]), c = Math.min(s1, r.s[k + 1]); if (c - a < 0.05) continue; const E = edges(e, r), L = r.s[k + 1] - r.s[k], pt = (s: number, q: number): V3 => { const t = (s - r.s[k]) / L, m = (q / r.hw + 1) / 2, lx = E.lx[k] + (E.lx[k + 1] - E.lx[k]) * t, ly = E.ly[k] + (E.ly[k + 1] - E.ly[k]) * t, lh = E.lh[k] + (E.lh[k + 1] - E.lh[k]) * t, rx = E.rx[k] + (E.rx[k + 1] - E.rx[k]) * t, ry = E.ry[k] + (E.ry[k + 1] - E.ry[k]) * t, rh = E.rh[k] + (E.rh[k + 1] - E.rh[k]) * t; return V(lx + (rx - lx) * m, ly + (ry - ly) * m, lh + (rh - lh) * m + lift(r) + 0.012); }; tq(b, 'paint', pt(a, d + w / 2), pt(c, d + w / 2), pt(c, d - w / 2), pt(a, d - w / 2), 0, 0, Math.min(200, c - a), w); }
  };
  b.use('env_paint', [0, 900], false).color(0.95);
  for (const r of R) {
    if (r.tunnel || !r.c.car || r.way.t.lane_markings === 'no' || !(r.c.rank >= 8 || (r.c.rank === 7) || (r.c.rank === 6 && r.hw > 2.8))) continue;
    const L = r.s[r.s.length - 1], at = (s: number): P2 => { let k = 0; while (k < r.s.length - 2 && r.s[k + 1] < s) k++; const t = (s - r.s[k]) / (r.s[k + 1] - r.s[k] || 1); return [r.x[k] + (r.x[k + 1] - r.x[k]) * t, r.y[k] + (r.y[k + 1] - r.y[k]) * t]; }, free = (s: number) => { const [x, y] = at(s); return own(x, y) && !blocked(x, y, r, 5) && e.dTrack(x, y, 10) > 2.6; };
    const lines: { d: number; dash: number; gap: number; w: number }[] = [], lw = (2 * r.hw - (r.c.rank >= 11 ? 2.6 : 0.4)) / r.lanes, left = -r.hw + 0.2 + (r.c.rank >= 11 && !r.oneway ? 0 : 0), fast = r.c.rank >= 11;
    if (r.lanes > 1) for (let k = 1; k < r.lanes; k++) { const mid = !r.oneway && k === Math.floor(r.lanes / 2), d = left + lw * k; if (mid && r.lanes >= 4) lines.push({ d: d - 0.12, dash: 0, gap: 0, w: 0.12 }, { d: d + 0.12, dash: 0, gap: 0, w: 0.12 }); else lines.push({ d, dash: fast ? 6 : 3, gap: fast ? 12 : mid ? 6 : 6, w: fast ? 0.15 : 0.12 }); }
    if (fast) lines.push({ d: left, dash: 0, gap: 0, w: 0.2 }, { d: left + lw * r.lanes, dash: 0, gap: 0, w: 0.2 }); else if (r.c.rank === 10) lines.push({ d: r.hw - 0.3, dash: 0, gap: 0, w: 0.12 }, { d: -r.hw + 0.3, dash: 0, gap: 0, w: 0.12 });
    for (const l of lines) { if (l.dash) { const p = l.dash + l.gap; for (let s = 2; s + l.dash < L - 1; s += p) if (free(s + l.dash / 2) && free(s)) strip(r, s, s + l.dash, l.d, l.w); } else { let st = -1; const n = Math.max(1, Math.ceil(L / 3)); for (let k = 0; k <= n; k++) { const good = k < n && free(((k + 0.5) * L) / n); if (good && st < 0) st = k; if (!good && st >= 0) { strip(r, (st * L) / n, (k * L) / n, l.d, l.w); st = -1; } } } }
  }
  // zebrák: az OSM-átkelőpontoknál
  for (const n of world.osm.in(world.osm.file.nodes, x0, y0, x1, y1)) {
    if (n.t.highway === 'crossing' ? n.t.crossing === 'unmarked' || n.t['crossing:markings'] === 'no' : n.t.railway !== 'x') continue; let best: { r: Road; s: number } | null = null, m = 0.6;
    for (const q of net.seg.at(n.x, n.y)) { if (!isCar(q.road) || q.road.c.rank < 5 && q.road.hw < 1.9) continue; const t = Math.max(0, Math.min(1, ((n.x - q.x) * q.dx + (n.y - q.y) * q.dy) / q.l2)), d = Math.hypot(n.x - q.x - q.dx * t, n.y - q.y - q.dy * t); if (d < m) { m = d; let k = 0, bd = 1e9; for (let j = 0; j < q.road.x.length; j++) { const o = Math.hypot(q.road.x[j] - q.x, q.road.y[j] - q.y); if (o < bd) { bd = o; k = j; } } best = { r: q.road, s: q.road.s[k] + Math.sqrt(q.l2) * t }; } }
    if (!best) continue; const { r, s } = best, W = r.c.rank >= 8 ? 4 : 3; if (s < W / 2 || s > r.s[r.s.length - 1] - W / 2) continue; for (let d = -r.hw + 0.4; d < r.hw - 0.2; d += 1) strip(r, s - W / 2, s + W / 2, d + 0.25, 0.5);
    if (n.t.crossing === 'traffic_signals' || n.t.crossing === 'marked') { /* felállási vonal */ if (r.oneway) strip(r, s - W / 2 - 1.6, s - W / 2 - 1.2, 0, 2 * r.hw - 0.5); else { strip(r, s - W / 2 - 1.6, s - W / 2 - 1.2, r.hw / 2, r.hw - 0.4); strip(r, s + W / 2 + 1.2, s + W / 2 + 1.6, -r.hw / 2, r.hw - 0.4); } }
  }
  for (const r of R) if (r.bridge && r.c.rank >= 0) bridge(i, e, r, own); else if (r.tunnel) portal(i, e, r, own);
  surfaces(i, e);
  b.color(1);
}
const WAY = new WeakMap<Env, Map<number, Road>>(), roadByWay = (e: Env) => { let m = WAY.get(e); if (!m) WAY.set(e, (m = new Map(e.roads.roads.map((r) => [r.way.i, r])))); return m; };
const NODES = new WeakMap<Env, Map<number, RNode[]>>();
function nodesIn(e: Env, x0: number, y0: number, _x1: number, _y1: number): RNode[] { let m = NODES.get(e); const k = (x: number, y: number) => (Math.floor(x / 500) + 512) * 4096 + Math.floor(y / 500) + 512; if (!m) { NODES.set(e, (m = new Map())); for (const n of e.roads.nodes.values()) if (n.arms.length > 1) { const q = k(n.x, n.y), l = m.get(q); if (l) l.push(n); else m.set(q, [n]); } } return m.get(k(x0 + 1, y0 + 1)) ?? []; }
const S = (v: number, o: number) => { const t = Math.max(0, Math.min(1, v / o)); return o * t * t * (3 - 2 * t); }, off = (n: RNode) => S(n.p, n.po) - S(n.n, n.no);
/** rámpaeltolás egy pontban a legközelebbi útból */
function offAt(e: Env, x: number, y: number): number { let m = 1e9, o = 0; for (const q of e.roads.seg.at(x, y)) { const t = Math.max(0, Math.min(1, ((x - q.x) * q.dx + (y - q.y) * q.dy) / q.l2)), d = Math.hypot(x - q.x - q.dx * t, y - q.y - q.dy * t); if (d < m) { m = d; o = q.h0 + (q.h1 - q.h0) * t - e.roads.base(q.x + q.dx * t, q.y + q.dy * t); } } return Math.abs(o) < 0.02 ? 0 : o; }

function kerb({ chunk: { ox, oy, oh }, b }: LayerInput, a: V3, c: V3, nx: number, ny: number, walk: number, left: boolean): void {
  b.use('env_road', [0, 500], false).color(1); const H = 0.12, W = 0.15, p = (q: V3, d: number, h: number): V3 => [q[0] + nx * d - ox, q[2] + h - oh, -(q[1] + ny * d - oy)], q = (t: TexName, A: V3, B: V3, C: V3, D: V3) => (left ? tqm(b, t, A, B, C, D) : tqm(b, t, B, A, D, C));
  q('concrete', p(a, 0, 0), p(c, 0, 0), p(c, 0, H), p(a, 0, H)); q('concrete', p(a, 0, H), p(c, 0, H), p(c, W, H), p(a, W, H));
  if (walk) { b.color(0.95); q('asphaltOld', p(a, W, H - 0.01), p(c, W, H - 0.01), p(c, W + walk, H), p(a, W + walk, H)); q('concrete', p(c, W + walk, -0.25), p(a, W + walk, -0.25), p(a, W + walk, H), p(c, W + walk, H)); } else { b.color(0.8); q('dirt', p(a, W, H), p(c, W, H), p(c, W + 0.45, -0.1), p(a, W + 0.45, -0.1)); }
}
function steps({ chunk: { ox, oy, oh }, world, b }: LayerInput, r: Road, k: number): void {
  const e = env(world), E = edges(e, r), dh = r.h[k + 1] - r.h[k], n = Math.max(1, Math.min(40, Math.round(Math.abs(dh) / 0.16))); b.use('env_road', [0, 500], false).color(1);
  const P = (t: number, l: boolean, h: number): V3 => { const X = l ? E.lx : E.rx, Y = l ? E.ly : E.ry; return [X[k] + (X[k + 1] - X[k]) * t - ox, h - oh, -(Y[k] + (Y[k + 1] - Y[k]) * t - oy)]; };
  for (let j = 0; j < n; j++) { const t0 = j / n, t1 = (j + 1) / n, h0 = r.h[k] + dh * t0 + 0.03, h1 = r.h[k] + dh * t1 + 0.03, H = Math.max(h0, h1); tqm(b, 'concrete', P(t0, false, H), P(t1, false, H), P(t1, true, H), P(t0, true, H)); if (dh > 0) tqm(b, 'concrete', P(t0, true, h0), P(t0, false, h0), P(t0, false, H), P(t0, true, H)); else tqm(b, 'concrete', P(t1, false, h1), P(t1, true, h1), P(t1, true, H), P(t1, false, H)); }
}
/** Közúti és gyaloghíd: pályalemez, alsó oldal, szegélygerenda, korlát, pillérek a vágányok és utak kikerülésével */
function bridge(inp: LayerInput, e: Env, r: Road, own: (x: number, y: number) => boolean): void {
  const { chunk: { ox, oy, oh }, b, world } = inp, n = r.x.length - 1, L = r.s[n]; if (!own((r.x[0] + r.x[n]) / 2, (r.y[0] + r.y[n]) / 2)) return; const car = r.c.car, th = car ? Math.min(1.3, 0.55 + L * 0.02) : 0.4, W = r.hw + (car ? 0.9 : 0.15), z = lift(r);
  const dir = (k: number): P2 => { const a = Math.max(0, k - 1), c = Math.min(n, k + 1), l = Math.hypot(r.x[c] - r.x[a], r.y[c] - r.y[a]) || 1; return [(r.x[c] - r.x[a]) / l, (r.y[c] - r.y[a]) / l]; }, P = (k: number, d: number, h: number): V3 => { const [dx, dy] = dir(k); return [r.x[k] + dy * d - ox, r.h[k] + h - oh, -(r.y[k] - dx * d - oy)]; };
  b.use('env', [0, 2500], true).color(0.92);
  for (let k = 0; k < n; k++) {
    tqm(b, 'concrete', P(k, -W, -th), P(k + 1, -W, -th), P(k + 1, W, -th), P(k, W, -th)); // alul
    for (const s of [-1, 1]) { const o = (h0: number, h1: number, d: number, out: boolean) => { const a = P(k, d, h0), c = P(k + 1, d, h0), f = P(k + 1, d, h1), g = P(k, d, h1); if (s > 0 === out) tqm(b, 'concrete', a, c, f, g); else tqm(b, 'concrete', c, a, g, f); }; o(-th, 0.18, s * W, true); if (car) { o(z, 0.18, s * r.hw, false); const a = P(k, s * r.hw, 0.18), c = P(k + 1, s * r.hw, 0.18), f = P(k + 1, s * W, 0.18), g = P(k, s * W, 0.18); if (s > 0) tqm(b, 'concrete', g, f, c, a); else tqm(b, 'concrete', a, c, f, g); }
      b.color(0.55, 0.6, 0.58); const top = P(k, s * (W - 0.08), 1.1), top2 = P(k + 1, s * (W - 0.08), 1.1); tcyl(b, 'metal', top, top2, 0.03, 0.03, 4); for (const h of [0.45, 0.78]) tcyl(b, 'metal', P(k, s * (W - 0.08), h), P(k + 1, s * (W - 0.08), h), 0.015, 0.015, 3); const m = Math.max(1, Math.round((r.s[k + 1] - r.s[k]) / 2)); for (let j = 0; j < m; j++) { const t = j / m, q = P(k, s * (W - 0.08), 0.1), w = P(k + 1, s * (W - 0.08), 0.1), x: V3 = [q[0] + (w[0] - q[0]) * t, q[1] + (w[1] - q[1]) * t, q[2] + (w[2] - q[2]) * t]; tcyl(b, 'metal', x, [x[0], x[1] + 1, x[2]], 0.025, 0.025, 4); } b.color(0.92); }
  }
  // hídfők és pillérek
  const post = (s: number, wall: boolean) => { let k = 0; while (k < n - 1 && r.s[k + 1] < s) k++; const t = (s - r.s[k]) / (r.s[k + 1] - r.s[k] || 1), x = r.x[k] + (r.x[k + 1] - r.x[k]) * t, y = r.y[k] + (r.y[k + 1] - r.y[k]) * t, h = r.h[k] + (r.h[k + 1] - r.h[k]) * t, [dx, dy] = dir(k), g = e.surf(x, y) - 1.2; if (h - th - g < 0.6) return; b.at(x - ox, 0, -(y - oy), () => { if (wall) tbox(b, 'concrete', 0, g - oh, 0, 2 * W, h - th - g, 0.7, 'bt'); else { const m = W > 3 ? [-W * 0.55, W * 0.55] : [0]; for (const q of m) tcyl(b, 'concrete', [q, g - oh, 0], [q, h - th - oh, 0], car ? 0.45 : 0.25, undefined, 10); if (m.length > 1) tbox(b, 'concrete', 0, h - th - 0.7 - oh, 0, 2 * W - 1, 0.7, 1, ''); } }, Math.atan2(dy, dx) - Math.PI / 2); };
  post(0.4, true); post(L - 0.4, true); const m = Math.floor(L / 19); for (let j = 1; j <= m; j++) for (const d of [0, 2, -2, 4, -4, 6, -6]) { const s = (L * j) / (m + 1) + d; if (s < 5 || s > L - 5) continue; let k = 0; while (k < n - 1 && r.s[k + 1] < s) k++; const t = (s - r.s[k]) / (r.s[k + 1] - r.s[k] || 1), x = r.x[k] + (r.x[k + 1] - r.x[k]) * t, y = r.y[k] + (r.y[k + 1] - r.y[k]) * t; if (e.dTrack(x, y, 20) < 3.6 + (W > 3 ? 2 : 0) || e.roads.edge(x, y, 4) < 1) continue; post(s, false); break; }
  void world; b.color(1);
}
/** Aluljáró kapuja: beton homlokfal sötét nyílással az alagút két végén */
function portal({ chunk: { ox, oy, oh }, b }: LayerInput, e: Env, r: Road, own: (x: number, y: number) => boolean): void {
  const n = r.x.length - 1; if (r.way.t.tunnel === 'culvert' || r.s[n] < 4) return;
  for (const [k, j] of [[0, 1], [n, n - 1]]) {
    if (!own(r.x[k], r.y[k])) continue; const dx = r.x[j] - r.x[k], dy = r.y[j] - r.y[k], l = Math.hypot(dx, dy) || 1, h = r.h[k], H = r.c.car ? 3.6 : 2.5, top = Math.max(e.world.ground.heightAt(r.x[k] + (dx / l) * 2, r.y[k] + (dy / l) * 2), e.world.ground.raw(r.x[k], r.y[k])) + 0.5; if (top - h < 1.5) continue;
    b.use('env', [0, 900], true).color(0.95).at(r.x[k] - ox, h - oh, -(r.y[k] - oy), () => { const w = r.hw + 0.2, T = Math.max(H + 0.4, top - h), D = 0.4; for (const s of [-1, 1]) { tbox(b, 'concrete', s * (w + 1.2), -0.5, 0, 2.4, T + 0.5, D, 'b'); } tbox(b, 'concrete', 0, H, 0, 2 * w, T - H, D, ''); b.color(1); tqm(b, 'dark', [-w, -0.3, -D - 1.6], [w, -0.3, -D - 1.6], [w, H, -D - 1.6], [-w, H, -D - 1.6]); b.color(0.7); for (const s of [-1, 1]) { const a: V3 = [s * w, -0.3, 0], c: V3 = [s * w, -0.3, -2]; if (s < 0) tqm(b, 'concrete', a, c, [c[0], H, c[2]], [a[0], H, a[2]]); else tqm(b, 'concrete', c, a, [a[0], H, a[2]], [c[0], H, c[2]]); } tqm(b, 'concrete', [-w, H, -2], [w, H, -2], [w, H, 0], [-w, H, 0]); }, Math.atan2(dy, dx) - Math.PI / 2);
  }
  b.color(1);
}

const AREA: ((t: Record<string, string>) => [TexName, number] | null)[] = [
  (t) => (t.amenity === 'parking' && (t.parking ?? 'surface') !== 'underground' && t.parking !== 'multi-storey' ? [({ paving_stones: 'paver', gravel: 'gravel', grass: 'dirt', dirt: 'dirt', concrete: 'slabs', compacted: 'gravel', unpaved: 'dirt', ground: 'dirt', grass_paver: 'paver' } as Record<string, TexName>)[t.surface] ?? 'asphaltOld', 0.01] : null),
  (t) => (t.leisure === 'pitch' ? [t.surface === 'clay' || t.sport === 'tennis' ? 'clay' : t.surface === 'asphalt' || t.sport === 'basketball' ? 'asphaltOld' : t.surface === 'sand' ? 'sand' : t.surface === 'tartan' ? 'redPath' : 'turf', 0.02] : null),
  (t) => (t.leisure === 'playground' ? ['sand', 0.008] : null), (t) => (t.leisure === 'track' ? ['redPath', 0.015] : null),
  (t) => ((t.highway === 'pedestrian' || t.highway === 'footway' || t.highway === 'service') && t.area === 'yes' ? [t.surface === 'asphalt' ? 'asphaltOld' : t.surface === 'concrete' ? 'slabs' : 'paver', 0.012] : null), (t) => (t.amenity === 'fuel' || t.amenity === 'marketplace' ? ['asphaltOld', 0.006] : null),
];
export const areaTex = (t: Record<string, string>): [TexName, number] | null => { for (const f of AREA) { const r = f(t); if (r) return r; } return null; };
/** burkolt felületek a terepre fektetve, 10 m-es rácsra vágva */
function surfaces(i: LayerInput, e: Env): void {
  const { chunk, world, b } = i, { ox, oy, oh } = chunk, x0 = chunk.x0!, y0 = chunk.y0!, S0 = chunk.size!;
  for (const w of world.osm.in(world.osm.file.ways, x0, y0, x0 + S0, y0 + S0, 'touch')) {
    const n = w.p.length; if (n < 8 || w.p[0] !== w.p[n - 2] || w.p[1] !== w.p[n - 1] || w.t.building) continue; const A = areaTex(w.t); if (!A) continue; const [t, z] = A, ring = toRing(w.p), bb = world.osm.bbox(w); if (ring.length < 3) continue; b.use('env_road', [0, 1300], false).color(0.86 + (hash(w.i) % 60) / 500);
    const V2 = ring.map((p) => new Vector2(p[0], p[1])), tris = ShapeUtils.triangulateShape(V2, []), g = 10;
    for (let X = Math.max(x0, Math.floor(bb.x0 / g) * g); X < Math.min(x0 + S0, bb.x1); X += g) for (let Y = Math.max(y0, Math.floor(bb.y0 / g) * g); Y < Math.min(y0 + S0, bb.y1); Y += g) for (const T of tris) {
      const P = clipRect(T.map((k) => ring[k]), X, Y, X + g, Y + g); if (P.length < 3) continue; const xs = P.map((p) => p[0] - ox), zs = P.map((p) => -(p[1] - oy)), uv = planar(t, xs, zs), ids = P.map((p, k) => b.vert([xs[k], Math.max(e.surf(p[0], p[1]), e.roads.base(p[0], p[1]) - 0.1) + 0.05 + z - oh, zs[k]], [0, 1, 0], uv[k][0], uv[k][1])), a = ringArea(P.flat()); if (Math.abs(a) < 1e-4) continue; for (let k = 1; k < P.length - 1; k++) if (a > 0) b.idx(ids[0], ids[k], ids[k + 1]); else b.idx(ids[0], ids[k + 1], ids[k]);
    }
    if (w.t.leisure === 'pitch' && world.osm.bbox(w).cx >= x0 && world.osm.bbox(w).cx < x0 + S0 && world.osm.bbox(w).cy >= y0 && world.osm.bbox(w).cy < y0 + S0) pitchLines(i, e, ring);
  }
}
function pitchLines({ chunk: { ox, oy, oh }, b }: LayerInput, e: Env, ring: P2[]): void {
  const o = obb(ring); if (o.a < 6 || o.b < 4) return; b.use('env_paint', [0, 400], false).color(0.9); const P = (u: number, v: number): V3 => { const x = o.cx + o.ux * u - o.uy * v, y = o.cy + o.uy * u + o.ux * v; return [x - ox, e.surf(x, y) + 0.12 - oh, -(y - oy)]; }, a = o.a - 1, c = o.b - 1, w = 0.05;
  const line = (u0: number, v0: number, u1: number, v1: number) => { const L = Math.hypot(u1 - u0, v1 - v0), n = Math.ceil(L / 8), nx = (-(v1 - v0) / L) * w, ny = ((u1 - u0) / L) * w; for (let k = 0; k < n; k++) { const s = k / n, t = (k + 1) / n, A = [u0 + (u1 - u0) * s, v0 + (v1 - v0) * s], B = [u0 + (u1 - u0) * t, v0 + (v1 - v0) * t]; tq(b, 'paint', P(A[0] - nx, A[1] - ny), P(B[0] - nx, B[1] - ny), P(B[0] + nx, B[1] + ny), P(A[0] + nx, A[1] + ny), 0, 0, L / n, 0.1); } };
  line(-a, -c, a, -c); line(a, -c, a, c); line(a, c, -a, c); line(-a, c, -a, -c); line(0, -c, 0, c);
}
export { inRing, rng };
