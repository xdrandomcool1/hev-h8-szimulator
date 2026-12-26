// Pályaépítő: OSM-tengely → folytonos görbületű vágánytengely 1 m-es mintavétellel, hossz-szelvény, túlemelés,
// sebesség, mellékvágányok (láncokká fűzve, a kitérőknél érintőlegesen csatlakoztatva), kitérők, átjárók.
//
// Módszer: a tengelyt a normálisok menti e(s) eltolással keressük úgy, hogy a görbület változása (átmeneti ívek
// meredeksége) minimális legyen, miközben minden pont az OSM-vonal ±0,45 m-es sávjában marad. Ez korlátos kvadratikus
// feladat, sávos mátrixszal; belsőpontos módszer oldja meg. A |κ''| L1-szerű súlyozása egyenes + klotoid + körív
// szerkezetet ad. Ugyanez a megoldó számolja a hossz-szelvényt az emelkedő és a lekerekítés korlátjával.
import type { AuxTrackData, CrossingData, OsmNode, OsmWay, Structure, SwitchData, TrackFile, TrackLineData } from '../../src/core/types.ts';
import type { ChainData, TrackExtra, TurnoutData } from '../../src/core/track.ts';

interface Input {
  centerlines: any; stations: any;
  osm: { nodes: OsmNode[]; ways: OsmWay[] };
  dem: (x: number, y: number) => number;
}
const STEP = 1, TOL = 0.45;
const round = (k: number) => (v: number) => Math.round(v * k) / k;
const r3 = round(1e3), r4 = round(1e4), r5 = round(1e5);
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// ------------------------------------------------------------------ sávos kvadratikus feladat
/** Egy sor: a[k] együtthatók az i..i+a.length-1 változókra. */
interface Row { i: number; a: number[] }
class Banded {
  readonly n: number; readonly b: number; readonly m: Float64Array;
  constructor(n: number, b: number) { this.n = n; this.b = b; this.m = new Float64Array(n * (b + 1)); }
  addRow(r: Row, w: number): void {
    const { b, m } = this, a = r.a;
    for (let p = 0; p < a.length; p++) { const v = w * a[p]; if (!v) continue; for (let q = 0; q <= p; q++) m[(r.i + p) * (b + 1) + p - q] += v * a[q]; }
  }
  mul(x: Float64Array): Float64Array {
    const { n, b, m } = this, y = new Float64Array(n);
    for (let i = 0; i < n; i++) { y[i] += m[i * (b + 1)] * x[i]; for (let k = 1; k <= b && k <= i; k++) { const v = m[i * (b + 1) + k]; y[i] += v * x[i - k]; y[i - k] += v * x[i]; } }
    return y;
  }
  /** LDLᵀ helyben, majd megoldás */
  factor(): void {
    const { n, b, m } = this, B = b + 1;
    for (let i = 0; i < n; i++) for (let k = Math.min(b, i); k >= 0; k--) {
      const j = i - k; let s = m[i * B + k];
      for (let l = Math.max(i - b, j - b, 0); l < j; l++) s -= m[i * B + i - l] * m[j * B + j - l] * m[l * B];
      m[i * B + k] = k ? s / m[j * B] : Math.max(s, 1e-14);
    }
  }
  solve(r: Float64Array): Float64Array {
    const { n, b, m } = this, B = b + 1, x = r.slice();
    for (let i = 0; i < n; i++) for (let k = 1; k <= b && k <= i; k++) x[i] -= m[i * B + k] * x[i - k];
    for (let i = 0; i < n; i++) x[i] /= m[i * B];
    for (let i = n - 1; i >= 0; i--) for (let k = 1; k <= b && k <= i; k++) x[i - k] -= m[i * B + k] * x[i];
    return x;
  }
}
/** min ½xᵀQx + qᵀx, lo ≤ Ax ≤ hi. Primál-duál belsőpontos módszer. */
function solveQP(Q: Banded, q: Float64Array, A: Row[], lo: number[], hi: number[], x: Float64Array): Float64Array {
  const m = A.length, dot = (r: Row, v: Float64Array) => { let s = 0; for (let k = 0; k < r.a.length; k++) s += r.a[k] * v[r.i + k]; return s; };
  const s1 = new Float64Array(m), s2 = new Float64Array(m), z1 = new Float64Array(m), z2 = new Float64Array(m);
  let g0 = 0; for (const v of q) g0 = Math.max(g0, Math.abs(v)); const zi = Math.max(1e-3, g0 * 0.05);
  for (let k = 0; k < m; k++) { const w = hi[k] - lo[k], v = dot(A[k], x); s1[k] = Math.max(v - lo[k], w * 0.1); s2[k] = Math.max(hi[k] - v, w * 0.1); z1[k] = z2[k] = zi; }
  for (let it = 0; it < 60; it++) {
    const Ax = A.map((r) => dot(r, x)), rd = Q.mul(x); for (let i = 0; i < x.length; i++) rd[i] += q[i];
    let gap = 0, rp = 0; const p1 = new Float64Array(m), p2 = new Float64Array(m);
    for (let k = 0; k < m; k++) { p1[k] = Ax[k] - lo[k] - s1[k]; p2[k] = hi[k] - Ax[k] - s2[k]; rp = Math.max(rp, Math.abs(p1[k]), Math.abs(p2[k])); gap += s1[k] * z1[k] + s2[k] * z2[k]; const d = z1[k] - z2[k]; for (let j = 0; j < A[k].a.length; j++) rd[A[k].i + j] -= A[k].a[j] * d; }
    const mu = gap / (2 * m); let rdm = 0; for (const v of rd) rdm = Math.max(rdm, Math.abs(v));
    if (mu < 1e-9 * (1 + g0) && rp < 1e-9 && rdm < 1e-6 * (1 + g0)) break;
    const K = new Banded(Q.n, Q.b); K.m.set(Q.m); for (let k = 0; k < m; k++) K.addRow(A[k], z1[k] / s1[k] + z2[k] / s2[k]); K.factor();
    const step = (tau: number, c1?: Float64Array, c2?: Float64Array) => {
      const r = new Float64Array(x.length); for (let i = 0; i < r.length; i++) r[i] = -rd[i];
      const t1 = new Float64Array(m), t2 = new Float64Array(m);
      for (let k = 0; k < m; k++) { t1[k] = (tau - s1[k] * z1[k] - (c1 ? c1[k] : 0)) / s1[k]; t2[k] = (tau - s2[k] * z2[k] - (c2 ? c2[k] : 0)) / s2[k]; const v = t1[k] - (z1[k] / s1[k]) * p1[k] - (t2[k] - (z2[k] / s2[k]) * p2[k]); for (let j = 0; j < A[k].a.length; j++) r[A[k].i + j] += A[k].a[j] * v; }
      const dx = K.solve(r), ds1 = new Float64Array(m), ds2 = new Float64Array(m), dz1 = new Float64Array(m), dz2 = new Float64Array(m); let ap = 1, ad = 1;
      for (let k = 0; k < m; k++) { const v = dot(A[k], dx); ds1[k] = v + p1[k]; ds2[k] = -v + p2[k]; dz1[k] = t1[k] - (z1[k] / s1[k]) * ds1[k]; dz2[k] = t2[k] - (z2[k] / s2[k]) * ds2[k]; if (ds1[k] < 0) ap = Math.min(ap, -s1[k] / ds1[k]); if (ds2[k] < 0) ap = Math.min(ap, -s2[k] / ds2[k]); if (dz1[k] < 0) ad = Math.min(ad, -z1[k] / dz1[k]); if (dz2[k] < 0) ad = Math.min(ad, -z2[k] / dz2[k]); }
      return { dx, ds1, ds2, dz1, dz2, ap, ad };
    };
    const a = step(0); let g = 0; const c1 = new Float64Array(m), c2 = new Float64Array(m);
    for (let k = 0; k < m; k++) { g += (s1[k] + a.ap * a.ds1[k]) * (z1[k] + a.ad * a.dz1[k]) + (s2[k] + a.ap * a.ds2[k]) * (z2[k] + a.ad * a.dz2[k]); c1[k] = a.ds1[k] * a.dz1[k]; c2[k] = a.ds2[k] * a.dz2[k]; }
    const d = step((g / (2 * m) / mu) ** 3 * mu, c1, c2), ap = Math.min(1, 0.995 * d.ap), ad = Math.min(1, 0.995 * d.ad);
    for (let i = 0; i < x.length; i++) x[i] += ap * d.dx[i];
    for (let k = 0; k < m; k++) { s1[k] += ap * d.ds1[k]; s2[k] += ap * d.ds2[k]; z1[k] += ad * d.dz1[k]; z2[k] += ad * d.dz2[k]; }
  }
  return x;
}

