// A vonal menti sáv szakaszonként: növényfal, bokorsor, támfal, rézsű, korlát, kerítés, plakát.
// Forrás (B): végigutazós fülkevideó 2018. októberéből (Örs vezér tere – Gödöllő, 48 perc), 10 másodpercenként kiértékelve; az időpontok a megállók és a hidak
// (Rákos-patak, M0, M3) helyéhez kötve váltak kilométerré, ezért egy szakaszhatár ±30–60 m-t tévedhet. Magasságok, távolságok: képarány (C).
// Oldal: L a Gödöllő felé tartó vonat bal, R a jobb oldala. A távolság a kintebb eső vágány tengelyétől értendő, kifelé.
import type { V3 } from '../../../core/mesh.ts';
import type { TrackPath } from '../../../core/track.ts';
import { smooth } from '../../../core/coords.ts';
import type { LayerInput, WorldContext } from '../../context.ts';
import { Grid } from './geo.ts';
import { tbox, tcyl, tqm } from './tb.ts';

export type Side = 'L' | 'R';
/** open: csak fű · shrub: elszórt bokor · hedge: összefüggő bokorsor · trees: fasor, alatta fű · wall: tömött növényfal a vágány mellett · tall: növényfal magas fákkal */
export type Verge = 'open' | 'shrub' | 'hedge' | 'trees' | 'wall' | 'tall';
type Run = [number, Verge];
const L: Run[] = [
  [230, 'open'], [450, 'tall'], [490, 'open'], [980, 'trees'], [1150, 'trees'], [1215, 'hedge'], [1290, 'shrub'], [1470, 'trees'], [1640, 'trees'], [1760, 'open'], [2215, 'tall'], [2275, 'hedge'], [2540, 'open'], [2640, 'shrub'], [2700, 'open'],
  [2900, 'trees'], [3000, 'hedge'], [3110, 'shrub'], [3640, 'open'], [3770, 'wall'], [3850, 'shrub'], [4040, 'open'], [4330, 'trees'], [4740, 'open'], [4860, 'shrub'], [4900, 'wall'], [4985, 'open'], [5430, 'trees'], [5530, 'open'], [5700, 'wall'],
  [5800, 'trees'], [5890, 'wall'], [6090, 'hedge'], [6220, 'hedge'], [6500, 'open'], [6600, 'trees'], [6990, 'wall'], [7060, 'shrub'], [7170, 'trees'], [7800, 'tall'], [7900, 'hedge'], [8020, 'shrub'], [8330, 'tall'], [8470, 'hedge'], [8580, 'open'],
  [8860, 'tall'], [9330, 'open'], [9480, 'wall'], [9720, 'open'], [10320, 'open'], [10560, 'tall'], [10800, 'open'], [10980, 'tall'], [11160, 'open'], [11400, 'trees'], [11600, 'hedge'], [11700, 'open'], [11830, 'shrub'], [11960, 'trees'],
  [12080, 'hedge'], [12230, 'hedge'], [12430, 'wall'], [12560, 'trees'], [13320, 'tall'], [13470, 'trees'], [13660, 'open'], [13880, 'tall'], [13990, 'trees'], [14640, 'tall'], [14760, 'shrub'], [14980, 'wall'], [15100, 'open'], [15960, 'tall'],
  [16120, 'hedge'], [16470, 'shrub'], [16800, 'tall'], [17100, 'open'], [18450, 'tall'], [18560, 'tall'], [19400, 'tall'], [19590, 'trees'], [20400, 'tall'], [20540, 'open'], [22560, 'tall'], [22800, 'open'], [22860, 'trees'], [22970, 'hedge'],
  [23090, 'trees'], [23290, 'open'], [23560, 'shrub'], [23810, 'trees'], [24050, 'open'], [24330, 'tall'], [24440, 'hedge'], [1e9, 'open']];
const R: Run[] = [
  [330, 'open'], [2060, 'open'], [2150, 'trees'], [4170, 'open'], [4350, 'tall'], [4430, 'hedge'], [4740, 'open'], [4860, 'shrub'], [4990, 'trees'], [5430, 'tall'], [5500, 'hedge'], [5560, 'trees'], [6680, 'open'], [7010, 'open'], [7190, 'shrub'],
  [7360, 'trees'], [7500, 'open'], [7690, 'tall'], [7790, 'open'], [7940, 'trees'], [8050, 'hedge'], [8440, 'open'], [8840, 'tall'], [9240, 'open'], [9330, 'hedge'], [9500, 'trees'], [9760, 'open'], [9960, 'trees'], [10320, 'open'], [10480, 'trees'],
  [10960, 'tall'], [11080, 'shrub'], [11170, 'open'], [11440, 'trees'], [11560, 'hedge'], [11760, 'tall'], [11950, 'open'], [13320, 'tall'], [13440, 'open'], [13860, 'tall'], [14000, 'hedge'], [16000, 'tall'], [16130, 'trees'], [16640, 'hedge'],
  [16800, 'tall'], [17090, 'open'], [20420, 'tall'], [20560, 'open'], [22480, 'tall'], [22700, 'open'], [24060, 'open'], [24440, 'wall'], [24590, 'hedge'], [24800, 'wall'], [1e9, 'open']];
