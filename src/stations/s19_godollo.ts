// Megálló 19: Gödöllő végállomás. Zárt OSM-peron (1073411779), térkő, tető (1073411798), üzemi épület.
// Ütközőbak a pályáé — itt nem épül. A vágány a peronélek között szabad marad.
import type { TrackPath } from '../core/track.ts';
import type { V2 } from '../core/mesh.ts';
import type { StationDef, StationInput } from './types.ts';
import { textSign } from '../core/signs.ts';
import {
  kitPlatforms, kitBench, kitBin, kitLamp, kitNameSign, kitTimetable, PLATFORM_H,
} from './kit/index.ts';

type XY = [number, number];
const loc = (x: number, y: number, ox: number, oy: number): V2 => [x - ox, -(y - oy)];

/** OSM 1073411798: HÉV perontető. A: alaprajz. Magasság C (fotóarány, a kocsi fölött). */
const ROOF: XY[] = [[16559.23, 10104.55], [16567.70, 10107.13], [16607.49, 9969.55], [16603.35, 9968.30], [16599.43, 9967.11]];
/** OSM 849300780: HÉV üzemi épület. A: alaprajz. */
const DEPOT: XY[] = [[16567.70, 10107.13], [16555.81, 10143.63], [16548.96, 10141.57], [16559.23, 10104.55]];

const DECK = 0.40; // A: OSM height=0.4

function pushOffTracks(i: StationInput, x: number, y: number, clear: number): XY {
  let cx = x, cy = y;
  for (const tr of [i.world.track.out, i.world.track.in]) {
    const p = tr.project(cx, cy, 6); if (!p || p.dist >= clear) continue;
    const side = p.d >= 0 ? 1 : -1, q = tr.at(p.s);
    cx = q.x + Math.sin(q.heading) * side * clear; cy = q.y - Math.cos(q.heading) * side * clear;
  }
  return [cx, cy];
}

function redEdge(i: StationInput, path: TrackPath, s0: number, s1: number, lat: number): void {
  const { b, chunk } = i, y = path.at((s0 + s1) / 2).h - chunk.oh + DECK + 0.007;
  b.use('st_paint', [0, 220], false).hex(0x8a3030).shadow(false);
  const n = Math.max(2, Math.round((s1 - s0) / 2));
  for (let k = 0; k < n; k++) {
    const sa = s0 + ((s1 - s0) * k) / n, sb = s0 + ((s1 - s0) * (k + 1)) / n;
    const fa = path.frame(sa, lat, 0, chunk.ox, chunk.oy, chunk.oh).elements;
    const fb = path.frame(sb, lat, 0, chunk.ox, chunk.oy, chunk.oh).elements;
    const ga = path.frame(sa, lat + Math.sign(lat) * 0.22, 0, chunk.ox, chunk.oy, chunk.oh).elements;
    const gb = path.frame(sb, lat + Math.sign(lat) * 0.22, 0, chunk.ox, chunk.oy, chunk.oh).elements;
    b.quad([fa[12], y, fa[14]], [fb[12], y, fb[14]], [gb[12], y, gb[14]], [ga[12], y, ga[14]]);
  }
}

function silverRail(i: StationInput, path: TrackPath, s0: number, s1: number, lat: number): void {
  const { b, chunk } = i;
  const pt = (s: number, up: number): [number, number, number] => {
    const e = path.frame(s, lat, up, chunk.ox, chunk.oy, chunk.oh).elements;
    return [e[12], e[13], e[14]];
  };
  b.use('st_metal', [0, 220], true).hex(0xc5ccd0);
  for (let s = s0; s <= s1 + 0.01; s += 1.6) b.cyl(pt(s, DECK), pt(s, DECK + 1.05), 0.022, 0.022, 6);
  const n = Math.max(2, Math.round((s1 - s0) / 1.2)), top: [number, number, number][] = [], mid: [number, number, number][] = [];
  for (let k = 0; k <= n; k++) { const s = s0 + ((s1 - s0) * k) / n; top.push(pt(s, DECK + 1.05)); mid.push(pt(s, DECK + 0.55)); }
  b.tube(top, 0.018, 5); b.tube(mid, 0.016, 5);
}