// ------------------------------------------------------------------ síkgörbék
interface Pt { x: number; y: number; tol: number }
interface Curve { x: number[]; y: number[] }
/** Természetes köbös spline együtthatói egyenletes paraméteren. */
function spline(v: number[]): (t: number) => number {
  const n = v.length, m = new Array(n).fill(0), c = new Array(n).fill(0), d = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) { const w = 4 - c[i - 1]; c[i] = 1 / w; d[i] = (6 * (v[i + 1] - 2 * v[i] + v[i - 1]) - d[i - 1]) / w; }
  for (let i = n - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
  return (t) => { const i = clamp(Math.floor(t), 0, n - 2), u = t - i, w = 1 - u; return w * v[i] + u * v[i + 1] + ((w * w * w - w) * m[i] + (u * u * u - u) * m[i + 1]) / 6; };
}
/** Egyenletes ívhosszú újramintavétel; a lépés a kértnél nem nagyobb, vagy fix (ekkor az utolsó szakasz rövidebb). */
function resample(c: Curve, h: number, fixed = false): Curve & { length: number; h: number } {
  const sx = spline(c.x), sy = spline(c.y), n = c.x.length, sub = 16, S = [0], T = [0]; let px = c.x[0], py = c.y[0];
  for (let i = 0; i < (n - 1) * sub; i++) { const t = (i + 1) / sub, x = sx(t), y = sy(t); S.push(S[i] + Math.hypot(x - px, y - py)); T.push(t); px = x; py = y; }
  const L = S[S.length - 1], k = fixed ? h : L / Math.max(6, Math.ceil(L / h)), m = fixed ? Math.floor(L / k + 1e-6) : Math.round(L / k), x: number[] = [], y: number[] = []; let j = 0;
  const at = (s: number) => { while (j < S.length - 2 && S[j + 1] < s) j++; const t = T[j] + ((T[j + 1] - T[j]) * (s - S[j])) / Math.max(1e-9, S[j + 1] - S[j]); x.push(sx(t)); y.push(sy(t)); };
  for (let i = 0; i <= m; i++) at(Math.min(L, i * k)); if (fixed && L - m * k > 0.02) at(L);
  return { x, y, length: L, h: k };
}
/** előjeles távolság a tűréssávtól: < 0, ha a pont a sávban van */
function band(P: Pt[], a: number, b: number, x: number, y: number): number {
  let m = 1e9;
  for (let j = a; j < b; j++) { const p = P[j], q = P[j + 1], dx = q.x - p.x, dy = q.y - p.y, t = clamp(((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy || 1), 0, 1); m = Math.min(m, Math.hypot(x - p.x - dx * t, y - p.y - dy * t) - p.tol - (q.tol - p.tol) * t); }
  return m;
}
/** A törtvonal tűréssávjában haladó, minimális görbületváltozású görbe. */
function fit(P: Pt[], h: number, iters = 9): Curve & { length: number; h: number } {
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y));
  const L = S[S.length - 1], n0 = Math.max(8, Math.ceil(L / h)); let c: Curve = { x: [], y: [] };
  for (let i = 0, j = 0; i <= n0; i++) { const s = (L * i) / n0; while (j < P.length - 2 && S[j + 1] < s) j++; const t = clamp((s - S[j]) / (S[j + 1] - S[j] || 1), 0, 1); c.x.push(P[j].x + (P[j + 1].x - P[j].x) * t); c.y.push(P[j].y + (P[j + 1].y - P[j].y) * t); }
  for (let k = 0; k < 6; k++) { const f = (v: number[]) => v.map((q, i) => (i && i < v.length - 1 ? q / 2 + (v[i - 1] + v[i + 1]) / 4 : q)); c = { x: f(c.x), y: f(c.y) }; }
  let R = resample(c, h);
  for (let it = 0; it < iters; it++) {
    const n = R.x.length, H = R.h, hd: number[] = []; for (let i = 0; i < n - 1; i++) hd.push(Math.atan2(R.y[i + 1] - R.y[i], R.x[i + 1] - R.x[i]));
    const kp = [0]; for (let i = 1; i < n - 1; i++) kp.push(wrap(hd[i] - hd[i - 1]) / H); kp.push(0); kp[0] = kp[1]; kp[n - 1] = kp[n - 2];
    const nx = R.x.map((_, i) => -Math.sin(hd[clamp(i, 1, n - 2)] - (wrap(hd[clamp(i, 1, n - 2)] - hd[clamp(i, 1, n - 2) - 1]) / 2))), ny = R.x.map((_, i) => Math.cos(hd[clamp(i, 1, n - 2)] - (wrap(hd[clamp(i, 1, n - 2)] - hd[clamp(i, 1, n - 2) - 1]) / 2)));
    // sáv minden rácspontban
    const lo: number[] = [], hi: number[] = []; let j = 0;
    const near = (i: number, a: number, b: number) => { let m = 1e18, r = a; for (let q = a; q < b; q++) { const p = P[q], w = P[q + 1], dx = w.x - p.x, dy = w.y - p.y, t = clamp(((R.x[i] - p.x) * dx + (R.y[i] - p.y) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = (R.x[i] - p.x - dx * t) ** 2 + (R.y[i] - p.y - dy * t) ** 2; if (d < m) { m = d; r = q; } } return r; };
    for (let i = 0; i < n; i++) {
      const s = (i / (n - 1)) * L; while (j < P.length - 2 && S[j + 1] < s) j++;
      let a = j, b = j + 1; while (a > 0 && S[a] > s - 25) a--; while (b < P.length - 1 && S[b] < s + 25) b++;
      const q = near(i, a, b), p = P[q], w = P[q + 1], dx = w.x - p.x, dy = w.y - p.y, den = nx[i] * dy - ny[i] * dx; let e = Math.abs(den) > 1e-9 ? ((p.x - R.x[i]) * dy - (p.y - R.y[i]) * dx) / den : 0; e = clamp(e, -3, 3);
      let f = (v: number) => band(P, a, b, R.x[i] + nx[i] * v, R.y[i] + ny[i] * v); if (f(e) > 0) { let be = e, bv = f(e); for (let v = -2; v <= 2; v += 0.02) if (f(v) < bv) { bv = f(v); be = v; } e = be; if (bv > 0) { const g = f; f = (v) => g(v) - bv - 0.002; } }
      const edge = (dir: number) => { let g = 0, st = 0.004; while (st < 1.5 && f(e + dir * st) < 0) { g = st; st *= 1.6; } for (let k = 0; k < 14; k++) { const md = (g + st) / 2; if (f(e + dir * md) < 0) g = md; else st = md; } return e + dir * g; };
      lo.push(edge(-1)); hi.push(edge(1));
    }
    // az OSM-pontok is legyenek a görbe tűrésén belül
    for (let v = 0, i0 = 0; v < P.length; v++) { let b = 1e18, bi = i0; const i1 = Math.min(n, Math.ceil(((S[v] + 60) / L) * n)); for (let i = Math.max(0, Math.floor(((S[v] - 60) / L) * n)); i < i1; i++) { const d = (R.x[i] - P[v].x) ** 2 + (R.y[i] - P[v].y) ** 2; if (d < b) { b = d; bi = i; } } i0 = bi; const d = (P[v].x - R.x[bi]) * nx[bi] + (P[v].y - R.y[bi]) * ny[bi], t = P[v].tol; const a = Math.max(lo[bi], d - t), z = Math.min(hi[bi], d + t); if (z - a > 0.001) { lo[bi] = a; hi[bi] = z; } }
    const Q = new Banded(n, 4), q = new Float64Array(n), H3 = H ** 3, W = 1e8 * H;
    const row = (i: number): { r: Row; c: number } => ({ r: { i, a: [-1 / H3, 3 / H3 - kp[i + 1] ** 2 / H, -3 / H3 + kp[i + 2] ** 2 / H, 1 / H3] }, c: (kp[i + 2] - kp[i + 1]) / H });
    const add = (r: Row, c0: number, w: number) => { Q.addRow(r, w); for (let k = 0; k < r.a.length; k++) q[r.i + k] += w * r.a[k] * c0; };
    for (let i = 0; i + 3 < n; i++) { const { r, c: v } = row(i); add(r, v, W); }
    // |κ''| újrasúlyozott négyzetösszeggel: kevés töréspontú (szakaszonként lineáris) görbület
    for (let i = 0; i + 4 < n; i++) { const a = row(i), b = row(i + 1), g = [-a.r.a[0], b.r.a[0] - a.r.a[1], b.r.a[1] - a.r.a[2], b.r.a[2] - a.r.a[3], b.r.a[3]], v = b.c - a.c; add({ i, a: g }, v, (W * (it < 2 ? 0.5 : 4e-5)) / (Math.abs(v) + 2e-5)); }
    for (let i = 0; i < n; i++) { const m = (lo[i] + hi[i]) / 2; Q.m[i * 5] += 0.02 * H; q[i] -= 0.02 * H * m; }
    const x0 = new Float64Array(n); for (let i = 0; i < n; i++) x0[i] = clamp(0, lo[i] + (hi[i] - lo[i]) * 0.1, hi[i] - (hi[i] - lo[i]) * 0.1);
    const e = solveQP(Q, q, x0.reduce<Row[]>((l, _, i) => (l.push({ i, a: [1] }), l), []), lo, hi, x0); let mx = 0; for (const v of e) mx = Math.max(mx, Math.abs(v));
    R = resample({ x: R.x.map((v, i) => v + nx[i] * e[i]), y: R.y.map((v, i) => v + ny[i] * e[i]) }, h);
    if (it > 3 && mx < 0.004) break;
  }
  return R;
}
/** Vetítés és mintavétel egy sűrű görbén. */
class Path {
  readonly x: number[]; readonly y: number[]; readonly s: number[]; private grid = new Map<string, number[]>();
  constructor(x: number[], y: number[]) { this.x = x; this.y = y; this.s = [0]; for (let i = 1; i < x.length; i++) this.s.push(this.s[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1])); x.forEach((v, i) => { const k = `${Math.floor(v / 40)}|${Math.floor(y[i] / 40)}`; const l = this.grid.get(k); if (l) l.push(i); else this.grid.set(k, [i]); }); }
  get length(): number { return this.s[this.s.length - 1]; }
  near(px: number, py: number, max = 80): { s: number; d: number; dist: number } | null {
    let b = max * max * 1.2 + 100, bi = -1; const R = Math.ceil(max / 40), cx = Math.floor(px / 40), cy = Math.floor(py / 40);
    for (let a = cx - R; a <= cx + R; a++) for (let c = cy - R; c <= cy + R; c++) for (const i of this.grid.get(`${a}|${c}`) ?? []) { const d = (this.x[i] - px) ** 2 + (this.y[i] - py) ** 2; if (d < b) { b = d; bi = i; } }
    if (bi < 0) return null; let bd = 1e18, bs = 0, sd = 0;
    for (let i = Math.max(0, bi - 2); i < Math.min(this.x.length - 1, bi + 2); i++) { const dx = this.x[i + 1] - this.x[i], dy = this.y[i + 1] - this.y[i], t = clamp(((px - this.x[i]) * dx + (py - this.y[i]) * dy) / (dx * dx + dy * dy || 1), 0, 1), qx = px - this.x[i] - dx * t, qy = py - this.y[i] - dy * t, d = qx * qx + qy * qy; if (d < bd) { bd = d; bs = this.s[i] + t * (this.s[i + 1] - this.s[i]); sd = dx * qy - dy * qx > 0 ? -1 : 1; } }
    const dist = Math.sqrt(bd); return dist > max ? null : { s: bs, d: dist * sd, dist };
  }
  at(s: number): { x: number; y: number; hd: number } {
    let a = 0, b = this.s.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (this.s[m] <= s) a = m; else b = m; }
    const L = this.s[b] - this.s[a] || 1, t = (s - this.s[a]) / L, i0 = Math.max(0, a - 1), i1 = Math.min(this.x.length - 1, b + 1);
    return { x: this.x[a] + (this.x[b] - this.x[a]) * t, y: this.y[a] + (this.y[b] - this.y[a]) * t, hd: Math.atan2(this.y[i1] - this.y[i0], this.x[i1] - this.x[i0]) };
  }
}
function box(a: number[], half: number, passes = 3): number[] {
  let v = a.slice();
  for (let p = 0; p < passes; p++) { const c = [0]; for (const q of v) c.push(c[c.length - 1] + q); v = v.map((_, i) => { const h = Math.min(half, i, v.length - 1 - i); return (c[i + h + 1] - c[i - h]) / (2 * h + 1); }); }
  return v;
}
const curvature = (x: number[], y: number[], half = 8): number[] => x.map((_, i) => { const a = Math.max(half, Math.min(x.length - 1 - half, i)), h0 = Math.atan2(y[a] - y[a - half], x[a] - x[a - half]), h1 = Math.atan2(y[a + half] - y[a], x[a + half] - x[a]); return wrap(h1 - h0) / half; });

