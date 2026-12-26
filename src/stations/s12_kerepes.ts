// Megálló 12: Kerepes. Állomásépület, oldalperonok, üzemi környezet.
import type { TrackPath } from '../core/track.ts';
import { textSign } from '../core/signs.ts';
import {
  EDGE_CLEAR, PLATFORM_H, kitBench, kitBin, kitLamp, kitNameSign, kitPlatformStrip,
  kitRailing, kitTimetable,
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
  for (let w = want; w >= 2.05; w -= 0.15) {
    const [x, y] = atLat(path, s, side * (EDGE_CLEAR + w));
    let ok = true;
    for (const t of [i.world.track.out, i.world.track.in]) { const p = t.project(x, y, 4); if (p && p.dist < EDGE_CLEAR) { ok = false; break; } }
    if (ok) return w;
  }
  return 2.05;
}

interface Plat { path: TrackPath; s0: number; s1: number; side: number; width: number }

function platformsOf(i: StationInput, width: number): Plat[] {
  const out: Plat[] = [];
  for (const p of i.station.platforms) {
    if (!p.poly) continue;
    const hits: { path: TrackPath; s: number }[] = [];
    for (const [x, y] of densify(ptsOf(p.poly))) { const n = nearest(i, x, y); if (n) hits.push(n); }
    if (hits.length < 2) continue;
    const path = hits[0].path, side = outerSide(i, path, hits[0].s);
    let s0 = hits[0].s, s1 = hits[0].s; for (const h of hits) { s0 = Math.min(s0, h.s); s1 = Math.max(s1, h.s); }
    out.push({ path, s0, s1, side, width: platWidth(i, path, (s0 + s1) / 2, side, width) });
  }
  return out;
}

function furnish(i: StationInput, plat: Plat): void {
  const inner = plat.side * EDGE_CLEAR, outer = plat.side * (EDGE_CLEAR + plat.width);
  kitPlatformStrip(i, { path: plat.path, s0: plat.s0, s1: plat.s1, latInner: inner, latOuter: outer, surface: 'asphalt' });
  const mid = (plat.s0 + plat.s1) / 2, lat = plat.side * (EDGE_CLEAR + plat.width - 0.5);
  kitNameSign(i, { path: plat.path, s: mid, lateral: lat });
  kitTimetable(i, { path: plat.path, s: mid + 3.5, lateral: lat });
  for (let s = plat.s0 + 10; s < plat.s1 - 6; s += 22) kitLamp(i, { path: plat.path, s, lateral: lat });
  kitBench(i, { path: plat.path, s: mid - 10, lateral: lat, kind: 'green' });
  kitBin(i, { path: plat.path, s: mid + 8, lateral: lat });
}

/** Felvételi épület: OSM 1352448581. Homlokzat fotóról (B), magasság C. */
function stationHouse(i: StationInput): void {
  const { b, chunk, world, signs } = i, path = world.track.out, km = 11894.6, lat = 21.6;
  const [cx, cy] = atLat(path, km, lat), g = world.ground.heightAt(cx, cy) - chunk.oh;
  b.with(path.frame(km, lat, 0, chunk.ox, chunk.oy, chunk.oh), () => {
    b.use('wall', [0, 600], true).hex(0xd5e0b8).box(0, g, 0, 10.4, 7.3, 20.8);
    b.use('wall', [0, 600], true).hex(0x8a8680).box(0, g, 0, 10.5, 1.15, 20.9);
    b.use('roof', [0, 600], true).hex(0x8a4030);
    b.quad([-6.0, g + 7.3, 11.2], [6.0, g + 7.3, 11.2], [0.3, g + 9.4, 11.2], [-0.3, g + 9.4, 11.2]);
    b.quad([6.0, g + 7.3, -11.2], [-6.0, g + 7.3, -11.2], [-0.3, g + 9.4, -11.2], [0.3, g + 9.4, -11.2]);
    b.quad([-6.0, g + 7.3, -11.2], [-6.0, g + 7.3, 11.2], [-0.3, g + 9.4, 11.2], [-0.3, g + 9.4, -11.2]);
    b.quad([6.0, g + 7.3, 11.2], [6.0, g + 7.3, -11.2], [0.3, g + 9.4, -11.2], [0.3, g + 9.4, 11.2]);
    b.use('wall', [0, 180], true).hex(0xc5d4a4).box(-5.7, g + 7.3, 0, 0.4, 1.6, 3.4);
    b.use('st_metal', [0, 180], true).hex(0x2f6b45).box(-5.75, g + 8.55, 0, 0.12, 0.7, 0.7);
    b.use('wall', [0, 180], false).hex(0xf2f2ea).box(-5.82, g + 8.62, 0, 0.04, 0.55, 0.55);
    b.use('st_metal', [0, 180], true).hex(0x3d6b4a);
    for (const z of [-8.2, -5.4, -2.6, 2.6, 5.4, 8.2]) {
      b.box(-5.22, g + 1.45, z, 0.08, 1.7, 1.15);
      b.box(-5.22, g + 4.55, z, 0.08, 1.55, 1.05);
    }
    b.hex(0x1f4a32).box(-5.24, g, 0, 0.1, 2.5, 1.25);
    signs.panel(b, 'kerepes-haz', -5.4, g + 3.15, 0, 2.4, 0.42, textSign('Kerepes', { bg: '#1f5fae', fg: '#fff' }));
  });
  b.color(1);
}

function latticeMast(i: StationInput, km: number, lat: number): void {
  const { b, chunk, world } = i;
  b.with(world.track.out.frame(km, lat, 0, chunk.ox, chunk.oy, chunk.oh), () => {
    b.use('st_metal', [0, 500], true).hex(0x3d6b4a);
    for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [0.18, 0.18], [-0.18, 0.18]] as [number, number][]) b.cyl([x, 0, z], [x * 0.4, 7.2, z * 0.4], 0.035, 0.03, 5);
    b.box(0, 7.15, 0, 1.6, 0.08, 0.08);
  });
  b.color(1);
}

function flood(i: StationInput, km: number, lat: number): void {
  const { b, chunk, world } = i;
  b.with(world.track.out.frame(km, lat, 0, chunk.ox, chunk.oy, chunk.oh), () => {
    b.use('st_metal', [0, 450], true).hex(0x6a7074).cyl([0, 0, 0], [0, 11.5, 0], 0.12, 0.08, 8);
    b.box(0, 11.3, 0, 1.4, 0.25, 0.5);
  });
  b.color(1);
}

export function build(i: StationInput): void {
  // Vágánytengely-távolság itt ~3,34 m: keskenyebb peron, hogy ne fedje a vágányt.
  for (const p of platformsOf(i, 2.35)) furnish(i, p);
  stationHouse(i);
  latticeMast(i, 11840, -6.5); latticeMast(i, 11905, -6.5);
  flood(i, 11820, 14); flood(i, 11940, 14);
  kitRailing(i, { path: i.world.track.in, s0: 11790, s1: 11930, lateral: 8.2, kind: 'mesh', up: 0, height: 1.15 });
}

export const station: StationDef = { index: 12, build };
