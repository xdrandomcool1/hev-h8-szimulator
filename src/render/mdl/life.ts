// Emberek és járművek geometriája kódból. Origó a talajon, Y fel, −Z előre. Méretek: C (szokásos felnőtt és járműméretek, nem egy adott típus).
import { BufferAttribute, BufferGeometry } from 'three';

type V3 = [number, number, number];
/** Háromszöggyűjtő: csúcsszín + egy „rész” jellemző (ember: 0 felső, 1 nadrág, 2 bőr, 3 haj, 4 cipő) + végtagcsukló. */
class Geo {
  p: number[] = []; n: number[] = []; c: number[] = []; part: number[] = []; limb: number[] = []; ix: number[] = [];
  vert(p: V3, n: V3, c: V3, part = 0, limb: V3 = [0, 0, 0]): number { this.p.push(...p); this.n.push(...n); this.c.push(...c); this.part.push(part); this.limb.push(...limb); return this.p.length / 3 - 1; }
  /** Ellipszis-gyűrűk egymás fölött, simított palásttal, lezárt végekkel. ring: [y, rx, rz, x, z] */
  loft(rings: [number, number, number, number, number][], seg: number, c: V3, part = 0, limb: V3 = [0, 0, 0]): void {
    const at: number[][] = rings.map(([y, rx, rz, x, z], r) => { const q = rings[Math.min(rings.length - 1, r + 1)], w = rings[Math.max(0, r - 1)], dy = q[0] - w[0] || 1e-3, sl = -((q[1] + q[2]) - (w[1] + w[2])) / 2 / dy; return Array.from({ length: seg + 1 }, (_, k) => { const a = (k / seg) * Math.PI * 2, nx = Math.cos(a) / Math.max(rx, 0.01), nz = Math.sin(a) / Math.max(rz, 0.01), l = Math.hypot(nx, nz) || 1, L = Math.hypot(1, sl); return this.vert([x + Math.cos(a) * rx, y, z + Math.sin(a) * rz], [nx / l / L, sl / L, nz / l / L], c, part, limb); }); });
    for (let r = 0; r < at.length - 1; r++) for (let k = 0; k < seg; k++) { const a = at[r][k], b = at[r][k + 1], d = at[r + 1][k], e = at[r + 1][k + 1]; this.ix.push(a, d, b, b, d, e); }
    for (const [r, s] of [[0, -1], [rings.length - 1, 1]] as const) { const [y, , , x, z] = rings[r], m = this.vert([x, y, z], [0, s, 0], c, part, limb), e = at[r].map((i) => this.vert([this.p[i * 3], y, this.p[i * 3 + 2]], [0, s, 0], c, part, limb)); for (let k = 0; k < seg; k++) if (s > 0) this.ix.push(m, e[k + 1], e[k]); else this.ix.push(m, e[k], e[k + 1]); }
  }
  /** Síklap, a megadott irányba néző normálissal. */
  face(pts: V3[], c: V3, out: V3): void { const [a, b, d] = pts, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l]; const flip = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0; if (flip) n = [-n[0], -n[1], -n[2]]; const i = pts.map((p) => this.vert(p, n, c)); for (let k = 1; k < pts.length - 1; k++) if (flip) this.ix.push(i[0], i[k + 1], i[k]); else this.ix.push(i[0], i[k], i[k + 1]); }
  build(extra = false): BufferGeometry { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array((this.p.length / 3) * 2), 2)); g.setAttribute('color', new BufferAttribute(new Float32Array(this.c), 3)); if (extra) { g.setAttribute('aPart', new BufferAttribute(new Float32Array(this.part), 1)); g.setAttribute('aLimb', new BufferAttribute(new Float32Array(this.limb), 3)); } g.setIndex(this.ix); g.computeBoundingSphere(); return g; }
}
const W: V3 = [1, 1, 1];

