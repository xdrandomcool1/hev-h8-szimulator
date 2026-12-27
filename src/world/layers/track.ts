// Pályaréteg: sínek, ágyazat, aljak, kitérők. A többi: track_cat (felsővezeték), track_cross (átjárók), track_bridge (hidak), track_signs (jelzők, táblák, ütközőbakok).
import { Matrix4 } from 'three';
import type { Layer, LayerInput } from '../context.ts';
import type { MeshBuilder, V3 } from '../../core/mesh.ts';
import type { TrackPoint } from '../../core/track.ts';
import type { Range } from '../../core/types.ts';
import { clamp, lerp, smooth } from '../../core/coords.ts';
import { hash } from '../../core/rng.ts';
import { CROSS_REACH, G2, type Line, type Plan, SLEEPER, at3, crossHalf, planOf, railKey } from './track_plan.ts';
import { buildCatenary } from './track_cat.ts';
import { buildCrossings } from './track_cross.ts';
import { buildBridges } from './track_bridge.ts';
import { buildSigns } from './track_signs.ts';

const NEAR: Range = [0, 60], MID: Range = [60, 300], FAR: Range = [300, 2600];
type P5 = [x: number, y: number, u: number];
const mirror = (h: P5[]): P5[] => [...h.map(([x, y, u]): P5 => [-x, y, u < 0.35 ? u : 1 - u]).reverse(), ...h];
/** 48 kg/m-es sín jobb fele a tengelytől lefelé; u: a sínacél-atlasz helye (0,35–0,65 futófelület, alatta rozsda) */
const FULL48: P5[] = [[0.02, 0, 0.59], [0.03, -0.002, 0.635], [0.0345, -0.008, 0.648], [0.0345, -0.008, 0.33], [0.035, -0.034, 0.24], [0.011, -0.046, 0.2], [0.007, -0.062, 0.16], [0.007, -0.11, 0.1], [0.016, -0.124, 0.07], [0.0625, -0.135, 0.03], [0.0625, -0.15, 0.01]];
const MID48: P5[] = [[0.034, 0, 0.645], [0.034, 0, 0.33], [0.035, -0.036, 0.25], [0.02, -0.12, 0.08], [0.0625, -0.15, 0.01]], FAR48: P5[] = [[0.036, 0, 0.645], [0.036, 0, 0.3], [0.05, -0.16, 0.05]];
const RAIL_LOD: [P5[], Range][] = [[mirror(FULL48), NEAR], [mirror(MID48), MID], [mirror(FAR48), FAR]];

/** keresztmetszet végighúzása tetszőleges keretsoron; lapos normálisok, u az atlaszból, v = hossz */
export function loft(b: MeshBuilder, prof: P5[], pts: { at(x: number, y: number): V3 }[], v: number[]): void {
  const rows = pts.map((q) => prof.map(([x, y]) => q.at(x, y)));
  for (let j = 0; j + 1 < prof.length; j++) {
    if (Math.abs(prof[j][0] - prof[j + 1][0]) + Math.abs(prof[j][1] - prof[j + 1][1]) < 1e-6) continue; // csak textúraváltás
    let a0 = -1, b0 = -1; const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = rows[i][j], q = rows[i][j + 1], k = i + 1 < n ? i + 1 : i - 1, sg = i + 1 < n ? 1 : -1, r = rows[k][j], ex = q[0] - p[0], ey = q[1] - p[1], ez = q[2] - p[2], fx = (r[0] - p[0]) * sg, fy = (r[1] - p[1]) * sg, fz = (r[2] - p[2]) * sg;
      let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const a = b.vert(p, [nx, ny, nz], prof[j][2], v[i]), c = b.vert(q, [nx, ny, nz], prof[j + 1][2], v[i]);
      if (i) { b.idx(a0, b0, a); b.idx(b0, c, a); } a0 = a; b0 = c;
    }
  }
}
/** mintavételi helyek: ívben sűrűbb, egyenesben ritkább */
export function stations(L: Line, a: number, b: number, max = 10, tol = 0.004, extra: number[] = []): number[] {
  const o = [a]; let s = a; while (s < b - 0.01) { const k = Math.max(Math.abs(L.path.curvature(s + 2, 6)), Math.abs(L.path.curvature(s + 8, 6)), 1e-5); s = Math.min(b, s + clamp(Math.sqrt((8 * tol) / k), 1.2, max)); if (b - s < 0.8) s = b; o.push(s); }
  for (const e of extra) if (e > a && e < b) o.push(e); return o.sort((x, y) => x - y).filter((v, i, l) => !i || v - l[i - 1] > 1e-4);
}
const cutOut = (a: number, b: number, cuts: [number, number][]): [number, number][] => { let r: [number, number][] = [[a, b]]; for (const [c, d] of cuts) r = r.flatMap(([x, y]) => (d <= x || c >= y ? [[x, y] as [number, number]] : ([[x, c], [d, y]] as [number, number][]).filter(([p, q]) => q - p > 0.05))); return r; };

