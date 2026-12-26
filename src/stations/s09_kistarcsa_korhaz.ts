// Megálló 9: Kistarcsa, kórház. Oldalperonok, gyalogos aluljáró a Gödöllő felőli végen.
import type { TrackPath } from '../core/track.ts';
import { textSign } from '../core/signs.ts';
import {
  EDGE_CLEAR, PLATFORM_H, kitBench, kitBin, kitLamp, kitNameSign, kitPlatformStrip,
  kitRailing, kitMidFence, kitShelter, kitTimetable,
} from './kit/index.ts';
import type { StationDef, StationInput } from './types.ts';

type XY = [number, number];
function ptsOf(poly: number[]): XY[] {
  const p: XY[] = []; for (let k = 0; k < poly.length; k += 2) p.push([poly[k], poly[k + 1]]);
  if (p.length > 2 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.4) p.pop();
  return p;
}
function densify(pts: XY[], step = 3): XY[] {
  if (pts.length < 2) return pts; const o: XY[] = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(L / step));
    for (let k = 1; k <= n; k++) o.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
  }
  return o;
}
function atLat(path: TrackPath, s: number, lat: number): XY {
  const p = path.at(s); return [p.x + Math.sin(p.heading) * lat, p.y - Math.cos(p.heading) * lat];
}
function nearest(i: StationInput, x: number, y: number): { path: TrackPath; s: number } | null {
  let best: { path: TrackPath; s: number; dist: number } | null = null;
  for (const path of [i.world.track.out, i.world.track.in]) {
    const p = path.project(x, y, 40); if (p && (!best || p.dist < best.dist)) best = { path, s: p.s, dist: p.dist };
  }
  return best;
}
function outerSide(i: StationInput, path: TrackPath, s: number): number {
  const p = path.at(s), other = path === i.world.track.out ? i.world.track.in : i.world.track.out;
  const q = other.project(p.x, p.y, 20); return q && q.d >= 0 ? -1 : 1;
}
function platWidth(i: StationInput, path: TrackPath, s: number, side: number, want: number): number {
  for (let w = want; w >= 2.15; w -= 0.15) {
    const [x, y] = atLat(path, s, side * (EDGE_CLEAR + w));
    let ok = true;
    for (const t of [i.world.track.out, i.world.track.in]) { const p = t.project(x, y, 4); if (p && p.dist < EDGE_CLEAR) { ok = false; break; } }
    if (ok) return w;
  }
  return 2.15;
}

interface Plat { path: TrackPath; s0: number; s1: number; side: number; width: number; shelter: boolean }

function platformsOf(i: StationInput, width: number): Plat[] {
  const out: Plat[] = [];
  for (const p of i.station.platforms) {
    if (!p.poly) continue;
    const hits: { path: TrackPath; s: number }[] = [];
    for (const [x, y] of densify(ptsOf(p.poly))) { const n = nearest(i, x, y); if (n) hits.push(n); }
    if (hits.length < 2) continue;
    const path = hits[0].path, side = outerSide(i, path, hits[0].s);
    let s0 = hits[0].s, s1 = hits[0].s; for (const h of hits) { s0 = Math.min(s0, h.s); s1 = Math.max(s1, h.s); }
    out.push({ path, s0, s1, side, width: platWidth(i, path, (s0 + s1) / 2, side, width), shelter: p.shelter === 'yes' });
  }
  return out;
}

function furnish(i: StationInput, plat: Plat, rail: 'mesh' | 'palisade' | 'green'): void {
  const inner = plat.side * EDGE_CLEAR, outer = plat.side * (EDGE_CLEAR + plat.width);
  kitPlatformStrip(i, { path: plat.path, s0: plat.s0, s1: plat.s1, latInner: inner, latOuter: outer, surface: 'asphalt', yellow: true, white: true });
  kitRailing(i, { path: plat.path, s0: plat.s0, s1: plat.s1, lateral: plat.side * (EDGE_CLEAR + plat.width - 0.08), kind: rail, up: PLATFORM_H });
  const mid = (plat.s0 + plat.s1) / 2, lat = plat.side * (EDGE_CLEAR + plat.width - 0.55);
  kitNameSign(i, { path: plat.path, s: mid, lateral: lat });
  kitTimetable(i, { path: plat.path, s: mid + 4, lateral: lat });
  for (let s = plat.s0 + 10; s < plat.s1 - 6; s += 22) kitLamp(i, { path: plat.path, s, lateral: lat });
  if (plat.shelter) {
    const s = plat.s0 + (plat.s1 - plat.s0) * 0.45, sl = plat.side * (EDGE_CLEAR + plat.width - 1.15);
    kitShelter(i, { path: plat.path, s, lateral: sl, type: 'canopy' });
    kitBench(i, { path: plat.path, s, lateral: sl, kind: 'green' });
  }
  kitBin(i, { path: plat.path, s: plat.s0 + 8, lateral: lat });
}

/** Gyalogos aluljáró: OSM tunnel 120021902, km 9664. Lépcsőház-méret fotóarányból: C. */
function underpass(i: StationInput): void {
  const { b, chunk, world, signs } = i, km = 9664.3;
  const house = (path: TrackPath, side: number, tag: string) => {
    const lat = side * (EDGE_CLEAR + 3.05 + 2.4);
    b.with(path.frame(km + 1.0, lat, 0, chunk.ox, chunk.oy, chunk.oh), () => {
      b.use('wall', [0, 450], true).hex(0xd2c8b4).box(0, 0, 0, 4.4, 2.9, 5.2);
      b.use('st_glass_dark', [0, 450], false).box(-side * 2.18, 0.12, -1.2, 0.06, 2.4, 2.3);
      b.use('wall', [0, 450], true).hex(0xbdb4a4).box(0, 2.9, 0, 4.7, 0.2, 5.5);
      signs.panel(b, `alul-${tag}`, -side * 2.24, 2.55, 0.4, 1.5, 0.3, textSign('Aluljáró', { bg: '#d8d2c4', fg: '#222' }));
    });
    b.with(path.frame(km - 3.2, side * (EDGE_CLEAR + 2.35), 0, chunk.ox, chunk.oy, chunk.oh), () => {
      b.use('st_concrete', [0, 180], true).color(0.82);
      for (let k = 0; k < 9; k++) b.box(0, PLATFORM_H - 0.12 - k * 0.22, 1.7 - k * 0.30, 2.0, 0.22, 0.32);
      b.use('st_metal', [0, 180], true).hex(0xb8c0c4);
      b.cyl([-1.05, PLATFORM_H, 1.7], [-1.05, PLATFORM_H - 2.0, -0.9], 0.025, 0.025, 5);
      b.cyl([1.05, PLATFORM_H, 1.7], [1.05, PLATFORM_H - 2.0, -0.9], 0.025, 0.025, 5);
    });
    b.color(1);
  };
  house(world.track.out, -1, 'A'); house(world.track.in, 1, 'B');
}

function fence(i: StationInput, plat: Plat): void {
  kitRailing(i, { path: plat.path, s0: plat.s0 - 6, s1: plat.s1 + 16, lateral: plat.side * (EDGE_CLEAR + plat.width + 0.7), kind: 'mesh', up: 0, height: 1.7 });
}

export function build(i: StationInput): void {
  const plats = platformsOf(i, 3.05);
  for (const p of plats) { furnish(i, p, 'mesh'); fence(i, p); }
  kitMidFence(i, 9505, 9640); // B: fotók
  underpass(i);
}

export const station: StationDef = { index: 9, build };