export const vergeAt = (side: Side, km: number): Verge => (side === 'L' ? L : R).find((q) => km < q[0])![1];
/** a háttér (12–34 m) rácsos növényzetének sűrűsége a szakasz jellege szerint */
export const DENSITY: Record<Verge, number> = { open: 0.1, shrub: 0.35, hedge: 0.5, trees: 0.55, wall: 1.05, tall: 1.55 };

/** Támfal és rézsű: off a fal távolsága, wall a teteje a sínkorona felett (null: nincs fal), top a rézsű teteje, w a hossza kifelé */
interface Bank { side: Side; s0: number; s1: number; off: number; wall: number | null; top: number; w: number; stone?: boolean; rail?: boolean }
export const BANKS: Bank[] = [
  { side: 'L', s0: 1500, s1: 1625, off: 4.6, wall: null, top: 1.8, w: 14 },
  { side: 'L', s0: 4045, s1: 4325, off: 4.1, wall: 0.95, top: 1.5, w: 10, rail: true },
  { side: 'L', s0: 4975, s1: 5425, off: 4.0, wall: 1.0, top: 3.2, w: 15 },
  { side: 'R', s0: 5140, s1: 5345, off: 4.2, wall: 1.75, top: 3.4, w: 14, stone: true },
  { side: 'R', s0: 6690, s1: 7000, off: 5.2, wall: null, top: 1.7, w: 13 },
  { side: 'L', s0: 8040, s1: 8300, off: 5, wall: null, top: 1.6, w: 14 }, { side: 'R', s0: 8060, s1: 8430, off: 5.2, wall: null, top: 2.3, w: 15 },
  { side: 'L', s0: 8690, s1: 8850, off: 4.8, wall: null, top: 1.9, w: 14 }, { side: 'R', s0: 8840, s1: 8960, off: 5.4, wall: null, top: 2.6, w: 16 },
  { side: 'L', s0: 9730, s1: 10080, off: 4.8, wall: null, top: 0.9, w: 11 }, { side: 'R', s0: 9730, s1: 9900, off: 5, wall: null, top: 1.5, w: 13 },
  { side: 'R', s0: 13330, s1: 13440, off: 5, wall: null, top: 2.6, w: 16 }, { side: 'L', s0: 14650, s1: 14760, off: 4.8, wall: null, top: 1.6, w: 13 },
  { side: 'L', s0: 18290, s1: 18420, off: 4.8, wall: null, top: 2, w: 13 }, { side: 'L', s0: 20930, s1: 21640, off: 4.8, wall: null, top: 2.4, w: 14 },
  { side: 'L', s0: 22705, s1: 22795, off: 3.7, wall: 1.75, top: 2.1, w: 12, stone: true, rail: true },
];
type FenceKind = 'pipe' | 'mesh' | 'post' | 'beam' | 'guard' | 'white';
/** korlátok, kerítések a pálya mentén: oldal, kezdet, vég, távolság, fajta */
export const FENCES: [Side, number, number, number, FenceKind][] = [
  ['L', 335, 440, 5.6, 'post'], ['L', 480, 1000, 5.2, 'pipe'], ['L', 1152, 1200, 5.6, 'mesh'], ['L', 1310, 1420, 5.0, 'beam'], ['L', 3030, 3110, 5.2, 'beam'], ['L', 3930, 4040, 5.6, 'guard'], ['L', 4500, 4585, 4.8, 'pipe'], ['L', 4590, 4700, 4.8, 'beam'],
  ['L', 5905, 6085, 4.4, 'mesh'], ['R', 5890, 6010, 9, 'guard'], ['R', 10080, 10200, 6.5, 'mesh'], ['L', 10190, 10300, 8.5, 'guard'], ['L', 23295, 23590, 4.5, 'pipe'], ['L', 23600, 23800, 4.8, 'pipe'], ['R', 22440, 22560, 5, 'pipe'],
];
/** drótkerítés a két fővágány között, ahol a videón látszik, és a megállómodell nem adja (B) */
export const MID: [number, number][] = [[202, 236], [985, 1138], [2205, 2425], [3125, 3246], [3900, 3995], [4335, 4442], [4765, 4972], [5440, 5592], [7060, 7135], [11180, 11262], [11782, 11895], [13695, 13945], [16950, 17058], [23105, 23205], [23235, 23330]];
/** óriásplakát és hirdetőtábla: oldal, kilométer, távolság, méretarány */
export const BOARDS: [Side, number, number, number][] = [['L', 705, 9, 1.15], ['L', 3312, 13, 1.2], ['L', 3835, 6.8, 1.15], ['R', 5668, 7.5, 0.85], ['R', 8262, 15, 1.3], ['L', 2150, 10, 1]];