function rails(i: LayerInput, P: Plan, L: Line, a: number, b: number): void {
  const { ox, oy, oh } = i.chunk, S = stations(L, a, b), light = L.kind === 'mav' || L.far > 28;
  for (const side of [-1, 1]) {
    const m = P.mods.get(railKey(L.i, side));
    for (const [x, y] of cutOut(a, b, m?.cuts ?? [])) {
      const extra: number[] = []; for (const q of m?.adj ?? []) for (let s = q.s0; s <= q.s1 + 0.01; s += (q.s1 - q.s0) / 6) extra.push(s);
      const T = [...S, ...extra, x, y].filter((s) => s >= x - 1e-6 && s <= y + 1e-6).sort((p, q) => p - q).filter((v, k, l) => !k || v - l[k - 1] > 0.02), pt = T.map((s) => L.path.at(s));
      for (const [prof, range] of light ? ([[RAIL_LOD[2][0], [0, 1200]]] as [P5[], Range][]) : RAIL_LOD) {
        const keep = range[0] >= 60 && !extra.length ? T.filter((_, k) => k === 0 || k === T.length - 1 || k % (range[0] >= 300 ? 2 : 1) === 0) : T, Q = keep.map((s) => pt[T.indexOf(s)]);
        i.b.color(L.data?.disused ? 0.75 : 1).use('trk_rail', range, false);
        loft(i.b, prof, Q.map((p, k) => { let dl = 0, du = 0; for (const q of m?.adj ?? []) if (keep[k] >= q.s0 - 1e-6 && keep[k] <= q.s1 + 1e-6) { const [e, f] = q.f(keep[k]); dl += e; du += f; } return { at: (px: number, py: number) => at3(p, side * G2 + dl + px, py + du, ox, oy, oh) }; }), keep);
      }
    }
  }
}

