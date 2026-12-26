// Megálló 7: Cinkota. Három OSM-peron a fő- és a kihúzóvágányok között, váró, felvételi épület, szolgálati bódék.
// A kocsiszín vágányai és a kitérők a pályarétegben vannak: itt csak a peron és az állomási környezet készül.
import type { TrackPath } from '../core/track.ts';
import type { V2 } from '../core/mesh.ts';
import type { WorldContext } from '../world/context.ts';
import type { StationDef, StationInput } from './types.ts';
import { textSign } from '../core/signs.ts';
import {
  kitNameSign, kitTimetable, kitBench, kitBin, kitLamp, kitRailing, PLATFORM_H, EDGE_CLEAR,
} from './kit/index.ts';

const CLEAR = EDGE_CLEAR;
const PH = PLATFORM_H;
const MIN_W = 0.95;

type XY = [number, number];
type Gap = { ix: number; iy: number; ox: number; oy: number; h: number; island: boolean };

const local = (x: number, y: number, ox: number, oy: number): V2 => [x - ox, -(y - oy)];

function ptsOf(poly: number[]): XY[] {
  const p: XY[] = []; for (let k = 0; k < poly.length; k += 2) p.push([poly[k], poly[k + 1]]);
  if (p.length > 2 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.4) p.pop();
  return p;
}
function densify(pts: XY[], step = 2.4): XY[] {
  if (pts.length < 2) return pts; const o: XY[] = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(L / step));
    for (let k = 1; k <= n; k++) o.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
  }
  return o;
}

type Hit = { path: TrackPath; s: number; d: number; dist: number };
function hitsOf(world: WorldContext, x: number, y: number): Hit[] {
  const hits: Hit[] = [];
  const add = (path: TrackPath) => { const p = path.project(x, y, 14); if (p) hits.push({ path, s: p.s, d: p.d, dist: p.dist }); };
  add(world.track.out); add(world.track.in);
  for (const c of world.track.chains) add(c.path);
  hits.sort((a, b) => a.dist - b.dist);
  const uniq: Hit[] = [];
  for (const h of hits) if (!uniq.some((u) => Math.abs(u.dist - h.dist) < 0.35 && Math.hypot(u.path.at(u.s).x - h.path.at(h.s).x, u.path.at(u.s).y - h.path.at(h.s).y) < 0.8)) uniq.push(h);
  return uniq;
}
function atLat(path: TrackPath, s: number, lat: number): XY {
  const p = path.at(s); return [p.x + Math.sin(p.heading) * lat, p.y - Math.cos(p.heading) * lat];
}
function railH(world: WorldContext, x: number, y: number): number {
  const p = world.track.out.project(x, y, 80); return p ? world.track.out.at(p.s).h : world.track.out.at(6344).h;
}

/** Peron a két legközelebbi vágány közötti résben, mindkét síntől CLEAR távolságra. */
function gapAt(world: WorldContext, x: number, y: number): Gap | null {
  const hits = hitsOf(world, x, y); if (!hits.length) return null;
  const a = hits[0], b = hits[1];
  const h = railH(world, x, y);
  if (b && b.dist < 7.2) {
    const pa = a.path.at(a.s), pb = b.path.at(b.s);
    const vx = pb.x - pa.x, vy = pb.y - pa.y, L = Math.hypot(vx, vy) || 1;
    if (L < CLEAR * 2 + MIN_W) return null;
    const ux = vx / L, uy = vy / L;
    return { ix: pa.x + ux * CLEAR, iy: pa.y + uy * CLEAR, ox: pb.x - ux * CLEAR, oy: pb.y - uy * CLEAR, h, island: true };
  }
  const side = a.d >= 0 ? 1 : -1;
  let outer = CLEAR + 2.6;
  for (let w = outer; w >= CLEAR + MIN_W; w -= 0.12) {
    const [qx, qy] = atLat(a.path, a.s, side * w); let ok = true;
    for (const t of hits) { const p = t.path.project(qx, qy, 4); if (p && p.dist < CLEAR) { ok = false; break; } }
    if (ok) { outer = w; break; }
    outer = CLEAR + MIN_W;
  }
  const [ix, iy] = atLat(a.path, a.s, side * CLEAR), [ox, oy] = atLat(a.path, a.s, side * outer);
  return { ix, iy, ox, oy, h, island: false };
}

