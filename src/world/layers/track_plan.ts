// A pályaréteg közös terve: vágányok egységes kezelése, darabokra bontás, kitérők mértana, felsővezeték-támaszok.
// Világonként egyszer készül (lustán), determinisztikus, ezért a szomszédos darabok pontosan illeszkednek.
import type { CrossingData, OsmNode } from '../../core/types.ts';
import type { TrackPath, TrackPoint, TurnoutData, ChainData } from '../../core/track.ts';
import type { V3 } from '../../core/mesh.ts';
import { clamp } from '../../core/coords.ts';
import type { WorldContext } from '../context.ts';
import { LINE_CHUNK } from '../context.ts';

/** sínfejközép félnyomtáv, sínmagasság (48 kg/m-es profil) */
export const G2 = 0.7525, RAIL_H = 0.148, SLEEPER = 0.6;
/** az útburkolat az átjáróban a vágánytengelytől ennyi méteren belül a pályarétegé (roads.ts GAP) */
export const CROSS_GAP = 2.7;
/** átjárócsomóponttól ennyi méteren belül keressük a keresztezett vágányokat (Cinkota négy vágány) */
export const CROSS_REACH = 12;
/** átjáró félhossza a vágányon: útszélesség / |sin|, plusz ráhagyás, hogy a sínkihagyás és a burkolat egyezzen */
export function crossHalf(c: { kind: string; roadWidth?: number; roadAngle?: number }, heading: number): number {
  const w = clamp(c.roadWidth ?? (c.kind === 'road' ? 4 : 2), 1.4, 16), rel = (c.roadAngle ?? heading + Math.PI / 2) - heading, sn = Math.max(0.35, Math.abs(Math.sin(rel)));
  return w / 2 / sn + (c.kind === 'road' ? 0.95 : 0.28);
}
/** Egy útátjáró: az OSM vágányonként külön csomópontot ad, ezeket egy burkolattá vonjuk össze. */
export interface CrossSite { x: number; y: number; km: number; kind: 'road' | 'foot'; roadWidth?: number; roadAngle?: number; tags: Record<string, string>; members: CrossingData[] }
export function clusterCrossings(all: CrossingData[]): CrossSite[] {
  const used = new Set<number>(), out: CrossSite[] = [];
  for (const c of all) {
    if (used.has(c.node)) continue; const g = [c]; used.add(c.node); let grew = true;
    while (grew) { grew = false; for (const d of all) { if (used.has(d.node) || d.kind !== c.kind) continue; if (g.some((e) => { const dist = Math.hypot(d.x - e.x, d.y - e.y), dkm = Math.abs(d.km - e.km), same = d.way == null || e.way == null || d.way === e.way; return (same && dist < 12 && dkm < 7) || (dist < 6 && dkm < 3.5); })) { g.push(d); used.add(d.node); grew = true; } } }
    const n = g.length, x = g.reduce((s, q) => s + q.x, 0) / n, y = g.reduce((s, q) => s + q.y, 0) / n, km = g.reduce((s, q) => s + q.km, 0) / n;
    const wide = g.reduce((a, q) => (q.roadWidth ?? 0) > (a.roadWidth ?? 0) ? q : a, g[0]);
    out.push({ x, y, km, kind: c.kind, roadWidth: wide.roadWidth, roadAngle: wide.roadAngle ?? g.find((q) => q.roadAngle !== undefined)?.roadAngle, tags: Object.assign({}, ...g.map((q) => q.tags)), members: g });
  }
  return out;
}
export interface Line { i: number; key: 'out' | 'in' | number; kind: 'main' | 'hev' | 'mav'; path: TrackPath; data?: ChainData; box: [number, number, number, number]; /** ebben az s-tartományban él (a közös szakaszt csak a kifelé vágány rajzolja) */ s0: number; s1: number; wired: boolean; runs: Map<number, [number, number][]>; /** a fővágánytól mért távolság jellemző értéke */ far: number }
export interface Adjust { s0: number; s1: number; f(s: number): [lat: number, up: number] }
/** egy sínszál kivágásai és helyi eltolásai: kulcs = vágány, oldal (-1 bal, 1 jobb) */
export interface RailMods { cuts: [number, number][]; adj: Adjust[] }
export interface Turnout { t: TurnoutData; parent: Line; child: Line; /** a csúcstól a nyílás irányába u méterre a két tengely távolsága */ D(u: number): number; ps(u: number): number; cs(u: number): number; /** gyerek menetiránya a nyílás felé */ cdir: 1 | -1; uEnd: number; uX: number | null; uA: number; km: number }
export interface Timber { line: number; s: number; a: number; b: number; km: number }
export interface Attach { line: number; s: number; km: number; /** a munkavezeték oldalkitérése a vágánytengelytől */ lat: number; sup: number }
export interface Support { type: 'center' | 'side' | 'portal' | 'none'; line: number; s: number; km: number; /** oszlophelyek a keretben */ masts: number[]; /** karok végei: [oszlop, vágány oldalhelye, vágány magassága a kerethez képest] */ arms: { mast: number; lat: number; dh: number; st: number }[]; style: 'batten' | 'slim'; feeders: boolean }
export interface Plan { lines: Line[]; mods: Map<string, RailMods>; turnouts: Turnout[]; timbers: Timber[]; noSleeper: Map<number, [number, number][]>; supports: Support[]; attach: Map<number, Attach[]>; near(x: number, y: number, max: number, skip?: number): { line: Line; s: number; d: number; dist: number }[] }