/** Kb. 1,72 m-es ember. aLimb = [csuklómagasság, lengésirány, erősség] a járáshoz. */
export function personGeometry(): BufferGeometry {
  const g = new Geo();
  for (const s of [-1, 1]) {
    const x = s * 0.092, L: V3 = [0.88, s, 1];
    g.loft([[0.06, 0.046, 0.052, x, 0.01], [0.28, 0.058, 0.066, x, 0.012], [0.46, 0.058, 0.064, x, 0], [0.7, 0.078, 0.086, x, 0], [0.9, 0.088, 0.1, x, 0]], 8, W, 1, L);
    g.loft([[0, 0.05, 0.13, x, -0.045], [0.05, 0.05, 0.128, x, -0.045], [0.1, 0.044, 0.07, x, 0]], 8, W, 4, L);
    const A: V3 = [1.38, -s, 0.75], ax = s * 0.212;
    g.loft([[0.86, 0.034, 0.04, ax * 1.06, -0.03], [1.1, 0.042, 0.046, ax * 1.04, 0], [1.3, 0.05, 0.056, ax, 0], [1.42, 0.046, 0.054, ax * 0.88, 0]], 7, W, 0, A);
    g.loft([[0.74, 0.02, 0.036, ax * 1.06, -0.045], [0.8, 0.028, 0.044, ax * 1.06, -0.04], [0.87, 0.026, 0.032, ax * 1.06, -0.03]], 6, W, 2, A);
  }
  g.loft([[0.84, 0.165, 0.115, 0, 0], [0.98, 0.158, 0.11, 0, 0], [1.16, 0.172, 0.112, 0, 0], [1.32, 0.196, 0.112, 0, 0], [1.42, 0.165, 0.09, 0, 0.004], [1.47, 0.07, 0.066, 0, 0.004]], 12, W, 0);
  g.loft([[1.44, 0.05, 0.054, 0, 0.004], [1.53, 0.048, 0.052, 0, -0.004]], 8, W, 2);
  g.loft([[1.5, 0.036, 0.05, 0, -0.018], [1.54, 0.062, 0.076, 0, -0.012], [1.61, 0.074, 0.09, 0, -0.006], [1.67, 0.071, 0.086, 0, 0], [1.71, 0.046, 0.058, 0, 0.004]], 10, W, 2);
  g.loft([[1.57, 0.072, 0.05, 0, 0.052], [1.63, 0.08, 0.08, 0, 0.024], [1.69, 0.076, 0.088, 0, 0.012], [1.735, 0.044, 0.054, 0, 0.012]], 10, W, 3);
  return g.build(true);
}