function drawStrip(i: StationInput, gaps: Gap[]): void {
  if (gaps.length < 2) return;
  const { b, chunk } = i;
  for (let k = 0; k < gaps.length - 1; k++) {
    const a = gaps[k], c = gaps[k + 1];
    const Ai = local(a.ix, a.iy, chunk.ox, chunk.oy), Ao = local(a.ox, a.oy, chunk.ox, chunk.oy);
    const Ci = local(c.ix, c.iy, chunk.ox, chunk.oy), Co = local(c.ox, c.oy, chunk.ox, chunk.oy);
    const ya0 = a.h - chunk.oh - 0.42, ya1 = a.h - chunk.oh + PH, yc0 = c.h - chunk.oh - 0.42, yc1 = c.h - chunk.oh + PH;
    b.use('st_asphalt', [0, 1e9], true).color(1);
    b.quadUp([Ai[0], ya1, Ai[1]], [Ci[0], yc1, Ci[1]], [Co[0], yc1, Co[1]], [Ao[0], ya1, Ao[1]]);
    b.use('st_concrete', [0, 1e9], true).color(0.78);
    b.quad([Ao[0], ya0, Ao[1]], [Co[0], yc0, Co[1]], [Co[0], yc1, Co[1]], [Ao[0], ya1, Ao[1]]);
    b.quad([Ci[0], yc0, Ci[1]], [Ai[0], ya0, Ai[1]], [Ai[0], ya1, Ai[1]], [Ci[0], yc1, Ci[1]]);
  }
  const edge = (t0: number, t1: number, hex: number) => {
    b.use('st_paint', [0, 240], false).hex(hex);
    for (let k = 0; k < gaps.length - 1; k++) {
      const a = gaps[k], c = gaps[k + 1];
      const mix = (g: Gap, t: number): XY => [g.ix + (g.ox - g.ix) * t, g.iy + (g.oy - g.iy) * t];
      const A = local(...mix(a, t0), chunk.ox, chunk.oy), B = local(...mix(c, t0), chunk.ox, chunk.oy);
      const C = local(...mix(c, t1), chunk.ox, chunk.oy), D = local(...mix(a, t1), chunk.ox, chunk.oy);
      const yA = a.h - chunk.oh + PH + 0.006, yC = c.h - chunk.oh + PH + 0.006;
      b.quadUp([A[0], yA, A[1]], [B[0], yC, B[1]], [C[0], yC, C[1]], [D[0], yA, D[1]]);
    }
  };
  edge(0.01, 0.08, 0xe8e4d8);
  edge(0.16, 0.22, 0xd4b02a);
  if (gaps[0].island) { edge(0.92, 0.99, 0xe8e4d8); edge(0.78, 0.84, 0xd4b02a); }
  b.color(1);
}

function platSign(i: StationInput, km: number, d: number, text: string, key: string): void {
  const { b, signs, chunk } = i;
  b.with(i.world.track.out.frame(km, d, PH, chunk.ox, chunk.oy, chunk.oh), () => {
    b.use('st_metal', [0, 280], true).hex(0x5a6560).cyl([0, 0, 0], [0, 2.35, 0], 0.035);
    signs.panel(b, key, 0, 2.35, 0.03, 1.15, 0.32, textSign(text, { bg: '#e8e2c8', fg: '#1a1a1a', weight: '700', border: '#2a2a2a' }), { double: true, ppm: 180 });
  });
}

function warnSign(i: StationInput, km: number, d: number): void {
  const { b, signs, chunk } = i;
  b.with(i.world.track.out.frame(km, d, 0, chunk.ox, chunk.oy, chunk.oh), () => {
    b.use('metal', [0, 260], true).hex(0x6a7074).cyl([0, 0, 0], [0, 2.1, 0], 0.03);
    signs.panel(b, `vigyazz-cinkota-${d}`, 0, 1.82, 0.03, 0.72, 0.72, textSign('Vigyázz!\nVonat!', { bg: '#f2c200', fg: '#1a1a1a', weight: '700', scale: 0.42 }), { double: true, ppm: 160 });
  });
}

function build(i: StationInput): void {
  const { station, world } = i;
  const built: { gaps: Gap[]; osm: number; shelter: boolean }[] = [];
  for (const p of station.platforms) {
    if (!p.poly) continue;
    const gaps: Gap[] = [];
    for (const [x, y] of densify(ptsOf(p.poly))) { const g = gapAt(world, x, y); if (g) gaps.push(g); }
    if (gaps.length < 2) continue;
    drawStrip(i, gaps);
    built.push({ gaps, osm: p.osm, shelter: p.shelter === 'yes' });
    const mid = gaps[Math.floor(gaps.length / 2)];
    const km = world.track.out.project((mid.ix + mid.ox) / 2, (mid.iy + mid.oy) / 2, 40)?.s ?? i.km;
    const d = world.track.out.project((mid.ix + mid.ox) / 2, (mid.iy + mid.oy) / 2, 40)?.d ?? -3.2;
    kitNameSign(i, { s: km, lateral: d });
    kitLamp(i, { s: km - 16, lateral: d });
    kitLamp(i, { s: km + 16, lateral: d });
    if (!mid.island) {
      const outerD = world.track.out.project(mid.ox, mid.oy, 40)?.d ?? d;
      kitRailing(i, { s0: km - 40, s1: km + 40, lateral: outerD, kind: 'mesh', height: 1.25, up: PH });
    }
    if (p.tags?.bench === 'yes' || p.shelter === 'yes') kitBench(i, { s: km + 4, lateral: d, kind: 'green' });
    kitBin(i, { s: km + 8, lateral: d });
  }

  // Felvételi épület, váró, bódék: az OSM-épületréteg rajzolja. Saját tömeg csak overrides után.
  // 602557198 train_station, 602557191 waiting_room, 602557200, 1001886648.

  // peronszámozás a 2023-as fotók felsővezeték-táblái alapján (B)
  platSign(i, 6298, -3.4, '4. PERON', 'cink-p4');
  platSign(i, 6368, 2.15, '1. PERON', 'cink-p1');
  platSign(i, 6418, -3.6, '3. PERON', 'cink-p3');
  kitTimetable(i, { s: 6338, lateral: -4.6, title: 'Cinkota\nmenetrend' });
  kitNameSign(i, { s: 6406, lateral: -8.6, name: 'Cinkota' });

  // gyalogos átjárók (A: OSM km 6357,4 és 6460,7)
  warnSign(i, 6357.4, -5.4);
  warnSign(i, 6357.4, 6.2);
  warnSign(i, 6460.7, -5.6);
  warnSign(i, 6460.7, 6.4);

  void built;
}

export const station: StationDef = { index: 7, build };
