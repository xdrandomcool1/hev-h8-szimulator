// Megálló 17: Gödöllő, Szabadság tér. Eltolt oldalperonok, B-oldali váró, állomásépület, aluljárólépcsők.
// Commons-fotók zöme az aluljáró falfestménye; a peron OSM + a 2–4. kép környezete. Méret C, ahol nincs adat.
import type { V2 } from '../core/mesh.ts';
import type { StationDef, StationInput } from './types.ts';
import { textSign } from '../core/signs.ts';
import {
  kitPlatforms, kitNameSign, kitTimetable, kitShelter, kitBench, kitBin, kitLamp, kitRailing, PLATFORM_H,
} from './kit/index.ts';

type XY = [number, number];
const loc = (x: number, y: number, ox: number, oy: number): V2 => [x - ox, -(y - oy)];

/** OSM 272759457: Szabadság tér megállóépület. A: alaprajz. Magasság, tető C. */
const HALL: XY[] = [[15833.03, 10530.01], [15838.4, 10534.74], [15843.97, 10539.67], [15844.57, 10539], [15848.93, 10542.86], [15858.48, 10532.12], [15840.24, 10516.02], [15835.67, 10521.16], [15831.32, 10526.06], [15834.24, 10528.63]];

/** OSM lépcsők az aluljáróhoz. A: vonal. Fokok száma A; fokméret C. */
const STAIRS: { a: XY; c: XY; n: number }[] = [
  { a: [15935.56, 10546.67], c: [15950.94, 10545.72], n: 26 },
  { a: [15917.13, 10565.63], c: [15905.80, 10555.30], n: 30 },
  { a: [15935.56, 10546.67], c: [15919.77, 10532.33], n: 29 },
  { a: [15892.55, 10569.65], c: [15905.81, 10580.66], n: 31 },
];

function hall(i: StationInput): void {
  const { b, chunk, world } = i, ox = chunk.ox, oy = chunk.oy, oh = chunk.oh;
  const ring = HALL.map(([x, y]) => loc(x, y, ox, oy));
  let cx = 0, cy = 0; for (const [x, y] of HALL) { cx += x / HALL.length; cy += y / HALL.length; }
  const hit = world.track.out.project(cx, cy, 80), href = (hit ? world.track.out.at(hit.s).h : world.track.out.at(i.km).h) - oh;
  b.use('st_concrete', [0, 500], true).hex(0x8a8680).prism(ring, href, href + 1.05, { top: false });
  b.use('st_concrete', [0, 500], true).hex(0xd9d2c4).prism(ring, href + 1.05, href + 3.35, { top: false });
  b.use('st_metal', [0, 500], true).hex(0x6a4034).flat(ring, href + 3.55);
  b.use('st_glass_dark', [0, 180], false).color(1);
  const a = loc(HALL[6][0], HALL[6][1], ox, oy), c = loc(HALL[7][0], HALL[7][1], ox, oy);
  b.quad([a[0], href + 0.9, a[1]], [c[0], href + 0.9, c[1]], [c[0], href + 2.5, c[1]], [a[0], href + 2.5, a[1]]);
  i.signs.panel(b, 'szt-hall', (a[0] + c[0]) / 2, href + 3.05, (a[1] + c[1]) / 2, 3.4, 0.36, textSign('Gödöllő, Szabadság tér', { bg: '#1f5fae', fg: '#fff', weight: '700' }), { range: [0, 280] });
}

