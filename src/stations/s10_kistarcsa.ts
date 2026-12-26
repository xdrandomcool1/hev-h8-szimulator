// Megálló 10: Kistarcsa. Eltolt oldalperonok, felvételi épület, gyalogos átjáró.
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
  for (let w = want; w >= 2.15; w -= 0.15) {
    const [x, y] = atLat(path, s, side * (EDGE_CLEAR + w));
    let ok = true;
    for (const t of [i.world.track.out, i.world.track.in]) { const p = t.project(x, y, 4); if (p && p.dist < EDGE_CLEAR) { ok = false; break; } }
    if (ok) return w;
  }
  return 2.15;
}

interface Plat { path: TrackPath; s0: number; s1: number; side: number; width: number; /** a két vágány között fekszik */ island: boolean }

function platformsOf(i: StationInput, width: number): Plat[] {
  const out: Plat[] = [];
  for (const p of i.station.platforms) {
    if (!p.poly) continue;
    const hits: { path: TrackPath; s: number }[] = [];
    for (const [x, y] of densify(ptsOf(p.poly))) { const n = nearest(i, x, y); if (n) hits.push(n); }
    if (hits.length < 2) continue;
    // B (2023-09-29 fotók): a befelé peron keskeny sáv a két vágány között; az OSM-vonal is oda esik
    const path = hits[0].path, other = path === i.world.track.out ? i.world.track.in : i.world.track.out, pm = p.poly, q = path.project(pm[0], pm[1], 20), r = other.project(pm[0], pm[1], 20), island = !!q && !!r && q.dist + r.dist < 6.2, side = island ? Math.sign(q!.d) : outerSide(i, path, hits[0].s);
    let s0 = hits[0].s, s1 = hits[0].s; for (const h of hits) { s0 = Math.min(s0, h.s); s1 = Math.max(s1, h.s); }
    out.push({ path, s0, s1, side, width: platWidth(i, path, (s0 + s1) / 2, side, width), island });
  }
  return out;
}

function furnish(i: StationInput, plat: Plat): void {
  const inner = plat.side * EDGE_CLEAR, outer = plat.side * (EDGE_CLEAR + plat.width);
  kitPlatformStrip(i, { path: plat.path, s0: plat.s0, s1: plat.s1, latInner: inner, latOuter: outer, surface: 'asphalt' });
  if (!plat.island) kitRailing(i, { path: plat.path, s0: plat.s0, s1: plat.s1, lateral: plat.side * (EDGE_CLEAR + plat.width - 0.08), kind: 'green', up: PLATFORM_H });
  const mid = (plat.s0 + plat.s1) / 2, lat = plat.side * (EDGE_CLEAR + plat.width - 0.55);
  kitNameSign(i, { path: plat.path, s: mid, lateral: lat });
  kitTimetable(i, { path: plat.path, s: mid + 3.5, lateral: lat });
  for (let s = plat.s0 + 10; s < plat.s1 - 6; s += 22) kitLamp(i, { path: plat.path, s, lateral: lat });
  kitBench(i, { path: plat.path, s: mid - 8, lateral: lat, kind: 'green' });
  kitBin(i, { path: plat.path, s: mid + 8, lateral: lat });
}