/** Oldalprofil (z előre negatív, y, félszélesség) sorozatából záródó test. */
interface Body { hw: number; low: number; belt: number; roof: number; front: number; rear: number; /** szélvédő alja, teteje, hátsó ablak teteje, alja (z) */ wf: number; tf: number; tr: number; wr: number; hood: number; trunk: number; wheel: number; axles: number[]; windows: number; dark?: V3 }
export type CarKind = 'hatch' | 'sedan' | 'wagon' | 'suv' | 'van' | 'truck' | 'bus';
export const CAR_KINDS: CarKind[] = ['hatch', 'sedan', 'wagon', 'suv', 'van', 'truck', 'bus'];
const B: Record<CarKind, Body> = {
  hatch: { hw: 0.87, low: 0.2, belt: 0.9, roof: 1.47, front: -2.02, rear: 1.98, wf: -0.98, tf: -0.22, tr: 1.35, wr: 1.86, hood: 0.8, trunk: 0.92, wheel: 0.31, axles: [-1.25, 1.27], windows: 2 },
  sedan: { hw: 0.9, low: 0.2, belt: 0.92, roof: 1.44, front: -2.32, rear: 2.3, wf: -1.12, tf: -0.3, tr: 0.95, wr: 1.62, hood: 0.8, trunk: 0.98, wheel: 0.33, axles: [-1.42, 1.36], windows: 2 },
  wagon: { hw: 0.9, low: 0.2, belt: 0.92, roof: 1.49, front: -2.3, rear: 2.34, wf: -1.12, tf: -0.3, tr: 1.95, wr: 2.26, hood: 0.8, trunk: 0.94, wheel: 0.33, axles: [-1.4, 1.36], windows: 3 },
  suv: { hw: 0.93, low: 0.26, belt: 1.05, roof: 1.68, front: -2.22, rear: 2.2, wf: -1.12, tf: -0.42, tr: 1.7, wr: 2.1, hood: 0.96, trunk: 1.06, wheel: 0.37, axles: [-1.36, 1.33], windows: 3 },
  van: { hw: 1.0, low: 0.24, belt: 1.18, roof: 2.35, front: -2.7, rear: 2.75, wf: -2.02, tf: -1.25, tr: 2.68, wr: 2.73, hood: 1.02, trunk: 1.2, wheel: 0.35, axles: [-1.75, 1.6], windows: 1 },
  truck: { hw: 1.2, low: 0.42, belt: 1.55, roof: 2.75, front: -3.9, rear: 3.9, wf: -3.86, tf: -3.6, tr: -2.1, wr: -2.05, hood: 1.5, trunk: 1.0, wheel: 0.48, axles: [-2.75, 1.9], windows: 1 },
  bus: { hw: 1.27, low: 0.3, belt: 1.05, roof: 2.95, front: -6, rear: 6, wf: -5.97, tf: -5.86, tr: 5.9, wr: 5.96, hood: 1.02, trunk: 1.05, wheel: 0.48, axles: [-3.3, 2.7], windows: 7 },
};
const GLASS: V3 = [0.035, 0.045, 0.052], TRIM: V3 = [0.03, 0.032, 0.035], TYRE: V3 = [0.022, 0.022, 0.024], RIM: V3 = [0.42, 0.43, 0.45], PLATE: V3 = [0.8, 0.8, 0.76];
/** A fényezés fehér (a példányszín festi), az üveg és a gumi saját színű. */
export function carGeometry(kind: CarKind = 'sedan'): BufferGeometry {
  const g = new Geo(), q = B[kind], big = kind === 'bus' || kind === 'truck', t = big ? 0.02 : 0.15, hr = q.hw - t, mid = (q.low + q.belt) / 2, F = q.front, R = q.rear, nose = big ? 0.03 : 0.16;
  // alsó test: gyűrűk előröl hátra [z, alsó y, felső y, félszélesség]
  const rows: [number, number, number, number][] = [[F, q.low + 0.12, q.hood - nose, q.hw * 0.86], [F + (big ? 0.06 : 0.3), q.low, q.hood - nose * 0.25, q.hw * 0.985], [q.axles[0], q.low, q.hood + 0.02, q.hw], [q.wf, q.low, q.belt, q.hw], [q.wr, q.low, q.belt, q.hw], [R - (big ? 0.06 : 0.22), q.low, q.trunk, q.hw * 0.985], [R, q.low + 0.12, q.trunk - 0.1, q.hw * 0.88]];
  for (let i = 0; i < rows.length - 1; i++) { const a = rows[i], b = rows[i + 1]; if (b[0] <= a[0]) continue; const slope = (b[3] - a[3]) / (b[0] - a[0]); for (const s of [-1, 1]) { const n: V3 = [s, 0, -slope * 0.8], ym = (r: typeof a) => r[1] + (r[2] - r[1]) * 0.42; g.face([[s * a[3] * 0.95, a[1], a[0]], [s * b[3] * 0.95, b[1], b[0]], [s * b[3], ym(b), b[0]], [s * a[3], ym(a), a[0]]], i && i < 5 && !big ? [0.8, 0.8, 0.8] : W, n); g.face([[s * a[3], ym(a), a[0]], [s * b[3], ym(b), b[0]], [s * b[3] * 0.965, b[2], b[0]], [s * a[3] * 0.965, a[2], a[0]]], W, n); } g.face([[-a[3] * 0.965, a[2], a[0]], [a[3] * 0.965, a[2], a[0]], [b[3] * 0.965, b[2], b[0]], [-b[3] * 0.965, b[2], b[0]]], W, [0, 1, 0]); }
  for (const [r, z] of [[rows[0], -1], [rows[6], 1]] as const) { g.face([[-r[3], r[1], r[0]], [r[3], r[1], r[0]], [r[3] * 0.965, r[2], r[0]], [-r[3] * 0.965, r[2], r[0]]], W, [0, 0, z]); g.face([[-r[3] * 0.62, r[1] + 0.02, r[0] + z * 0.012], [r[3] * 0.62, r[1] + 0.02, r[0] + z * 0.012], [r[3] * 0.62, r[1] + (r[2] - r[1]) * 0.42, r[0] + z * 0.012], [-r[3] * 0.62, r[1] + (r[2] - r[1]) * 0.42, r[0] + z * 0.012]], TRIM, [0, 0, z]); g.face([[-0.26, r[1] + 0.12, r[0] + z * 0.02], [0.26, r[1] + 0.12, r[0] + z * 0.02], [0.26, r[1] + 0.23, r[0] + z * 0.02], [-0.26, r[1] + 0.23, r[0] + z * 0.02]], PLATE, [0, 0, z]); }
  // fülke: szélvédő, hátsó ablak, tető, oldalablakok oszlopokkal
  const b0 = q.belt, r0 = q.roof, hb = q.hw * 0.965, edge = (z0: number, y0: number, h0: number, z1: number, y1: number, h1: number, c: V3, n: V3) => g.face([[-h0, y0, z0], [h0, y0, z0], [h1, y1, z1], [-h1, y1, z1]], c, n);
  edge(q.wf, b0, hb * 0.96, q.tf, r0 - 0.05, hr * 0.97, GLASS, [0, 0.5, -1]); edge(q.wr, b0, hb * 0.96, q.tr, r0 - 0.05, hr * 0.97, kind === 'van' || kind === 'truck' ? W : GLASS, [0, 0.4, 1]); edge(q.tf, r0 - 0.05, hr, q.tf + 0.14, r0, hr * 0.94, W, [0, 1, -0.4]); edge(q.tr, r0 - 0.05, hr, q.tr - 0.14, r0, hr * 0.94, W, [0, 1, 0.4]); g.face([[-hr * 0.94, r0, q.tf + 0.14], [hr * 0.94, r0, q.tf + 0.14], [hr * 0.94, r0, q.tr - 0.14], [-hr * 0.94, r0, q.tr - 0.14]], W, [0, 1, 0]);
  for (const s of [-1, 1]) {
    const P = (u: number, v: number, o = 0): V3 => { const z = (q.wf + (q.wr - q.wf) * u) * (1 - v) + (q.tf + (q.tr - q.tf) * u) * v; return [s * (hb + (hr - hb) * v + o), b0 + (r0 - 0.05 - b0) * v, z]; }; g.face([P(0, 0), P(1, 0), P(1, 1), P(0, 1)], W, [s, 0.3, 0]); g.face([[s * hr, r0 - 0.05, q.tf], [s * hr, r0 - 0.05, q.tr], [s * hr * 0.94, r0, q.tr - 0.14], [s * hr * 0.94, r0, q.tf + 0.14]], W, [s, 1, 0]);
    const n = q.windows, end = kind === 'van' ? 0.24 : 1; for (let k = 0; k < n; k++) { const a = (k / n) * end + (k ? 0.012 : 0.035), e = ((k + 1) / n) * end - (k === n - 1 ? 0.035 : 0.012), v0 = kind === 'bus' ? 0.08 : 0.06, v1 = kind === 'bus' ? 0.72 : 0.9; g.face([P(a, v0, 0.008), P(e, v0, 0.008), P(e, v1, 0.008), P(a, v1, 0.008)], GLASS, [s, 0.3, 0]); }
    if (!big) { const m = q.wf + 0.34; g.face([[s * (q.hw + 0.02), b0 + 0.02, m], [s * (q.hw + 0.17), b0 + 0.04, m + 0.04], [s * (q.hw + 0.17), b0 + 0.17, m + 0.04], [s * (q.hw + 0.02), b0 + 0.16, m]], TRIM, [0, 0, -1]); g.face([[s * (q.hw + 0.02), b0 + 0.02, m + 0.07], [s * (q.hw + 0.17), b0 + 0.04, m + 0.06], [s * (q.hw + 0.17), b0 + 0.17, m + 0.06], [s * (q.hw + 0.02), b0 + 0.16, m + 0.07]], W, [0, 0, 1]); }
    for (const z of q.axles) { // kerék és sötét kerékív
      const x1 = s * (q.hw + 0.012), x0 = s * (q.hw - 0.22), N = 14, a0 = q.wheel * 1.16; const arch: V3[] = Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * Math.PI; return [s * (q.hw + 0.004), Math.min(q.wheel + Math.sin(a) * a0, mid + 0.42), z + Math.cos(a) * a0]; }); g.face([...arch, [s * (q.hw + 0.004), q.low, z - a0], [s * (q.hw + 0.004), q.low, z + a0]], TYRE, [s, 0, 0]);
      const ring = (x: number, r: number): V3[] => Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2; return [x, q.wheel + Math.sin(a) * r, z + Math.cos(a) * r]; }); const o = ring(x1 + s * 0.012, q.wheel), i0 = ring(x0, q.wheel); g.face(o, TYRE, [s, 0, 0]); g.face(ring(x1 + s * 0.02, q.wheel * 0.64), RIM, [s, 0, 0]); g.face(ring(x1 + s * 0.024, q.wheel * 0.2), TRIM, [s, 0, 0]); for (let k = 0; k < N; k++) { const e = (k + 1) % N, a = ((k + 0.5) / N) * Math.PI * 2; g.face([o[k], o[e], i0[e], i0[k]], TYRE, [0, Math.sin(a), Math.cos(a)]); }
    }
  }
  if (kind === 'truck') { const z0 = -1.85, y0 = 1.02, y1 = 3.35, h = 1.24, c: V3 = [0.86, 0.86, 0.83]; for (const s of [-1, 1]) g.face([[s * h, y0, z0], [s * h, y0, R], [s * h, y1, R], [s * h, y1, z0]], c, [s, 0, 0]); g.face([[-h, y0, z0], [h, y0, z0], [h, y1, z0], [-h, y1, z0]], c, [0, 0, -1]); g.face([[-h, y0, R], [h, y0, R], [h, y1, R], [-h, y1, R]], c, [0, 0, 1]); g.face([[-h, y1, z0], [h, y1, z0], [h, y1, R], [-h, y1, R]], c, [0, 1, 0]); }
  return g.build();
}
/** Lámpatestek: elöl fehér, hátul vörös; az anyag éjjel világít. */
export function carLightGeometry(kind: CarKind): BufferGeometry {
  const g = new Geo(), q = B[kind], big = kind === 'bus' || kind === 'truck', y = big ? 0.72 : q.hood - 0.2, w = big ? 0.3 : 0.36, h = big ? 0.2 : 0.13, x = q.hw * 0.86 - w - 0.03, yr = big ? 0.85 : q.trunk - 0.27;
  for (const s of [-1, 1]) { const a = s * x, b = s * (x + w), zf = q.front - 0.016, zr = q.rear + 0.016; g.face([[a, y - h / 2, zf], [b, y - h / 2, zf], [b, y + h / 2, zf], [a, y + h / 2, zf]], [1, 0.95, 0.82], [0, 0, -1]); g.face([[a, yr - h / 2, zr], [b, yr - h / 2, zr], [b, yr + h * 0.7, zr], [a, yr + h * 0.7, zr]], [0.85, 0.02, 0.015], [0, 0, 1]); }
  return g.build();
}
export const carLength = (k: CarKind): number => B[k].rear - B[k].front;
export const carFront = (k: CarKind): number => -B[k].front;

export function triangleCount(g: BufferGeometry): number { const idx = g.getIndex(); return idx ? idx.count / 3 : g.getAttribute('position').count / 3; }
