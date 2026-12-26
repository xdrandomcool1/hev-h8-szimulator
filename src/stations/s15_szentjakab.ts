// Megálló 15: Szentjakab. OSM-peronok + a 2023-as Commons-fotókon látható elemek.
// Az ADATLAP szerint „nincs használható fotó”; a photos_index a képeket a 30_line_general csoportba tette.
// Ami a fotón nem olvasható, C. Részleteket nem állítok tényként.
import { Matrix4 } from 'three';
import type { TrackPath } from '../core/track.ts';
import type { V2 } from '../core/mesh.ts';
import type { WorldContext } from '../world/context.ts';
import type { StationDef, StationInput } from './types.ts';
import { textSign } from '../core/signs.ts';

const CLEAR = 1.58;
const DECK = 0.30;
/** Peronszélesség. C: fotóarány, OSM csak élt ad. */
const WIDTH = 2.55;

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
function platRange(world: WorldContext, poly: number[]): { path: TrackPath; s0: number; s1: number; side: number; shelter: boolean } | null {
  const pts: XY[] = []; for (let k = 0; k < poly.length; k += 2) pts.push([poly[k], poly[k + 1]]);
  if (pts.length < 2) return null;
  let path: TrackPath | null = null, side = 1, s0 = 1e9, s1 = -1e9, n = 0;
  for (const [x, y] of pts) {
    const hit = nearestPath(world, x, y); if (!hit) continue;
    path = hit.path; side = hit.d >= 0 ? 1 : -1; s0 = Math.min(s0, hit.s); s1 = Math.max(s1, hit.s); n++;
  }
  if (!path || n < 2 || s1 - s0 < 8) return null;
  return { path, s0, s1, side, shelter: false };
}
function strip(world: WorldContext, path: TrackPath, s0: number, s1: number, side: number, ox: number, oy: number): { inner: XY[]; outer: XY[]; ring: V2[] } {
  const inner: XY[] = [], outer: XY[] = [];
  const n = Math.max(2, Math.round((s1 - s0) / 2));
  for (let i = 0; i <= n; i++) {
    const s = s0 + ((s1 - s0) * i) / n;
    const dout = clampOuter(world, path, s, side, CLEAR, CLEAR + WIDTH);
    inner.push(atLat(path, s, side * CLEAR)); outer.push(atLat(path, s, side * dout));
  }
  const ring: V2[] = [...inner.map(([x, y]) => loc(x, y, ox, oy)), ...outer.map(([x, y]) => loc(x, y, ox, oy)).reverse()];
  return { inner, outer, ring };
}
function deckH(path: TrackPath, s: number, oh: number): number { return path.at(s).h - oh + DECK; }