/** Felvételi épület az OSM 688696187 közelében. Homlokzat fotóról (B), magasság C. */
function stationHouse(i: StationInput): void {
  const { b, chunk, world, signs } = i, path = world.track.out, km = 10706.5, lat = -13.4;
  const [hx, hy] = atLat(path, km, lat), g = world.ground.heightAt(hx, hy) - chunk.oh;
  b.with(path.frame(km, lat, 0, chunk.ox, chunk.oy, chunk.oh), () => {
    b.use('wall', [0, 500], true).hex(0xefe6c8).box(0, g, 0, 8.2, 3.55, 24.5);
    b.use('wall', [0, 500], true).hex(0x8a8a86).box(0, g, 0, 8.3, 0.55, 24.6);
    b.use('roof', [0, 500], true).hex(0xa33b2c);
    b.quad([-4.4, g + 3.55, 12.55], [4.4, g + 3.55, 12.55], [0.2, g + 5.15, 12.55], [-0.2, g + 5.15, 12.55]);
    b.quad([4.4, g + 3.55, -12.55], [-4.4, g + 3.55, -12.55], [-0.2, g + 5.15, -12.55], [0.2, g + 5.15, -12.55]);
    b.quad([-4.4, g + 3.55, -12.55], [-4.4, g + 3.55, 12.55], [-0.2, g + 5.15, 12.55], [-0.2, g + 5.15, -12.55]);
    b.quad([4.4, g + 3.55, 12.55], [4.4, g + 3.55, -12.55], [0.2, g + 5.15, -12.55], [0.2, g + 5.15, 12.55]);
    b.use('st_metal', [0, 180], true).hex(0x2f6b45);
    for (const z of [-9, -5.5, -2, 2.2, 6.5, 9.5]) b.box(4.12, g + 1.15, z, 0.08, 1.35, 1.05);
    b.hex(0x1f4a32).box(4.14, g, 0.4, 0.1, 2.35, 1.15);
    signs.panel(b, 'kistarcsa-varo', 4.25, g + 2.72, 0.4, 1.45, 0.26, textSign('VÁRÓTEREM', { bg: '#d8d0b8', fg: '#222', weight: '700' }));
    signs.panel(b, 'kistarcsa-nev', 4.25, g + 3.15, -4.2, 3.4, 0.48, textSign('KISTARCSA', { bg: '#f4f0e4', fg: '#1a1a1a', weight: '700' }));
  });
  b.color(1);
}

/** Nyitott fapavilon cserépsátorral a felvételi épület mellett. B: 2023-09-29_Kistarcsa_7 fotó; hely és méret C. */
function pavilion(i: StationInput): void {
  const { b, chunk, world } = i, path = world.track.out, km = 10668, lat = -9.6, [hx, hy] = atLat(path, km, lat), g = world.ground.heightAt(hx, hy) - chunk.oh;
  b.with(path.frame(km, lat, 0, chunk.ox, chunk.oy, chunk.oh), () => {
    const y = g - (path.at(km).h - chunk.oh), w = 2.5, d = 3.4, h = 2.5; b.use('st_wood', [0, 400], true).hex(0x9a6a3c);
    for (const x of [-w, w]) for (const z of [-d, 0, d]) b.box(x, y - 0.3, z, 0.18, h + 0.3, 0.18); for (const x of [-w, w]) b.box(x, y + 0.35, 0, 0.08, 0.5, d * 2).box(x, y + h, 0, 0.2, 0.2, d * 2 + 0.4); for (const z of [-d, d]) b.box(0, y + h, z, w * 2, 0.2, 0.2); b.box(0, y, 0, 0.5, 0.45, d * 1.4);
    b.use('st_concrete', [0, 300], false).color(0.8).box(0, y - 0.3, 0, w * 2 + 0.6, 0.32, d * 2 + 0.6); b.use('roof', [0, 600], true).hex(0x9c5a3e); const e = y + h + 0.16, t = e + 1.9, X = w + 0.6, Z = d + 0.6, r = 1.1;
    b.quad([-X, e, Z], [X, e, Z], [0, t, r], [0, t, r]).quad([X, e, -Z], [-X, e, -Z], [0, t, -r], [0, t, -r]).quad([X, e, Z], [X, e, -Z], [0, t, -r], [0, t, r]).quad([-X, e, -Z], [-X, e, Z], [0, t, r], [0, t, -r]);
  }); b.color(1);
}

function footXing(i: StationInput): void {
  const { b, chunk, world } = i, km = 10702.2;
  b.use('st_asphalt', [0, 200], false).color(0.4);
  for (const path of [world.track.out, world.track.in]) {
    b.with(path.frame(km, 0, 0.02, chunk.ox, chunk.oy, chunk.oh), () => { b.box(0, 0, 0, 4.2, 0.04, 2.1); });
  }
  b.color(1);
}

export function build(i: StationInput): void {
  for (const p of platformsOf(i, 2.85)) furnish(i, p);
  stationHouse(i); pavilion(i); footXing(i);
}

export const station: StationDef = { index: 10, build };
