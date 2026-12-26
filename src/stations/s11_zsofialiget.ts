// Megálló 11: Zsófialiget. Eltolt oldalperonok a 3-as út mellett.
import type { TrackPath } from '../core/track.ts';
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

function furnish(i: StationInput, plat: Plat, shelter: boolean): void {
  const inner = plat.side * EDGE_CLEAR, outer = plat.side * (EDGE_CLEAR + plat.width);
  kitPlatformStrip(i, { path: plat.path, s0: plat.s0, s1: plat.s1, latInner: inner, latOuter: outer, surface: 'asphalt' });
  kitRailing(i, { path: plat.path, s0: plat.s0, s1: plat.s1, lateral: plat.side * (EDGE_CLEAR + plat.width - 0.08), kind: 'mesh', up: PLATFORM_H });
  const mid = (plat.s0 + plat.s1) / 2, lat = plat.side * (EDGE_CLEAR + plat.width - 0.55);
  kitNameSign(i, { path: plat.path, s: mid, lateral: lat, name: 'Zsófialiget' });
  kitTimetable(i, { path: plat.path, s: mid + 3.5, lateral: lat });
  for (let s = plat.s0 + 10; s < plat.s1 - 6; s += 22) kitLamp(i, { path: plat.path, s, lateral: lat });
  if (shelter) {
    const s = mid + 6, sl = plat.side * (EDGE_CLEAR + plat.width - 1.15);
    kitShelter(i, { path: plat.path, s, lateral: sl, type: 'glass' });
    kitBench(i, { path: plat.path, s, lateral: sl, kind: 'green' });
  }
  kitBin(i, { path: plat.path, s: plat.s0 + 8, lateral: lat });
}

export function build(i: StationInput): void {
  const plats = platformsOf(i, 2.7);
  kitMidFence(i, 11002, 11114); // B: fotók
  plats.forEach((p, k) => furnish(i, p, true));
  const road = plats.find((p) => p.path === i.world.track.in);
  if (road) kitRailing(i, { path: road.path, s0: road.s0, s1: road.s1, lateral: road.side * (EDGE_CLEAR + road.width + 1.5), kind: 'green', up: 0, height: 0.85 });
}

export const station: StationDef = { index: 11, build };
