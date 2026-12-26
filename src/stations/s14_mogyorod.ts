// Megálló 14: Mogyoród. Íves oldalperonok, felvételi épület. A peronél ≥ 1,58 m a vágánytengelytől.
import { Matrix4 } from 'three';
import type { TrackPath } from '../core/track.ts';
import type { V2 } from '../core/mesh.ts';
import type { WorldContext } from '../world/context.ts';
import type { StationDef, StationInput } from './types.ts';
import { textSign } from '../core/signs.ts';

const CLEAR = 1.58;
const DECK = 0.30;
/** Mogyoródi peronszélesség. C: fotó; az OSM-vonal a külső él közelében fut, ezért nem onnan húzzuk befelé. */
const WIDTH = 2.70;

type XY = [number, number];
const loc = (x: number, y: number, ox: number, oy: number): V2 => [x - ox, -(y - oy)];
function atLat(path: TrackPath, s: number, lat: number): XY {
  const p = path.at(s); return [p.x + Math.sin(p.heading) * lat, p.y - Math.cos(p.heading) * lat];
}
function nearestPath(world: WorldContext, x: number, y: number): { path: TrackPath; s: number; d: number; dist: number } | null {
  let best: { path: TrackPath; s: number; d: number; dist: number } | null = null;
  for (const path of [world.track.out, world.track.in]) {
    const p = path.project(x, y, 40); if (p && (!best || p.dist < best.dist)) best = { path, s: p.s, d: p.d, dist: p.dist };
  }
  return best;
}
function clampOuter(world: WorldContext, path: TrackPath, s: number, side: number, din: number, dout: number): number {
  for (let w = dout; w >= din + 0.9; w -= 0.15) {
    const [x, y] = atLat(path, s, side * w); let ok = true;
    for (const t of [world.track.out, world.track.in]) { const p = t.project(x, y, 4); if (p && p.dist < CLEAR) { ok = false; break; } }
    if (ok) return w;
  }
  return din + 0.9;
}
function platRange(world: WorldContext, poly: number[]): { path: TrackPath; s0: number; s1: number; side: number } | null {
  const pts: XY[] = []; for (let k = 0; k < poly.length; k += 2) pts.push([poly[k], poly[k + 1]]);
  if (pts.length < 2) return null;
  let path: TrackPath | null = null, side = 1, s0 = 1e9, s1 = -1e9, n = 0;
  for (const [x, y] of pts) {
    const hit = nearestPath(world, x, y); if (!hit) continue;
    path = hit.path; side = hit.d >= 0 ? 1 : -1; s0 = Math.min(s0, hit.s); s1 = Math.max(s1, hit.s); n++;
  }
  if (!path || n < 2 || s1 - s0 < 8) return null;
  return { path, s0, s1, side };
}
function strip(world: WorldContext, path: TrackPath, s0: number, s1: number, side: number, ox: number, oy: number): { inner: XY[]; outer: XY[]; ring: V2[] } {
  const inner: XY[] = [], outer: XY[] = [];
  const step = 2, n = Math.max(2, Math.round((s1 - s0) / step));
  for (let i = 0; i <= n; i++) {
    const s = s0 + ((s1 - s0) * i) / n;
    const dout = clampOuter(world, path, s, side, CLEAR, CLEAR + WIDTH);
    inner.push(atLat(path, s, side * CLEAR)); outer.push(atLat(path, s, side * dout));
  }
  const ring: V2[] = [...inner.map(([x, y]) => loc(x, y, ox, oy)), ...outer.map(([x, y]) => loc(x, y, ox, oy)).reverse()];
  return { inner, outer, ring };
}
function deckH(path: TrackPath, s: number, oh: number): number { return path.at(s).h - oh + DECK; }

