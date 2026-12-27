// Járművek geometriája kódból: simított karosszéria valódi kerékjáratokkal, üvegezéssel, küllős kerékkel. Origó a talajon, Y fel, −Z előre.
// Méretek: C (szokásos kategóriaméretek, nem egy adott típus). A fényezést a példányszín adja; a többi felület saját színű.
// Csúcsadatok: color = saját szín; uv.x = 0 fényezés, 1 egyéb, 2 fém; uv.y = érdesség; aWheel = (tengely z, tengely y), 0 ha nem forog.
import { BufferAttribute, BufferGeometry } from 'three';

type V3 = [number, number, number];
interface Surf { c: V3; /** 0 fényezés, 1 egyéb, 2 fém */ k: 0 | 1 | 2; r: number }
const PAINT: Surf = { c: [1, 1, 1], k: 0, r: 0.17 }, GLASS: Surf = { c: [0.016, 0.021, 0.025], k: 1, r: 0.06 }, TRIM: Surf = { c: [0.022, 0.023, 0.025], k: 1, r: 0.55 }, GLOSS: Surf = { c: [0.012, 0.012, 0.014], k: 1, r: 0.18 }, TYRE: Surf = { c: [0.018, 0.018, 0.019], k: 1, r: 0.92 }, RIM: Surf = { c: [0.56, 0.57, 0.59], k: 2, r: 0.32 }, DISC: Surf = { c: [0.09, 0.09, 0.095], k: 1, r: 0.6 }, SEAM: Surf = { c: [0.01, 0.01, 0.011], k: 1, r: 0.8 }, PLATE: Surf = { c: [0.82, 0.82, 0.78], k: 1, r: 0.4 }, BLUE: Surf = { c: [0.01, 0.05, 0.35], k: 1, r: 0.4 }, INK: Surf = { c: [0.03, 0.03, 0.03], k: 1, r: 0.6 }, CHROME: Surf = { c: [0.6, 0.61, 0.63], k: 2, r: 0.18 }, BOX: Surf = { c: [0.8, 0.8, 0.77], k: 1, r: 0.5 };
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v), lerp = (a: number, b: number, t: number): number => a + (b - a) * t, sm = (t: number): number => { t = clamp(t); return t * t * (3 - 2 * t); };
/** szakaszonként lineáris helyett simított átmenet a megadott pontok között */
const curve = (p: [number, number][]) => (x: number): number => { if (x <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (x <= p[i][0]) { const a = p[Math.max(0, i - 2)], b = p[i - 1], c = p[i], d = p[Math.min(p.length - 1, i + 1)], t = (x - b[0]) / (c[0] - b[0]), h = c[0] - b[0], m0 = ((c[1] - a[1]) / (c[0] - a[0] || 1)) * h, m1 = ((d[1] - b[1]) / (d[0] - b[0] || 1)) * h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b[1] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[1] + (t3 - t2) * m1; } return p[p.length - 1][1]; };
const span = (a: number, b: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

/** Háromszöggyűjtő; a normálisok a végén, hely szerint összevonva, 48°-os töréshatárral készülnek. */
class Shell {
  p: V3[] = []; s: Surf[] = []; w: ([number, number] | null)[] = []; private wheel: [number, number] | null = null;
  tri(a: V3, b: V3, c: V3, s: Surf): void { this.p.push(a, b, c); this.s.push(s); this.w.push(this.wheel); }
  spin(z: number, y: number, f: () => void): void { this.wheel = [z, y]; f(); this.wheel = null; }
  /** Felületrács f(u, v)-ből; a cellák anyaga külön adható (null = lyuk). Kifelé fordul a jármű középvonalához képest, vagy a megadott irányba. */
  grid(f: (u: number, v: number) => V3, us: number[], vs: number[], mat: Surf | ((u: number, v: number) => Surf | null), out?: V3 | 'in'): void {
    const P = us.map((u) => vs.map((v) => f(u, v))), T: [V3, V3, V3, Surf][] = []; let sum = 0;
    const add = (a: V3, b: V3, c: V3, s: Surf) => { const n = cross(a, b, c), l = Math.hypot(...n); if (l < 1e-9) return; const m: V3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3], o: V3 = Array.isArray(out) ? out : [m[0], m[1] - 0.7, m[2] * 0.35]; sum += n[0] * o[0] + n[1] * o[1] + n[2] * o[2]; T.push([a, b, c, s]); };
    for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) { const s = typeof mat === 'function' ? mat((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2) : mat; if (!s) continue; const a = P[i][j], b = P[i + 1][j], c = P[i + 1][j + 1], d = P[i][j + 1]; add(a, b, c, s); add(a, c, d, s); }
    const flip = out === 'in' ? sum > 0 : sum < 0; for (const [a, b, c, s] of T) if (flip) this.tri(a, c, b, s); else this.tri(a, b, c, s);
  }
  both(f: (side: 1 | -1) => void): void { f(1); f(-1); }
  box(x: number, y: number, z: number, w: number, h: number, d: number, s: Surf): void { for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as const) { const H = [w / 2, h / 2, d / 2], o: V3 = [0, 0, 0]; o[ax] = sg; const b = (ax + 1) % 3, c = (ax + 2) % 3; this.grid((u, v) => { const q: V3 = [x, y, z]; q[ax] += sg * H[ax]; q[b] += u * H[b]; q[c] += v * H[c]; return q; }, [-1, 1], [-1, 1], s, o); } }
  build(): BufferGeometry {
    const n = this.s.length, F: V3[] = [], at = new Map<string, number[]>(), key = (q: V3) => `${Math.round(q[0] * 1500)}|${Math.round(q[1] * 1500)}|${Math.round(q[2] * 1500)}`, U: V3[] = [];
    for (let i = 0; i < n; i++) { const m = cross(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]), l = Math.hypot(...m) || 1; F.push(m); U.push([m[0] / l, m[1] / l, m[2] / l]); for (let k = 0; k < 3; k++) { const q = key(this.p[i * 3 + k]), a = at.get(q); if (a) a.push(i); else at.set(q, [i]); } }
    const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], wh: number[] = [], ix: number[] = [], had = new Map<string, number>();
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
      const q = this.p[i * 3 + k], s = this.s[i], w = this.w[i]; let x = 0, y = 0, z = 0; for (const j of at.get(key(q))!) if (this.w[j] === w && U[j][0] * U[i][0] + U[j][1] * U[i][1] + U[j][2] * U[i][2] > 0.67) { x += F[j][0]; y += F[j][1]; z += F[j][2]; } const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      const id = `${key(q)}|${Math.round(x * 200)}|${Math.round(y * 200)}|${Math.round(z * 200)}|${s.c[0]}|${s.k}|${s.r}|${w ? w[0] : ''}`; let v = had.get(id); if (v === undefined) { v = pos.length / 3; had.set(id, v); pos.push(...q); nor.push(x, y, z); col.push(...s.c); uv.push(s.k, s.r); wh.push(w ? w[0] : 0, w ? w[1] : 0); } ix.push(v);
    }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3)); g.setAttribute('aWheel', new BufferAttribute(new Float32Array(wh), 2)); g.setIndex(ix); g.computeBoundingSphere(); return g;
  }
}
const cross = (a: V3, b: V3, c: V3): V3 => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };

export type CarKind = 'hatch' | 'sedan' | 'wagon' | 'suv' | 'van' | 'truck' | 'bus';
export const CAR_KINDS: CarKind[] = ['hatch', 'sedan', 'wagon', 'suv', 'van', 'truck', 'bus'];
interface Spec {
  hw: number; low: number; front: number; rear: number; /** motorháztető éle, szélvédő alja, övvonal hátul, csomagtér éle (y) */ lip: number; cowl: number; belt: number; tail: number; roof: number;
  /** szélvédő alja és teteje, hátsó ablak teteje és alja (z, a szélén) */ wf: number; tf: number; tr: number; wr: number; wheel: number; axles: number[]; /** ablakok az oldalüveg hosszában, 0..1 */ win: [number, number][]; /** tetőszélesség az övvonalhoz képest */ top: number; bow: number; /** műanyag kerékívek és küszöb */ clad?: boolean; /** zárt raktér, szögletes far */ cargo?: boolean; doors: number[]
}
const S: Record<'hatch' | 'sedan' | 'wagon' | 'suv' | 'van', Spec> = {
  hatch: { hw: 0.88, low: 0.2, front: -2.03, rear: 2.0, lip: 0.74, cowl: 0.97, belt: 1.04, tail: 0.98, roof: 1.49, wf: -1.03, tf: -0.26, tr: 1.42, wr: 1.84, wheel: 0.315, axles: [-1.27, 1.29], win: [[0.05, 0.46], [0.5, 0.84]], top: 0.74, bow: 0.3, doors: [-0.82, 0.28, 1.02] },
  sedan: { hw: 0.91, low: 0.19, front: -2.36, rear: 2.36, lip: 0.71, cowl: 0.94, belt: 1.02, tail: 1.0, roof: 1.45, wf: -1.14, tf: -0.3, tr: 1.06, wr: 1.72, wheel: 0.33, axles: [-1.42, 1.42], win: [[0.05, 0.42], [0.455, 0.8]], top: 0.71, bow: 0.32, doors: [-0.92, 0.2, 1.1] },
  wagon: { hw: 0.91, low: 0.19, front: -2.34, rear: 2.36, lip: 0.72, cowl: 0.94, belt: 1.03, tail: 0.98, roof: 1.48, wf: -1.14, tf: -0.3, tr: 1.9, wr: 2.2, wheel: 0.33, axles: [-1.42, 1.4], win: [[0.045, 0.34], [0.365, 0.63], [0.665, 0.92]], top: 0.73, bow: 0.32, doors: [-0.92, 0.18, 1.08] },
  suv: { hw: 0.93, low: 0.27, front: -2.2, rear: 2.24, lip: 0.89, cowl: 1.1, belt: 1.17, tail: 1.1, roof: 1.67, wf: -1.12, tf: -0.4, tr: 1.68, wr: 2.06, wheel: 0.365, axles: [-1.34, 1.35], win: [[0.05, 0.38], [0.41, 0.69], [0.725, 0.9]], top: 0.76, bow: 0.3, clad: true, doors: [-0.86, 0.2, 1.0] },
  van: { hw: 1.0, low: 0.26, front: -2.72, rear: 2.78, lip: 0.98, cowl: 1.26, belt: 1.26, tail: 1.22, roof: 2.42, wf: -2.0, tf: -1.18, tr: 2.66, wr: 2.74, wheel: 0.35, axles: [-1.72, 1.62], win: [[0.035, 0.235]], top: 0.86, bow: 0.34, clad: true, cargo: true, doors: [-1.72 + 0.44, -0.72, 0.52] },
};
interface Form { side(y: number, z: number): number; nose(u: number, t: number): V3; tail(u: number, t: number): V3; belt(z: number): number }
/** a karosszéria alapfelületei: oldal szélessége, orr és far (u −1..1 keresztben, t 0..1 alulról a peremig) */
function form(q: Spec): Form {
  const f = curve([[0, 0.93], [0.12, 0.968], [0.35, 0.995], [0.55, 1], [0.78, 0.986], [0.85, 0.972], [1, 0.945], [1.2, 0.93]]), Ra = q.wheel * 1.16;
  const belt = (z: number) => lerp(q.cowl, q.belt, clamp((z - q.wf) / (q.wr - q.wf)));
  const side = (y: number, z: number): number => { const n = (y - q.low) / (q.belt - q.low), a = clamp((q.front + 1.15 - z) / 1.0), b = clamp((z - q.rear + 1.1) / 1.0); let x = q.hw * f(n) * (1 - 0.085 * a * a - (q.cargo ? 0.012 : 0.07) * b * b); for (const z0 of q.axles) x += 0.014 * Math.exp(-(((z - z0) / Ra) ** 2) * 1.6) * sm((n - 0.15) / 0.3) * sm((1 - n) / 0.4); return x; };
  const H = q.lip - q.low, nz = curve([[0, 0.13], [0.1, 0.05], [0.24, 0.012], [0.42, 0], [0.62, 0.012], [0.82, 0.06], [1, 0.15]]), T = q.tail - q.low, tz = curve([[0, 0.14], [0.1, 0.05], [0.24, 0.01], [0.45, 0], [0.6, 0.03], [0.82, 0.055], [1, q.wr > q.rear - 0.35 ? 0.1 : 0.05]]);
  const br = q.cargo ? 0.07 : q.bow * 0.62;
  const nose = (u: number, t: number): V3 => { const y = q.low + H * t, z = q.front + nz(t) + q.bow * Math.abs(u) ** 2.7; return [u * side(y, q.front + nz(t) + q.bow), y + 0.045 * (1 - u * u) * t * t, z]; };
  const tail = (u: number, t: number): V3 => { const y = q.low + T * t, z = q.rear - tz(t) * (q.cargo ? 0.4 : 1) - br * Math.abs(u) ** (q.cargo ? 7 : 2.9); return [u * side(y, q.rear - tz(t) - br), y + 0.025 * (1 - u * u) * t * t, z]; };
  return { side, nose, tail, belt };
}
/** kerék: gumi kerekített vállal, mélyített felni öt dupla küllővel */
function wheel(g: Shell, x: number, z: number, r: number, w: number, hi: boolean, dual = false): void {
  const s = Math.sign(x), N = hi ? 24 : 12, A = span(0, Math.PI * 2, N), ring = (R: number, X: number) => (a: number): V3 => [X, r + Math.sin(a) * R, z + Math.cos(a) * R], o = Math.abs(x), at = (k: number) => s * (o - k);
  g.spin(z, r, () => {
    const prof: [number, number][] = [[w, r * 0.9], [w - 0.012, r], [0.03, r], [0.006, r * 0.955], [0, r * 0.86], [0.004, r * 0.7]]; for (let k = 0; k + 1 < prof.length; k++) g.grid((a, v) => { const p = prof[k], q = prof[k + 1]; return ring(lerp(p[1], q[1], v), at(lerp(p[0], q[0], v)))(a); }, A, [0, 1], TYRE, k > 2 ? [s, 0, 0] : undefined as never);
    if (!hi) { g.grid((a, v) => ring(r * 0.7 * v, at(0.006))(a), A, [0, 1], { ...RIM, c: [0.3, 0.305, 0.315] }, [s, 0, 0]); return; }
    g.grid((a, v) => ring(r * lerp(0.7, 0.635, v), at(lerp(0.004, 0.02, v)))(a), A, [0, 1], RIM, [s, 0, 0]); g.grid((a, v) => ring(r * 0.635 * v, at(0.055))(a), A, [0, 1], DISC, [s, 0, 0]);
    const spokes = dual ? 8 : 5; for (let k = 0; k < spokes; k++) for (const d of dual ? [0] : [-0.13, 0.13]) { const a = (k / spokes) * Math.PI * 2 + d + 0.2, c = Math.cos(a), n = Math.sin(a), h = (q: number, l: number, X: number): V3 => [at(X), r + n * q * r + c * l, z + c * q * r - n * l]; g.grid((u, v) => h(lerp(0.1, 0.66, v), u * lerp(0.03, 0.021, v), lerp(0.012, 0.016, v)), [-1, 1], [0, 1], RIM, [s, 0, 0]); for (const e of [-1, 1]) g.grid((u, v) => h(lerp(0.1, 0.66, v), e * lerp(0.03, 0.021, v), lerp(0.014, 0.055, u)), [0, 1], [0, 1], DISC, [0, e * c, -e * n]); }
    g.grid((a, v) => ring(r * 0.17 * v, at(0.008))(a), span(0, Math.PI * 2, 10), [0, 1], RIM, [s, 0, 0]);
  });
}
/** Oldalfal kerékjáratokkal: oszlopok hosszában, sorok a (kerékívet követő) alsó éltől a felső élig. */
function flank(g: Shell, o: { zs: number[]; axles: number[]; Ra: number; wy: number; low(z: number): number; top(z: number): number; x(y: number, z: number): number; shift(j: number, t: number): number; rows: number[]; clad?: boolean; depth: number }): void {
  const cols: { z: number; b: number; e: number }[] = []; for (const z of [...o.zs, ...o.axles.flatMap((a) => [a - o.Ra, a + o.Ra])].filter((z) => !o.axles.some((a) => Math.abs(z - a) < o.Ra - 1e-6)).sort((a, b) => a - b)) { const st = o.axles.find((a) => Math.abs(z - (a - o.Ra)) < 1e-6), en = o.axles.find((a) => Math.abs(z - (a + o.Ra)) < 1e-6); if (en === undefined) cols.push({ z, b: o.low(z), e: 0 }); if (st !== undefined) for (let k = 0; k <= 10; k++) { const c = -Math.cos((k / 10) * Math.PI); cols.push({ z: st + c * o.Ra, b: o.wy + Math.sin((k / 10) * Math.PI) * o.Ra, e: 1 }); } if (en !== undefined) cols.push({ z, b: o.low(z), e: 0 }); }
  const J = cols.map((_, j) => j), P = (s: number) => (j: number, t: number): V3 => { const c = cols[Math.round(j)], T = o.top(c.z), y = lerp(c.b, T, t), z = c.z + o.shift(c.z, (y - o.low(c.z)) / (T - o.low(c.z))); return [s * o.x(y, z), y, z]; };
  g.both((s) => {
    const f = P(s); g.grid(f, J, o.rows, (j, t) => { const a = cols[Math.floor(j)], b = cols[Math.ceil(j)]; if (b.z - a.z < 1e-6) return null; return o.clad && (t < o.rows[1] || (a.e && b.e && t < o.rows[1] * 1.01)) ? TRIM : PAINT; }, [s, 0, 0]);
    // kerékdob: sötét palást és hátfal
    for (const a of o.axles) { const A = span(0, Math.PI, 10), rim = (k: number): V3 => { const z = a - Math.cos(k) * o.Ra, y = o.wy + Math.sin(k) * o.Ra; return [s * o.x(y, z), y, z]; }; g.grid((k, v) => { const q = rim(k); return [lerp(q[0], s * (o.x(o.wy, a) - o.depth), v), q[1], q[2]]; }, A, [0, 1], SEAM, [0, -1, 0]); g.grid((k, v) => [s * (o.x(o.wy, a) - o.depth), lerp(o.low(a) - 0.02, o.wy + Math.sin(k) * o.Ra, v), a - Math.cos(k) * o.Ra], A, [0, 1], SEAM, [s, 0, 0]); }
  });
}
const LAMP = (q: Spec): [number, number] => (q.cargo ? [0.68, 0.94] : [0.7, 0.9]);
const cache = new Map<string, BufferGeometry>();
/** lod 0: közeli (kb. 4 ezer háromszög), 1: távoli (kb. 700) */
export function carGeometry(kind: CarKind = 'sedan', lod: 0 | 1 = 0): BufferGeometry { const k = `${kind}${lod}`; let g = cache.get(k); if (!g) cache.set(k, (g = kind === 'bus' ? bus(!lod) : kind === 'truck' ? truck(!lod) : car(S[kind], !lod))); return g.clone(); }
function car(q: Spec, hi: boolean): BufferGeometry {
  const g = new Shell(), { side, nose, tail, belt } = form(q), Ra = q.wheel * 1.16, nR = hi ? 9 : 4, rows = [0, ...span(0.1, 1, nR - 1)], U = hi ? [-1, -0.94, -0.82, -0.62, -0.32, 0, 0.32, 0.62, 0.82, 0.94, 1] : [-1, -0.7, 0, 0.7, 1];
  const z0 = nose(1, 1)[2], z1 = tail(1, 1)[2], hood = curve([[z0, q.lip], [lerp(z0, q.wf, 0.35), lerp(q.lip, q.cowl, 0.52)], [q.wf, q.cowl]]), deck = curve([[q.wr, q.belt], [lerp(q.wr, z1, 0.6), lerp(q.belt, q.tail, 0.35)], [z1, q.tail]]);
  const top = (z: number) => (z < q.wf ? hood(z) : z > q.wr ? deck(z) : belt(z)), low = (z: number) => q.low + 0.03 * sm((q.axles[0] - z) / 0.7) + 0.05 * sm((z - q.axles[1]) / 0.8);
  // orr, motorháztető, far, csomagtér
  g.grid(nose, U, rows, (_, t) => (t < 0.1 ? TRIM : PAINT)); g.grid(tail, U, rows, (_, t) => (t < 0.16 ? TRIM : PAINT));
  const cr = (z: number) => lerp(0.045, 0.03, clamp((z - z0) / (q.wf - z0))), bowH = (z: number) => lerp(q.bow, 0.17, clamp((z - z0) / (q.wf - z0))), HZ = span(z0, q.wf, hi ? 7 : 2);
  g.grid((u, z) => { const y = hood(z); return [u * side(y, z), y + cr(z) * (1 - u * u) - (hi && Math.abs(Math.abs(u) - 0.62) < 0.01 ? -0.008 : 0), z - bowH(z) * (1 - Math.abs(u) ** 2.7)]; }, U, HZ, PAINT, [0, 1, 0]);
  const bowT = (z: number) => lerp(q.cargo ? 0.05 : 0.1, q.cargo ? 0.07 : q.bow * 0.62, clamp((z - q.wr) / Math.max(0.01, z1 - q.wr))); g.grid((u, z) => { const y = deck(z); return [u * side(y, z), y + 0.025 * (1 - u * u), z + bowT(z) * (1 - Math.abs(u) ** (q.cargo ? 7 : 2.9))]; }, U, span(q.wr, z1, hi ? 4 : 1), PAINT, [0, 1, 0]);
  // oldal: az első és utolsó oszlop pontosan az orr és a far éle
  const zs = [...HZ, ...span(q.wf, q.wr, hi ? 10 : 4).slice(1), ...span(q.wr, z1, hi ? 4 : 1).slice(1)];
  const shift = (z: number, t: number): number => { const T = clamp(t); return (nose(1, T)[2] - z0) * sm(1 - (z - z0) / 0.4) + (tail(1, T)[2] - z1) * sm(1 - (z1 - z) / 0.4); };
  flank(g, { zs, axles: q.axles, Ra, wy: q.wheel, low: (z) => (z < z0 + 0.02 || z > z1 - 0.02 ? q.low : low(z)), top, x: side, shift, rows, clad: q.clad, depth: 0.27 });
  // üvegezett felépítmény
  const xb = (z: number) => side(belt(z), z) - 0.03, xr = q.hw * 0.945 * q.top, roofE = q.roof - 0.055, zl = (u: number) => lerp(q.wf, q.wr, u), zu = (u: number) => lerp(q.tf, q.tr, u), cab = (s: number, o = 0) => (u: number, v: number): V3 => { const z = lerp(zl(u), zu(u), v), y = lerp(belt(zl(u)) + 0.006, roofE + 0.012 * Math.sin(Math.PI * u), v); return [s * (lerp(xb(zl(u)), xr, v) + 0.02 * Math.sin(Math.PI * v) + o), y, z]; };
  const cu = [...new Set([0, ...q.win.flat(), 1, ...(q.cargo ? [0.5, 0.75] : hi ? [0.25, 0.65] : [])])].sort((a, b) => a - b), cv = hi ? [0, 0.07, 0.3, 0.6, 0.9, 1] : [0, 0.07, 0.9, 1];
  g.both((s) => {
    g.grid(cab(s), cu, cv, (u, v) => (v > 0.07 && v < 0.9 && q.win.some(([a, b]) => u > a && u < b) ? GLASS : v < 0.9 && u > q.win[0][0] && u < q.win[q.win.length - 1][1] ? GLOSS : PAINT), [s, 0.3, 0]);
    g.grid((u, v) => { const z = zl(u), y = belt(z); return [s * lerp(side(y, z), xb(z), v), y + 0.006 * v, z]; }, span(0, 1, hi ? 10 : 4), [0, 1], (u) => (u > q.win[0][0] - 0.02 && u < q.win[q.win.length - 1][1] ? TRIM : PAINT), [0, 1, 0]);
  });
  const crown = 0.05, ry = (z: number) => roofE + 0.012 * Math.sin(Math.PI * clamp((z - q.tf) / (q.tr - q.tf))), bow = (u: number, a: number) => a * (1 - Math.abs(u) ** 2.4), RU = hi ? [-1, -0.92, -0.7, -0.35, 0, 0.35, 0.7, 0.92, 1] : [-1, -0.92, 0, 0.92, 1];
  g.grid((u, z) => { const e = clamp((z - q.tf) / (q.tr - q.tf)), k = 1 - 2 * e; return [u * xr, ry(z) + crown * (1 - Math.abs(u) ** 3), z - (k > 0 ? bow(u, 0.07 * k) : -bow(u, 0.04 * -k))]; }, RU, span(q.tf, q.tr, hi ? 8 : 2), PAINT, [0, 1, 0]);
  const pane = (zb: number, zt: number, yb: number, xl: number, bb: number, bt: number, cb: number, solid: boolean, dir: number) => g.grid((u, v) => [u * lerp(xl, xr, v), lerp(yb + 0.006, roofE, v) + lerp(cb, crown, v) * (1 - Math.abs(u) ** (v > 0.99 ? 3 : 2.2)), lerp(zb, zt, v) + dir * bow(u, lerp(bb, bt, v))], RU, hi ? [0, 0.05, 0.35, 0.7, 0.94, 1] : [0, 0.05, 0.94, 1], (u, v) => (solid ? PAINT : Math.abs(u) > 0.92 ? (v > 0.05 ? PAINT : TRIM) : v < 0.05 ? TRIM : v > 0.94 ? GLOSS : GLASS), [0, 0.3, dir]);
  pane(q.wf, q.tf, q.cowl, xb(q.wf), 0.17, 0.07, 0.03, false, -1); pane(q.wr, q.tr, q.belt, xb(q.wr), q.cargo ? 0.05 : 0.1, 0.04, 0.025, !!q.cargo, 1);
  // alváz, kerekek
  g.grid((u, z) => [u * (side(q.low + 0.05, z) - 0.03), q.low + 0.045, z], [-1, 1], span(z0, z1, 2), SEAM, [0, -1, 0]);
  for (const z of q.axles) g.both((s) => wheel(g, s * (side(q.wheel, z) - 0.018), z, q.wheel, 0.2, hi));
  // rátétek az orron és a faron
  const on = (f: (u: number, t: number) => V3, d: number) => (u: number, t: number): V3 => { const p = f(u, t); return [p[0], p[1], p[2] + d]; }, lay = (f: (u: number, t: number) => V3, a: number, b: number, c: number, e: number, m: Surf, d: number, n = hi ? 4 : 1) => g.grid(on(f, d), span(a, b, n), span(c, e, hi ? 2 : 1), m, [0, 0, Math.sign(d)]);
  // fényszóró háza: sötét üveg az orron, az oldalra átfordulva (a világító részek: carLightGeometry)
  { const [t0, t1] = LAMP(q), c = nose(1, 0.8)[2], ya = (t: number) => q.low + (q.lip - q.low) * t; g.both((s) => { g.grid((u, k) => { const t = lerp(t0 + 0.09 * (1 - (u - 0.5) / 0.5), t1, k), p = nose(s * u, t); return [p[0] + s * 0.003, p[1], p[2] - 0.007]; }, span(0.5, 1, hi ? 6 : 2), [0, 0.5, 1], GLASS, [s * 0.3, 0, -1]); g.grid((z, v) => { const y = lerp(ya(t0 + (z - c) * 0.3), ya(t1), v), zz = z + (nose(1, lerp(t0, t1, v))[2] - c); return [s * (side(y, zz) + 0.004), y, zz]; }, span(c - 0.004, c + 0.24, 3), [0, 0.5, 1], GLASS, [s, 0, 0]); }); }
  lay(nose, -0.46, 0.46, 0.64, 0.82, GLOSS, -0.008); if (hi) { for (const t of [0.67, 0.73, 0.79]) lay(nose, -0.44, 0.44, t, t + 0.012, CHROME, -0.012); g.both((s) => lay(nose, s > 0 ? 0.66 : -0.84, s > 0 ? 0.84 : -0.66, 0.2, 0.34, GLOSS, -0.011)); } lay(nose, -0.62, 0.62, 0.17, 0.36, TRIM, -0.007); lay(tail, -0.6, 0.6, 0.17, 0.27, TRIM, 0.007);
  const plate = (f: (u: number, t: number) => V3, t: number, d: number) => { const p = f(0, t), y = p[1], z = p[2] + d, x0 = 0.26, dir = Math.sign(d); g.grid((u, v) => [u, y + v, z], [-x0, x0], [-0.055, 0.055], PLATE, [0, 0, dir]); if (!hi) return; g.grid((u, v) => [u, y + v, z + dir * 0.002], dir < 0 ? [x0 - 0.045, x0] : [-x0, -x0 + 0.045], [-0.055, 0.055], BLUE, [0, 0, dir]); for (let k = 0; k < 7; k++) { if (k === 3) continue; const x = (-0.185 + k * 0.062) * (dir < 0 ? -1 : 1); g.grid((u, v) => [x + u, y + v, z + dir * 0.002], [-0.018, 0.018], [-0.034, 0.034], INK, [0, 0, dir]); } };
  plate(nose, 0.46, -0.022); plate(tail, q.cargo ? 0.35 : 0.5, 0.02);
  if (hi) {
    // ajtórések, kilincsek, tükrök, jelvény, kipufogó
    const skin = (s: number, y: number, z: number, o: number): V3 => [s * (side(y, z) + o), y, z], seam = (z: number, y0: number, y1: number) => g.both((s) => g.grid((u, y) => skin(s, y, z + u, 0.0025), [-0.005, 0.005], span(y0, y1, 6), SEAM, [s, 0, 0]));
    for (const z of q.doors) { const arch = q.axles.find((a) => Math.abs(z - a) < Ra), yb = arch === undefined ? q.low + 0.12 : q.wheel + Math.sqrt(Ra * Ra - (z - arch) ** 2) + 0.03; seam(z, yb, belt(z) - 0.012); }
    g.both((s) => { g.grid((z, v) => skin(s, q.low + 0.12 + v, z, 0.0025), span(q.doors[0], q.doors[q.doors.length - 1] - (q.cargo ? 0 : 0.12), 6), [-0.004, 0.004], SEAM, [s, 0, 0]); for (const z of q.doors.slice(1)) { const y = belt(z) - 0.13, x = side(y, z - 0.13); g.box(s * (x + 0.012), y, z - 0.13, 0.03, 0.03, 0.19, PAINT); }
      const mz = q.wf + (q.cargo ? 0.42 : 0.34), my = belt(mz) + (q.cargo ? 0.2 : 0.1), mx = xb(mz) + 0.13, h = q.cargo ? 0.17 : 0.085, w = 0.105; g.box(s * (mx - 0.09), my - h * 0.7, mz + 0.01, 0.12, 0.035, 0.06, TRIM);
      g.grid((a, t) => { const k = Math.sqrt(Math.max(0, 1 - t * t * 0.85)); return [s * (mx + 0.02) + Math.cos(a) * w * k, my + Math.sin(a) * h * k, mz - 0.1 * t]; }, span(0, Math.PI * 2, 12), [0, 0.35, 0.7, 0.92, 1.08], PAINT, [0, 0, -1]); g.grid((a, t) => [s * (mx + 0.02) + Math.cos(a) * w * t, my + Math.sin(a) * h * t, mz + 0.002], span(0, Math.PI * 2, 12), [0, 1], (_, t) => (t < 2 ? GLASS : null), [0, 0, 1]); });
    const e = nose(0, 0.72); g.grid((a, t) => [Math.cos(a) * 0.05 * t, e[1] + Math.sin(a) * 0.05 * t, e[2] - 0.016], span(0, Math.PI * 2, 12), [0, 1], CHROME, [0, 0, -1]); const d = tail(0, 0.84); g.grid((a, t) => [Math.cos(a) * 0.045 * t, d[1] + Math.sin(a) * 0.045 * t, d[2] + 0.008], span(0, Math.PI * 2, 12), [0, 1], CHROME, [0, 0, 1]);
    if (!q.cargo) { g.box(0, q.roof + 0.018, q.tr - 0.16, 0.03, 0.05, 0.11, PAINT); const x = tail(-0.62, 0.06); g.box(x[0], x[1] - 0.005, x[2] - 0.02, 0.09, 0.05, 0.1, CHROME); }
    if (q.clad && !q.cargo) g.both((s) => g.box(s * (xr - 0.06), q.roof + 0.012, (q.tf + q.tr) / 2 + 0.1, 0.03, 0.03, (q.tr - q.tf) * 0.82, CHROME));
  }
  return g.build();
}
interface Coach { hw: number; low: number; top: number; front: number; rear: number; wheel: number; axles: number[] }
const BUS: Coach = { hw: 1.275, low: 0.3, top: 3.02, front: -6, rear: 6, wheel: 0.48, axles: [-3.35, 2.55] }, CAB: Coach = { hw: 1.2, low: 0.42, top: 2.72, front: -3.9, rear: -2.0, wheel: 0.48, axles: [-2.78] };
/** kocsiszekrény: lekerekített élű hasáb, kerékjáratokkal */
function coach(g: Shell, q: Coach, hi: boolean, rake: number): { front(u: number, t: number): V3; side(y: number, z: number): number } {
  const H = q.top - q.low, R = 0.2, side = (y: number, z: number): number => { const d = Math.max(0, y - (q.top - R)); let x = q.hw - (R - Math.sqrt(Math.max(0, R * R - d * d))) - 0.03 * clamp((q.low + 0.5 - y) / 0.5) ** 2; x -= 0.03 * sm((y - 1.2) / 1.5); const e = clamp((q.front + 0.5 - z) / 0.5); return x - 0.05 * e * e; };
  const bow = 0.24, fz = (t: number) => rake * sm((t - 0.35) / 0.65) + 0.05 * clamp((0.12 - t) / 0.12) + (t > 0.94 ? (t - 0.94) * 1.6 : 0), front = (u: number, t: number): V3 => { const y = q.low + H * t; return [u * side(y, q.front + bow), y, q.front + fz(t) + bow * Math.abs(u) ** 4]; }, back = (u: number, t: number): V3 => { const y = q.low + H * t; return [u * side(y, q.rear), y, q.rear - 0.1 * Math.abs(u) ** 8 - (t > 0.94 ? (t - 0.94) * 1.4 : 0)]; };
  const rows = hi ? [0, 0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 0.94, 0.97, 0.99, 1] : [0, 0.4, 0.85, 0.94, 1], U = hi ? [-1, -0.97, -0.9, -0.75, -0.4, 0, 0.4, 0.75, 0.9, 0.97, 1] : [-1, -0.9, 0, 0.9, 1], z0 = q.front + bow, z1 = q.rear - 0.1;
  g.grid(front, U, rows, PAINT, [0, 0, -1]); g.grid(back, U, rows, PAINT, [0, 0, 1]);
  flank(g, { zs: span(z0, z1, hi ? Math.max(4, Math.round((z1 - z0) / 0.8)) : 4), axles: q.axles, Ra: q.wheel * 1.14, wy: q.wheel, low: () => q.low, top: () => q.top, x: side, shift: (z, t) => (front(1, clamp(t))[2] - z0) * sm(1 - (z - z0) / 0.4) + (back(1, clamp(t))[2] - z1) * sm(1 - (z1 - z) / 0.4), rows, depth: 0.36 });
  g.grid((u, z) => { const k = side(q.top, z); return [u * k, q.top + 0.03 * (1 - u * u), z < q.front + 1 ? Math.max(z, front(u, 1)[2]) : Math.min(z, back(u, 1)[2])]; }, U, [q.front, z0 + 0.4, 0.5 * (q.front + q.rear), z1 - 0.4, q.rear], PAINT, [0, 1, 0]); g.grid((u, z) => [u * (q.hw - 0.05), q.low + 0.03, z], [-1, 1], [q.front + 0.3, q.rear - 0.2], SEAM, [0, -1, 0]);
  return { front, side };
}
function bus(hi: boolean): BufferGeometry {
  const g = new Shell(), q = BUS, H = q.top - q.low, { front, side } = coach(g, q, hi, 0.2), y = (t: number) => (t - q.low) / H, patch = (s: number, z0: number, z1: number, y0: number, y1: number, m: Surf, o = 0.006) => g.grid((z, v) => [s * (side(v, z) + o), v, z], span(z0, z1, 2), span(y0, y1, hi ? 4 : 2), m, [s, 0, 0]);
  const lay = (a: number, b: number, c: number, e: number, m: Surf, d = 0.008) => g.grid((u, t) => { const p = front(u, t); return [p[0], p[1], p[2] - d]; }, span(a, b, hi ? 6 : 2), span(y(c), y(e), hi ? 5 : 2), m, [0, 0, -1]);
  lay(-0.965, 0.965, 1.02, 2.86, GLASS); lay(-0.8, 0.8, 0.38, 0.5, TRIM); lay(-0.965, 0.965, 0.94, 1.02, GLOSS); lay(-0.13, 0.13, 0.55, 0.66, PLATE, 0.012);
  // ablaksáv oszlopokkal; ajtók a jobb oldalon
  const doors: [number, number][] = [[-5.55, -4.25], [-1.0, 0.35], [3.65, 4.95]]; for (const s of [1, -1] as const) { patch(s, -5.55, 5.7, 1.12, 2.52, GLASS, 0.005); for (let z = -4.2; z < 5.6; z += 1.42) patch(s, z, z + 0.05, 1.12, 2.52, GLOSS, 0.0085); if (s > 0) for (const [a, b] of doors) { patch(s, a, b, 0.36, 2.6, GLOSS, 0.009); for (const [c, d] of [[a + 0.06, (a + b) / 2 - 0.03], [(a + b) / 2 + 0.03, b - 0.06]]) patch(s, c, d, 0.5, 2.5, GLASS, 0.013); } }
  g.grid((u, t) => [u * 1.05, t, q.rear + 0.008], [-1, 1], [1.5, 2.5], GLASS, [0, 0, 1]); g.grid((u, t) => [u * 0.9, t, q.rear + 0.008], [-1, 1], [0.55, 1.2], TRIM, [0, 0, 1]); g.box(0, q.top + 0.13, -0.6, 1.7, 0.24, 2.6, PAINT); g.box(0, q.top + 0.1, 3.8, 1.5, 0.18, 1.6, PAINT);
  if (hi) g.both((s) => { g.box(s * 1.42, 2.35, q.front - 0.12, 0.2, 0.42, 0.1, TRIM); g.box(s * 1.3, 2.62, q.front + 0.0, 0.26, 0.05, 0.05, TRIM); });
  for (const z of q.axles) g.both((s) => wheel(g, s * (q.hw - 0.03), z, q.wheel, 0.3, hi, true)); return g.build();
}
function truck(hi: boolean): BufferGeometry {
  const g = new Shell(), q = CAB, H = q.top - q.low, { front, side } = coach(g, q, hi, 0.14), y = (t: number) => (t - q.low) / H, lay = (a: number, b: number, c: number, e: number, m: Surf, d = 0.008) => g.grid((u, t) => { const p = front(u, t); return [p[0], p[1], p[2] - d]; }, span(a, b, hi ? 6 : 2), span(y(c), y(e), hi ? 4 : 1), m, [0, 0, -1]);
  lay(-0.93, 0.93, 1.55, 2.4, GLASS); lay(-0.7, 0.7, 0.95, 1.35, GLOSS); lay(-0.95, 0.95, 0.45, 0.62, TRIM); lay(-0.12, 0.12, 0.66, 0.77, PLATE, 0.012);
  g.both((s) => { g.grid((z, v) => [s * (side(v, z) + 0.006), v, z], [-3.5, -2.62], [1.5, 1.95, 2.35], GLASS, [s, 0, 0]); if (hi) { g.box(s * 1.36, 2.0, q.front + 0.15, 0.16, 0.46, 0.1, TRIM); g.box(s * 1.25, 2.28, q.front + 0.2, 0.2, 0.04, 0.05, TRIM); } });
  // raktér, alváz, aláfutásgátló
  const z0 = -1.86, z1 = 3.9, h = 1.245, y0 = 1.05, y1 = 3.45; g.box(0, (y0 + y1) / 2, (z0 + z1) / 2, 2 * h, y1 - y0, z1 - z0, BOX); for (const zz of [z0, z1]) g.both((s) => g.box(s * h, (y0 + y1) / 2, zz, 0.05, y1 - y0 + 0.02, 0.06, CHROME)); g.box(0, 0.86, 1.0, 0.86, 0.26, 5.7, SEAM); g.both((s) => { g.box(s * 1.2, 0.72, 0.15, 0.04, 0.34, 2.1, CHROME); }); g.box(0, 0.62, 3.72, 2.2, 0.14, 0.1, TRIM); g.grid((u, v) => [u * 0.26, 0.86 + v, 3.92], [-1, 1], [-0.055, 0.055], PLATE, [0, 0, 1]);
  if (hi) g.grid((u, v) => [u, v, z1 + 0.004], [-0.006, 0.006], [y0 + 0.05, y1 - 0.05], SEAM, [0, 0, 1]);
  for (const z of [-2.78, 2.2]) g.both((s) => wheel(g, s * 1.17, z, q.wheel, z > 0 ? 0.5 : 0.3, hi, true)); return g.build();
}
/** Lámpatestek: elöl fehér, hátul vörös, busznál a célkijelző; az anyag éjjel világít. */
export function carLightGeometry(kind: CarKind): BufferGeometry {
  const g = new Shell(), W: Surf = { c: [0.95, 0.95, 0.9], k: 1, r: 0.12 }, R: Surf = { c: [0.42, 0.006, 0.006], k: 1, r: 0.12 }, A: Surf = { c: [0.95, 0.42, 0.05], k: 1, r: 0.3 };
  if (kind === 'bus' || kind === 'truck') {
    const q = kind === 'bus' ? BUS : CAB, H = q.top - q.low, n = new Shell(), { front } = coach(n, q, false, kind === 'bus' ? 0.2 : 0.14), y = kind === 'bus' ? 0.62 : 0.78, rear = kind === 'bus' ? 6.012 : 3.925, ry = kind === 'bus' ? 1.0 : 0.74;
    g.both((s) => { g.grid((u, t) => { const p = front(s * u, t); return [p[0], p[1], p[2] - 0.014]; }, span(0.62, 0.95, 4), [(y - q.low) / H, (y + 0.2 - q.low) / H], W, [0, 0, -1]); g.grid((u, v) => [s * u, v, rear], [kind === 'bus' ? 1.0 : 0.72, kind === 'bus' ? 1.18 : 1.05], [ry - 0.06, ry + (kind === 'bus' ? 0.55 : 0.1)], R, [0, 0, 1]); });
    if (kind === 'bus') g.grid((u, t) => { const p = front(u, t); return [p[0], p[1], p[2] - 0.016]; }, span(-0.55, 0.55, 6), [(2.58 - q.low) / H, (2.76 - q.low) / H], A, [0, 0, -1]);
    return g.build();
  }
  const q = S[kind], { nose, tail, side } = form(q), van = !!q.cargo, [t0, t1] = LAMP(q);
  g.both((s) => {
    // elöl: nappali fénycsík a ház alsó élén, két lencse
    const at = (u: number, t: number, d: number): V3 => { const p = nose(s * u, t); return [p[0] + s * 0.004, p[1], p[2] - d]; }, edge = (u: number) => t0 + 0.09 * (1 - (u - 0.5) / 0.5);
    g.grid((u, k) => at(u, lerp(edge(u) + 0.015, edge(u) + 0.045, k), 0.011), span(0.54, 0.99, 6), [0, 1], W, [s * 0.3, 0, -1]);
    for (const [u, r] of [[0.68, 0.044], [0.84, 0.038]]) { const c = at(u, (t0 + t1) / 2 + 0.035, 0.016); g.grid((a, k) => [c[0] + Math.cos(a) * r * k, c[1] + Math.sin(a) * r * k, c[2] + s * Math.cos(a) * r * k * (u > 0.8 ? 0.75 : 0.4)], span(0, Math.PI * 2, 12), [0, 1], W, [0, 0, -1]); }
    // hátul: a far sarkára átforduló vörös lámpa
    const r0 = van ? 0.46 : 0.7, r1 = van ? 0.94 : 0.91, u0 = van ? 0.88 : 0.66; g.grid((u, k) => { const t = lerp(r0 + (van ? 0 : 0.07 * (1 - (u - u0) / (1 - u0))), r1, k), p = tail(s * u, t); return [p[0] + s * 0.004, p[1], p[2] + 0.009]; }, span(u0, 1, 4), [0, 0.5, 1], R, [s * 0.3, 0, 1]);
    const d = tail(1, 0.7)[2], yb = (t: number) => q.low + (q.tail - q.low) * t; g.grid((z, v) => { const y = lerp(yb(r0 + (d - z) * 0.35), yb(r1), v), zz = z + (tail(1, lerp(r0, r1, v))[2] - d); return [s * (side(y, zz) + 0.006), y, zz]; }, span(d - (van ? 0.06 : 0.2), d + 0.004, 3), [0, 0.5, 1], R, [s, 0, 0]);
  }); return g.build();
}
const ends = (k: CarKind): [number, number] => (k === 'bus' ? [BUS.front, BUS.rear] : k === 'truck' ? [CAB.front, 3.9] : [S[k].front, S[k].rear]);
export const carLength = (k: CarKind): number => ends(k)[1] - ends(k)[0];
export const carFront = (k: CarKind): number => -ends(k)[0];
export function triangleCount(g: BufferGeometry): number { const idx = g.getIndex(); return idx ? idx.count / 3 : g.getAttribute('position').count / 3; }