/** ágyazat: a szomszéd vágány felé a felezővonalig ér, kifelé vállal és rézsűvel fut le az alépítményre */
function ballast(i: LayerInput, P: Plan, L: Line, a: number, b: number, others: Line[]): void {
  const { ox, oy, oh } = i.chunk, net = i.world.track, sheds = L.data?.shed ?? [], fresh = (km: number) => km > 5530 && km < 6150, yard = L.kind === 'hev' && L.far > 9, bri = L.kind === 'main' ? [...L.path.data.structures.filter((q) => q.kind === 'bridge' && q.s1 - q.s0 > 9), ...net.unders.filter((u) => /patak/i.test(u.name ?? '')).map((u) => { const s = L.key === 'out' ? u.km : net.fromKm('in', u.km); return { s0: s - 5.4, s1: s + 5.4 }; })] : [];
  const kmAt = (s: number) => L.key === 'out' ? s : L.kind === 'main' ? net.toKm('in', s) : net.out.project(L.path.at(s).x, L.path.at(s).y, 80)?.s ?? 0;
  const onRoad = (s: number) => L.kind !== 'mav' && net.crossings.some((c) => { if (c.kind !== 'road') return false; const q = L.path.project(c.x, c.y, CROSS_REACH); if (!q) return false; return Math.abs(s - q.s) < crossHalf(c, L.path.at(q.s).heading); });
  const roadCuts = net.crossings.filter((c) => c.kind === 'road').flatMap((c) => { const q = L.path.project(c.x, c.y, CROSS_REACH); if (!q) return []; const h = crossHalf(c, L.path.at(q.s).heading); return [q.s - h, q.s, q.s + h]; });
  const overCuts = overlapCuts(net, L, a, b);
  for (const [x, y] of cutOut(a, b, [...sheds, ...overCuts])) {
    const S = stations(L, x, y, 6, 0.02, [...bri.flatMap((q) => [q.s0 - 0.5, q.s0, q.s1, q.s1 + 0.5]), ...roadCuts]), rows: { v: V3; c: V3; u: number }[][] = [];
    for (const s of S) {
      const p = L.path.at(s), gap: { D: number; h: number }[] = [{ D: 9, h: 0 }, { D: 9, h: 0 }];
      for (const o of others) { if (o === L || p.x < o.box[0] - 6 || p.x > o.box[2] + 6 || p.y < o.box[1] - 6 || p.y > o.box[3] + 6) continue; const q = o.path.project(p.x, p.y, 6); if (!q || q.s < o.s0 || q.s > o.s1 || (q.s < 0.02 && !o.data) ) continue; const e = o.path.at(q.s), lat = (e.x - p.x) * Math.sin(p.heading) - (e.y - p.y) * Math.cos(p.heading); if (Math.abs(lat) < 0.02 && o.i > L.i) continue; if (L.kind === 'main' && o.kind === 'hev' && q.dist < 0.56) continue; /* a közös szakaszon a kitérő ága nem rajzol ágyazatot: a fővágányé teljes szélességű */ const g = gap[lat < 0 ? 0 : 1]; if (Math.abs(lat) < g.D) { g.D = Math.abs(lat); g.h = e.h - p.h; } }
      const km = kmAt(s), onB = bri.some((q) => s >= q.s0 - 0.01 && s <= q.s1 + 0.01), isNew = L.kind === 'main' && fresh(km), paved = onRoad(s), sec: { l: number; h: number; k: number; noTilt?: number }[] = [];
      const half = (g: { D: number; h: number }, sg: number) => {
        const o: typeof sec = [], m = g.D / 2, add = (l: number, h: number, k: number) => { if (l < m) o.push({ l: sg * l, h, k }); };
        add(0.5, -0.2, 0.0); add(0.8, -0.214, 0.05); add(1.28, -0.196, 0.45);
        if (g.D < 6) { add(1.6, -0.215, 0.8); o.push({ l: sg * (m + 0.09), h: (m > 1.6 ? -0.25 : -0.21) + g.h / 2 - (sg > 0 ? 0.006 : 0), k: m > 1.6 ? 0.9 : 0.5 }) /* kis átfedés, hogy a két ágyazat közt ne maradjon rés */; for (let q = o.length; q < 6; q++) o.push({ ...o[o.length - 1] }); }
        else if (onB) o.push({ l: sg * 1.7, h: -0.23, k: 0.8 }, { l: sg * 2.05, h: -0.26, k: 0.9 }, { l: sg * 2.05, h: -0.5, k: 1 });
        else { add(1.68, -0.24, 0.9); add(2.62, -0.76, 1); add(3.0, -1.0, 1.05); }
        return o;
      };
      sec.push(...half(gap[0], -1).reverse(), { l: 0, h: paved ? -0.28 : -0.198, k: 0 }, ...half(gap[1], 1));
      if (paved) for (const q of sec) q.h = Math.min(q.h, -0.26);
      const n0 = (hash(L.i, Math.floor(s / 7)) % 1000) / 1000, n1 = (hash(L.i, Math.floor(s / 7) + 1) % 1000) / 1000, nz = lerp(n0, n1, (s / 7) % 1);
      rows.push(sec.map((q) => { const t = q.k, w = isNew ? 1 : yard ? 0.62 : 0.72, g = lerp(w, 1, smooth(0.2, 0.95, t)) * (0.86 + 0.24 * nz) * (isNew ? 1.12 : 0.92), warm = isNew ? 0 : lerp(0.07, 0.0, t), green = yard ? 0.06 : 0; return { v: at3(p, q.l, q.h, ox, oy, oh), c: [clamp(g * (1 + warm * 0.6), 0, 1), clamp(g * (1 - warm * 0.35 + green), 0, 1), clamp(g * (1 - warm * 1.5 - green), 0, 1)], u: q.l }; }));
    }
    const m = rows[0].length; i.b.use('trk_ballast', [0, 1e9], false); const ids: number[][] = [];
    for (let r = 0; r < rows.length; r++) {
      const R = rows[r], A = rows[Math.max(0, r - 1)], B = rows[Math.min(rows.length - 1, r + 1)], id: number[] = []; if (R.length !== m) throw new Error('ágyazat: eltérő szelvény');
      for (let k = 0; k < m; k++) { const l = R[Math.max(0, k - 1)].v, q = R[Math.min(m - 1, k + 1)].v, e = [q[0] - l[0], q[1] - l[1], q[2] - l[2]], f = [B[k].v[0] - A[k].v[0], B[k].v[1] - A[k].v[1], B[k].v[2] - A[k].v[2]]; let nx = e[1] * f[2] - e[2] * f[1], ny = e[2] * f[0] - e[0] * f[2], nz = e[0] * f[1] - e[1] * f[0]; const d = Math.hypot(nx, ny, nz); if (d < 1e-9) { nx = nz = 0; ny = 1; } else { nx /= d; ny /= d; nz /= d; } i.b.color(...R[k].c); id.push(i.b.vert(R[k].v, [nx, ny, nz], R[k].v[0] + ox % 1800, -R[k].v[2] + oy % 1800)); }
      ids.push(id);
      if (r) for (let k = 0; k + 1 < m; k++) { const a0 = ids[r - 1][k], b0 = ids[r - 1][k + 1], a1 = id[k], b1 = id[k + 1]; i.b.idx(a0, b0, a1); i.b.idx(b0, b1, a1); }
    }
  }
  i.b.color(1);
}