// ------------------------------------------------------------------ hossz-szelvény
interface ProfileSpec { n: number; h: number; target: number[]; w: number[]; /** aszimmetria: a cél fölötti maradék súlya (1 = szimmetrikus) */ asym: number; lambda: number; grade: number[]; radius: number; flat?: number[]; pins?: { i: number; h: number; tol: number }[]; /** kezdő és végső emelkedés */ g0?: number; g1?: number }
function profile(p: ProfileSpec): number[] {
  const { n, h } = p; let x: Float64Array = Float64Array.from(p.target), w = p.w.slice(); const T0 = p.target[0];
  const A: Row[] = [], lo: number[] = [], hi: number[] = [], bnd = (r: Row, a: number, b: number) => { A.push(r); lo.push(a); hi.push(b); };
  for (let i = 0; i + 1 < n; i++) bnd({ i, a: [-1, 1] }, -p.grade[i] * h, p.grade[i] * h);
  for (let i = 0; i + 2 < n; i++) bnd({ i, a: [1, -2, 1] }, (-h * h) / p.radius, (h * h) / p.radius);
  for (const q of p.pins ?? []) bnd({ i: q.i, a: [1] }, q.h - q.tol - T0, q.h + q.tol - T0);
  for (let it = 0; it < (p.asym === 1 ? 1 : 12); it++) {
    const Q = new Banded(n, 2), q = new Float64Array(n);
    for (let i = 0; i < n; i++) { Q.m[i * 3] += w[i]; q[i] -= w[i] * (p.target[i] - T0); }
    for (let i = 0; i + 2 < n; i++) Q.addRow({ i, a: [1, -2, 1] }, p.lambda / h ** 4);
    if (p.flat) for (let i = 0; i + 1 < n; i++) if (p.flat[i]) Q.addRow({ i, a: [-1, 1] }, p.flat[i] / (h * h));
    if (p.g0 !== undefined) { const W = 1e5; Q.addRow({ i: 0, a: [-1, 1] }, W); q[0] += W * p.g0 * h; q[1] -= W * p.g0 * h; }
    if (p.g1 !== undefined) { const W = 1e5; Q.addRow({ i: n - 2, a: [-1, 1] }, W); q[n - 2] += W * p.g1 * h; q[n - 1] -= W * p.g1 * h; }
    const mean = 0; x = solveQP(Q, q, A, lo, hi, new Float64Array(n).fill(mean));
    let ch = 0; for (let i = 0; i < n; i++) { const v = p.w[i] * (p.target[i] - T0 > x[i] ? p.asym : 1); ch += Math.abs(v - w[i]); w[i] = v; } if (ch < 1e-6) break;
  }
  return Array.from(x, (v) => v + T0);
}

