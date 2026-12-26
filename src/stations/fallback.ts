// Tartalék megálló: OSM-peronsáv + névtábla. A kész megállómodell ezt váltja le.
import type { TrackPath } from '../core/track.ts';
import type { V2 } from '../core/mesh.ts';
import type { WorldContext } from '../world/context.ts';
import type { StationInput } from './types.ts';
import { textSign } from '../core/signs.ts';

/** Peronél a vágánytengelytől legalább ennyi (m). C: űrszelvény + biztonság. */
const CLEAR = 1.55;
/** Tartalék peron szélessége a vágány felőli éltől (m). C: a HÉV oldalperonok jellemző mélysége. */
const WIDTH = 3.0;

/** A megálló közepének km-e: a peronélek közepéből, ennek híján a megállópontból. */
export function stationKm(i: Pick<StationInput, 'station' | 'world'>): number {
  const ks = i.station.platforms.filter((p) => p.poly).map((p) => { const q = p.poly!, n = q.length / 2; let x = 0, y = 0; for (let k = 0; k < q.length; k += 2) { x += q[k] / n; y += q[k + 1] / n; } return i.world.track.out.project(x, y, 80)?.s; }).filter((v): v is number => v !== undefined);
  return ks.length ? ks.reduce((a, v) => a + v, 0) / ks.length : i.station.out.s;
}

type XY = [number, number];
const local = (x: number, y: number, ox: number, oy: number): V2 => [x - ox, -(y - oy)];
function ptsOf(poly: number[]): XY[] {
  const p: XY[] = []; for (let k = 0; k < poly.length; k += 2) p.push([poly[k], poly[k + 1]]);
  if (p.length > 2 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.4) p.pop();
  return p;
}
function densify(pts: XY[], step = 4): XY[] {
  if (pts.length < 2) return pts; const o: XY[] = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(L / step));
    for (let k = 1; k <= n; k++) o.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
  }
  return o;
}
function nearest(world: WorldContext, x: number, y: number): { path: TrackPath; s: number; d: number; dist: number } | null {
  let best: { path: TrackPath; s: number; d: number; dist: number } | null = null;
  for (const path of [world.track.out, world.track.in]) { const p = path.project(x, y, 40); if (p && (!best || p.dist < best.dist)) best = { path, s: p.s, d: p.d, dist: p.dist }; }
  return best;
}
function atLat(path: TrackPath, s: number, lat: number): XY {
  const p = path.at(s); return [p.x + Math.sin(p.heading) * lat, p.y - Math.cos(p.heading) * lat];
}
function areaOf(pts: XY[]): number {
  let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2;
}
function closedPoly(poly: number[]): boolean {
  return poly.length >= 8 && Math.hypot(poly[0] - poly[poly.length - 2], poly[1] - poly[poly.length - 1]) < 0.4;
}
function clipClosed(world: WorldContext, pts: XY[]): XY[] {
  return pts.map(([x, y]) => {
    let q: XY = [x, y];
    for (const t of [world.track.out, world.track.in]) {
      const p = t.project(q[0], q[1], 4); if (!p || p.dist >= CLEAR) continue;
      q = atLat(t, p.s, (p.d >= 0 ? 1 : -1) * CLEAR);
    }
    return q;
  });
}
function clampOuter(world: WorldContext, path: TrackPath, s: number, side: number, din: number, dout: number): number {
  for (let w = dout; w >= din + 0.9; w -= 0.2) {
    const [x, y] = atLat(path, s, side * w); let ok = true;
    for (const t of [world.track.out, world.track.in]) { const p = t.project(x, y, 4); if (p && p.dist < CLEAR) { ok = false; break; } }
    if (ok) return w;
  }
  return din + 0.9;
}
function stripFromEdge(world: WorldContext, pts: XY[]): XY[] | null {
  const samples = densify(pts), inner: XY[] = [], outer: XY[] = [];
  for (const [x, y] of samples) {
    const n = nearest(world, x, y); if (!n) continue;
    const side = n.d >= 0 ? 1 : -1, din = Math.max(CLEAR, n.dist), dout = clampOuter(world, n.path, n.s, side, din, din + WIDTH);
    inner.push(atLat(n.path, n.s, side * din)); outer.push(atLat(n.path, n.s, side * dout));
  }
  if (inner.length < 2) return null;
  return [...inner, ...outer.reverse()];
}
function platformRing(world: WorldContext, poly: number[]): XY[] | null {
  const pts = ptsOf(poly); if (pts.length < 2) return null;
  if (closedPoly(poly) && areaOf(pts) > 40) return clipClosed(world, pts);
  return stripFromEdge(world, pts);
}

export function fallbackStation({ station, km, world, b, signs, chunk }: StationInput): void {
  const h = world.track.out.at(km).h - chunk.oh;
  for (const p of station.platforms) if (p.poly) {
    const ring = platformRing(world, p.poly); if (!ring || ring.length < 3) continue;
    b.use('concrete', [0, 1e9], true).prism(ring.map(([x, y]) => local(x, y, chunk.ox, chunk.oy)), h - 0.7, h + 0.3);
  }
  for (const side of [-3.5, 8]) b.with(world.track.out.frame(km, side, 0, chunk.ox, chunk.oy, chunk.oh), () => { b.use('metal').cyl([0, 0, 0], [0, 2.6, 0], 0.04); signs.panel(b, station.name, 0, 2.6, 0.03, 2.6, 0.45, textSign(station.name, { bg: '#1f5fae', fg: '#fff' }), { double: true }); });
}
