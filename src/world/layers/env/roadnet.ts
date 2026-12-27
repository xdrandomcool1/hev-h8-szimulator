// Úthálózat: szélesség, burkolat, magasság. A burkolat magassága a hely függvénye (Env.base) + a hidak és aluljárók rámpája az úthálózaton,
// ezért a csomópontokban minden út pontosan összeér, a terep pedig (Env.surf) az úthoz igazodik.
import type { OsmWay } from '../../../core/types.ts';
import { clamp, smooth } from '../../../core/coords.ts';
import { bridgeDepth, FORMATION_W, SLOPE } from '../../ground.ts';
import type { WorldContext } from '../../context.ts';
import type { TrackPath } from '../../../core/track.ts';
import type { TexName } from './tex.ts';
import { Grid } from './geo.ts';

export interface RoadClass { w: number; /** rang: a magasabb fut fölül a csomópontban */ rank: number; tex: TexName; car: boolean; /** legnagyobb rámpahajlás */ g: number }
const K = (w: number, rank: number, tex: TexName, car: boolean, g: number): RoadClass => ({ w, rank, tex, car, g });
const CLS: Record<string, RoadClass> = {
  motorway: K(11, 12, 'asphalt', true, 0.03), trunk: K(11, 11, 'asphalt', true, 0.035), primary: K(7.5, 10, 'asphalt', true, 0.05), secondary: K(7, 9, 'asphalt', true, 0.06), tertiary: K(6.5, 8, 'asphaltOld', true, 0.07),
  motorway_link: K(5.5, 7, 'asphalt', true, 0.05), trunk_link: K(5.5, 7, 'asphalt', true, 0.05), primary_link: K(5, 7, 'asphalt', true, 0.05), secondary_link: K(5, 7, 'asphalt', true, 0.05), tertiary_link: K(4.5, 7, 'asphalt', true, 0.05),
  unclassified: K(5.2, 6, 'asphaltOld', true, 0.07), residential: K(5.2, 5, 'asphaltOld', true, 0.08), living_street: K(4.5, 5, 'asphaltOld', true, 0.08), service: K(3.6, 4, 'asphaltOld', true, 0.08), pedestrian: K(4, 3, 'paver', false, 0.08),
  track: K(2.6, 1, 'dirt', false, 0.1), cycleway: K(2.4, 2, 'asphaltOld', false, 0.08), footway: K(1.7, 1, 'asphaltOld', false, 0.1), path: K(1.1, 0, 'dirt', false, 0.15), steps: K(2.2, 1, 'concrete', false, 0.5), bridleway: K(1.5, 0, 'dirt', false, 0.15),
};
const SURF: Record<string, TexName> = { asphalt: 'asphaltOld', paving_stones: 'paver', concrete: 'slabs', 'concrete:plates': 'slabs', 'concrete:lanes': 'slabs', sett: 'sett', cobblestone: 'sett', gravel: 'gravel', fine_gravel: 'gravel', compacted: 'gravel', pebblestone: 'gravel', dirt: 'dirt', ground: 'dirt', unpaved: 'dirt', grass: 'dirt', sand: 'sand', tartan: 'redPath', clay: 'clay', grass_paver: 'paver', wood: 'wood' };
export interface Road {
  way: OsmWay; c: RoadClass; hw: number; tex: TexName; bridge: boolean; tunnel: boolean; lanes: number; oneway: boolean; kerb: boolean; walkL: number; walkR: number;
  /** pontok (legfeljebb 8 m-enként), burkolatmagasság, út menti hossz; v: eredeti csúcs-e */
  x: number[]; y: number[]; h: number[]; s: number[]; v: number[];
  /** az eredeti csúcs (v ≥ 0) csomópontja */ nodes: RNode[];
  /** oldalanként a csomóponti lekerekítés miatt kihagyandó hossz: [s, hossz] */ trimL: [number, number][]; trimR: [number, number][];
}
export interface RNode { x: number; y: number; arms: { road: Road; i: number }[]; /** rámpa: érték és forrásnagyság, fel (p) és le (n) */ p: number; po: number; n: number; no: number }
export interface RSeg { road: Road; x: number; y: number; dx: number; dy: number; l2: number; h0: number; h1: number; hw: number; /** átjáró közelében a híd- és aluljárórámpa eltolása a két végen */ o?: [number, number] }
export interface Crossing { x: number; y: number; road: Road; s: number }
interface Env0 { world: WorldContext; dTrack(x: number, y: number, max?: number, main?: boolean): number }
/** a burkolat felső síkja a sínkorona alatt az átjárókban */
export const DECK_DROP = 0.014;