function fence(b: StationInput['b'], pts: XY[], h: number, ox: number, oy: number, postEvery = 2.4): void {
  if (pts.length < 2) return;
  b.use('metal', [0, 240], true).hex(0x4a8a52);
  let acc = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i], [lx, lz] = loc(x, y, ox, oy);
    if (i) acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (i === 0 || i === pts.length - 1 || acc >= postEvery) { b.cyl([lx, h, lz], [lx, h + 1.2, lz], 0.035, 0.03, 6); acc = 0; }
  }
  for (const up of [0.38, 0.78, 1.16]) {
    b.tube(pts.map(([x, y]) => { const [lx, lz] = loc(x, y, ox, oy); return [lx, h + up, lz] as [number, number, number]; }), 0.018, 5, false);
  }
}
function bollards(b: StationInput['b'], pts: XY[], h: number, ox: number, oy: number): void {
  b.use('metal', [0, 180], true).hex(0x4a8a52);
  for (let i = 0; i < pts.length; i += 2) {
    const [lx, lz] = loc(pts[i][0], pts[i][1], ox, oy);
    b.cyl([lx, h, lz], [lx, h + 0.85, lz], 0.045, 0.04, 7);
  }
}
/** közös, éjjel világító peronlámpa; a karja a vágány felé néz */
function lamp(b: StationInput['b'], path: TrackPath, s: number, lat: number, ox: number, oy: number, oh: number): void {
  b.with(path.frame(s, lat, DECK, ox, oy, oh).multiply(new Matrix4().makeRotationY(lat >= 0 ? Math.PI / 2 : -Math.PI / 2)), () => { b.inst('st_lamp', undefined, [0, 500]); });
}
function bench(b: StationInput['b'], path: TrackPath, s: number, lat: number, ox: number, oy: number, oh: number): void {
  b.with(path.frame(s, lat, DECK, ox, oy, oh), () => {
    b.use('metal', [0, 160], true).hex(0x2f6a38);
    b.box(0, 0.38, 0, 1.55, 0.06, 0.42); b.box(0, 0.44, 0.18, 1.55, 0.4, 0.05);
    for (const x of [-0.64, 0.64]) b.box(x, 0, 0, 0.06, 0.38, 0.38);
  });
}
function nameBoard(i: StationInput, path: TrackPath, s: number, lat: number): void {
  const { b, signs, chunk } = i;
  b.with(path.frame(s, lat, DECK, chunk.ox, chunk.oy, chunk.oh), () => {
    b.use('metal', [0, 420], true).hex(0x3d6b48).cyl([0, 0, 0], [0, 2.7, 0], 0.045);
    signs.panel(b, 'nev:Mogyorod', 0, 2.7, 0.04, 2.2, 0.4, textSign('Mogyoród', { bg: '#1a4f9c', fg: '#ffffff', weight: '700' }), { double: true, range: [0, 420] });
  });
}

function stationHouse(i: StationInput, ring: number[]): void {
  const { b, chunk, world } = i, ox = chunk.ox, oy = chunk.oy, oh = chunk.oh;
  const pts: V2[] = [];
  for (let k = 0; k < ring.length; k += 2) pts.push(loc(ring[k], ring[k + 1], ox, oy));
  if (pts.length > 2 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
  const href = world.track.out.at(16950).h, y0 = href - oh - 0.15, yWall = y0 + 3.35, yRidge = yWall + 1.85;
  b.use('wall', [0, 700], true).hex(0xe6d3a4).prism(pts, y0, yWall, { top: false });
  // nyeregtető a hosszú tengelyre (B: 2020-as felvételi épület fotó)
  let i0 = 0, best = 0;
  for (let i = 0; i < pts.length; i++) { const q = pts[(i + 1) % pts.length], L = Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]); if (L > best) { best = L; i0 = i; } }
  const a = pts[i0], c = pts[(i0 + 1) % pts.length], d = pts[(i0 + 2) % pts.length], e = pts[(i0 + 3) % pts.length];
  // nyílászárók a vágány felőli hosszú oldalon (B: 2020 felvételi épület; kiosztás C)
  {
    const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2, mx2 = (d[0] + e[0]) / 2;
    const trackX = world.track.out.at(16950).x - ox;
    const useAC = Math.abs(mx - trackX) < Math.abs(mx2 - trackX);
    const p = useAC ? a : d, q = useAC ? c : e;
    const dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz) || 1;
    let nx = -dz / L, nz = dx / L;
    if ((trackX - (p[0] + q[0]) / 2) * nx < 0) { nx = -nx; nz = -nz; }
    b.use('metal', [0, 400], false).hex(0x3a4a40);
    for (const t of [0.18, 0.38, 0.58, 0.78]) {
      b.box(p[0] + dx * t + nx * 0.08, y0 + 1.05, p[1] + dz * t + nz * 0.08, 0.85, 1.2, 0.08);
    }
    b.hex(0x2f5a38).box(p[0] + dx * 0.5 + nx * 0.09, y0, p[1] + dz * 0.5 + nz * 0.09, 1.0, 2.15, 0.1);
  }
  const mx0 = (a[0] + e[0]) / 2, mz0 = (a[1] + e[1]) / 2, mx1 = (c[0] + d[0]) / 2, mz1 = (c[1] + d[1]) / 2;
  b.use('roof', [0, 700], true).hex(0xa24a32);
  b.quad([a[0], yWall, a[1]], [c[0], yWall, c[1]], [mx1, yRidge, mz1], [mx0, yRidge, mz0]);
  b.quad([d[0], yWall, d[1]], [e[0], yWall, e[1]], [mx0, yRidge, mz0], [mx1, yRidge, mz1]);
  b.tri([a[0], yWall, a[1]], [mx0, yRidge, mz0], [e[0], yWall, e[1]]);
  b.tri([c[0], yWall, c[1]], [d[0], yWall, d[1]], [mx1, yRidge, mz1]);
  // kémények (B)
  b.use('wall', [0, 500], true).hex(0x8a4a38);
  b.box(mx0 * 0.4 + mx1 * 0.6, yRidge - 0.2, mz0 * 0.4 + mz1 * 0.6, 0.45, 1.1, 0.45);
  b.box(mx0 * 0.7 + mx1 * 0.3, yRidge - 0.2, mz0 * 0.7 + mz1 * 0.3, 0.45, 1.1, 0.45);
  // kék névtábla a homlokzaton (B)
  const fx = (a[0] + c[0]) / 2, fz = (a[1] + c[1]) / 2;
  i.signs.panel(b, 'mogy-haz', fx, yWall - 0.55, fz, 2.4, 0.42, textSign('Mogyoród', { bg: '#1a4f9c', fg: '#fff', weight: '700' }), { range: [0, 400] });
}

