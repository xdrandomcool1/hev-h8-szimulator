// Megálló 2: Nagyicce. Oldalperonok, OSM 458166958 állomásépület, B-oldali váró, gyalogátkelő.
import type { V2 } from '../core/mesh.ts';
import { textSign } from '../core/signs.ts';
import type { StationDef, StationInput } from './types.ts';
import {
  kitPlatformStrip, kitNameSign, kitTimetable, kitShelter, kitBench, kitBin, kitLamp, kitRailing,
  PLATFORM_H, EDGE_CLEAR,
} from './kit/index.ts';

type XY = [number, number];
const local = (x: number, y: number, ox: number, oy: number): V2 => [x - ox, -(y - oy)];

/** Északi (A) peron: OSM 99059904 belső él ~1,8–2,0 m (A). */
const N_S0 = 2224, N_S1 = 2338, N_IN = -1.90, N_OUT = -5.05;
/** Déli rövid szakasz Örs felé: OSM 99059802 külső él ~4,2–4,5 m a befelé vágánytól (A). */
const S0_S0 = 22367, S0_S1 = 22416, S_IN = -EDGE_CLEAR, S0_OUT = -4.40;
/** Déli hosszú B peron: OSM 119958877 külső él ~4,5–5,2 m (A). */
const S1_S0 = 22238, S1_S1 = 22365, S1_OUT = -4.95;
/** Gyalogátkelő (A: OSM km 2339,5). */
const X_KM = 2339.5;

/** OSM 458166958, „Nagyicce megálló épülete” (A). Magasság, oszlop, tető: B/C fotó. */
const HALL: XY[] = [[2287.21, 393.57], [2309.14, 399.48], [2308.63, 401.36], [2316.31, 403.43], [2314.33, 410.74], [2284.71, 402.73]];

function warn(i: StationInput, km: number, d: number): void {
  i.b.with(i.world.track.out.frame(km, d, 0, i.chunk.ox, i.chunk.oy, i.chunk.oh), () => {
    i.b.use('st_metal', [0, 240], true).hex(0x6a7074).cyl([0, 0, 0], [0, 2.1, 0], 0.03);
    i.signs.panel(i.b, 'vigyazz-ni', 0, 1.82, 0.03, 0.68, 0.68, textSign('Vigyázz!\nVonat!', { bg: '#f2c200', fg: '#1a1a1a', weight: '700', scale: 0.42 }), { double: true, ppm: 160 });
  });
}

function hall(i: StationInput): void {
  const { b, signs, chunk, world } = i;
  const ring = HALL.map(([x, y]) => local(x, y, chunk.ox, chunk.oy));
  let cx = 0, cy = 0; for (const [x, y] of HALL) { cx += x; cy += y; } cx /= HALL.length; cy /= HALL.length;
  const rail = world.track.out.at(2359).h;
  const base = rail - chunk.oh;
  const wallH = 3.25, roofH = 0.18, over = 1.05;
  b.use('st_concrete', [0, 900], true).hex(0x6d756c).prism(ring, base - 0.15, base + 0.42);
  b.use('wall', [0, 900], true).hex(0xb7c6a4).prism(ring, base + 0.42, base + wallH);

  const roof: XY[] = [];
  for (let k = 0; k < HALL.length; k++) {
    const p = HALL[k], q = HALL[(k + 1) % HALL.length], r = HALL[(k + HALL.length - 1) % HALL.length];
    const e1x = p[0] - r[0], e1y = p[1] - r[1], e2x = q[0] - p[0], e2y = q[1] - p[1];
    const l1 = Math.hypot(e1x, e1y) || 1, l2 = Math.hypot(e2x, e2y) || 1;
    let nx = -(e1y / l1 + e2y / l2), ny = e1x / l1 + e2x / l2; const ln = Math.hypot(nx, ny) || 1;
    roof.push([p[0] + (nx / ln) * over, p[1] + (ny / ln) * over]);
  }
  const roofL = roof.map(([x, y]) => local(x, y, chunk.ox, chunk.oy));
  b.use('wall', [0, 700], true).hex(0xe4dfd2).prism(roofL, base + wallH - 0.08, base + wallH);
  b.use('st_concrete', [0, 900], true).hex(0x8b9088).prism(roofL, base + wallH, base + wallH + roofH);

  const ax = HALL[0], bx = HALL[1], el = Math.hypot(bx[0] - ax[0], bx[1] - ax[1]);
  const ux = (bx[0] - ax[0]) / el, uy = (bx[1] - ax[1]) / el;
  let nx = -uy, ny = ux;
  const mx = (ax[0] + bx[0]) / 2, my = (ax[1] + bx[1]) / 2;
  const toTrack = world.track.in.project(mx, my, 40);
  if (toTrack) {
    const tp = world.track.in.at(toTrack.s);
    if ((tp.x - mx) * nx + (tp.y - my) * ny < 0) { nx = -nx; ny = -ny; }
  }
  b.use('wall', [0, 500], true).hex(0xd8dce0);
  for (let k = 1; k <= 5; k++) {
    const t = k / 6, x = ax[0] + ux * el * t + nx * 0.55, y = ax[1] + uy * el * t + ny * 0.55;
    const L = local(x, y, chunk.ox, chunk.oy);
    b.cyl([L[0], base, L[1]], [L[0], base + wallH, L[1]], 0.16, 0.15, 10);
  }
  const ang = Math.atan2(ux, -uy);
  for (let k = 0; k < 6; k++) {
    const t = (k + 0.5) / 6, x = ax[0] + ux * el * t - nx * 0.05, y = ax[1] + uy * el * t - ny * 0.05;
    const L = local(x, y, chunk.ox, chunk.oy);
    b.use('wall', [0, 400], true).hex(0xe8e4d8);
    b.at(L[0], base + 1.22, L[1], () => { b.box(0, 0, 0, 1.48, 1.38, 0.05); }, ang);
    b.use('st_glass_dark', [0, 400], false);
    b.at(L[0], base + 1.28, L[1], () => { b.box(0, 0, 0.02, 1.28, 1.22, 0.04); }, ang);
  }
  // burkolt előtér a peron és az épület között (B: fotó 7, 11)
  const apron: XY[] = [];
  for (let k = 0; k <= 8; k++) {
    const t = k / 8, x = ax[0] + ux * el * t + nx * 0.2, y = ax[1] + uy * el * t + ny * 0.2;
    apron.push([x, y]);
  }
  for (let k = 8; k >= 0; k--) {
    const t = k / 8, x = ax[0] + ux * el * t + nx * 5.4, y = ax[1] + uy * el * t + ny * 5.4;
    apron.push([x, y]);
  }
  b.use('st_asphalt', [0, 500], false).color(0.88).flat(apron.map(([x, y]) => local(x, y, chunk.ox, chunk.oy)), base + 0.02);
  b.color(1);
  const Ls = local(mx + nx * 0.15, my + ny * 0.15, chunk.ox, chunk.oy);
  b.at(Ls[0], base + wallH + roofH + 0.4, Ls[1], () => {
    signs.panel(b, 'Nagyicce|hall', 0, 0, 0.04, 2.6, 0.48, textSign('Nagyicce', { bg: '#1f5fae', fg: '#ffffff', weight: '700' }), { double: true, ppm: 180 });
  }, Math.atan2(nx, -ny));
}