// ------------------------------------------------------------------ összeállítás
/** Bevezetés a szülővágányról: a gyerek görbe a kitérő csúcsáig pontosan a szülőn fut, a sarkot ~R sugarú ív kerekíti. */
function lead(T: Path, node: [number, number], u: [number, number], R: number, ext = 14): Pt[] {
  const q = T.near(node[0], node[1], 20)!; if (!q) return [];
  const t = T.at(q.s).hd, sg = Math.cos(t) * u[0] + Math.sin(t) * u[1] > 0 ? 1 : -1, c = Math.abs(Math.cos(t) * u[0] + Math.sin(t) * u[1]) / Math.hypot(u[0], u[1]), phi = Math.acos(clamp(c, 0, 1));
  const Tl = Math.min(26, R * Math.tan(phi / 2) + 1.5), out: Pt[] = [];
  for (let d = Tl + ext; d > 1; d -= 1.5) { const s = q.s - sg * d; if (s < 0 || s > T.length) continue; const p = T.at(s); out.push({ x: p.x, y: p.y, tol: d >= Tl ? 0.004 : Math.min(0.44, 0.004 + ((Tl - d) ** 2 / (2 * R)) * 1.5) }); }
  const p = T.at(q.s); out.push({ x: p.x, y: p.y, tol: Math.min(0.44, 0.01 + (Tl * Tl) / (2 * R)) }); return out;
}
const dirOf = (P: number[][], from: number): [number, number] => { const a = P[0]; let k = 1; while (k < P.length - 1 && Math.hypot(P[k][0] - a[0], P[k][1] - a[1]) < from) k++; const L = Math.hypot(P[k][0] - a[0], P[k][1] - a[1]); return [(P[k][0] - a[0]) / L, (P[k][1] - a[1]) / L]; };
const pairs = (p: number[]): number[][] => { const o: number[][] = []; for (let i = 0; i < p.length; i += 2) o.push([p[i], p[i + 1]]); return o; };