const segDist = (x: number, y: number, ax: number, ay: number, bx: number, by: number): number => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(x - ax - dx * t, y - ay - dy * t); };

export class RoadNet {
  readonly roads: Road[] = []; readonly nodes = new Map<string, RNode>(); readonly seg = new Grid<RSeg>(24); readonly cross: Crossing[] = []; private crossGrid = new Grid<Crossing>(50); private decks = new Grid<{ x: number; y: number }>(50); private lines: { path: TrackPath; b: [number, number, number, number] }[] = []; private env: Env0;
  constructor(env: Env0) {
    this.env = env; const { world } = env;
    for (const c of world.track.crossings) this.decks.add(c, c.x - 46, c.y - 46, c.x + 46, c.y + 46);
    for (const path of [world.track.out, world.track.in, ...world.track.chains.map((c) => c.path)]) { const b: [number, number, number, number] = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < path.data.x.length; i++) { b[0] = Math.min(b[0], path.data.x[i]); b[1] = Math.min(b[1], path.data.y[i]); b[2] = Math.max(b[2], path.data.x[i]); b[3] = Math.max(b[3], path.data.y[i]); } this.lines.push({ path, b }); }
    const q0 = world.track.out.at(117), own = (w: OsmWay) => !!w.t.bridge && (w.t.highway === 'footway' || w.t.highway === 'steps') && Math.hypot(w.p[0] - q0.x, w.p[1] - q0.y) < 60; // az örsi gyaloghidat a megálló modellje (s00) építi
    for (const w of world.osm.file.ways) { if (own(w)) continue; const r = this.parse(w); if (r) this.roads.push(r); }
    this.sources(); this.heights();
    for (const r of this.roads) if (!r.bridge && !r.tunnel) for (let i = 0; i < r.x.length - 1; i++) { const dx = r.x[i + 1] - r.x[i], dy = r.y[i + 1] - r.y[i], q: RSeg = { road: r, x: r.x[i], y: r.y[i], dx, dy, l2: dx * dx + dy * dy || 1, h0: r.h[i], h1: r.h[i + 1], hw: r.hw, o: this.ramp(r.x[i], r.y[i]) || this.ramp(r.x[i + 1], r.y[i + 1]) ? [r.h[i] - this.base(r.x[i], r.y[i]), r.h[i + 1] - this.base(r.x[i + 1], r.y[i + 1])] : undefined }, o = Math.max(Math.abs(r.h[i] - this.base(r.x[i], r.y[i])), Math.abs(r.h[i + 1] - this.base(r.x[i + 1], r.y[i + 1]))), m = r.hw + 4 + o * 2.2; this.seg.add(q, Math.min(q.x, q.x + dx) - m, Math.min(q.y, q.y + dy) - m, Math.max(q.x, q.x + dx) + m, Math.max(q.y, q.y + dy) + m); }
  }
  private node(x: number, y: number): RNode { const k = `${x}|${y}`; let n = this.nodes.get(k); if (!n) this.nodes.set(k, (n = { x, y, arms: [], p: 0, po: 1, n: 0, no: 1 })); return n; }
  private parse(w: OsmWay): Road | null {
    const t = w.t, c = CLS[t.highway]; if (!c || w.p.length < 4 || t.area === 'yes' || t.indoor === 'yes' || t['proposed']) return null;
    const oneway = t.oneway === 'yes' || t.highway === 'motorway' || t.junction === 'roundabout', num = (v?: string) => { const q = parseFloat(v ?? ''); return q > 0.5 && q < 30 ? q : 0; };
    let lanes = num(t.lanes) || (c.car && c.rank >= 8 && c.rank !== 7 ? 2 : 1), W = num(t.width);
    if (!W) { if (num(t.lanes) && c.rank >= 5) { W = lanes * (c.rank >= 11 ? 3.6 : c.rank >= 8 ? 3.25 : 2.9) + (c.rank >= 11 ? 2.6 : lanes === 1 ? 1 : 0.3); } else W = c.w; if (t.highway === 'service') W = t.service === 'parking_aisle' ? 5 : t.service === 'driveway' ? 2.8 : 3.8; if (t.footway === 'crossing') W = 3; if (t.highway === 'track' && t.surface === 'asphalt') W = 3; }
    if (!num(t.lanes)) lanes = c.rank >= 8 ? (oneway ? Math.max(1, Math.round(W / 3.4)) : 2) : 1;
    const main = c.rank >= 8, sw = t.sidewalk, both = sw === 'both' || t['sidewalk:both'] === 'yes', L = both || sw === 'left' || t['sidewalk:left'] === 'yes', R = both || sw === 'right' || t['sidewalk:right'] === 'yes';
    const s = t.surface, tex: TexName = t.highway === 'steps' ? 'concrete' : s ? (s === 'asphalt' && c.rank >= 7 ? 'asphalt' : SURF[s] ?? c.tex) : c.tex;
    const r: Road = { way: w, c, hw: W / 2, tex, bridge: !!t.bridge && t.bridge !== 'no', tunnel: t.tunnel === 'yes' || t.tunnel === 'culvert' || (t.covered === 'yes' && +(t.layer ?? 0) < 0), lanes, oneway, kerb: c.car && c.rank >= 5 && c.rank < 11 && (main || L || R), walkL: L ? 1.6 : 0, walkR: R ? 1.6 : 0, x: [], y: [], h: [], s: [], v: [], nodes: [], trimL: [], trimR: [] };
    // vágánykeresztezés: a metszéspont saját csúcs lesz
    const net = this.env.world.track, P: [number, number][] = []; for (let i = 0; i < w.p.length; i += 2) { const q = P[P.length - 1]; if (!q || q[0] !== w.p[i] || q[1] !== w.p[i + 1]) P.push([w.p[i], w.p[i + 1]]); }
    if (P.length < 2) return null;
    const bx = [Math.min(...P.map((p) => p[0])), Math.min(...P.map((p) => p[1])), Math.max(...P.map((p) => p[0])), Math.max(...P.map((p) => p[1]))];
    for (const { path: tr, b: tb } of this.lines) { const side = tr !== net.out && tr !== net.in; if (bx[0] > tb[2] + 3 || bx[2] < tb[0] - 3 || bx[1] > tb[3] + 3 || bx[3] < tb[1] - 3 || (side && (r.bridge || r.tunnel))) continue; for (let i = 0; i < P.length - 1; i++) {
      const [a, b] = [P[i], P[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), A = tr.project(a[0], a[1], L + 2); if (!A || A.dist > L) continue; const B = tr.project(b[0], b[1], L + 60); if (!B || A.d * B.d >= 0 || Math.abs(A.s - B.s) > L * 1.6 + 5) continue;
      let lo = 0, hi = 1; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2, q = tr.project(a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, L + 60); if (q && q.d * A.d > 0) lo = m; else hi = m; }
      const x = Math.round((a[0] + (b[0] - a[0]) * lo) * 100) / 100, y = Math.round((a[1] + (b[1] - a[1]) * lo) * 100) / 100, e = tr.project(x, y, 50); if (!e || e.s < 0.5 || e.s > tr.length - 0.5 || e.dist > 1) continue; if (side && (!this.deck(x, y) || this.hits.some((h) => h.road === r && Math.hypot(h.x - x, h.y - y) < 0.6))) continue; // mellékvágány: csak kiépített átjáróban
      if (Math.hypot(x - a[0], y - a[1]) > 0.02 && Math.hypot(x - b[0], y - b[1]) > 0.02) { P.splice(i + 1, 0, [x, y]); i++; }
      const br = tr.data.structures.find((q) => q.kind === 'bridge' && e.s > q.s0 - 10 && e.s < q.s1 + 10); this.hits.push({ road: r, x, y, h: tr.at(e.s).h, depth: br ? bridgeDepth(br.s1 - br.s0) : 0, s: side ? (net.out.project(x, y, 400)?.s ?? 0) : tr.id === 'out' ? e.s : net.toKm('in', e.s) });
    } }
    let s0 = 0;
    P.forEach((p, i) => {
      if (i) { const q = P[i - 1], L = Math.hypot(p[0] - q[0], p[1] - q[1]), mid = this.toDeck(q[0], q[1], p[0], p[1]), n = Math.max(1, Math.ceil(L / (mid < 34 ? 2 : 8))); for (let k = 1; k < n; k++) { r.x.push(q[0] + ((p[0] - q[0]) * k) / n); r.y.push(q[1] + ((p[1] - q[1]) * k) / n); r.s.push(s0 + (L * k) / n); r.v.push(-1); } s0 += L; }
      r.x.push(p[0]); r.y.push(p[1]); r.s.push(s0); r.v.push(i); const nd = this.node(p[0], p[1]); nd.arms.push({ road: r, i: r.x.length - 1 }); r.nodes.push(nd);
    });
    return r;
  }
  private hits: { road: Road; x: number; y: number; h: number; depth: number; s: number }[] = [];
  /** az út magassága a híd- és aluljárórámpák nélkül; átjárónál a sínkoronára fut ki */
  base(x: number, y: number): number {
    const h = this.env.world.ground.raw(x, y); let near = Infinity; for (const c of this.crossGrid.at(x, y)) near = Math.min(near, Math.hypot(c.x - x, c.y - y)); if (near > 46) return h;
    const c = this.crown(x, y); if (!c) return h;
    return h + (c.h - DECK_DROP - h) * smooth(24, 4.2, c.d) * smooth(46, 16, near);
  }
  /** a sínkoronák közös felülete: vágányonként a túlemeléssel döntött sík, a vágányok között átmenettel; d: távolság a legközelebbi tengelytől */
  private crown(x: number, y: number): { h: number; d: number } | null {
    let sw = 0, sh = 0, d = 1e9;
    for (const { path, b } of this.lines) {
      if (x < b[0] - 26 || x > b[2] + 26 || y < b[1] - 26 || y > b[3] + 26) continue; const q = path.project(x, y, 26); if (!q) continue;
      const p = path.at(q.s), w = 1 / (Math.max(0, q.dist - 0.95) + 0.03) ** 2; sw += w; sh += w * (p.h + (p.cant * clamp(q.d, -1.4, 1.4)) / 1.505); if (q.dist < d) d = q.dist;
    }
    return sw ? { h: sh / sw, d } : null;
  }
  /** szakasz távolsága a legközelebbi átjárótól (46 m-ig) */
  private toDeck(ax: number, ay: number, bx: number, by: number): number { let m = 99; for (const c of this.decks.in(Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by))) m = Math.min(m, segDist(c.x, c.y, ax, ay, bx, by)); return m; }
  /** átjáró 40 m-en belül: itt a burkolat és a terep pontonként a base() felületét követi, nem a szakaszvégek közti egyenest */
  ramp(x: number, y: number): boolean { for (const c of this.crossGrid.at(x, y)) if ((c.x - x) ** 2 + (c.y - y) ** 2 < 1600) return true; return false; }
  /** kiépített átjáró 14 m-en belül: ott a burkolat folytonosan átmegy a vágányon */
  deck(x: number, y: number): boolean { for (const c of this.decks.at(x, y)) if ((c.x - x) ** 2 + (c.y - y) ** 2 < 196) return true; return false; }
  private sources(): void {
    const Q: { n: RNode; up: boolean; v: number; o: number }[] = [], raw = (x: number, y: number) => this.env.world.ground.raw(x, y), src = (n: RNode, off: number) => { if (Math.abs(off) > 0.15) Q.push({ n, up: off > 0, v: Math.abs(off), o: Math.abs(off) }); };
    const under = new Map<Road, number>();
    for (const h of this.hits) { const { road: r } = h; if (r.bridge) under.set(r, Math.max(under.get(r) ?? -1e9, h.h + 6.9)); else if (r.tunnel || h.depth) src(this.node(h.x, h.y), h.h - (h.depth ? h.depth - 0.08 : r.c.car ? 4.6 : 3.7) - raw(h.x, h.y)); else { const c = { x: h.x, y: h.y, road: r, s: h.s }; this.cross.push(c); this.crossGrid.add(c, h.x - 46, h.y - 46, h.x + 46, h.y + 46); } }
    this.spread(Q); this.heights();
    // közúti hidak egymás vagy a MÁV-vonal felett: a felső pálya szükséges magassága
    const low: { x: number; y: number; x1: number; y1: number; c: number }[] = [], G = new Grid<(typeof low)[0]>(50);
    for (const r of this.roads) if (!r.bridge && !r.tunnel && r.c.rank >= 4) for (let i = 0; i < r.x.length - 1; i++) { const q = { x: r.x[i], y: r.y[i], x1: r.x[i + 1], y1: r.y[i + 1], c: (r.c.rank >= 11 ? 6 : 5.2) + (r.h[i] + r.h[i + 1]) / 2 }; G.add(q, Math.min(q.x, q.x1), Math.min(q.y, q.y1), Math.max(q.x, q.x1), Math.max(q.y, q.y1)); }
    for (const w of this.env.world.osm.file.ways) if ((w.t.railway === 'rail' || w.t.railway === 'tram') && !w.t.bridge && !w.t.tunnel) for (let i = 0; i < w.p.length - 2; i += 2) { const q = { x: w.p[i], y: w.p[i + 1], x1: w.p[i + 2], y1: w.p[i + 3], c: 7 + raw((w.p[i] + w.p[i + 2]) / 2, (w.p[i + 1] + w.p[i + 3]) / 2) }; G.add(q, Math.min(q.x, q.x1), Math.min(q.y, q.y1), Math.max(q.x, q.x1), Math.max(q.y, q.y1)); }
    for (const r of this.roads) {
      if (!r.bridge) continue; let need = under.get(r) ?? -1e9;
      for (let i = 0; i < r.x.length - 1; i++) for (const q of G.in(Math.min(r.x[i], r.x[i + 1]), Math.min(r.y[i], r.y[i + 1]), Math.max(r.x[i], r.x[i + 1]), Math.max(r.y[i], r.y[i + 1]))) {
        const ax = r.x[i + 1] - r.x[i], ay = r.y[i + 1] - r.y[i], bx = q.x1 - q.x, by = q.y1 - q.y, D = ax * by - ay * bx; if (Math.abs(D) < 1e-6) continue; const u = ((q.x - r.x[i]) * by - (q.y - r.y[i]) * bx) / D, v = ((q.x - r.x[i]) * ay - (q.y - r.y[i]) * ax) / D; if (u < 0.01 || u > 0.99 || v < 0 || v > 1) continue;
        need = Math.max(need, q.c);
      }
      if (need > -1e8) for (const n of [r.nodes[0], r.nodes[r.nodes.length - 1]]) src(n, need - raw(n.x, n.y));
    }
    this.spread(Q);
  }
  /** a rámpák terjesztése az úthálózaton, távolodva csökkenő értékkel */
  private spread(Q: { n: RNode; up: boolean; v: number; o: number }[]): void {
    Q.sort((a, b) => a.v - b.v);
    while (Q.length) {
      const q = Q.pop()!, had = q.up ? q.n.p : q.n.n; if (q.v <= had + 1e-3) continue; if (q.up) { q.n.p = q.v; q.n.po = q.o; } else { q.n.n = q.v; q.n.no = q.o; }
      for (const { road: r, i } of q.n.arms) for (const d of [-1, 1]) { let j = i + d; while (j >= 0 && j < r.x.length && r.v[j] < 0) j += d; if (j < 0 || j >= r.x.length) continue; const v = q.v - r.c.g * 0.66 * Math.abs(r.s[j] - r.s[i]) * (r.bridge ? 0 : 1); if (v > 0.05) { const e = { n: r.nodes[r.v[j]], up: q.up, v, o: q.o }; let a = 0, b = Q.length; while (a < b) { const m = (a + b) >> 1; if (Q[m].v < v) a = m + 1; else b = m; } Q.splice(a, 0, e); } }
    }
  }
  private heights(): void {
    const S = (v: number, o: number) => (v <= 0 ? 0 : o * smooth(0, 1, v / o));
    for (const r of this.roads) {
      r.h.length = 0; const g = r.c.g * 0.66 * (r.bridge ? 0 : 1); let a = 0;
      for (let i = 0; i < r.x.length; i++) {
        if (r.v[i] >= 0) a = i; let b = i; while (r.v[b] < 0) b++;
        const A = r.nodes[r.v[a]], B = r.nodes[r.v[b]], la = r.s[i] - r.s[a], lb = r.s[b] - r.s[i], f = (x: number, xo: number, y: number, yo: number) => { const u = x - g * la, v = y - g * lb; return Math.max(S(u, xo), S(v, yo)); };
        let h = this.base(r.x[i], r.y[i]) + f(A.p, A.po, B.p, B.po) - f(A.n, A.no, B.n, B.no);
        r.h.push(h);
      }
      if (r.bridge) { const n = r.x.length - 1; for (let i = 1; i < n; i++) r.h[i] = r.h[0] + ((r.h[n] - r.h[0]) * r.s[i]) / r.s[n]; }
    }
  }
  /** távolság a legközelebbi vágánytól (60 m-ig) */
  track(x: number, y: number): number { return this.env.dTrack(x, y, 60); }
  /** a legközelebbi burkolatszél távolsága (negatív: rajta van), csak a megfelelő rangú utakkal */
  edge(x: number, y: number, minRank = 0, skip?: Road): number { let m = 99; for (const q of this.seg.at(x, y)) { if (q.road === skip || q.road.c.rank < minRank) continue; const t = clamp(((x - q.x) * q.dx + (y - q.y) * q.dy) / q.l2, 0, 1), d = Math.hypot(x - q.x - q.dx * t, y - q.y - q.dy * t) - q.hw; if (d < m) m = d; } return m; }
  /** a terep igazítása az utakhoz: burkolat alatt 8 cm-rel lejjebb, mellette rézsűvel fut ki; a vágány alépítményét nem bántja */
  conform(x: number, y: number, h: number): number {
    const l = this.seg.at(x, y); if (!l.length) return h; let L = -1e9, U = 1e9, V = 1e9, B: number | undefined;
    for (const q of l) { const t = clamp(((x - q.x) * q.dx + (y - q.y) * q.dy) / q.l2, 0, 1), d = Math.hypot(x - q.x - q.dx * t, y - q.y - q.dy * t) - q.hw, f = (q.o && d < 6 ? (B ??= this.base(x, y)) + q.o[0] + (q.o[1] - q.o[0]) * t : q.h0 + (q.h1 - q.h0) * t) - 0.09; if (d < 1.3) { if (f < V) V = f; } else { const e = (d - 1.3) / SLOPE; if (f - e > L) L = f - e; if (f + e < U) U = f + e; } }
    let r = V < 1e8 ? V : L > U ? (L + U) / 2 : clamp(h, L, U); if (r === h) return h;
    const dt = this.env.dTrack(x, y, 24); if (dt < 24) { if (dt < FORMATION_W + 0.2) return Math.min(h, r); if (r > h) r = Math.min(r, h + Math.max(0, dt - FORMATION_W - 0.2) * 0.9); }
    return r;
  }
}