function build(i: StationInput): void {
  const { station, world, b, chunk } = i, ox = chunk.ox, oy = chunk.oy, oh = chunk.oh;
  for (const p of station.platforms) {
    if (!p.poly) continue;
    const rg = platRange(world, p.poly); if (!rg) continue;
    const { inner, outer, ring } = strip(world, rg.path, rg.s0, rg.s1, rg.side, ox, oy);
    const hTop = deckH(rg.path, (rg.s0 + rg.s1) / 2, oh);
    b.use('concrete', [0, 1e9], true).hex(0xb7b3a8).prism(ring, hTop - 0.55, hTop - 0.04);
    b.use('asphalt', [0, 1e9], false).hex(0xc2beb4).flat(ring, hTop);
    b.use('concrete', [0, 300], false).hex(0xf3f3ef);
    for (let k = 0; k < inner.length - 1; k++) {
      const a = loc(inner[k][0], inner[k][1], ox, oy), c = loc(inner[k + 1][0], inner[k + 1][1], ox, oy);
      const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz) || 1, nx = (-dz / L) * 0.08, nz = (dx / L) * 0.08;
      b.quad([a[0], hTop + 0.005, a[1]], [c[0], hTop + 0.005, c[1]], [c[0] + nx, hTop + 0.005, c[1] + nz], [a[0] + nx, hTop + 0.005, a[1] + nz]);
    }
    b.use('asphalt', [0, 240], false).hex(0xd4b43a);
    for (let k = 0; k < inner.length - 1; k++) {
      const sA = rg.s0 + ((rg.s1 - rg.s0) * k) / (inner.length - 1), sB = rg.s0 + ((rg.s1 - rg.s0) * (k + 1)) / (inner.length - 1);
      const o0 = atLat(rg.path, sA, rg.side * (CLEAR + 0.36)), o1 = atLat(rg.path, sB, rg.side * (CLEAR + 0.36));
      const A = loc(inner[k][0], inner[k][1], ox, oy), B = loc(inner[k + 1][0], inner[k + 1][1], ox, oy);
      const C = loc(o1[0], o1[1], ox, oy), D = loc(o0[0], o0[1], ox, oy);
      b.quad([A[0], hTop + 0.006, A[1]], [B[0], hTop + 0.006, B[1]], [C[0], hTop + 0.006, C[1]], [D[0], hTop + 0.006, D[1]]);
    }
    fence(b, outer, hTop, ox, oy);
    bollards(b, outer, hTop, ox, oy);
    const mid = (rg.s0 + rg.s1) / 2, lat = rg.side * (CLEAR + 1.55);
    nameBoard(i, rg.path, mid, lat);
    lamp(b, rg.path, rg.s0 + 14, lat, ox, oy, oh);
    lamp(b, rg.path, mid, lat, ox, oy, oh);
    lamp(b, rg.path, rg.s1 - 14, lat, ox, oy, oh);
    bench(b, rg.path, mid - 12, rg.side * (CLEAR + 1.95), ox, oy, oh);
    bench(b, rg.path, mid + 14, rg.side * (CLEAR + 1.95), ox, oy, oh);
  }

  // vágányközi zöld hálókerítés (B: 2020 észak felől / ív)
  {
    const s0 = 16940, s1 = 17070, pts: XY[] = [];
    for (let s = s0; s <= s1; s += 2) {
      const a = world.track.out.at(s), hit = world.track.in.project(a.x, a.y, 14); if (!hit) continue;
      const q = world.track.in.at(hit.s); pts.push([(a.x + q.x) / 2, (a.y + q.y) / 2]);
    }
    fence(b, pts, world.track.out.at(17000).h - oh + 0.04, ox, oy, 2.0);
  }

  const house = world.osm.way(481745852);
  if (house) stationHouse(i, house.p);

  // kis üzemi épület a túloldalon: OSM 493656706 train_station (A alaprajz, C magasság)
  const hut = world.osm.way(493656706);
  if (hut) {
    const pts: V2[] = []; for (let k = 0; k < hut.p.length; k += 2) pts.push(loc(hut.p[k], hut.p[k + 1], ox, oy));
    if (pts.length > 2) pts.pop();
    const y0 = world.track.out.at(16957).h - oh, y1 = y0 + 2.8;
    b.use('wall', [0, 400], true).hex(0xcfc6b4).prism(pts, y0, y1, { top: false });
    b.use('roof', [0, 400], true).hex(0x6a6e70).flat(pts, y1 + 0.06);
  }
}

export const station: StationDef = { index: 14, build };