function build(i: StationInput): void {
  const out = i.world.track.out, inn = i.world.track.in;
  const surf = { surface: 'asphalt' as const, yellow: true, white: true, tactile: false, height: PLATFORM_H };

  kitPlatformStrip(i, { path: out, s0: N_S0, s1: N_S1, latInner: N_IN, latOuter: N_OUT, ...surf });
  kitPlatformStrip(i, { path: inn, s0: S0_S0, s1: S0_S1, latInner: S_IN, latOuter: S0_OUT, ...surf });
  kitPlatformStrip(i, { path: inn, s0: S1_S0, s1: S1_S1, latInner: S_IN, latOuter: S1_OUT, ...surf });

  kitRailing(i, { path: out, s0: N_S0, s1: N_S1, lateral: N_OUT - 0.08, kind: 'mesh', height: 1.25, up: PLATFORM_H });
  kitRailing(i, { path: inn, s0: S1_S0, s1: S1_S1, lateral: S1_OUT - 0.08, kind: 'palisade', height: 1.4, up: PLATFORM_H });
  kitRailing(i, { path: inn, s0: S0_S0, s1: S0_S1, lateral: S0_OUT - 0.08, kind: 'palisade', height: 1.4, up: PLATFORM_H });

  hall(i);

  // vágányok közti kerítés. B: 2023-as fotók (5, 6, 11, 14)
  kitRailing(i, { path: out, s0: 2236, s1: 2332, lateral: 1.66, kind: 'mesh', height: 1.15, up: 0 });
  kitNameSign(i, { path: out, s: 2328, lateral: -3.7 });
  kitNameSign(i, { path: inn, s: 22352, lateral: -3.4 });
  kitTimetable(i, { path: inn, s: 22344, lateral: -3.55 });
  kitShelter(i, { path: inn, s: 22348, lateral: -3.35, type: 'canopy' });
  kitBench(i, { path: inn, s: 22348, lateral: -3.35, kind: 'green' });
  kitBench(i, { path: out, s: 2270, lateral: -3.6, kind: 'green' });
  kitBin(i, { path: out, s: 2295, lateral: -4.6 });
  kitBin(i, { path: inn, s: 22325, lateral: -4.5 });
  kitLamp(i, { path: out, s: 2250, lateral: -4.7 });
  kitLamp(i, { path: out, s: 2310, lateral: -4.7 });
  kitLamp(i, { path: inn, s: 22270, lateral: -4.6 });
  kitLamp(i, { path: inn, s: 22350, lateral: -4.6 });

  warn(i, X_KM, -5.4);
  warn(i, X_KM, 9.0);
}

export const station: StationDef = { index: 2, build };