export function buildTrack(inp: Input): TrackFile & TrackExtra {
  const { centerlines: C, stations: S, osm, dem } = inp, log = (...a: unknown[]) => console.log('  pálya', ...a);
  const srcO = C.outbound_ors_to_godollo, srcI = C.inbound_godollo_to_ors, waysO = new Set<number>(srcO.segments.map((g: any) => g.way));
  // --- 1. fővágányok síkban
  const ptsO: number[][] = srcO.points, ptsI: number[][] = srcI.points;
  const PO: Pt[] = ptsO.map((q, i) => ({ x: q[2], y: q[3], tol: i === 0 || i === ptsO.length - 1 ? 0.01 : TOL }));
  const cut = (c: Curve) => { const r = resample(c, STEP, true); return { x: r.x, y: r.y, length: r.length }; };
  const o1 = cut(fit(PO, 2.5)), pO = new Path(o1.x, o1.y);
  // a befelé vágány a két végállomásnál ugyanazon az OSM-úton fut: ott pontosan a kifelé vágány görbéje
  const sharedEnd = srcI.segments.find((g: any) => !waysO.has(g.way)).s0 as number, sharedStart = [...srcI.segments].reverse().find((g: any) => !waysO.has(g.way)).s1 as number;
  const mid = ptsI.filter((q) => q[1] >= sharedEnd - 0.01 && q[1] <= sharedStart + 0.01).map((q) => [q[2], q[3]]), rev = mid.slice().reverse();
  const a0 = lead(pO, mid[0] as [number, number], dirOf(mid, 10), 170, 0), a1 = lead(pO, rev[0] as [number, number], dirOf(rev, 10), 170, 0);
  const along = (s0: number, s1: number): Pt[] => { const n = Math.ceil(Math.abs(s1 - s0) / 2.5), l: Pt[] = []; for (let i = 0; i < n; i++) { const p = pO.at(s0 + ((s1 - s0) * i) / n); l.push({ x: p.x, y: p.y, tol: 0.004 }); } return l; };
  const sA = pO.near(a0[0].x, a0[0].y)!.s, sB = pO.near(a1[0].x, a1[0].y)!.s;
  const PI: Pt[] = [...along(pO.length, sA), ...a0, ...mid.slice(1, -1).map((q) => ({ x: q[0], y: q[1], tol: TOL })), ...a1.reverse(), ...along(0, sB).reverse()];
  const i1 = cut(fit(PI, 2.5)), pI = new Path(i1.x, i1.y);
  const report = (n: string, p: Path, src: number[][], L0: number) => { let m = 0; for (const q of src) m = Math.max(m, p.near(q[2], q[3])?.dist ?? 99); const k = curvature(p.x, p.y); log(n, 'hossz', p.length.toFixed(1), '(OSM-törtvonal', L0, ') max. eltérés az OSM-pontoktól', m.toFixed(3), 'm; legkisebb sugár', (1 / Math.max(...k.map(Math.abs))).toFixed(0), 'm'); };
  report('kifelé', pO, ptsO, srcO.length_m); report('befelé', pI, ptsI, srcI.length_m);
  /** régi (OSM-törtvonal) s → új ívhossz */
  const remap = (p: Path, pts: number[][]) => { const a = pts.map((q) => q[1]), b = pts.map((q) => p.near(q[2], q[3])!.s); b[0] = 0; b[b.length - 1] = p.length; for (let i = 1; i < b.length; i++) b[i] = Math.max(b[i], b[i - 1]); return (s: number) => { let k = 0; while (k < a.length - 2 && a[k + 1] < s) k++; return b[k] + ((b[k + 1] - b[k]) * clamp(s - a[k], 0, a[k + 1] - a[k])) / (a[k + 1] - a[k] || 1); }; };
  const mapO = remap(pO, ptsO), mapI = remap(pI, ptsI);
  const kO = box(curvature(pO.x, pO.y), 4, 2), kI = box(curvature(pI.x, pI.y), 4, 2);

  // --- 2. kereszteződések: mi megy felül
  interface Cross { s: number; way: OsmWay; angle: number; x: number; y: number }
  const crossAll: Cross[] = []; { const st = 4, segs: number[][] = []; for (let i = 0; i + st < pO.x.length; i += st) segs.push([pO.x[i], pO.y[i], pO.x[i + st], pO.y[i + st], i]);
    for (const w of osm.ways) { if (!w.t.highway && w.t.railway !== 'rail' && !w.t.waterway) continue; for (let i = 0; i + 3 < w.p.length; i += 2) { const [ax, ay, bx, by] = w.p.slice(i, i + 4); for (const s of segs) { if (Math.max(s[0], s[2]) < Math.min(ax, bx) || Math.min(s[0], s[2]) > Math.max(ax, bx) || Math.max(s[1], s[3]) < Math.min(ay, by) || Math.min(s[1], s[3]) > Math.max(ay, by)) continue; const ex = s[2] - s[0], ey = s[3] - s[1], dx = bx - ax, dy = by - ay, D = dx * ey - dy * ex; if (Math.abs(D) < 1e-9) continue; const u = ((s[0] - ax) * ey - (s[1] - ay) * ex) / D, v = ((s[0] - ax) * dy - (s[1] - ay) * dx) / D; if (u >= 0 && u < 1 && v >= 0 && v < 1) crossAll.push({ s: s[4] + v * st, way: w, angle: Math.atan2(dy, dx), x: ax + dx * u, y: ay + dy * u }); } } } }
  crossAll.sort((a, b) => a.s - b.s);
  const over = crossAll.filter((c) => c.way.t.bridge && (+(c.way.t.layer ?? 1)) > 0), under = crossAll.filter((c) => c.way.t.tunnel && c.way.t.tunnel !== 'no');
  log('fölötte:', over.map((c) => `${c.s.toFixed(0)} ${c.way.t.name ?? c.way.t.railway ?? c.way.t.highway}`).join(', ')); log('alatta (átjáró, áteresz):', under.map((c) => `${c.s.toFixed(0)} ${c.way.t.name ?? c.way.t.highway ?? c.way.t.waterway}`).join(', '));

  // --- 3. hossz-szelvény (kifelé vágány, 5 m-es rács)
  const H5 = 5, n5 = Math.round(pO.length / H5) + 1, h5 = pO.length / (n5 - 1), low = (p: Path, s: number) => { const q = p.at(s), v: number[] = []; for (const d of [-16, -8, 0, 8, 16]) v.push(dem(q.x + Math.sin(q.hd) * d, q.y - Math.cos(q.hd) * d)); v.sort((a, b) => a - b); return (v[1] + v[2]) / 2; };
  const target: number[] = [], w: number[] = [], grade: number[] = [], flat: number[] = [];
  const bridgesO = srcO.segments.filter((g: any) => g.bridge).map((g: any) => [mapO(g.s0), mapO(g.s1)]);
  const stopsO: number[] = S.stations.map((s: any) => pO.near(s.outbound.x, s.outbound.y)!.s), stopsI: number[] = S.stations.map((s: any) => pI.near(s.inbound.x, s.inbound.y)!.s);
  for (let i = 0; i < n5; i++) {
    const s = i * h5; target.push(low(pO, s)); let q = 1; for (const [a, b] of bridgesO) if (s > a - 30 && s < b + 30) q = b - a > 30 ? 0.01 : 0.15; for (const c of over) if (Math.abs(s - c.s) < 45) q = 0.01; w.push(q);
    grade.push(0.0342 * (1 - 5.2 * Math.abs(kO[Math.min(kO.length - 1, Math.round(s))]))); let f = 0; for (let k = 0; k < 20; k++) if (Math.abs(s - stopsO[k]) < 75 || (k === 0 && s < 160) || (k === 19 && s > pO.length - 160)) f = k === 0 || k === 19 ? 4e5 : 4e4; flat.push(f);
  }
  const h5v = profile({ n: n5, h: h5, target, w, asym: 0.12, lambda: 1.2e8, grade, radius: 1600, flat }), hs = spline(h5v);
  const hO = pO.x.map((_, i) => hs(Math.min(pO.length, i) / h5)); hO[hO.length - 1] = h5v[n5 - 1];
  const hAt = (s: number) => hs(clamp(s / h5, 0, n5 - 1));
  { let mx = 0, at = 0; for (let i = 1; i < hO.length - 1; i++) { const g = Math.abs(hO[i] - hO[i - 1]); if (g > mx) { mx = g; at = i; } } const top = Math.max(...hO); log('magasság: Örs', hO[0].toFixed(1), 'tető', top.toFixed(1), '@', hO.indexOf(top), 'Gödöllő', hO[hO.length - 1].toFixed(1), 'legnagyobb emelkedő', (mx * 1000).toFixed(1), '‰ @', at); }
  for (const [a, b] of bridgesO) { const m = (a + b) / 2, c = crossAll.filter((q) => q.s > a - 3 && q.s < b + 3).map((q) => { const e = [35, 60].flatMap((d) => [-1, 1].map((k) => dem(q.x + Math.cos(q.angle) * d * k, q.y + Math.sin(q.angle) * d * k))); return `${q.way.t.name ?? q.way.t.highway ?? q.way.t.waterway} (${(hAt(m) - Math.min(...e)).toFixed(1)} m-rel a környező út fölött)`; }); log('híd', a.toFixed(0), '–', b.toFixed(0), 'sín', hAt(m).toFixed(1), 'DSM', dem(pO.at(m).x, pO.at(m).y).toFixed(1), c.join('; ')); }
  const hI = box(pI.x.map((x, i) => hAt(pO.near(x, pI.y[i], 60)!.s)), 4, 2); hI[0] = hO[hO.length - 1]; hI[hI.length - 1] = hO[0];

  // --- 4. sebesség
  const sharp = (k: number[]) => box(k.map(Math.abs), 10, 1);
  /** ívben megengedhető sebesség: 100 mm túlemelés + 100 mm hiány (C) */
  const vCurve = (k: number) => (k < 1e-5 ? 60 : Math.min(60, Math.floor(Math.sqrt((200 / 11.8) / k) / 10) * 10));
  const untaggedZones: [number, number, number][] = [[352, 432, 30], [6150, 6600, 40]]; // Örs: a 60-as tábla a 432. méternél áll; Cinkota állomás kitérőkörzete (C)
  const raw = (src: any, map: (s: number) => number, k: number[], len: number, km: (s: number) => number, dir: 'out' | 'in') => {
    const v = new Array<number>(Math.ceil(len)).fill(60), tagged = new Array<boolean>(v.length).fill(false), sk = sharp(k);
    for (const g of src.segments) for (let i = Math.floor(map(g.s0)); i < Math.min(v.length, g === src.segments[src.segments.length - 1] ? v.length : map(g.s1)); i++) if (g.maxspeed) { v[i] = +g.maxspeed; tagged[i] = true; }
    for (let i = 0; i < v.length; i++) if (!tagged[i]) { v[i] = Math.min(60, vCurve(sk[Math.min(sk.length - 1, i)])); const q = km(i); for (const [a, b, z] of untaggedZones) if (q >= a && q < b && !(dir === 'in' && a === 352)) v[i] = Math.min(v[i], z); }
    return { v, tagged };
  };
  const kmI = pI.x.map((x, i) => pO.near(x, pI.y[i], 60)!.s), sIofKm = new Float64Array(pO.x.length); pO.x.forEach((x, i) => { sIofKm[i] = pI.near(x, pO.y[i], 60)!.s; });
  const vO = raw(srcO, mapO, kO, pO.length, (s) => s, 'out'), vI = raw(srcI, mapI, kI, pI.length, (s) => kmI[Math.min(kmI.length - 1, s)], 'in');
  // ha a két vágány címkéje ugyanott eltér, a szigorúbb él (kivéve az állomásfejeket, ahol a menetirány számít)
  const vo2 = vO.v.map((v, i) => { const j = Math.round(sIofKm[Math.min(sIofKm.length - 1, i)]); return i > 500 && i < 24400 ? Math.min(v, vI.v[j] ?? 60) : v; });
  const vi2 = vI.v.map((v, i) => { const j = Math.round(kmI[Math.min(kmI.length - 1, i)]); return j > 500 && j < 24400 ? Math.min(v, vO.v[j] ?? 60) : v; });
  const runs = (v: number[], len: number): [number, number, number][] => {
    // 60 m-nél rövidebb lassabb szakasz is lassú marad, de két lassú közti rövid gyorsat beolvasztjuk
    const r: [number, number, number][] = []; v.forEach((q, i) => { const l = r[r.length - 1]; if (l && l[2] === q) l[1] = i + 1; else r.push([i, i + 1, q]); });
    for (let ch = true; ch; ) { ch = false; for (let i = 1; i < r.length - 1; i++) if (r[i][2] > r[i - 1][2] && r[i][2] > r[i + 1][2] && r[i][1] - r[i][0] < 180) { r[i][2] = Math.max(r[i - 1][2], r[i + 1][2]); ch = true; } for (let i = 1; i < r.length; i++) if (r[i][2] === r[i - 1][2]) { r[i - 1][1] = r[i][1]; r.splice(i, 1); i--; ch = true; } for (let i = 1; i < r.length - 1; i++) if (r[i][1] - r[i][0] < 40) { const t = Math.min(r[i][2], r[i - 1][2], r[i + 1][2]); if (t !== r[i][2]) { r[i][2] = t; ch = true; } else { const k = r[i - 1][2] < r[i + 1][2] ? i - 1 : i + 1; r[k][2] = r[i][2]; ch = true; } } }
    r[0][0] = 0; r[r.length - 1][1] = len; return r;
  };
  const spO = runs(vo2, pO.length), spI = runs(vi2, pI.length); log('sebesség kifelé', JSON.stringify(spO)); log('sebesség befelé', JSON.stringify(spI));

  // --- 5. túlemelés: az egyensúlyi érték 60 %-a, legfeljebb 110 mm, a görbülettel arányos átmenettel (C)
  const cantOf = (k: number[], sp: [number, number, number][], len: number, stops: number[], shared: (i: number) => boolean) => {
    const v = k.map((q, i) => { const V = sp.find((g) => i < g[1])?.[2] ?? 60; let c = Math.min(0.11, (0.6 * 11.8 * V * V * Math.abs(q)) / 1000); if (Math.abs(q) < 1 / 2500 || shared(i)) c = 0; for (const s of stops) if (Math.abs(i - s) < 70) c = Math.min(c, 0.05); return Math.sign(q) * c; });
    return box(v, 12, 2).map((q, i) => (i < 5 || i > len - 5 ? 0 : q));
  };
  const cO = cantOf(kO, spO, pO.length, stopsO, (i) => i < 480 || i > 24400), cI = cantOf(kI, spI, pI.length, stopsI, (i) => i < 320 || i > pI.length - 480);

  // --- 6. mellékvágányok láncai
  const main = new Set<number>([...srcO.segments, ...srcI.segments].map((g: any) => g.way)), rail = osm.ways.filter((q) => (q.t.railway === 'light_rail' || q.t.railway === 'rail') && q.n);
  const auxWays: { way: OsmWay; P: number[][]; n: number[] }[] = [];
  for (const q of rail) { if (main.has(q.i)) continue; let P = pairs(q.p), n = q.n!; if (P.length !== n.length) n = P.map((_, i) => n[i] ?? -1);
    const keep = P.map((p) => { let b = 1e18; for (let i = 0; i < pO.x.length; i += 60) b = Math.min(b, (pO.x[i] - p[0]) ** 2 + (pO.y[i] - p[1]) ** 2); return b < 650 ** 2; }); if (!keep.some(Boolean)) continue; const a = Math.max(0, keep.indexOf(true) - 1), b = Math.min(P.length, keep.lastIndexOf(true) + 2); if (b - a < 2) continue; P = P.slice(a, b); n = n.slice(a, b); auxWays.push({ way: q, P, n }); }
  interface End { w: number; e: 0 | 1 }
  const endsAt = new Map<number, End[]>(), inner = new Map<number, number>(); auxWays.forEach((q, i) => { for (const e of [0, 1] as const) { const v = q.n[e ? q.n.length - 1 : 0], l = endsAt.get(v); if (l) l.push({ w: i, e }); else endsAt.set(v, [{ w: i, e }]); } q.n.slice(1, -1).forEach((v) => inner.set(v, i)); });
  const mainNodes = new Set<number>(); for (const q of rail) if (main.has(q.i)) q.n!.forEach((v) => mainNodes.add(v));
  const away = (d: End): [number, number] => dirOf(d.e ? auxWays[d.w].P.slice().reverse() : auxWays[d.w].P, 8), link = new Map<string, End>();
  for (const [v, l] of endsAt) { if (mainNodes.has(v) || inner.has(v) || l.length < 2) continue; let best = -0.9, pr: [End, End] | null = null; for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) { const p = away(l[a]), q = away(l[b]), d = -(p[0] * q[0] + p[1] * q[1]); if (l[a].w !== l[b].w && d > best) { best = d; pr = [l[a], l[b]]; } } if (pr && best > 0.8) { link.set(`${pr[0].w}|${pr[0].e}`, pr[1]); link.set(`${pr[1].w}|${pr[1].e}`, pr[0]); } }
  interface Chain { parts: { w: number; rev: boolean }[]; P: number[][]; n0: number; n1: number; path?: Path; h?: number[]; kind: 'hev' | 'mav' }
  const chains: Chain[] = [], used = new Set<number>(), chainOf = new Map<number, number>();
  for (let i = 0; i < auxWays.length; i++) {
    if (used.has(i)) continue; let cur: End = { w: i, e: 0 }; const seen = new Set([i]); for (;;) { const k = link.get(`${cur.w}|${cur.e}`); if (!k || seen.has(k.w)) break; seen.add(k.w); cur = { w: k.w, e: k.e ? 0 : 1 }; }
    const parts: Chain['parts'] = []; for (;;) { parts.push({ w: cur.w, rev: cur.e === 1 }); used.add(cur.w); const k = link.get(`${cur.w}|${cur.e ? 0 : 1}`); if (!k || used.has(k.w)) break; cur = k; }
    const P: number[][] = [], N: number[] = []; for (const p of parts) { const a = p.rev ? auxWays[p.w].P.slice().reverse() : auxWays[p.w].P, m = p.rev ? auxWays[p.w].n.slice().reverse() : auxWays[p.w].n; a.forEach((q, k) => { if (k || !P.length) { P.push(q); N.push(m[k]); } }); chainOf.set(p.w, chains.length); }
    chains.push({ parts, P, n0: N[0], n1: N[N.length - 1], kind: auxWays[parts[0].w].way.t.railway === 'rail' ? 'mav' : 'hev' });
  }
  /** a csomóponton átmenő vágány: fővágány vagy másik lánc */
  type Parent = { id: 'out' | 'in' | number; path?: Path };
  const parentAt = (v: number, self: number): Parent | null => {
    if (mainNodes.has(v)) { const q = rail.find((r) => main.has(r.i) && r.n!.includes(v))!, k = q.n!.indexOf(v), x = q.p[k * 2], y = q.p[k * 2 + 1], a = pO.near(x, y, 3), b = pI.near(x, y, 3); return a && (!b || a.dist <= b.dist + 0.05) ? { id: 'out', path: pO } : { id: 'in', path: pI }; }
    const c = inner.has(v) ? chainOf.get(inner.get(v)!) : (endsAt.get(v) ?? []).map((e) => chainOf.get(e.w)!).find((q) => q !== self && chains[q].n0 !== v && chains[q].n1 !== v); return c === undefined || c === self ? null : { id: c, path: chains[c].path };
  };
  const turnouts: TurnoutData[] = [], todo = new Set(chains.keys()), nodeXY = new Map(osm.nodes.map((q) => [q.i, q]));
  while (todo.size) {
    const ready = [...todo].filter((i) => [chains[i].n0, chains[i].n1].every((v) => { const p = parentAt(v, i); return !p || p.path; })), i = ready[0] ?? [...todo][0]; todo.delete(i);
    const c = chains[i], a = parentAt(c.n0, i), b = parentAt(c.n1, i), rvP = c.P.slice().reverse(), R = c.kind === 'mav' ? 300 : 120;
    const la = a?.path ? lead(a.path, c.P[0] as [number, number], dirOf(c.P, 7), R) : [], lb = b?.path ? lead(b.path, rvP[0] as [number, number], dirOf(rvP, 7), R) : [];
    const body = c.P.slice(la.length ? 1 : 0, lb.length ? -1 : undefined).map((q) => ({ x: q[0], y: q[1], tol: TOL }));
    const f = resample(fit([...la, ...body, ...lb.reverse()], 2, 8), 1); let p = new Path(f.x, f.y);
    // levágás a kitérő csúcsánál: ahol a gyerek 4 mm-nél jobban eltér a szülőtől
    let s0 = 0, s1 = p.length; const toe = (T: Path, from: number, dir: 1 | -1) => { let s = from; while (s >= 0 && s <= p.length && Math.abs(s - from) < 45) { const q = p.at(s), r = T.near(q.x, q.y, 30); if (!r || r.dist > 0.004) break; s += dir * 0.25; } return clamp(s, 0, p.length); };
    if (la.length) s0 = toe(a!.path!, 0, 1); if (lb.length) s1 = toe(b!.path!, p.length, -1);
    const m = Math.max(4, Math.round((s1 - s0) / 1)), xs: number[] = [], ys: number[] = [], fx = spline(f.x), fy = spline(f.y); for (let k = 0; k <= m; k++) { const s = (s0 + ((s1 - s0) * k) / m) / f.h; xs.push(fx(s)); ys.push(fy(s)); }
    p = c.path = new Path(xs, ys);
    for (const [q, at, st] of [[a, 0, true], [b, p.length, false]] as [Parent | null, number, boolean][]) if (q?.path) { const e = p.at(at), r = q.path.near(e.x, e.y, 5); if (!r) continue; const g = p.at(st ? Math.min(p.length, 20) : Math.max(0, p.length - 20)), z = q.path.near(g.x, g.y, 20), node = st ? c.n0 : c.n1, N = nodeXY.get(node); if (z) turnouts.push({ node, x: r3(N?.x ?? e.x), y: r3(N?.y ?? e.y), parent: q.id, s: r3(r.s), dir: z.s > r.s ? 1 : -1, hand: (z.d > 0) === z.s > r.s ? 1 : -1, child: i, atStart: st }); }
  }
  // a két fővágány szétválása a végállomásoknál
  for (const st of [true, false]) { const n = pI.x.length; let i = st ? 0 : n - 1; const d = st ? 1 : -1; while ((pO.near(pI.x[i], pI.y[i], 30)?.dist ?? 9) < 0.004) i += d; const r = pO.near(pI.x[i], pI.y[i])!, z = pO.near(pI.x[i + d * 20], pI.y[i + d * 20])!, sw = osm.nodes.filter((q) => q.t.railway === 'switch').sort((a, b) => Math.hypot(a.x - pI.x[i], a.y - pI.y[i]) - Math.hypot(b.x - pI.x[i], b.y - pI.y[i]))[0]; turnouts.push({ node: sw.i, x: sw.x, y: sw.y, parent: 'out', s: r3(r.s), dir: z.s > r.s ? 1 : -1, hand: (z.d > 0) === z.s > r.s ? 1 : -1, child: 'in', atStart: st }); }

  // --- 7. mellékvágányok magassága
  const done = new Set<number>(), parentH = (id: 'out' | 'in' | number, x: number, y: number): number | null => { if (id === 'out') return hAt(pO.near(x, y)!.s); if (id === 'in') { const q = pI.near(x, y)!; return hI[Math.round(Math.min(q.s, hI.length - 1))]; } const c = chains[id]; if (!c.h) return null; const q = c.path!.near(x, y)!; return c.h[Math.min(c.h.length - 1, Math.round((q.s / c.path!.length) * (c.h.length - 1)))]; };
  const slopeAt = (id: 'out' | 'in' | number, x: number, y: number, hd: number): number => { const e = 4, a = parentH(id, x + Math.cos(hd) * e, y + Math.sin(hd) * e), b = parentH(id, x - Math.cos(hd) * e, y - Math.sin(hd) * e); return a === null || b === null ? 0 : (a - b) / (2 * e); };
  while (done.size < chains.length) {
    const order = chains.map((_, i) => i).filter((i) => !done.has(i)), i = order.find((q) => turnouts.every((t) => t.child !== q || typeof t.parent !== 'number' || done.has(t.parent))) ?? order[0], c = chains[i], p = c.path!, n = Math.max(6, Math.round(p.length / 3) + 1), h = p.length / (n - 1);
    const tg: number[] = [], wt: number[] = [], pins: ProfileSpec['pins'] = [];
    for (let k = 0; k < n; k++) { const q = p.at(k * h), r = pO.near(q.x, q.y, 250), dm = dem(q.x, q.y); let v = dm, ww = 0.05; if (c.kind === 'hev' && r) { const branch = r.dist > 45 && !(r.s > 5950 && r.s < 6400) ? clamp((r.dist - 45) / 60, 0, 1) : 0; v = hAt(r.s) * (1 - branch) + low(p, k * h) * branch; ww = 1; }
      if (c.kind === 'mav' && r && r.dist < 8 && r.s < 3000) { v = hAt(r.s) + 6.9; ww = 300; } tg.push(v); wt.push(ww); }
    const e0 = turnouts.find((t) => t.child === i && t.atStart), e1 = turnouts.find((t) => t.child === i && !t.atStart); let g0: number | undefined, g1: number | undefined;
    if (e0) { const q = p.at(0), v = parentH(e0.parent, q.x, q.y); if (v !== null) { pins.push({ i: 0, h: v, tol: 0.001 }); g0 = slopeAt(e0.parent, q.x, q.y, q.hd); } } if (e1) { const q = p.at(p.length), v = parentH(e1.parent, q.x, q.y); if (v !== null) { pins.push({ i: n - 1, h: v, tol: 0.001 }); g1 = slopeAt(e1.parent, q.x, q.y, q.hd); } }
    // rövid átkötéseknél és párhuzamos vágányoknál szigorúan a fővágány magassága
    c.h = profile({ n, h, target: tg, w: wt, asym: 1, lambda: c.kind === 'mav' ? 3e7 : p.length > 400 ? 3e5 : 3e3, grade: new Array(n).fill(c.kind === 'mav' ? 0.012 : 0.038), radius: 500, pins, g0, g1 }); done.add(i);
  }
  const chainOut: ChainData[] = chains.map((c) => { const n = c.path!.x.length, hz = spline(c.h!), m = c.h!.length - 1, W = c.parts.map((p) => auxWays[p.w].way); return { osm: W.map((q) => q.i), kind: c.kind, electrified: W.some((q) => q.t.electrified === 'contact_line'), service: W[0].t.service, x: c.path!.x.map(r4), y: c.path!.y.map(r4), h: c.path!.s.map((s) => r4(hz(clamp((s / c.path!.length) * m, 0, m)))), length: r3(c.path!.length), disused: W.every((q) => q.t.electrified === 'no') && c.kind === 'hev', shed: c.parts.filter((p) => auxWays[p.w].way.t.tunnel === 'building_passage').map((p) => { const P = auxWays[p.w].P, a = c.path!.near(P[0][0], P[0][1])?.s ?? 0, b = c.path!.near(P[P.length - 1][0], P[P.length - 1][1])?.s ?? 0; return [r3(Math.min(a, b)), r3(Math.max(a, b))] as [number, number]; }), n: n } as ChainData; });
  log('mellékvágány:', chains.length, 'lánc', auxWays.length, 'útból; kitérő:', turnouts.length, '; legkisebb sugarak:', chains.map((c, i) => ({ i, r: 1 / Math.max(...curvature(c.path!.x, c.path!.y, 4).map(Math.abs)), o: auxWays[c.parts[0].w].way.i })).filter((q) => q.r < 85).map((q) => `${q.o}: R${q.r.toFixed(0)}`).join(', '));
  const aux: AuxTrackData[] = [];
  chains.forEach((c, ci) => { const p = c.path!, cut = [0]; for (const q of c.parts.slice(0, -1)) { const P = auxWays[q.w].P, e = P[q.rev ? 0 : P.length - 1]; cut.push(p.near(e[0], e[1])!.s); } cut.push(p.length);
    c.parts.forEach((q, k) => { const w2 = auxWays[q.w].way; if (w2.t.bridge && c.kind === 'mav') return; /* a hídon a terep ne emelkedjen a vágányig */ const s0 = cut[k], s1 = cut[k + 1], m = Math.max(2, Math.ceil((s1 - s0) / 2.5)), D = chainOut[ci], x: number[] = [], y: number[] = [], h: number[] = []; for (let j = 0; j <= m; j++) { const s = s0 + ((s1 - s0) * j) / m, e = p.at(s), t = (s / p.length) * (D.h.length - 1), a = Math.min(D.h.length - 2, Math.floor(t)); x.push(r3(e.x)); y.push(r3(e.y)); h.push(r3(D.h[a] + (D.h[a + 1] - D.h[a]) * (t - a))); } if (q.rev) { x.reverse(); y.reverse(); h.reverse(); } aux.push({ osm: w2.i, name: w2.t.name, ref: w2.t['railway:track_ref'], service: w2.t.service, x, y, h, electrified: w2.t.electrified === 'contact_line', nodes: w2.n ?? [] }); }); });

  // --- 8. műtárgyak, kitérők, átjárók
  const mkStruct = (src: any, map: (s: number) => number, km: (s: number) => number): Structure[] => src.segments.flatMap((g: any) => (['bridge', 'cutting', 'embankment'] as const).filter((k) => g[k]).map((kind) => { const s0 = map(g.s0), s1 = map(g.s1); let note: string | undefined; if (kind === 'bridge') { const a = Math.min(km(s0), km(s1)) - 3, b = Math.max(km(s0), km(s1)) + 3, c = crossAll.filter((q) => q.s >= a && q.s <= b); note = c.length ? 'alatta: ' + [...new Set(c.map((q) => q.way.t.name ?? q.way.t.waterway ?? q.way.t.highway))].join(', ') : 'alatta: ismeretlen (áteresz)'; } return { kind, s0: r3(s0), s1: r3(s1), osm: g.way, note }; }));
  const line = (id: 'out' | 'in', p: Path, h: number[], cant: number[], speed: [number, number, number][], st: Structure[], stops: number[]): TrackLineData => ({ id, length: r4(p.length), step: STEP, x: p.x.map(r4), y: p.y.map(r4), h: h.map(r5), cant: cant.map(r4), speed: speed.map((q) => [q[0], id === 'out' && q[1] === pO.length ? r4(q[1]) : id === 'in' && q[1] === pI.length ? r4(q[1]) : q[1], q[2]]), structures: st, stops: stops.map(r3) });
  const out = line('out', pO, hO, cO, spO, mkStruct(srcO, mapO, (s) => s), stopsO), inb = line('in', pI, hI, cI, spI, mkStruct(srcI, mapI, (s) => kmI[clamp(Math.round(s), 0, kmI.length - 1)]), stopsI);
  const hNear = (x: number, y: number) => { const a = pO.near(x, y, 30); return a ? hAt(a.s) : dem(x, y); };
  const switches: SwitchData[] = osm.nodes.filter((q) => q.t.railway === 'switch').map((q) => { const t = turnouts.find((e) => e.node === q.i); return { node: q.i, x: q.x, y: q.y, h: r3((t && parentH(t.parent, q.x, q.y)) ?? hNear(q.x, q.y)), ways: rail.filter((g) => g.n?.includes(q.i)).map((g) => g.i) }; });
  const WIDTH: Record<string, number> = { primary: 7.5, primary_link: 5.5, secondary: 7, secondary_link: 5.5, tertiary: 6.5, residential: 5.5, unclassified: 5.5, service: 4, track: 3, footway: 2, cycleway: 2.4, path: 1.6 };
  const crossings: CrossingData[] = [];
  for (const q of osm.nodes) { if (q.t.railway !== 'level_crossing' && q.t.railway !== 'crossing') continue; const a = pO.near(q.x, q.y, 60); if (!a) continue; let way: OsmWay | undefined, ang = 0, bd = 0.6; for (const g of osm.ways) { if (!g.t.highway) continue; for (let i = 0; i + 3 < g.p.length; i += 2) { const dx = g.p[i + 2] - g.p[i], dy = g.p[i + 3] - g.p[i + 1], t = clamp(((q.x - g.p[i]) * dx + (q.y - g.p[i + 1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(q.x - g.p[i] - dx * t, q.y - g.p[i + 1] - dy * t); if (d < bd - 0.02 || (d < bd + 0.02 && way?.t.highway === 'footway' && g.t.highway !== 'footway')) { bd = d; way = g; ang = Math.atan2(dy, dx); } } }
    const width = way ? (way.t.width ? parseFloat(way.t.width) : way.t.lanes && !/foot|cycle|path/.test(way.t.highway) ? Math.max(3.5, +way.t.lanes * 3.2) : (WIDTH[way.t.highway] ?? 4)) : 2;
    crossings.push({ node: q.i, x: q.x, y: q.y, h: r3(hNear(q.x, q.y)), km: r3(a.s), kind: q.t.railway === 'level_crossing' ? 'road' : 'foot', tags: way ? { ...q.t, 'way:highway': way.t.highway, ...(way.t.oneway ? { 'way:oneway': way.t.oneway } : {}), ...(way.t.name ? { 'way:name': way.t.name } : {}) } : q.t, way: way?.i, roadAngle: way ? r4(ang) : undefined, roadWidth: way ? r3(width) : undefined }); }
  const unders = under.filter((c) => c.way.t.railway === undefined).map((c) => ({ km: r3(c.s), x: r3(c.x), y: r3(c.y), angle: r4(c.angle), way: c.way.i, kind: (c.way.t.waterway ? 'culvert' : /foot|cycle|path/.test(c.way.t.highway) ? 'foot' : 'road') as 'culvert' | 'foot' | 'road', name: c.way.t.name }));
  const beneath = bridgesO.flatMap(([a, b]: number[]) => crossAll.filter((c) => c.s > a - 3 && c.s < b + 3).map((c) => ({ km: r3(c.s), way: c.way.i, angle: r4(c.angle), kind: c.way.t.highway ?? c.way.t.waterway ?? '' })));
  return { version: 2, tracks: [out, inb], aux, switches, crossings, chains: chainOut, turnouts, unders, beneath };
}
