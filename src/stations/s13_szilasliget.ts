// Megálló 13: Szilasliget. Oldalperonok, OSM-váró, névtáblák. Méretek: OSM A, fotó B, többi C.
import type { TrackPath } from '../core/track.ts';
import type { V2 } from '../core/mesh.ts';
import type { WorldContext } from '../world/context.ts';
import type { StationDef, StationInput } from './types.ts';
import { textSign } from '../core/signs.ts';

/** Peronél a vágánytengelytől. C: űrszelvény; a teszt 1,45 m-t kér, ez tartalék. */
const CLEAR = 1.58;
/** Peron teteje a sínkorona fölött. C: ADATLAP szerint nincs mért peronmagasság. */
const DECK = 0.30;
/** Szilasligeti oldalperon szélessége. C: fotóarány, OSM csak élt ad. */
const WIDTH = 2.85;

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
function platRange(world: WorldContext, poly: number[]): { path: TrackPath; s0: number; s1: number; side: number; outer: number } | null {
  const pts: XY[] = []; for (let k = 0; k < poly.length; k += 2) pts.push([poly[k], poly[k + 1]]);
  if (pts.length < 2) return null;
  let path: TrackPath | null = null, side = 1, s0 = 1e9, s1 = -1e9, outer = 0, n = 0;
  for (const [x, y] of pts) {
    const hit = nearestPath(world, x, y); if (!hit) continue;
    path = hit.path; side = hit.d >= 0 ? 1 : -1; s0 = Math.min(s0, hit.s); s1 = Math.max(s1, hit.s);
    outer += Math.max(CLEAR + WIDTH, hit.dist); n++;
  }
  if (!path || n < 2 || s1 - s0 < 8) return null;
  return { path, s0, s1, side, outer: outer / n };
}
function strip(world: WorldContext, path: TrackPath, s0: number, s1: number, side: number, outerHint: number, ox: number, oy: number): { inner: XY[]; outer: XY[]; ring: V2[] } {
  const inner: XY[] = [], outer: XY[] = [];
  const step = 2, n = Math.max(2, Math.round((s1 - s0) / step));
  for (let i = 0; i <= n; i++) {
    const s = s0 + ((s1 - s0) * i) / n;
    const dout = clampOuter(world, path, s, side, CLEAR, Math.max(CLEAR + 1.2, outerHint));
    inner.push(atLat(path, s, side * CLEAR)); outer.push(atLat(path, s, side * dout));
  }
  const ring: V2[] = [...inner.map(([x, y]) => loc(x, y, ox, oy)), ...outer.map(([x, y]) => loc(x, y, ox, oy)).reverse()];
  return { inner, outer, ring };
}
function deckH(path: TrackPath, s: number, oh: number): number { return path.at(s).h - oh + DECK; }

function fence(b: StationInput['b'], pts: XY[], h: number, ox: number, oy: number, postEvery = 2.4): void {
  if (pts.length < 2) return;
  b.use('metal', [0, 220], true).hex(0x4f8a58);
  let acc = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i], [lx, lz] = loc(x, y, ox, oy);
    if (i) acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (i === 0 || i === pts.length - 1 || acc >= postEvery) {
      b.cyl([lx, h, lz], [lx, h + 1.15, lz], 0.035, 0.03, 6); acc = 0;
    }
  }
  for (const up of [0.35, 0.75, 1.12]) {
    const line = pts.map(([x, y]) => { const [lx, lz] = loc(x, y, ox, oy); return [lx, h + up, lz] as [number, number, number]; });
    b.tube(line, 0.018, 5, false);
  }
}

function lamp(b: StationInput['b'], path: TrackPath, s: number, lat: number, ox: number, oy: number, oh: number): void {
  const [x, y] = atLat(path, s, lat), h = deckH(path, s, oh), [lx, lz] = loc(x, y, ox, oy);
  b.use('metal', [0, 280], true).hex(0x8a9094);
  b.cyl([lx, h, lz], [lx, h + 4.4, lz], 0.055, 0.04, 7);
  b.box(lx, h + 4.35, lz, 0.55, 0.08, 0.18);
  b.use('metal', [0, 180], false).hex(0xf2e6b0).box(lx, h + 4.28, lz, 0.42, 0.06, 0.14);
}