const M = new Matrix4();
export const frameAt = (p: TrackPoint, lat: number, up: number, ox: number, oy: number, oh: number, sx = 1, sy = 1, sz = 1): Matrix4 => {
  const s = Math.sin(p.heading), c = Math.cos(p.heading), t = p.cant / 1.505, v = at3(p, lat, up, ox, oy, oh), l = Math.hypot(1, t);
  // X = jobbra (a túlemeléssel döntve), Y = fel, Z = hátra
  return M.set((s / l) * sx, (-s * t / l) * sy, -c * sz, v[0], (t / l) * sx, (1 / l) * sy, -p.grade * sz, v[1], (c / l) * sx, (-c * t / l) * sy, s * sz, v[2], 0, 0, 0, 1);
};
/** mellékvágány a fővágány tengelyén: a közös szakaszt a fővágány rajzolja (pl. gödöllői használaton kívüli csonka) */
function overlapCuts(net: LayerInput['world']['track'], L: Line, a: number, b: number): [number, number][] {
  if (L.kind !== 'hev') return [];
  const cuts: [number, number][] = []; let start: number | null = null;
  for (let s = a; s <= b + 0.01; s += 0.5) {
    const p = L.path.at(Math.min(s, b)), d = Math.min(net.out.project(p.x, p.y, 3)?.dist ?? 9, net.in.project(p.x, p.y, 3)?.dist ?? 9), hit = d < 0.55;
    if (hit && start === null) start = s; if (!hit && start !== null) { cuts.push([start, s]); start = null; }
  }
  if (start !== null) cuts.push([start, b]); return cuts;
}
function kmOf(net: LayerInput['world']['track'], L: Line, s: number): number {
  if (L.key === 'out') return s; if (L.kind === 'main') return net.toKm('in', s);
  const p = L.path.at(s); return net.out.project(p.x, p.y, 80)?.s ?? -1;
}
function sleepers(i: LayerInput, P: Plan, L: Line, a: number, b: number): void {
  const { ox, oy, oh } = i.chunk, net = i.world.track, skip = [...(P.noSleeper.get(L.i) ?? []), ...(L.data?.shed ?? []), ...overlapCuts(net, L, a, b)], main = L.kind === 'main';
  const pan = net.crossings.flatMap((c) => { const q = L.path.project(c.x, c.y, CROSS_REACH); if (!q) return []; const half = crossHalf(c, L.path.at(q.s).heading) - 0.12; return [[q.s - half, q.s + half] as [number, number]]; });
  for (let k = Math.ceil((a - 1e-6) / SLEEPER); k * SLEEPER < b - 1e-6; k++) {
    const s = k * SLEEPER + 0.0001; if (s < L.s0 + 0.2 || s > L.s1 - 0.1 || skip.some(([x, y]) => s > x && s < y) || pan.some(([x, y]) => s > x && s < y)) continue;
    const p = L.path.at(s), km = kmOf(net, L, s), h = (hash(L.i, k) % 997) / 997, isNew = (main || L.kind === 'hev') && km > 5530 && km < 6150, conc = L.kind === 'mav' || ((main || L.kind === 'hev') && (isNew || (km > 3050 && km < 3480) || (km > 20560 && km < 21750) || (km > 23880 && km < 24240))), wood = !conc;
    const t = isNew ? 1.12 + 0.06 * h : km > 20560 && km < 21750 ? 1.02 + 0.1 * h : 0.62 + 0.3 * h; const at = frameAt(p, (h - 0.5) * (wood ? 0.07 : 0.015), 0, ox, oy, oh); i.b.inst(wood ? 'trk_slw' : 'trk_slc', at, [0, 420], wood ? [0.75 + 0.4 * h, 0.75 + 0.38 * h, 0.75 + 0.35 * h] : [t, t * (isNew ? 1 : 0.95), t * (isNew ? 0.99 : 0.87)]);
    if (L.kind !== 'mav' && L.far < 28) i.b.inst('trk_fast', at, [0, 45], [0.8 + 0.3 * h, 0.8 + 0.25 * h, 0.8 + 0.2 * h]);
  }
}

