// Fák, bokrok, fűcsomók: kódból növesztett törzs + keresztlapos lomb a levélatlaszból (public/tex/terrain/leaf.webp). Gazdája a terep-munkás.
import { BufferAttribute, BufferGeometry } from 'three';
import { getMaterial } from '../materials.ts';
import { rng } from '../../core/rng.ts';
import type { ModelLod } from '../models.ts';

/** atlaszcellák sorszáma (4×4) */
export const LEAF = { acacia: 0, oak: 1, poplar: 2, maple: 3, needle: 4, bush: 5, chestnut: 6, weeds: 7, grass: 8, dry: 9, hedge: 10, chain: 11, railing: 12, picket: 13, vine: 14, bark: 15 } as const;
export const leafUv = (i: number, u: number, v: number): [number, number] => [((i % 4) + 0.004 + u * 0.992) / 4, 1 - (Math.floor(i / 4) + 1 - 0.004 - v * 0.992) / 4];
type V = [number, number, number];
class Geo {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; i: number[] = [];
  v(p: V, n: V, u: [number, number], c: number): number { const l = Math.hypot(...n) || 1; this.p.push(...p); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.u.push(...u); this.c.push(c, c, c); return this.p.length / 3 - 1; }
  build(): BufferGeometry { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(this.u), 2)); g.setAttribute('color', new BufferAttribute(Uint8Array.from(this.c, (v) => Math.max(0, Math.min(255, Math.round(v * 255)))), 3, true)); g.setIndex(new BufferAttribute(new Uint32Array(this.i), 1)); g.computeBoundingSphere(); return g; }
  /** kúpos cső pontsoron, kéregtextúrával */
  limb(pts: V[], r: number[], seg: number, tone: number): void {
    const ring: number[][] = [];
    for (let k = 0; k < pts.length; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
      const h: V = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; let x: V = [d[1] * h[2] - d[2] * h[1], d[2] * h[0] - d[0] * h[2], d[0] * h[1] - d[1] * h[0]]; const m = Math.hypot(...x); x = [x[0] / m, x[1] / m, x[2] / m]; const y: V = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]], q: number[] = [];
      for (let s = 0; s <= seg; s++) { const t = (s / seg) * Math.PI * 2, n: V = [x[0] * Math.cos(t) + y[0] * Math.sin(t), x[1] * Math.cos(t) + y[1] * Math.sin(t), x[2] * Math.cos(t) + y[2] * Math.sin(t)]; q.push(this.v([pts[k][0] + n[0] * r[k], pts[k][1] + n[1] * r[k], pts[k][2] + n[2] * r[k]], n, leafUv(LEAF.bark, s / seg, k / (pts.length - 1)), tone)); }
      ring.push(q);
    }
    for (let k = 0; k < ring.length - 1; k++) for (let s = 0; s < seg; s++) this.i.push(ring[k][s], ring[k][s + 1], ring[k + 1][s + 1], ring[k][s], ring[k + 1][s + 1], ring[k + 1][s]);
  }
  /** levéllap: közép, két féltengely; gömbszerű normális a korona közepéből */
  card(cell: number, o: V, a: V, b: V, cen: V, shade: number): void { const ids = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([s, t]) => { const p: V = [o[0] + a[0] * s + b[0] * t, o[1] + a[1] * s + b[1] * t, o[2] + a[2] * s + b[2] * t]; return this.v(p, [p[0] - cen[0], (p[1] - cen[1]) * 0.9 + 0.6, p[2] - cen[2]], leafUv(cell, (s + 1) / 2, (t + 1) / 2), shade); }); this.i.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]); }
}
const sc = (v: V, k: number): V => [v[0] * k, v[1] * k, v[2] * k];
/** véletlen állású lap két féltengelye */
const orient = (r: () => number, up: number): [V, V] => { const t = r() * 6.283, y = (r() - 0.5) * 2 * up, c = Math.sqrt(1 - y * y), n: V = [Math.cos(t) * c, y, Math.sin(t) * c], l = Math.hypot(n[2], n[0]) || 1, a: V = [-n[2] / l, 0, n[0] / l], b: V = [-a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1]], w = (r() - 0.5) * 1.4, C = Math.cos(w), S = Math.sin(w); return [[a[0] * C + b[0] * S, b[1] * S, a[2] * C + b[2] * S], [b[0] * C - a[0] * S, b[1] * C, b[2] * C - a[2] * S]]; };