/** közös, éjjel világító peronlámpa; a karja a vágány felé néz */
function lamp(b: StationInput['b'], path: TrackPath, s: number, lat: number, ox: number, oy: number, oh: number): void {
  b.with(path.frame(s, lat, DECK, ox, oy, oh).multiply(new Matrix4().makeRotationY(lat >= 0 ? Math.PI / 2 : -Math.PI / 2)), () => { b.inst('st_lamp', undefined, [0, 500]); });
}
function bench(b: StationInput['b'], path: TrackPath, s: number, lat: number, ox: number, oy: number, oh: number): void {
  b.with(path.frame(s, lat, DECK, ox, oy, oh), () => {
    b.use('metal', [0, 150], true).hex(0x2a4f8a);
    b.box(0, 0.38, 0, 1.45, 0.05, 0.4); b.box(0, 0.43, 0.17, 1.45, 0.36, 0.05);
    for (const x of [-0.6, 0.6]) b.box(x, 0, 0, 0.05, 0.38, 0.36);
  });
}
function nameBoard(i: StationInput, path: TrackPath, s: number, lat: number): void {
  const { b, signs, chunk } = i;
  b.with(path.frame(s, lat, DECK, chunk.ox, chunk.oy, chunk.oh), () => {
    b.use('metal', [0, 380], true).hex(0x4a5560).cyl([0, 0, 0], [0, 2.5, 0], 0.04);
    signs.panel(b, 'nev:Szentjakab', 0, 2.5, 0.04, 2.3, 0.4, textSign('Szentjakab', { bg: '#1a4f9c', fg: '#ffffff', weight: '700' }), { double: true, range: [0, 380] });
  });
}
function glassShelter(i: StationInput, path: TrackPath, s: number, lat: number): void {
  const { b, chunk } = i;
  b.with(path.frame(s, lat, DECK, chunk.ox, chunk.oy, chunk.oh), () => {
    b.use('metal', [0, 220], true).hex(0x6a7270);
    for (const x of [-1.6, 1.6]) for (const z of [-0.7, 0.7]) b.cyl([x, 0, z], [x, 2.25, z], 0.04, 0.04, 6);
    b.use('wall', [0, 220], false).hex(0x8aa0a8);
    b.quad([-1.6, 0.15, 0.7], [1.6, 0.15, 0.7], [1.6, 2.15, 0.7], [-1.6, 2.15, 0.7]);
    b.use('roof', [0, 220], true).hex(0x5a6260).box(0, 2.25, 0, 3.5, 0.08, 1.7);
  });
}

function build(i: StationInput): void {
  const { station, world, b, chunk } = i, ox = chunk.ox, oy = chunk.oy, oh = chunk.oh;
  for (const p of station.platforms) {
    if (!p.poly) continue;
    const rg = platRange(world, p.poly); if (!rg) continue;
    const { inner, ring } = strip(world, rg.path, rg.s0, rg.s1, rg.side, ox, oy);
    const hTop = deckH(rg.path, (rg.s0 + rg.s1) / 2, oh);
    b.use('concrete', [0, 1e9], true).hex(0xb5b1a6).prism(ring, hTop - 0.5, hTop - 0.04);
    b.use('asphalt', [0, 1e9], false).hex(0xc0bcb2).flat(ring, hTop);
    b.use('concrete', [0, 260], false).hex(0xf0f0ec);
    for (let k = 0; k < inner.length - 1; k++) {
      const a = loc(inner[k][0], inner[k][1], ox, oy), c = loc(inner[k + 1][0], inner[k + 1][1], ox, oy);
      const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz) || 1;
      b.quad([a[0], hTop + 0.005, a[1]], [c[0], hTop + 0.005, c[1]], [c[0] - dz / L * 0.07, hTop + 0.005, c[1] + dx / L * 0.07], [a[0] - dz / L * 0.07, hTop + 0.005, a[1] + dx / L * 0.07]);
    }
    const mid = (rg.s0 + rg.s1) / 2, lat = rg.side * (CLEAR + 1.45);
    nameBoard(i, rg.path, mid, lat);
    lamp(b, rg.path, rg.s0 + 10, lat, ox, oy, oh);
    lamp(b, rg.path, rg.s1 - 10, lat, ox, oy, oh);
    bench(b, rg.path, mid + 6, rg.side * (CLEAR + 1.85), ox, oy, oh);
    if (p.shelter === 'yes' || p.tags?.shelter === 'yes') glassShelter(i, rg.path, mid - 4, rg.side * (CLEAR + 1.7));
    // menetrend-tábla (B: fotó 1)
    b.with(rg.path.frame(mid + 12, lat, DECK, ox, oy, oh), () => {
      b.use('metal', [0, 160], true).hex(0x3a5a8a).box(0, 0.9, 0, 0.08, 1.5, 0.7);
      i.signs.panel(b, 'szjak-info', 0.05, 1.55, 0, 0.62, 0.85, textSign('Szentjakab\nH8', { bg: '#e8eef6', fg: '#1a3050', weight: '600' }), { range: [0, 160] });
    });
  }
}

export const station: StationDef = { index: 15, build };