function canopy(i: StationInput): void {
  const { b, chunk, world, signs } = i, ox = chunk.ox, oy = chunk.oy, oh = chunk.oh;
  const ring = ROOF.map(([x, y]) => loc(x, y, ox, oy));
  const href = world.track.out.at(i.km).h - oh;
  const yRoof = href + 4.85; // C: fotóarány, a 3,3 m-es kocsi fölött
  // fehér perem + világos alsó sík (B: 2023-as fotók)
  b.use('st_metal', [0, 700], true).hex(0xe8eaec).prism(ring, yRoof, yRoof + 0.22, { top: 'st_metal', side: 'st_metal' });
  b.use('st_metal', [0, 500], true).hex(0xf2f3f4).flat(ring, yRoof - 0.02, [], true);
  b.use('st_metal', [0, 500], true).hex(0xdde1e4);
  for (let e = 0; e < ring.length; e++) {
    const p = ring[e], q = ring[(e + 1) % ring.length];
    b.quad([p[0], yRoof - 0.38, p[1]], [q[0], yRoof - 0.38, q[1]], [q[0], yRoof, q[1]], [p[0], yRoof, p[1]]);
  }

  // két oszlopsor a tető hosszú élein, a vágánytól ≥ 2,1 m (B: sötét hasáboszlopok)
  const edges: [XY, XY][] = [[ROOF[0], ROOF[4]], [ROOF[1], ROOF[2]]];
  const nCol = 14;
  for (const [p0, p1] of edges) {
    for (let k = 0; k <= nCol; k++) {
      const t = k / nCol;
      const [cx, cy] = pushOffTracks(i, p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, 2.15);
      const [lx, lz] = loc(cx, cy, ox, oy);
      b.use('st_metal', [0, 420], true).hex(0x2a2e32).box(lx, href + DECK, lz, 0.36, yRoof - href - DECK, 0.36);
      if (k === 3 || k === 7 || k === 11) {
        signs.panel(b, `god-n-${k}-${p0[0]}`, lx, yRoof - 0.55, lz, 0.42, 0.42, textSign(p0 === ROOF[0] ? '11' : '12', { bg: '#1f5fae', fg: '#fff', weight: '700' }), { double: true, range: [0, 180] });
      }
    }
  }

  { // fénycsősor a mennyezet két harmadában (B: tető alatti fotó; osztás C)
    const a: XY = [(ROOF[0][0] + ROOF[1][0]) / 2, (ROOF[0][1] + ROOF[1][1]) / 2], z: XY = [(ROOF[4][0] + ROOF[2][0]) / 2, (ROOF[4][1] + ROOF[2][1]) / 2], L = Math.hypot(z[0] - a[0], z[1] - a[1]), n = Math.round(L / 8.5), yaw = Math.atan2(z[0] - a[0], -(z[1] - a[1]));
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, [x, y] = loc(a[0] + (z[0] - a[0]) * t, a[1] + (z[1] - a[1]) * t, ox, oy); b.at(x, yRoof - 0.02, y, () => { b.inst('st_tube', undefined, [0, 400]); }, yaw); }
  }
  signs.panel(b, 'god-hev', loc(16583.2, 10037.0, ox, oy)[0], yRoof - 0.72, loc(16583.2, 10037.0, ox, oy)[1], 3.2, 0.55, textSign('MÁV–HÉV', { bg: '#1f5fae', fg: '#fff', weight: '700' }), { double: true, range: [0, 280] });
}

function depot(i: StationInput): void {
  const { b, chunk, world } = i, ox = chunk.ox, oy = chunk.oy, oh = chunk.oh;
  const ring = DEPOT.map(([x, y]) => loc(x, y, ox, oy));
  const href = world.track.out.at(i.km).h - oh;
  b.use('st_concrete', [0, 480], true).hex(0xc8c2b4).prism(ring, href, href + 3.4, { top: false });
  b.use('st_metal', [0, 480], true).hex(0x6a6560).flat(ring, href + 3.55);
}

function build(i: StationInput): void {
  const { world, b, chunk, km } = i, path = world.track.out;
  kitPlatforms(i, { surface: 'paver', yellow: true, white: true, tactile: true, height: DECK });
  canopy(i);
  depot(i);

  // vörös peronszegély a sárga vonalon kívül (B: 2023-as fotók)
  redEdge(i, path, km - 138, km + 4, -1.58);
  redEdge(i, path, km - 138, km + 4, 1.58);
  redEdge(i, world.track.in, 4, 142, -1.58);
  redEdge(i, world.track.in, 4, 142, 1.58);

  silverRail(i, path, km - 8, km + 2, -1.72);
  silverRail(i, path, km - 8, km + 2, 1.72);

  kitLamp(i, { path, s: km - 40, lateral: -6.4, up: DECK });
  kitBench(i, { path, s: km - 12, lateral: -6.6, kind: 'dark', up: DECK });
  kitBench(i, { path, s: km + 10, lateral: -6.6, kind: 'dark', up: DECK });
  kitBench(i, { path, s: km + 28, lateral: -6.6, kind: 'dark', up: DECK });
  kitBench(i, { path, s: km - 20, lateral: 6.6, kind: 'dark', up: DECK });
  kitBin(i, { path, s: km + 18, lateral: -7.1, up: DECK });
  kitBin(i, { path, s: km - 22, lateral: -7.1, up: DECK });
  kitNameSign(i, { path, s: km - 6, lateral: -6.8, up: DECK, name: 'Gödöllő' });
  kitTimetable(i, { path, s: km - 18, lateral: -6.7, up: DECK });

  // lila jegyautomata (B: 2023-09 fotó)
  b.with(path.frame(km - 24, -6.5, DECK, chunk.ox, chunk.oy, chunk.oh), () => {
    b.use('st_metal', [0, 160], true).hex(0x5a2a78).box(0, 0, 0, 0.7, 1.85, 0.48);
  });
  void PLATFORM_H;
}

export const station: StationDef = { index: 19, build };