/** keresztezési csúcs: könyöksínek, vezetősínek; hosszú kitérőaljak; váltóállító szerkezet lámpával */
function switches(i: LayerInput, P: Plan): void {
  const { chunk, b, signs } = i, { ox, oy, oh } = chunk, mine = (km: number) => Math.min(P.lines[0].path.length - 1, Math.max(0, km)) >= chunk.km0! && Math.min(P.lines[0].path.length - 1, Math.max(0, km)) < chunk.km1!;
  for (const t of P.timbers) if (mine(t.km)) { const p = P.lines[t.line].path.at(t.s), h = (hash(t.line, Math.round(t.s * 10)) % 997) / 997; b.inst('trk_timber', frameAt(p, (t.a + t.b) / 2 + (h - 0.5) * 0.12, 0, ox, oy, oh, (t.b - t.a) / 2.5), [0, 420], [0.72 + 0.4 * h, 0.72 + 0.38 * h, 0.72 + 0.34 * h]); }
  P.turnouts.forEach((T, n) => {
    if (!mine(T.km)) return; const { t, parent, child, ps, cs, cdir } = T, hs = t.hand * t.dir, hc = t.hand * cdir;
    { // alátétlemezek és síncsavarok minden kitérőalj fölött, a kitérő ágán is; csúszólemezek a csúcssínek alatt
      const hsP = t.hand * t.dir;
      for (let u = 0; u < T.uEnd - 0.2; u += SLEEPER) { const p = parent.path.at(ps(u)), d = T.D(u), tone: [number, number, number] = [0.85, 0.8, 0.76];
        if (u < 5) b.with(frameAt(p, 0, 0, ox, oy, oh), () => { b.use('trk_steel', [0, 70], false).hex(0x5b5852); for (const l of [-G2, G2]) b.box(l + (hsP * d) / 2, -0.163, 0, 0.42 + d, 0.018, 0.17, 'b'); });
        else { b.inst('trk_fast', frameAt(p, 0, 0, ox, oy, oh), [0, 60], tone); if (d > 0.3) b.inst('trk_fast', frameAt(p, hsP * d, 0, ox, oy, oh), [0, 60], tone); } }
      // biztonsági határjelző: fehérre festett betongerenda a két vágány között, ahol a tengelytáv eléri a 3,5 m-t
      const far = Math.min(70, t.dir > 0 ? parent.path.length - t.s : t.s); for (let u = T.uEnd; u < far; u += 0.5) { const d = T.D(u); if (d > 11) break; if (d < 3.45) continue; const p = parent.path.at(ps(u)); b.with(frameAt({ ...p, cant: 0 }, (hsP * d) / 2, 0, ox, oy, oh), () => b.use('trk_conc', [0, 160], false).hex(0xe9e7df).box(0, -0.2, 0, 0.14, 0.17, 1.0, 'b').hex(0x1d1d1d).box(0, -0.2, 0, 0.144, 0.174, 0.16, 'b')); break; }
    }
    if (T.uX !== null) {
      const row = (L: Line, sOf: (u: number) => number, lat: (u: number) => number, u0: number, u1: number, up = 0) => { const pts: { at(x: number, y: number): V3 }[] = [], v: number[] = []; for (let u = u0; u <= u1 + 1e-6; u += (u1 - u0) / 8) { const p = L.path.at(sOf(u)), l = lat(u); pts.push({ at: (x, y) => at3(p, l + x, y + up, ox, oy, oh) }); v.push(u); } if (sOf(u1) < sOf(u0)) { pts.reverse(); v.reverse(); } b.use('trk_rail', [0, 120], false); loft(b, RAIL_LOD[1][0], pts, v); };
      const uX = T.uX, uA = T.uA, fl = (u: number, a: number, e: number) => Math.max(0, (u - a) / (e - a)) * 0.05;
      // könyöksínek: a megszakadó szál a másik szállal párhuzamosan, 48 mm-es nyomcsatornával kísérve
      row(child, cs, (u) => -hc * G2 + hc * (0.118 + fl(u, uX + 0.7, uX + 1.3)), uA, uX + 1.3); row(parent, ps, (u) => hs * G2 - hs * (0.118 + fl(u, uX + 0.7, uX + 1.3)), uA, uX + 1.3);
      // vezetősínek a külső szálaknál
      const gr = (u: number) => 0.115 + 0.05 * Math.max(0, Math.abs(u - uX) - 1.1) / 0.6; row(parent, ps, (u) => -hs * (G2 - gr(u)), uX - 1.7, uX + 1.7, 0.012); row(child, cs, (u) => hc * (G2 - gr(u)), uX - 1.7, uX + 1.7, 0.012);
      // öntött csúcs alaplemeze, a vezető- és könyöksínek távtartó tuskói
      { const q = parent.path.at(ps(uX)); b.with(frameAt(q, hs * G2, 0, ox, oy, oh), () => b.use('trk_steel', [0, 90], false).hex(0x3d342d).box(0, -0.158, 0, 0.5, 0.02, 2.5, 'b')); for (const du of [-1.2, -0.4, 0.4, 1.2]) { const e = parent.path.at(ps(uX + du)), f = child.path.at(cs(uX + du)); b.with(frameAt(e, -hs * (G2 - 0.06), 0, ox, oy, oh), () => b.use('trk_steel', [0, 60], false).hex(0x4a4038).box(0, -0.11, 0, 0.07, 0.07, 0.12)); b.with(frameAt(f, hc * (G2 - 0.06), 0, ox, oy, oh), () => b.box(0, -0.11, 0, 0.07, 0.07, 0.12)); } }
      // csúcsbetét
      const p = parent.path.at(ps(uX + 0.15)); b.with(frameAt(p, hs * G2, 0, ox, oy, oh), () => b.use('trk_rail', [0, 60], false).color(1).quad([-0.05, -0.006, 0.55], [0.05, -0.006, 0.55], [0.05, -0.006, -0.55], [-0.05, -0.006, -0.55], [0.7, 0, 0.95, 1.1]));
    }
    if (parent.kind === 'mav') return;
    // összekötő rúd a csúcssíneknél
    const p = parent.path.at(ps(0.35)); b.with(frameAt(p, 0, 0, ox, oy, oh), () => { b.use('trk_steel', [0, 120], false).hex(0x4a4038).box(0, -0.17, 0, 1.5, 0.03, 0.05).box(0, -0.17, 0.35, 1.5, 0.03, 0.05); });
    // állító: a külső, szabad oldalon
    const free = (l: number) => { const x = p.x + Math.sin(p.heading) * l, y = p.y - Math.cos(p.heading) * l; let m = 9; for (const q of P.near(x, y, 5)) m = Math.min(m, q.dist); return m; }, lat = [-hs * 2.0, hs * 2.0, -hs * 2.25, hs * 2.25].sort((x, y) => Math.min(1.85, free(y)) - Math.min(1.85, free(x)))[0]; if (free(lat) < 1.55) return;
    b.with(frameAt({ ...p, cant: 0, grade: 0 }, lat, 0, ox, oy, oh), () => {
      const g = Math.sign(lat); b.use('trk_steel', [0, 250], true).hex(0x4a4038).box(-g * (Math.abs(lat) - 0.8) / 2 - g * 0.1, -0.165, 0, Math.abs(lat) - 0.8, 0.03, 0.04);
      b.use('trk_wood', [0, 160], false).color(0.8).box(0, -0.27, 0.0, 0.5, 0.12, 0.26).box(0, -0.27, 0.6, 0.5, 0.12, 0.26);
      const electric = parent.kind === 'main' && T.km > 0 && child.far < 9 && T.km % 7 > 3.2;
      if (electric) { b.use('trk_steel', [0, 250], true).hex(0x55595a).box(0, -0.15, 0.3, 0.46, 0.3, 0.78).box(0, 0.15, 0.3, 0.38, 0.05, 0.66); }
      else { b.use('trk_steel', [0, 250], true).hex(0x1c1f20).cyl([0, -0.16, 0], [0, 0.08, 0], 0.13, 0.08, 8).cyl([0, 0.08, 0], [0, 0.4, 0], 0.045, 0.045, 8).cyl([0, 0.4, 0], [0, 0.46, 0], 0.09, 0.09, 8).tube([[g * 0.05, 0.02, 0.1], [g * 0.32, 0.05, 0.12], [g * 0.62, 0.02, 0.12]], 0.018, 5); b.hex(n % 2 ? 0xb8502c : 0xd9a520).cyl([g * 0.62, 0.04, 0.07], [g * 0.62, 0.04, 0.18], 0.13, 0.13, 14).hex(0xe9e7de).cyl([g * 0.62, 0.04, 0.066], [g * 0.62, 0.04, 0.184], 0.055, 0.055, 10);
        // lámpaszekrény: fekete, élén álló fehér csík vagy nyíl (fotó: Palotakert, 2. váltó)
        b.hex(0x15191b).box(0, 0.48, 0, 0.3, 0.34, 0.2).box(0, 0.82, 0, 0.16, 0.12, 0.14).hex(0xe9e7de); for (const z of [-1, 1]) b.at(0, 0, 0, () => { b.quad([-0.035 * 1, 0.54, 0.102], [0.035, 0.54, 0.102], [0.035, 0.77, 0.102], [-0.035, 0.77, 0.102], [0, 0, 1, 1]); signs.panel(b, `vlt${(n % 9) + 1}`, 0, 0.88, 0.072, 0.13, 0.1, (c, w, h) => { c.fillStyle = '#111'; c.fillRect(0, 0, w, h); c.fillStyle = '#eee'; c.font = `700 ${h * 0.95}px Helvetica, Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String((n % 9) + 1), w / 2, h * 0.54); }, { ppm: 300, range: [0, 60] }); b.use('trk_steel', [0, 250], true).hex(0xe9e7de); }, z > 0 ? 0 : Math.PI); }
    });
    b.color(1);
  });
}

function build(i: LayerInput): void {
  const P = planOf(i.world), k = Math.round(i.chunk.km0! / 500), here = P.lines.filter((l) => l.runs.has(k)), near = P.lines.filter((l) => l.runs.has(k) || l.runs.has(k - 1) || l.runs.has(k + 1));
  for (const L of here) for (const [s0, s1] of L.runs.get(k)!) { const a = Math.max(L.s0, s0), z = Math.min(L.s1, s1); if (z - a < 0.05) continue; for (const [x, y] of cutOut(a, z, overlapCuts(i.world.track, L, a, z))) { rails(i, P, L, x, y); ballast(i, P, L, x, y, near); sleepers(i, P, L, x, y); } }
  switches(i, P);
}
const part = (name: string, f: (i: LayerInput, P: Plan) => void): Layer => ({ name, kind: 'line', build: (i) => f(i, planOf(i.world)) });
export const trackLayers: Layer[] = [{ name: 'track', kind: 'line', build }, part('track', buildCrossings), part('track', buildBridges), part('track', buildSigns), part('track', buildCatenary)];