/** Lombos fa: h magasság, koronaalj, koronasugár, alak (0..1 magasság → relatív sugár), lapok száma és félmérete */
interface TreeSpec { seed: number; cell: number; h: number; base: number; r: number; shape: (t: number) => number; card: number; n: number; trunk: number; limbs: number; lean?: number; lobes: number }
function broad(s: TreeSpec, lod: 0 | 1): BufferGeometry {
  const g = new Geo(), r = rng(s.seed), H = s.h, cen: V = [0, s.base + (H - s.base) * 0.42, 0], top = H * 0.86, L = s.lean ?? 0.8, bend = [(r() - 0.5) * L, (r() - 0.5) * L], T = (t: number): V => [bend[0] * t * t, top * t, bend[1] * t * t];
  g.limb([[0, -0.35, 0], T(0.12), T(0.45), T(1)], [s.trunk * 1.35, s.trunk, s.trunk * 0.72, s.trunk * 0.12], lod ? 4 : 8, 0.95);
  // karéjok: a korona ágvégek körüli csomókból áll
  const lobes: { p: V; r: number }[] = [];
  for (let i = 0; i < s.lobes; i++) { const t = 0.08 + 0.86 * ((i + 0.5) / s.lobes), a = i * 2.4 + r() * 0.9, R = s.r * s.shape(t) * (0.5 + r() * 0.2); lobes.push({ p: [Math.cos(a) * R + bend[0] * t, s.base + (H - s.base) * t, Math.sin(a) * R + bend[1] * t], r: s.r * (0.42 + r() * 0.16) * (0.55 + 0.45 * s.shape(t)) }); }
  lobes.push({ p: [bend[0], H - s.r * 0.42, bend[1]], r: s.r * 0.42 });
  if (!lod) for (const l of lobes.slice(0, s.limbs)) { const a = T(Math.min(0.9, Math.max(0.18, (l.p[1] - s.r * 0.75) / top))), m: V = [(a[0] + l.p[0]) / 2, (a[1] + l.p[1]) / 2 + 0.25, (a[2] + l.p[2]) / 2]; g.limb([a, m, l.p], [s.trunk * 0.42, s.trunk * 0.26, s.trunk * 0.08], 4, 0.85); }
  const N = lod ? Math.round(s.n * 0.3) : s.n, K = s.card * (lod ? 1.62 : 1);
  for (let i = 0; i < N; i++) {
    const l = lobes[i % lobes.length], u = Math.min(1, r() * 2 - 0.75), a = r() * 6.283, q = Math.cbrt(0.25 + 0.75 * r()), c = Math.sqrt(Math.max(0, 1 - u * u)), o: V = [l.p[0] + Math.cos(a) * c * l.r * q, l.p[1] + u * l.r * q * 0.8, l.p[2] + Math.sin(a) * c * l.r * q], [A, B] = orient(r, 0.75), k = K * (0.8 + r() * 0.4), d = Math.hypot(o[0], (o[1] - cen[1]) * 0.8, o[2]) / s.r;
    g.card(s.cell, o, sc(A, k), sc(B, k), cen, Math.min(1, 0.5 + 0.42 * d + (0.18 * (o[1] - s.base)) / (H - s.base)));
  }
  return g.build();
}
function conifer(seed: number, H: number, R: number, lod: 0 | 1): BufferGeometry {
  const g = new Geo(), r = rng(seed), W = lod ? 7 : 13, cen: V = [0, H * 0.4, 0]; g.limb([[0, -0.3, 0], [0, H * 0.5, 0], [0, H * 0.97, 0]], [0.19, 0.11, 0.02], lod ? 4 : 7, 0.75);
  for (let i = 0; i < W; i++) { const t = i / (W - 1), y = H * (0.1 + 0.84 * t), L = R * (1 - t) ** 0.85 + 0.35, n = lod ? 4 : 6, a0 = r() * 6; for (let k = 0; k < n; k++) { const a = a0 + (k / n) * 6.283 + r() * 0.3, d: V = [Math.cos(a), -0.28 - 0.16 * (1 - t), Math.sin(a)], s: V = [-Math.sin(a), 0.1 * (r() - 0.5), Math.cos(a)]; g.card(LEAF.needle, [d[0] * L * 0.52, y + d[1] * L * 0.4, d[2] * L * 0.52], sc(d, L * 0.52), sc(s, L * (lod ? 0.62 : 0.46)), cen, 0.72 + 0.28 * t); } }
  g.card(LEAF.needle, [0, H * 0.95, 0], [0, 0.7, 0], [0.4, 0, 0], cen, 1); return g.build();
}
function bush(seed: number, cell: number, H: number, R: number, n: number, k: number): BufferGeometry { const g = new Geo(), r = rng(seed), cen: V = [0, H * 0.25, 0]; for (let i = 0; i < n; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * R * 0.75, y = H * (0.18 + 0.6 * r() * (1 - (q / R) * 0.5)), [A, B] = orient(r, 0.6); g.card(cell, [Math.cos(a) * q, y, Math.sin(a) * q], sc(A, k), sc(B, k), cen, 0.55 + (0.45 * y) / H); } return g.build(); }
/** álló keresztlapok: fű, gyom */
function cross(cell: number, w: number, h: number, n: number): BufferGeometry { const g = new Geo(); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI + 0.3, x = (Math.cos(a) * w) / 2, z = (Math.sin(a) * w) / 2, ids = ([[-1, 0], [1, 0], [1, 1], [-1, 1]] as const).map(([s, t]) => g.v([x * s, h * t, z * s], [x * s * 0.6, 1, z * s * 0.6], leafUv(cell, (s + 1) / 2, t), 0.55 + 0.45 * t)); g.i.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]); } return g.build(); }
/** távoli lombkorona: egységnyi (1 m magas, 1 m széles) gomoly, a példány mátrixa méretezi */
function blob(n: number, k: number, seed: number): BufferGeometry { const g = new Geo(), r = rng(seed), cen: V = [0, 0.45, 0]; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, y = 0.36 + 0.36 * ((i * 0.618) % 1), q = 0.17 * (1.1 - y * 0.6), t = a + 1.2 + r() * 0.5; g.card(LEAF.oak, [Math.cos(a) * q, y, Math.sin(a) * q], [Math.cos(t) * k, 0, Math.sin(t) * k], [0, k * 0.72, 0], cen, 0.7 + 0.3 * y); } g.limb([[0, -0.02, 0], [0, 0.5, 0]], [0.018, 0.01], 3, 0.8); return g.build(); }

