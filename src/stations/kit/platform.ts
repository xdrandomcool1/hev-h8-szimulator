// Peronburkolat, szegély, sárga vonal, taktilis sáv.
import type { TrackPath } from '../../core/track.ts';
import type { V2 } from '../../core/mesh.ts';
import type { WorldContext } from '../../world/context.ts';
import type { StationInput } from '../types.ts';
import { EDGE_CLEAR, PLATFORM_H, PLATFORM_W, TACTILE_W, WHITE_W, YELLOW_INSET, YELLOW_W } from './dims.ts';

export type KitSurface = 'asphalt' | 'paver' | 'concrete';
export interface KitPlatformOpts {
  surface?: KitSurface;
  tactile?: boolean;
  yellow?: boolean;
  white?: boolean;
  height?: number;
}

type XY = [number, number];
const MAT: Record<KitSurface, string> = { asphalt: 'st_asphalt', paver: 'st_paver', concrete: 'st_concrete' };
const local = (x: number, y: number, ox: number, oy: number): V2 => [x - ox, -(y - oy)];

function ptsOf(poly: number[]): XY[] {
  const p: XY[] = []; for (let k = 0; k < poly.length; k += 2) p.push([poly[k], poly[k + 1]]);
  if (p.length > 2 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.4) p.pop();
  return p;
}
function densify(pts: XY[], step = 2.5): XY[] {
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
      const p = t.project(q[0], q[1], 4); if (!p || p.dist >= EDGE_CLEAR) continue;
      q = atLat(t, p.s, (p.d >= 0 ? 1 : -1) * EDGE_CLEAR);
    }
    return q;
  });
}
function clampOuter(world: WorldContext, path: TrackPath, s: number, side: number, din: number, dout: number): number {
  for (let w = dout; w >= din + 0.9; w -= 0.2) {
    const [x, y] = atLat(path, s, side * w); let ok = true;
    for (const t of [world.track.out, world.track.in]) { const p = t.project(x, y, 4); if (p && p.dist < EDGE_CLEAR) { ok = false; break; } }
    if (ok) return w;
  }
  return din + 0.9;
}
function stripFromEdge(world: WorldContext, pts: XY[]): { ring: XY[]; inner: XY[]; outer: XY[] } | null {
  const samples = densify(pts), inner: XY[] = [], outer: XY[] = [];
  for (const [x, y] of samples) {
    const n = nearest(world, x, y); if (!n) continue;
    const side = n.d >= 0 ? 1 : -1, din = Math.max(EDGE_CLEAR, n.dist), dout = clampOuter(world, n.path, n.s, side, din, din + PLATFORM_W);
    inner.push(atLat(n.path, n.s, side * din)); outer.push(atLat(n.path, n.s, side * dout));
  }
  if (inner.length < 2) return null;
  return { ring: [...inner, ...[...outer].reverse()], inner, outer };
}
function platformRing(world: WorldContext, poly: number[]): { ring: XY[]; inner: XY[]; outer?: XY[] } | null {
  const pts = ptsOf(poly); if (pts.length < 2) return null;
  if (closedPoly(poly) && areaOf(pts) > 40) {
    const ring = clipClosed(world, pts), inner = ring.filter(([x, y]) => { const n = nearest(world, x, y); return n && n.dist < 2.5; });
    return { ring, inner: inner.length >= 2 ? inner : ring };
  }
  return stripFromEdge(world, pts);
}

function offsetFromTrack(world: WorldContext, pts: XY[], dist: number): XY[] {
  return pts.map(([x, y]) => {
    const n = nearest(world, x, y); if (!n) return [x, y] as XY;
    const side = n.d >= 0 ? 1 : -1; return atLat(n.path, n.s, side * (n.dist + dist));
  });
}
/** a legközelebbi vágány sínkoronája a pontnál, a darab origójához képest: a peron követi a pálya lejtését */
function railH(i: StationInput, x: number, y: number): number { const n = nearest(i.world, x, y); return (n ? n.path.at(n.s).h : i.world.track.out.at(i.km).h) - i.chunk.oh; }
function band(i: StationInput, a: XY[], c: XY[], up: number, mat: string, hex: number | null, range: [number, number]): void {
  if (a.length < 2 || c.length < 2) return;
  const { b, chunk } = i; b.use(mat, range, false).shadow(false); if (hex !== null) b.hex(hex); else b.color(1);
  const n = Math.min(a.length, c.length);
  for (let k = 0; k < n - 1; k++) {
    const A = local(a[k][0], a[k][1], chunk.ox, chunk.oy), B = local(a[k + 1][0], a[k + 1][1], chunk.ox, chunk.oy);
    const C = local(c[k + 1][0], c[k + 1][1], chunk.ox, chunk.oy), D = local(c[k][0], c[k][1], chunk.ox, chunk.oy);
    const y0 = railH(i, a[k][0], a[k][1]) + up, y1 = railH(i, a[k + 1][0], a[k + 1][1]) + up; b.quadUp([A[0], y0, A[1]], [B[0], y1, B[1]], [C[0], y1, C[1]], [D[0], y0, D[1]]);
  }
}