const cache = new WeakMap<object, Plan>();
export const planOf = (w: WorldContext): Plan => { let p = cache.get(w.track); if (!p) cache.set(w.track, (p = makePlan(w))); return p; };
export const railKey = (line: number, side: number): string => `${line}|${side}`;
/** pont a vágány keresztmetszetében, túlemeléssel döntve: lat jobbra, up a sínkorona felett */
export const at3 = (p: TrackPoint, lat: number, up: number, ox: number, oy: number, oh: number): V3 => [p.x + Math.sin(p.heading) * lat - ox, p.h + up + (p.cant * lat) / 1.505 - oh, -(p.y - Math.cos(p.heading) * lat - oy)];

function makePlan(w: WorldContext): Plan {
  const net = w.track, N = Math.ceil(net.out.length / LINE_CHUNK), lines: Line[] = [];
  const box = (p: TrackPath): Line['box'] => { const b: Line['box'] = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < p.data.x.length; i += 4) { b[0] = Math.min(b[0], p.data.x[i]); b[1] = Math.min(b[1], p.data.y[i]); b[2] = Math.max(b[2], p.data.x[i]); b[3] = Math.max(b[3], p.data.y[i]); } return b; };
  const kmOf = (x: number, y: number) => net.out.project(x, y, 90)?.s ?? net.out.project(x, y, 1800)?.s ?? 0, chunkOf = (km: number) => clamp(Math.floor(km / LINE_CHUNK), 0, N - 1);
  const add = (key: Line['key'], kind: Line['kind'], path: TrackPath, wired: boolean, data?: ChainData) => {
    const L: Line = { i: lines.length, key, kind, path, data, box: box(path), s0: 0, s1: path.length, wired, runs: new Map(), far: 0 };
    if (key === 'in') for (const t of net.turnouts) if (t.child === 'in') { const p = net.out.at(t.s), s = path.project(p.x, p.y, 5)!.s; if (t.atStart) L.s0 = s; else L.s1 = s; }
    lines.push(L); return L;
  };
  add('out', 'main', net.out, true); add('in', 'main', net.in, true); for (const c of net.chains) add(c.index, c.data.kind, c.path, c.data.electrified && c.data.kind === 'hev', c.data);
  for (const L of lines) {
    if (L.key === 'out') { for (let i = 0; i < N; i++) L.runs.set(i, [[i * LINE_CHUNK, Math.min(net.out.length, (i + 1) * LINE_CHUNK)]]); continue; }
    // darabhatárok felezéssel: a szomszédos darabok ugyanazt az s értéket kapják
    const st = 10, n = Math.max(1, Math.ceil((L.s1 - L.s0) / st)), c = (s: number) => { const p = L.path.at(s); return chunkOf(L.key === 'in' ? net.toKm('in', s) : kmOf(p.x, p.y)); }; let a = L.s0, ca = c(a), far = 0;
    const put = (k: number, r: [number, number]) => { const l = L.runs.get(k); if (l) l.push(r); else L.runs.set(k, [r]); };
    for (let i = 1; i <= n; i++) { const s = L.s0 + ((L.s1 - L.s0) * i) / n, cs = c(s); if (cs !== ca) { let lo = L.s0 + ((L.s1 - L.s0) * (i - 1)) / n, hi = s; for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (c(m) === ca) lo = m; else hi = m; } put(ca, [a, hi]); a = hi; ca = cs; } if (i % 3 === 0) { const p = L.path.at(s); far += 3 * Math.min(200, net.out.project(p.x, p.y, 200)?.dist ?? 200); } }
    put(ca, [a, L.s1]); L.far = far / n;
  }
  const near: Plan['near'] = (x, y, max, skip) => { const o: ReturnType<Plan['near']> = []; for (const L of lines) { if (L.i === skip || x < L.box[0] - max || x > L.box[2] + max || y < L.box[1] - max || y > L.box[3] + max) continue; const q = L.path.project(x, y, max); if (q && q.s >= L.s0 - 0.01 && q.s <= L.s1 + 0.01) o.push({ line: L, ...q }); } return o; };
  const mastGap = (x: number, y: number) => { let m = 9; for (const q of near(x, y, 5)) m = Math.min(m, q.dist); return m; };
  /** a pont egy átjáró útsávjában áll (az út tengelyétől mérve, ferde átjárónál is) */
  const onDeck = (x: number, y: number) => net.crossings.some((c) => { const dx = x - c.x, dy = y - c.y; if (dx * dx + dy * dy > 230) return false; const a = c.roadAngle; if (a === undefined) return Math.hypot(dx, dy) < (c.roadWidth ?? 2) / 2 + 1; return Math.abs(-Math.sin(a) * dx + Math.cos(a) * dy) < (c.roadWidth ?? 2) / 2 + (c.kind === 'road' ? 1.1 : 0.5); });
  const pickLat = (p: { x: number; y: number; heading: number }, cands: number[]) => cands.find((d) => { const x = p.x + Math.sin(p.heading) * d, y = p.y - Math.cos(p.heading) * d; return mastGap(x, y) >= 1.62 && !onDeck(x, y); });
  const LAT_MAST = [-2.35, 2.35, -2.7, 2.7, -3.15, 3.15, -3.6, 3.6, -4.1, 4.1, -4.6, 4.6, -5.2, 5.2, -5.8, 5.8];

  // --- kitérők
  const mods: Plan['mods'] = new Map(), mod = (l: number, side: number): RailMods => { const k = railKey(l, side); let m = mods.get(k); if (!m) mods.set(k, (m = { cuts: [], adj: [] })); return m; };
  const noSleeper: Plan['noSleeper'] = new Map(), block = (l: number, a: number, b: number) => { const q = noSleeper.get(l), r: [number, number] = [Math.min(a, b), Math.max(a, b)]; if (q) q.push(r); else noSleeper.set(l, [r]); };
  const byKey = new Map(lines.map((l) => [l.key, l])), turnouts: Turnout[] = [], timbers: Timber[] = [];
  for (const t of net.turnouts) {
    const parent = byKey.get(t.parent)!, child = byKey.get(t.child)!, ps = (u: number) => clamp(t.s + t.dir * u, 0, parent.path.length), cdir = (t.atStart ? 1 : -1) as 1 | -1, c0 = t.child === 'in' ? (t.atStart ? child.s0 : child.s1) : t.atStart ? 0 : child.path.length;
    const D = (u: number) => { const p = parent.path.at(ps(u)); return child.path.project(p.x, p.y, 12)?.dist ?? 12; }, cs = (u: number) => { const p = parent.path.at(ps(u)); return child.path.project(p.x, p.y, 12)?.s ?? c0; };
    const max = Math.min(70, child.s1 - child.s0, t.dir > 0 ? parent.path.length - t.s : t.s); let uEnd = max, uX: number | null = null, uA = 0; for (let u = 0; u <= max; u += 0.25) { const d = D(u); if (!uA && d > 1.505 - 0.118) uA = u; if (uX === null && d > 1.505) uX = u; if (d > 2.3) { uEnd = u; break; } }
    const p = net.out.project(t.x, t.y, 400), T: Turnout = { t, parent, child, D, ps, cs, cdir, uEnd, uX, uA, km: p?.s ?? 0 }; turnouts.push(T);
    const iv = (l: Line, f: (u: number) => number, a: number, b: number): [number, number] => { const x = f(a), y = f(b); void l; return x < y ? [x, y] : [y, x]; };
    if (uX !== null) { const a = uA, b = uX + 0.35; mod(parent.i, t.hand * t.dir).cuts.push(iv(parent, ps, a, b)); mod(child.i, -t.hand * cdir).cuts.push(iv(child, cs, a, b)); }
    // csúcssín: a kitérő szál a csúcsnál nyitva áll, és a főszál felé záródik; a rásimuló tősín 2–4 mm-rel lejjebb, hogy ne villogjon
    let uB = 3; for (let u = 1; u < Math.min(uEnd, 14); u += 0.25) if (D(u) > 0.16) { uB = Math.max(3, u); break; }
    { const [a, b] = iv(child, cs, 0, uB); mod(child.i, -t.hand * cdir).adj.push({ s0: a, s1: b, f: (s) => { const u = Math.abs(s - c0), k = clamp(1 - u / uB, 0, 1); return [t.hand * cdir * 0.105 * k, -0.012 * k]; } }); mod(child.i, t.hand * cdir).adj.push({ s0: a, s1: b, f: () => [0, -0.004] }); }
    block(parent.i, ps(-0.5), ps(uEnd)); block(child.i, c0 - cdir * 0.5, cs(uEnd));
    if (parent.kind !== 'mav') for (let u = -0.3; u < uEnd - 0.2; u += SLEEPER) { const s = ps(u), hs = t.hand * t.dir, d = u > 0 ? D(u) : 0, a = Math.min(-1.25, hs * d - 1.25), b = Math.max(1.25, hs * d + 1.25), had = timbers.find((q) => q.line === parent.i && Math.abs(q.s - s) < 0.45); if (had) { had.a = Math.min(had.a, a); had.b = Math.max(had.b, b); } else { const q = parent.path.at(s); timbers.push({ line: parent.i, s, a, b, km: kmOf(q.x, q.y) }); } }
  }

  // --- felsővezeték-támaszok
  const supports: Support[] = [], attach: Plan['attach'] = new Map();
  const cross = (km: number, reach: number) => { const p = net.out.at(km), sx = Math.sin(p.heading), cx = -Math.cos(p.heading), o: { line: Line; s: number; lat: number; dh: number }[] = []; for (const L of lines) { if (!L.wired || p.x < L.box[0] - reach || p.x > L.box[2] + reach || p.y < L.box[1] - reach || p.y > L.box[3] + reach) continue; let q = L.path.project(p.x, p.y, reach + 4); if (!q) continue; for (let k = 0; k < 3; k++) { const e = L.path.at(q!.s), al = (e.x - p.x) * Math.cos(p.heading) + (e.y - p.y) * Math.sin(p.heading), c = Math.cos(e.heading - p.heading); q = { ...q!, s: q!.s - al / (Math.abs(c) < 0.3 ? 1 : c) }; } if (q.s < L.s0 || q.s > L.s1) continue; const e = L.path.at(q.s), al = (e.x - p.x) * Math.cos(p.heading) + (e.y - p.y) * Math.sin(p.heading); if (Math.abs(al) > 0.5) continue; const lat = (e.x - p.x) * sx + (e.y - p.y) * cx; if (Math.abs(lat) <= reach) o.push({ line: L, s: q.s, lat, dh: e.h - p.h }); } return o.sort((a, b) => a.lat - b.lat); };
  const clear = (km: number, lat: number) => { const p = net.out.at(km), x = p.x + Math.sin(p.heading) * lat, y = p.y - Math.cos(p.heading) * lat; let m = 9; for (const q of near(x, y, 6)) m = Math.min(m, q.dist); return m; };
  const bad = net.crossings.map((c) => [c.km, (c.roadWidth ?? 2) / 2 + 1.6]), deckAt = (km: number, lat: number) => { const p = net.out.at(km); return onDeck(p.x + Math.sin(p.heading) * lat, p.y - Math.cos(p.heading) * lat); }, onCross = (km: number) => bad.some(([k, r]) => Math.abs(k - km) < r) || (() => { const l = cross(km, 9).filter((q) => q.line.kind === 'main').map((q) => q.lat); if (!l.length) return false; const a = Math.min(...l), b = Math.max(...l); return [(a + b) / 2, a - 2.5, a - 3.1, b + 2.5, b + 3.1].some((t) => deckAt(km, t)); })();
  const bridges = net.out.data.structures.filter((q) => q.kind === 'bridge' && q.s1 - q.s0 > 30), onBridge = (km: number) => bridges.some((b) => km > b.s0 - 12 && km < b.s1 + 12), over = (km: number) => Math.abs(km - 1481) < 14 || Math.abs(km - 9556) < 13;
  // keretállásos szakaszok (B: Sashalom, Mátyásföld repülőtér, Cinkota, Kistarcsa, Kerepes, Mogyoród fotói)
  const portalZone = (km: number) => [[3195, 3335], [4385, 4530], [6060, 6650], [10600, 10790], [11780, 11960], [16880, 17120], [23950, 24480]].some(([a, b]) => km > a && km < b);
  const curv = (km: number) => { let k = 0; for (let d = -20; d <= 60; d += 10) k = Math.max(k, Math.abs(net.out.curvature(clamp(km + d, 0, net.out.length), 12))); return k; };
  const span = (km: number) => clamp(Math.sqrt((8 * 0.5) / Math.max(1e-5, curv(km))), 21, 50);
  let flip = 1; const stag = (L: Line, s: number) => { const k = L.path.curvature(s, 12); flip = -flip; return Math.abs(k) > 1 / 1500 ? Math.sign(k) * Math.min(0.28, 0.06 + 28 * Math.abs(k)) : 0.18 * flip; };
  const place = (S: Omit<Support, 'arms'>, on: { mast: number; q: ReturnType<typeof cross>[number] }[]) => { const id = supports.length, arms: Support['arms'] = []; for (const { mast, q } of on) { const st = stag(q.line, q.s), l = attach.get(q.line.i) ?? []; if (l.some((e) => Math.abs(e.s - q.s) < 8)) continue; l.push({ line: q.line.i, s: q.s, km: S.km, lat: st, sup: id }); attach.set(q.line.i, l); arms.push({ mast, lat: q.lat, dh: q.dh, st }); } if (arms.length || S.type === 'portal') supports.push({ ...S, arms }); };
  /** szabványos támasz a kilométerponton: két vágány közt középoszlop, keretállás vagy szélső oszlopok */
  const standard = (km0: number) => {
    let km = km0; for (const d of [0, 2, -2, 4, -4, 6, -6, 8, -8, 10, -10, 13, -13, 16, -16]) { const k = km0 + d; if (k < 2 || k > net.out.length - 2 || onCross(k) || over(k)) continue; const c = cross(k, 9).filter((q) => q.line.kind === 'main'); if (c.length === 2 && !portalZone(k) && clear(k, (c[0].lat + c[1].lat) / 2) < 1.62) continue; km = k; break; }
    const all = cross(km, 24), mains = all.filter((q) => q.line.kind === 'main'), base = { line: 0, s: km, km, style: (onBridge(km) ? 'slim' : 'batten') as Support['style'], feeders: true };
    const portal = () => { const g = all.filter((q) => { const lo = Math.min(...mains.map((m) => m.lat)), hi = Math.max(...mains.map((m) => m.lat)); return q.lat > lo - 14 && q.lat < hi + 14; }); let a = g[0].lat - 3.1, b = g[g.length - 1].lat + 3.1; for (let k = 0; k < 8 && clear(km, a) < 2.3; k++) a -= 0.7; for (let k = 0; k < 8 && clear(km, b) < 2.3; k++) b += 0.7; place({ ...base, type: 'portal', masts: [a, b] }, all.filter((q) => q.lat > a && q.lat < b).map((q) => ({ mast: -1, q }))); };
    const sides = () => { for (const m of mains) { const o = m.lat <= 0.01 ? -1 : 1, lat = [m.lat + o * 2.5, m.lat - o * 2.5, m.lat + o * 3.2].find((l) => clear(km, l) > 2.1) ?? m.lat + o * 3.6; place({ ...base, type: 'side', masts: [lat], feeders: o < 0 }, [{ mast: 0, q: m }]); } };
    if (portalZone(km)) return portal(); if (onBridge(km)) return sides();
    if (mains.length === 2) { const D = mains[1].lat - mains[0].lat, mid = (mains[0].lat + mains[1].lat) / 2; if (D > 3.4 && D < 6.4 && clear(km, mid) > 1.62) return place({ ...base, type: 'center', masts: [mid] }, mains.map((q) => ({ mast: 0, q }))); return D < 6.4 ? portal() : sides(); }
    sides();
  };
  // OSM-ben felmért oszlopok (A)
  const osm = w.osm.file.nodes.filter((q: OsmNode) => q.t.power === 'catenary_mast').map((q) => { const e = net.out.project(q.x, q.y, 26); if (!e) return null; const d = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6].find((d) => !deckAt(e.s + d, e.d)) ?? 0; /* az úttestre eső oszlop az út szélére kerül */ return { km: e.s + d, lat: e.d }; }).filter((q): q is { km: number; lat: number } => !!q && q.km > 1 && q.km < net.out.length - 1).sort((a, b) => a.km - b.km), used = new Set<number>(), fixed: number[] = [];
  osm.forEach((m, i) => {
    if (used.has(i)) return; used.add(i); const c = cross(m.km, 24), j = osm.findIndex((q, k) => k > i && !used.has(k) && Math.abs(q.km - m.km) < 4 && Math.abs(q.lat - m.lat) > 6 && c.some((t) => t.lat > Math.min(q.lat, m.lat) + 1.2 && t.lat < Math.max(q.lat, m.lat) - 1.2) && Math.abs(q.lat - m.lat) < 26), base = { line: 0, s: m.km, km: m.km, style: 'batten' as const, feeders: true };
    if (j >= 0) { used.add(j); const fr = (l: number) => [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.8, -0.8, 1, -1, 1.3, -1.3].map((d) => l + d).find((l2) => clear(m.km, l2) > 1.75) ?? l, a = fr(Math.min(m.lat, osm[j].lat)), b = fr(Math.max(m.lat, osm[j].lat)), t = c.filter((q) => q.lat > a && q.lat < b); if (t.some((q) => q.line.i === 0)) fixed.push(m.km); place({ ...base, type: 'portal', masts: [a, b] }, t.map((q) => ({ mast: -1, q }))); return; }
    const l = c.filter((q) => q.lat < m.lat && m.lat - q.lat < 6.5).pop(), r = c.find((q) => q.lat > m.lat && q.lat - m.lat < 6.5), on = [l, r].filter((q): q is NonNullable<typeof q> => !!q); if (!on.length || on.some((q) => Math.abs(q.lat - m.lat) < 1.4)) return; if (on.some((q) => q.line.i === 0)) fixed.push(m.km); place({ ...base, type: on.length > 1 ? 'center' : 'side', masts: [m.lat] }, on.map((q) => ({ mast: 0, q })));
  });
  const fx = [...new Set(fixed)].sort((a, b) => a - b); let cur = 6; standard(cur); for (const f of [...fx.filter((q) => q > 12), net.out.length - 4]) { const pos: number[] = []; let p = cur; while (f - p > span(p) * 1.18) { p += span(p); pos.push(p); } const k = pos.length ? (f - cur) / (Math.max(pos[pos.length - 1] + span(pos[pos.length - 1]), f) - cur) : 1; for (const q of pos) standard(cur + (q - cur) * Math.min(1, k)); cur = f; } standard(net.out.length - 4);
  // a befelé vágány és a mellékvágányok hézagai: saját szélső oszlopok
  for (const L of lines) {
    if (!L.wired || L.key === 'out') continue; const inShed = (s: number) => L.data?.shed.some(([a, b]) => s > a - 1 && s < b + 1);
    for (let pass = 0; pass < 2; pass++) { const l = (attach.get(L.i) ?? []).map((q) => q.s).sort((a, b) => a - b), ends = [L.s0 + 1, ...l, L.s1 - 1]; for (let i = 0; i + 1 < ends.length; i++) { const g = ends[i + 1] - ends[i], n = Math.ceil(g / 46), first = i === 0, last = i === ends.length - 2; for (let k = first ? 0 : 1; k < n + (last ? 1 : 0); k++) { const s = ends[i] + (g * k) / Math.max(1, n); if (l.some((q) => Math.abs(q - s) < 14) || inShed(s)) continue;
      const p = L.path.at(s), km = L.key === 'in' ? net.toKm('in', s) : kmOf(p.x, p.y); if (over(km) && L.key === 'in') continue; const lat = pickLat(p, LAT_MAST);
      if (lat === undefined) continue;
      place({ line: L.i, s, km, type: 'side', masts: [lat], style: 'batten', feeders: false }, [{ mast: 0, q: { line: L, s, lat: 0, dh: 0 } }]); } } }
  }
  // horgony a villamosított vágány szabad végén: a vezeték ne a semmiben végződjön (C: Cinkota vakvágányai, végállomások)
  const anchorAt = (L: Line, s: number) => {
    const list = attach.get(L.i) ?? [];
    const held = list.find((e) => Math.abs(e.s - s) < 3.2), heldMast = held ? supports[held.sup] : undefined;
    // a fővonali keretállás nem horgony: a vakvágány végén saját oszlop kell
    if (heldMast?.masts.length && heldMast.line === L.i) return;
    if (L.data?.shed.some(([a, b]) => s > a - 1 && s < b + 1)) return;
    const tryAt = (ss: number) => { const p = L.path.at(ss), lat = pickLat(p, LAT_MAST); return lat === undefined ? null : { p, lat, ss }; };
    const hit = tryAt(s) ?? tryAt(s < (L.s0 + L.s1) / 2 ? Math.min(L.s1 - 1.2, s + 2.6) : Math.max(L.s0 + 1.2, s - 2.6));
    if (!hit) return;
    const km = L.key === 'in' ? net.toKm('in', hit.ss) : L.key === 'out' ? hit.ss : kmOf(hit.p.x, hit.p.y);
    if (over(km) && L.kind === 'main') return;
    const id = supports.length, st = 0;
    supports.push({ type: 'side', line: L.i, s: hit.ss, km, masts: [hit.lat], arms: [{ mast: 0, lat: 0, dh: 0, st }], style: 'batten', feeders: false });
    list.push({ line: L.i, s: hit.ss, km, lat: st, sup: id }); attach.set(L.i, list);
  };
  for (const L of lines) {
    if (!L.wired) continue;
    anchorAt(L, L.s0 + 1.3);
    anchorAt(L, L.s1 - 1.3);
  }
  for (const l of attach.values()) l.sort((a, b) => a.s - b.s);
  return { lines, mods, turnouts, timbers, noSleeper, supports, attach, near };
}