const ell = (t: number) => Math.sqrt(Math.max(0.05, 1 - (2 * t - 0.9) ** 2)), egg = (t: number) => Math.sqrt(Math.max(0.04, 1 - (1.55 * t - 0.6) ** 2)), col = (t: number) => 0.55 + 0.45 * Math.sin(Math.min(1, t * 1.15) * Math.PI);
const SPECIES: Record<string, TreeSpec> = {
  env_acacia: { seed: 3, cell: LEAF.acacia, h: 13, base: 4.2, r: 3.6, shape: ell, card: 0.98, n: 150, trunk: 0.19, limbs: 7, lean: 2, lobes: 10 },
  env_oak: { seed: 5, cell: LEAF.oak, h: 14, base: 3, r: 4.8, shape: ell, card: 1.12, n: 170, trunk: 0.3, limbs: 8, lobes: 12 },
  env_poplar: { seed: 9, cell: LEAF.poplar, h: 21, base: 3.5, r: 3.7, shape: col, card: 1.12, n: 190, trunk: 0.32, limbs: 8, lobes: 14 },
  env_maple: { seed: 12, cell: LEAF.maple, h: 10.5, base: 2.4, r: 3.4, shape: egg, card: 0.95, n: 150, trunk: 0.18, limbs: 7, lobes: 9 },
  // tőtől lombos cserjefal: a vasút menti növényfal eleme
  env_shrub: { seed: 27, cell: LEAF.maple, h: 6.5, base: 0.25, r: 2.7, shape: (t) => 0.72 + 0.38 * Math.sin(Math.min(1, t * 1.05 + 0.12) * Math.PI), card: 0.86, n: 190, trunk: 0.07, limbs: 4, lean: 0.6, lobes: 15 },
  env_vine: { seed: 29, cell: LEAF.acacia, h: 6.5, base: 0.2, r: 2.6, shape: (t) => 0.8 + 0.3 * Math.sin(Math.min(1, t + 0.15) * Math.PI), card: 0.84, n: 190, trunk: 0.06, limbs: 4, lean: 0.9, lobes: 15 },
  env_chestnut: { seed: 15, cell: LEAF.chestnut, h: 12, base: 2.5, r: 4, shape: egg, card: 1.05, n: 160, trunk: 0.26, limbs: 7, lobes: 10 },
};
const part = (geometry: BufferGeometry, cast = true) => ({ geometry, material: getMaterial('env_leaf'), cast });
/** LOD-határok (m); 170 fölött minden faj a közös env_canopy gomolyt kapja */
const NEAR = 48, MID = 170;
export const treeModels: Record<string, () => ModelLod[]> = {
  ...Object.fromEntries(Object.entries(SPECIES).map(([k, s]) => [k, () => [{ to: NEAR, parts: [part(broad(s, 0))] }, { to: MID, parts: [part(broad(s, 1))] }]])),
  env_spruce: () => [{ to: NEAR, parts: [part(conifer(21, 12, 2.7, 0))] }, { to: MID, parts: [part(conifer(21, 12, 2.7, 1))] }],
  env_bush: () => [{ to: NEAR, parts: [part(bush(31, LEAF.bush, 2.2, 1.5, 34, 0.72))] }, { to: MID, parts: [part(bush(31, LEAF.bush, 2.2, 1.5, 12, 1.15))] }],
  env_thicket: () => [{ to: NEAR, parts: [part(bush(33, LEAF.vine, 1.8, 1.7, 30, 0.8))] }, { to: MID, parts: [part(bush(33, LEAF.vine, 1.8, 1.7, 11, 1.2))] }],
  env_canopy: () => [{ to: 620, parts: [part(blob(11, 0.34, 41))] }, { to: 1e9, parts: [part(blob(4, 0.46, 43), false)] }],
  env_grass: () => [{ to: 1e9, parts: [part(cross(LEAF.grass, 0.85, 0.62, 2), false)] }], env_dry: () => [{ to: 1e9, parts: [part(cross(LEAF.dry, 0.95, 0.72, 2), false)] }], env_weeds: () => [{ to: 1e9, parts: [part(cross(LEAF.weeds, 1.05, 1.0, 2), false)] }],
};