/** Sáv a belső és külső él között; magassága pontonként a sínhez igazodik. */
function buildSlope(i: StationInput, inner: XY[], outer: XY[], hgt: number, surf: string): void {
  const { b, chunk } = i, n = Math.min(inner.length, outer.length), P = (p: XY, h: number): [number, number, number] => { const q = local(p[0], p[1], chunk.ox, chunk.oy); return [q[0], h, q[1]]; }, H = inner.slice(0, n).map((p) => railH(i, p[0], p[1]) + hgt), D = 1.3;
  for (let k = 0; k < n - 1; k++) {
    b.use(surf, [0, 1e9], true).color(1).quadUp(P(inner[k], H[k]), P(inner[k + 1], H[k + 1]), P(outer[k + 1], H[k + 1]), P(outer[k], H[k])); b.use('st_concrete', [0, 1e9], true).color(0.86);
    for (const e of [inner, outer]) b.quad(P(e[k], H[k] - D), P(e[k + 1], H[k + 1] - D), P(e[k + 1], H[k + 1] - (e === inner ? 0.24 : 0)), P(e[k], H[k] - (e === inner ? 0.24 : 0)));
    // a szegélykő vágány felőli lapja is meszelt, kopottan
    { const w = 0.74 + 0.2 * Math.abs(Math.sin(k * 7.3 + inner[0][0])); b.use('st_paint', [0, 420], true).color(w * 0.8, w * 0.78, w * 0.7); b.quad(P(inner[k], H[k] - 0.24), P(inner[k + 1], H[k + 1] - 0.24), P(inner[k + 1], H[k + 1]), P(inner[k], H[k])); }
  }
  for (const k of [0, n - 1]) b.quad(P(inner[k], H[k] - D), P(outer[k], H[k] - D), P(outer[k], H[k]), P(inner[k], H[k]));
  b.color(1);
}
function buildRing(i: StationInput, ring: XY[], inner: XY[], o: KitPlatformOpts, outer?: XY[]): void {
  const hgt = o.height ?? PLATFORM_H, mid = ring[Math.floor(ring.length / 2)], href = railH(i, mid[0], mid[1]), y1 = href + hgt, y0 = href + hgt - 0.75;
  const surf = MAT[o.surface ?? 'asphalt'], loc = ring.map(([x, y]) => local(x, y, i.chunk.ox, i.chunk.oy));
  if (outer) buildSlope(i, inner, outer, hgt, surf); else i.b.use(surf, [0, 1e9], true).color(1).prism(loc, y0, y1, { top: surf, side: 'st_concrete' });
  if (o.white !== false) band(i, offsetFromTrack(i.world, inner, 0.02), offsetFromTrack(i.world, inner, 0.02 + WHITE_W), hgt + 0.004, 'st_paint', 0xe8e4d8, [0, 220]);
  if (o.yellow !== false) band(i, offsetFromTrack(i.world, inner, WHITE_W + YELLOW_INSET), offsetFromTrack(i.world, inner, WHITE_W + YELLOW_INSET + YELLOW_W), hgt + 0.005, 'st_paint', 0xd4b02a, [0, 220]);
  if (o.tactile) band(i, offsetFromTrack(i.world, inner, WHITE_W + 0.04), offsetFromTrack(i.world, inner, WHITE_W + 0.04 + TACTILE_W), hgt + 0.006, 'st_tactile', null, [0, 90]);
}

/** OSM-peronok a megálló platforms tömbjéből, a tartalék gyűrűképzésével. */
export function kitPlatforms(i: StationInput, o: KitPlatformOpts = {}): void {
  for (const p of i.station.platforms) if (p.poly) {
    const r = platformRing(i.world, p.poly); if (!r || r.ring.length < 3) continue;
    buildRing(i, r.ring, r.inner, o, r.outer);
  }
}

export interface KitStripOpts extends KitPlatformOpts {
  path?: TrackPath;
  s0: number; s1: number;
  /** vágány felőli él oldaltávolsága */
  latInner: number;
  /** külső él oldaltávolsága */
  latOuter: number;
}

/** Peronsáv a pályakeretben, s0→s1, latInner→latOuter. */
export function kitPlatformStrip(i: StationInput, o: KitStripOpts): void {
  const path = o.path ?? i.world.track.out, s0 = Math.min(o.s0, o.s1), s1 = Math.max(o.s0, o.s1), inner: XY[] = [], outer: XY[] = [];
  const n = Math.max(2, Math.round((s1 - s0) / 2));
  for (let k = 0; k <= n; k++) {
    const s = s0 + ((s1 - s0) * k) / n;
    inner.push(atLat(path, s, o.latInner)); outer.push(atLat(path, s, o.latOuter));
  }
  buildRing(i, [...inner, ...[...outer].reverse()], inner, o, outer);
}