/** támfal mögé kell-e tolni a növényt: a fal hátsó síkja (m), 0: nincs fal */
export const wallAt = (side: Side, km: number): number => { const b = BANKS.find((q) => q.wall !== null && q.side === side && km > q.s0 - 2 && km < q.s1 + 2); return b ? b.off + 0.4 : 0; };
interface Seg { b: Bank; path: TrackPath; s: number; x: number; y: number }
export class Corridor {
  private grid = new Grid<Seg>(24); private world: WorldContext;
  constructor(world: WorldContext) {
    this.world = world; const net = world.track;
    for (const b of BANKS) { const path = b.side === 'L' ? net.out : net.in; for (let k = b.s0; k <= b.s1; k += 6) { const s = b.side === 'L' ? k : net.fromKm('in', k), p = path.at(s), r = b.off + b.w + 12; this.grid.add({ b, path, s, x: p.x, y: p.y }, p.x - r, p.y - r, p.x + r, p.y + r); } }
  }
  /** a pont feletti rézsű magassága a természetes terep fölött; h: a természetes magasság, room: 0..1 a hely (út, ház mellett 0) */
  raise(x: number, y: number, h: number, room: () => number): number {
    const l = this.grid.at(x, y); if (!l.length) return h; let best: Seg | null = null, m = 1e9; for (const q of l) { const d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < m) { m = d; best = q; } }
    const { b, path } = best!, p = path.at(best!.s), c = Math.cos(p.heading), n = Math.sin(p.heading), al = (x - p.x) * c + (y - p.y) * n, q = path.at(Math.max(0, Math.min(path.length, best!.s + al))), lat = -((x - q.x) * Math.sin(q.heading) - (y - q.y) * Math.cos(q.heading)); // kifelé: a saját vágány bal oldala
    const km = b.side === 'L' ? best!.s + al : this.world.track.toKm('in', best!.s + al), o = lat - b.off; if (o < 0 || o > b.w + 10) return h;
    const end = smooth(b.s0 - 1, b.s0 + 13, km) * smooth(b.s1 + 1, b.s1 - 13, km); if (end <= 0) return h;
    const up = b.wall === null ? Math.min(b.top, -0.55 + o / 1.7) : o < 1.35 ? -0.6 : Math.min(b.top, b.wall - 0.06 + (o - 1.35) / 2), v = q.h + up; if (v <= h) return h;
    return h + (v - h) * end * smooth(b.w + 10, b.w - 2, o) * room();
  }
}
/** a pálya oldalirányú pontja: kifelé d méterre a kintebb eső vágánytól */
export function outer(world: WorldContext, side: Side, km: number): { path: TrackPath; s: number } { const net = world.track; return side === 'L' ? { path: net.out, s: km } : { path: net.in, s: net.fromKm('in', km) }; }