function bench(b: StationInput['b'], path: TrackPath, s: number, lat: number, ox: number, oy: number, oh: number): void {
  b.with(path.frame(s, lat, DECK, ox, oy, oh), () => {
    b.use('metal', [0, 160], true).hex(0x3a3f38);
    b.box(0, 0.38, 0, 1.5, 0.06, 0.42);
    b.box(0, 0.44, 0.18, 1.5, 0.38, 0.05);
    for (const x of [-0.62, 0.62]) b.box(x, 0, 0, 0.06, 0.38, 0.38);
  });
}

function nameBoard(i: StationInput, path: TrackPath, s: number, lat: number, text: string): void {
  const { b, signs, chunk } = i;
  b.with(path.frame(s, lat, DECK, chunk.ox, chunk.oy, chunk.oh), () => {
    b.use('metal', [0, 400], true).hex(0x4a5560).cyl([0, 0, 0], [0, 2.55, 0], 0.04);
    signs.panel(b, `nev:${text}`, 0, 2.55, 0.04, 2.35, 0.42, textSign(text, { bg: '#1a4f9c', fg: '#ffffff', weight: '700' }), { double: true, range: [0, 400] });
  });
}

function shelterBox(i: StationInput, ring: number[], wallHex: number, roofHex: number): void {
  const { b, chunk, world } = i, ox = chunk.ox, oy = chunk.oy, oh = chunk.oh;
  const pts: V2[] = [];
  let cx = 0, cy = 0, n = 0, href = world.track.out.at(i.km).h;
  for (let k = 0; k < ring.length; k += 2) {
    pts.push(loc(ring[k], ring[k + 1], ox, oy)); cx += ring[k]; cy += ring[k + 1]; n++;
  }
  if (pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.4) pts.pop();
  cx /= n; cy /= n;
  const hit = nearestPath(world, cx, cy); if (hit) href = hit.path.at(hit.s).h;
  const y0 = href - oh + DECK, y1 = y0 + 2.55;
  // 2015-ös fotó: sárga hátfal, nyitott peron felőli oldal, fém oszlopok (B). A 2023-as képeken a váró nem látszik tisztán.
  let iBack = 0, best = -1e9;
  for (let i = 0; i < pts.length; i++) {
    const q = pts[(i + 1) % pts.length], mx = (pts[i][0] + q[0]) / 2, mz = (pts[i][1] + q[1]) / 2;
    const wx = mx + ox, wy = oy - mz, h = nearestPath(world, wx, wy);
    const score = h ? h.dist : 0; if (score > best) { best = score; iBack = i; }
  }
  b.use('wall', [0, 500], true).hex(wallHex);
  for (let i = 0; i < pts.length; i++) {
    if (i === (iBack + 2) % pts.length) continue; // peron felőli oldal nyitva, C: OSM-téglalap szemközti éle
    const p = pts[i], q = pts[(i + 1) % pts.length];
    b.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]);
    b.quad([q[0], y0, q[1]], [p[0], y0, p[1]], [p[0], y1, p[1]], [q[0], y1, q[1]]);
  }
  b.use('roof', [0, 500], true).hex(roofHex).flat(pts, y1 + 0.08);
  b.use('metal', [0, 280], true).hex(0xb0b6ba);
  for (const p of pts) b.cyl([p[0], y0, p[1]], [p[0], y1, p[1]], 0.05, 0.05, 6);
}