function stairs(i: StationInput): void {
  const { b, chunk, world } = i, ox = chunk.ox, oy = chunk.oy, oh = chunk.oh;
  for (const st of STAIRS) {
    const dx = st.c[0] - st.a[0], dy = st.c[1] - st.a[1], L = Math.hypot(dx, dy) || 1;
    const ux = dx / L, uy = dy / L, px = -uy, py = ux;
    const hit = world.track.out.project(st.a[0], st.a[1], 80);
    const href = (hit ? world.track.out.at(hit.s).h : world.track.out.at(i.km).h) - oh;
    const rise = 0.16, run = L / st.n, w = 2.4; // C: fokmagasság fotóarány
    b.use('st_concrete', [0, 280], true).hex(0xb7b0a2);
    for (let k = 0; k < st.n; k++) {
      const mx = st.a[0] + ux * (k + 0.5) * run, my = st.a[1] + uy * (k + 0.5) * run;
      const [lx, lz] = loc(mx, my, ox, oy);
      b.box(lx, href - (k + 1) * rise, lz, Math.abs(ux) * run + Math.abs(px) * w, rise, Math.abs(uy) * run + Math.abs(py) * w);
    }
    b.use('st_metal', [0, 220], true).hex(0x8a9094);
    for (const side of [-1, 1]) {
      const a0 = loc(st.a[0] + px * side * 1.15, st.a[1] + py * side * 1.15, ox, oy);
      const a1 = loc(st.c[0] + px * side * 1.15, st.c[1] + py * side * 1.15, ox, oy);
      b.cyl([a0[0], href + 0.95, a0[1]], [a1[0], href + 0.95 - st.n * rise, a1[1]], 0.025, 0.025, 6);
    }
  }
}

function build(i: StationInput): void {
  const { world, b, chunk } = i, path = world.track.out, ox = chunk.ox, oy = chunk.oy, oh = chunk.oh;
  kitPlatforms(i, { surface: 'asphalt', yellow: true, white: true, tactile: false });

  // A peron: kifelé bal, rövidebb, a csomópont előtt (A: OSM 99059792 + 789059398)
  const kmA = 23170;
  kitNameSign(i, { path, s: kmA, lateral: -3.4, name: 'Gödöllő, Szabadság tér' });
  kitTimetable(i, { path, s: kmA + 8, lateral: -3.4 });
  kitLamp(i, { path, s: kmA - 28, lateral: -3.6 });
  kitLamp(i, { path, s: kmA + 28, lateral: -3.6 });
  kitBin(i, { path, s: kmA + 12, lateral: -3.7 });
  kitBench(i, { path, s: kmA + 4, lateral: -3.55, kind: 'green' });
  kitRailing(i, { path, s0: kmA - 42, s1: kmA + 48, lateral: -4.55, kind: 'green', up: PLATFORM_H });

  // B peron: befelé bal = kifelé jobb, hosszabb, shelter=yes (A)
  const kmB = 23255;
  kitNameSign(i, { path, s: kmB, lateral: 7.55, name: 'Gödöllő, Szabadság tér' });
  kitTimetable(i, { path, s: kmB - 8, lateral: 7.55 });
  kitShelter(i, { path, s: kmB + 4, lateral: 7.7, type: 'glass' });
  kitBench(i, { path, s: kmB - 14, lateral: 7.85, kind: 'green' });
  kitBench(i, { path, s: kmB + 16, lateral: 7.85, kind: 'green' });
  kitBin(i, { path, s: kmB + 22, lateral: 8.0 });
  kitLamp(i, { path, s: kmB - 40, lateral: 8.1 });
  kitLamp(i, { path, s: kmB + 40, lateral: 8.1 });
  kitRailing(i, { path, s0: kmB - 55, s1: kmB + 55, lateral: 9.05, kind: 'green', up: PLATFORM_H });

  hall(i);
  stairs(i);

  // BKK jegyautomata a B peron mellett (A: OSM 7884936388)
  const tx = 15844.5, ty = 10521.6, [lx, lz] = loc(tx, ty, ox, oy);
  const hy = path.at(i.km).h - oh + PLATFORM_H;
  b.use('st_metal', [0, 160], true).hex(0x2a4a8a).box(lx, hy, lz, 0.55, 1.55, 0.42);
  i.signs.panel(b, 'szt-bkk', lx, hy + 1.15, lz + 0.22, 0.42, 0.28, textSign('BKK', { bg: '#1f5fae', fg: '#fff', weight: '700' }), { range: [0, 120] });
}

export const station: StationDef = { index: 17, build };