/** Támfalak, korlátok, kerítések, plakátok kirajzolása a darabhoz tartozó szakaszokon */
export function corridorProps(inp: LayerInput, surf: (x: number, y: number) => number, edge: (x: number, y: number) => number, place: (k: string, x: number, y: number, h: number, a: number, r: [number, number]) => void, own: (x: number, y: number) => boolean, leaf: (i: number) => [number, number, number, number]): void {
  const { b, world, chunk: { ox, oy, oh } } = inp, P = (x: number, y: number, h: number): V3 => [x - ox, h - oh, -(y - oy)];
  const pt = (side: Side, km: number, d: number): { x: number; y: number; h: number; heading: number } => { const { path, s } = outer(world, side, km), p = path.at(Math.max(0, Math.min(path.length, s))); return { x: p.x - Math.sin(p.heading) * d, y: p.y + Math.cos(p.heading) * d, h: p.h, heading: p.heading }; };
  const near = (km: number) => { const p = world.track.out.at(Math.max(0, Math.min(world.track.out.length, km))); return Math.abs(p.x - ox) < 900 && Math.abs(p.y - oy) < 900; };
  const steps = (s0: number, s1: number, st: number, f: (a: number, c: number) => void): void => { if (!near((s0 + s1) / 2)) return; const n = Math.max(1, Math.round((s1 - s0) / st)); for (let k = 0; k < n; k++) f(s0 + ((s1 - s0) * k) / n, s0 + ((s1 - s0) * (k + 1)) / n); };
  for (const B of BANKS) if (B.wall !== null) {
    const W = B.wall, tex = B.stone ? 'plinth' : 'concrete', T = 0.34; b.use('env', [0, 1200], true);
    steps(B.s0, B.s1, 3, (a, c) => {
      const sg = B.side === 'L' ? 1 : -1, [k0, k1] = sg > 0 ? [a, c] : [c, a], q = pt(B.side, k0, B.off), e = pt(B.side, k1, B.off); if (!own((q.x + e.x) / 2, (q.y + e.y) / 2)) return;
      const tp = (k: number) => W * smooth(B.s0 - 0.5, B.s0 + 9, k) * smooth(B.s1 + 0.5, B.s1 - 9, k) - 0.35 * (1 - smooth(B.s0 - 0.5, B.s0 + 9, k) * smooth(B.s1 + 0.5, B.s1 - 9, k)), h0 = tp(k0), h1 = tp(k1), Q = pt(B.side, k0, B.off + T), E = pt(B.side, k1, B.off + T), G = pt(B.side, k0, B.off + 1.9), H = pt(B.side, k1, B.off + 1.9);
      // a fal a vágány felé néz; k0→k1 a saját vágány menetiránya, a fal attól balra áll
      b.color(B.stone ? 0.72 : 0.86); tqm(b, tex, P(q.x, q.y, q.h - 0.9), P(e.x, e.y, e.h - 0.9), P(e.x, e.y, e.h + h1), P(q.x, q.y, q.h + h0), k0 % 40); b.color(0.95); tqm(b, 'concrete', P(q.x, q.y, q.h + h0), P(e.x, e.y, e.h + h1), P(E.x, E.y, e.h + h1), P(Q.x, Q.y, q.h + h0)); tqm(b, 'concrete', P(E.x, E.y, e.h + h1 - 0.5), P(Q.x, Q.y, q.h + h0 - 0.5), P(Q.x, Q.y, q.h + h0), P(E.x, E.y, e.h + h1));
      b.color(0.62, 0.72, 0.42); tqm(b, 'turf', P(Q.x, Q.y, q.h + h0 - 0.05), P(E.x, E.y, e.h + h1 - 0.05), P(H.x, H.y, e.h + h1 - 0.02), P(G.x, G.y, q.h + h0 - 0.02));
      if (B.rail) { const j = pt(B.side, k0, B.off + 0.2), i = pt(B.side, k1, B.off + 0.2), z = B.stone ? 0.95 : 0.7; b.color(...(B.stone ? [0.12, 0.3, 0.16] : [0.62, 0.64, 0.64]) as V3); tcyl(b, 'metal', P(j.x, j.y, q.h + h0), P(j.x, j.y, q.h + h0 + z), 0.035, 0.035, 5); for (const y of B.stone ? [z, z * 0.5] : [z, z - 0.18]) tcyl(b, 'metal', P(j.x, j.y, q.h + h0 + y), P(i.x, i.y, e.h + h1 + y), B.stone ? 0.028 : 0.05, undefined, 5); }
    });
  }
  const fence = (kind: FenceKind, a: { x: number; y: number }, c: { x: number; y: number }, g: number, G: number, first: boolean): void => {
    const post = (x: number, y: number, h: number, z: number, r: number, tex: 'metal' | 'woodPole' | 'paint' = 'metal') => tcyl(b, tex, P(x, y, h - 0.2), P(x, y, h + z), r, r, 5, true), rail = (z: number, r: number, tex: 'metal' | 'wood' = 'metal') => tcyl(b, tex, P(a.x, a.y, g + z), P(c.x, c.y, G + z), r, r, 5);
    b.use('env', [0, 420], true);
    if (kind === 'pipe') { b.color(0.1, 0.3, 0.17); post(a.x, a.y, g, 1.0, 0.03); if (first) post(c.x, c.y, G, 1.0, 0.03); rail(1.0, 0.028); rail(0.52, 0.022); }
    else if (kind === 'post') { b.color(0.92); post(a.x, a.y, g, 0.95, 0.045, 'paint'); b.color(0.7, 0.05, 0.04); tcyl(b, 'paint', P(a.x, a.y, g + 0.6), P(a.x, a.y, g + 0.75), 0.048, 0.048, 5); b.color(0.75); const m = P((a.x + c.x) / 2, (a.y + c.y) / 2, (g + G) / 2 + 0.6); tcyl(b, 'metal', P(a.x, a.y, g + 0.85), m, 0.012, 0.012, 3); tcyl(b, 'metal', m, P(c.x, c.y, G + 0.85), 0.012, 0.012, 3); }
    else if (kind === 'beam') { b.color(0.6, 0.52, 0.42); post(a.x, a.y, g, 0.85, 0.075, 'woodPole'); rail(0.8, 0.09, 'wood'); }
    else if (kind === 'guard') { b.color(0.62, 0.65, 0.66); post(a.x, a.y, g, 0.72, 0.05); for (const z of [0.52, 0.68]) rail(z, 0.065); }
    else if (kind === 'white') { b.color(0.85); post(a.x, a.y, g, 1.05, 0.03); rail(1.05, 0.03); rail(0.6, 0.02); }
    else { b.color(0.2, 0.17, 0.14); post(a.x, a.y, g, 1.55, 0.03); rail(1.5, 0.016); const [u0, v0, u1, v1] = leaf(11); b.use('env_leaf_static', [0, 260], false).color(0.55); b.quad(P(a.x, a.y, g), P(c.x, c.y, G), P(c.x, c.y, G + 1.5), P(a.x, a.y, g + 1.5), [u0, v0, u1, v1]); }
  };
  for (const [side, s0, s1, d, kind] of FENCES) steps(s0, s1, kind === 'post' ? 3 : 2.5, (a, c) => { const p = pt(side, a, d), q = pt(side, c, d); if (!own((p.x + q.x) / 2, (p.y + q.y) / 2) || edge((p.x + q.x) / 2, (p.y + q.y) / 2) < -0.4) return; fence(kind, p, q, surf(p.x, p.y), surf(q.x, q.y), c === s1); });
  // drótkerítés a vágányok között: zöld oszlopok, ritka huzalháló
  const out = world.track.out, inn = world.track.in;
  for (const [s0, s1] of MID) steps(s0, s1, 2.5, (a, c) => {
    const mid = (s: number): V3 | null => { const p = out.at(s), q = inn.project(p.x, p.y, 9); if (!q || q.dist < 3.2) return null; const l = q.dist / 2; return [p.x + Math.sin(p.heading) * l, p.y - Math.cos(p.heading) * l, p.h - 0.28]; }, p = mid(a), q = mid(c); if (!p || !q || !own((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)) return; if (world.track.crossings.some((z) => Math.hypot(z.x - p[0], z.y - p[1]) < 5.5 + (z.roadWidth ?? 2) / 2)) return;
    b.use('env', [0, 420], true).color(0.09, 0.25, 0.15); tcyl(b, 'metal', P(...p), P(p[0], p[1], p[2] + 1.25), 0.035, 0.035, 5, true); for (const z of [1.2, 0.15]) tcyl(b, 'metal', P(p[0], p[1], p[2] + z), P(q[0], q[1], q[2] + z), 0.012, undefined, 4); b.color(0.45); tbox0(p); const [u0, v0, u1, v1] = leaf(11); b.use('env_leaf_static', [0, 220], false).color(0.28, 0.5, 0.33); b.quad(P(p[0], p[1], p[2] + 0.12), P(q[0], q[1], q[2] + 0.12), P(q[0], q[1], q[2] + 1.2), P(p[0], p[1], p[2] + 1.2), [u0, v0, u1, v1]);
  });
  function tbox0(p: V3): void { const q = P(p[0], p[1], p[2] - 0.05); b.at(q[0], q[1], q[2], () => tbox(b, 'concrete', 0, 0, 0, 0.3, 0.16, 0.3)); }
  for (const [side, km, d, k] of BOARDS) { if (!near(km)) continue; const p = pt(side, km, d); if (!own(p.x, p.y)) continue; const towards = p.heading + (side === 'L' ? 0 : Math.PI); void k; place('env_billboard', p.x, p.y, surf(p.x, p.y), towards + (side === 'L' ? Math.PI / 2 + 0.35 : Math.PI / 2 - 0.35), [0, 640]); }
  b.color(1);
}