function build(i: StationInput): void {
  const { station, world, b, chunk } = i, ox = chunk.ox, oy = chunk.oy, oh = chunk.oh;
  const shelterWay = world.osm.way(458862458);

  for (const p of station.platforms) {
    if (!p.poly) continue;
    const rg = platRange(world, p.poly); if (!rg) continue;
    const { inner, outer, ring } = strip(world, rg.path, rg.s0, rg.s1, rg.side, rg.outer, ox, oy);
    const hTop = deckH(rg.path, (rg.s0 + rg.s1) / 2, oh), hBot = hTop - 0.55;
    b.use('concrete', [0, 1e9], true).hex(0xb8b4aa).prism(ring, hBot, hTop - 0.04);
    b.use('asphalt', [0, 1e9], false).hex(0xc4c0b6).flat(ring, hTop);
    // fehér peronél + sárga biztonsági sáv (B: 2023-as fotók)
    b.use('concrete', [0, 280], false).hex(0xf2f2ee);
    for (let k = 0; k < inner.length - 1; k++) {
      const a = loc(inner[k][0], inner[k][1], ox, oy), c = loc(inner[k + 1][0], inner[k + 1][1], ox, oy);
      const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz) || 1, nx = (-dz / L) * 0.08 * rg.side, nz = (dx / L) * 0.08 * rg.side;
      b.quad([a[0], hTop + 0.005, a[1]], [c[0], hTop + 0.005, c[1]], [c[0] + nx, hTop + 0.005, c[1] + nz], [a[0] + nx, hTop + 0.005, a[1] + nz]);
    }
    b.use('asphalt', [0, 220], false).hex(0xd4b43a);
    for (let k = 0; k < inner.length - 1; k++) {
      const a0 = inner[k], a1 = inner[k + 1];
      const o0 = atLat(rg.path, rg.s0 + ((rg.s1 - rg.s0) * k) / (inner.length - 1), rg.side * (CLEAR + 0.38));
      const o1 = atLat(rg.path, rg.s0 + ((rg.s1 - rg.s0) * (k + 1)) / (inner.length - 1), rg.side * (CLEAR + 0.38));
      const A = loc(a0[0], a0[1], ox, oy), B = loc(a1[0], a1[1], ox, oy), C = loc(o1[0], o1[1], ox, oy), D = loc(o0[0], o0[1], ox, oy);
      b.quad([A[0], hTop + 0.006, A[1]], [B[0], hTop + 0.006, B[1]], [C[0], hTop + 0.006, C[1]], [D[0], hTop + 0.006, D[1]]);
    }
    fence(b, outer, hTop, ox, oy);
    const mid = (rg.s0 + rg.s1) / 2, latSign = rg.side * (CLEAR + 1.7);
    nameBoard(i, rg.path, mid, latSign, 'Szilasliget');
    lamp(b, rg.path, rg.s0 + 12, latSign, ox, oy, oh);
    lamp(b, rg.path, rg.s1 - 12, latSign, ox, oy, oh);
    bench(b, rg.path, mid - 8, rg.side * (CLEAR + 2.05), ox, oy, oh);
    bench(b, rg.path, mid + 10, rg.side * (CLEAR + 2.05), ox, oy, oh);
    // zöld hulladékgyűjtő (B)
    b.with(rg.path.frame(mid + 4, rg.side * (CLEAR + 2.2), DECK, ox, oy, oh), () => {
      b.use('metal', [0, 140], true).hex(0x2f6b3a).cyl([0, 0, 0], [0, 0.85, 0], 0.22, 0.2, 10);
    });
  }

  // vágányok közti zöld kerítés (B: fotó 1–2, 8–9)
  {
    const s0 = 13712, s1 = 13835, pts: XY[] = [];
    for (let s = s0; s <= s1; s += 2) {
      const a = world.track.out.at(s), c = world.track.in.project(a.x, a.y, 12);
      if (!c) continue;
      const q = world.track.in.at(c.s);
      pts.push([(a.x + q.x) / 2, (a.y + q.y) / 2]);
    }
    fence(b, pts, world.track.out.at(13770).h - oh + 0.05, ox, oy, 2.2);
  }

  if (shelterWay) {
    // OSM amenity=shelter 458862458 (A); sárga fal a 2015-ös fotóról (B), 2023-ban nem látszik tisztán
    shelterBox(i, shelterWay.p, 0xd4b43a, 0x8a9096);
    const p = shelterWay.p, n = p.length / 2; let cx = 0, cy = 0;
    for (let k = 0; k < p.length; k += 2) { cx += p[k] / n; cy += p[k + 1] / n; }
    const hit = nearestPath(world, cx, cy);
    if (hit) {
      b.with(hit.path.frame(hit.s, hit.d, DECK, ox, oy, oh), () => {
        i.signs.panel(b, 'szilas-shelter', 0, 2.35, 0.12, 2.4, 0.36, textSign('SZILASLIGET', { bg: '#f4f1e6', fg: '#1a3f8a', weight: '700' }), { double: true, range: [0, 350] });
      });
    }
  }
}

export const station: StationDef = { index: 13, build };
