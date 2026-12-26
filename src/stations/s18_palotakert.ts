// Megálló 18: Gödöllő, Palotakert. Íves oldalperonok, állomásépület (OSM 294789164), kocsiszín-rom.
// Panelházak a terep-munkáséi. Peron: OSM A. Homlokzat, tető: 2017/2023 fotó B. Magasság C.
import type { V2 } from '../core/mesh.ts';
import type { StationDef, StationInput } from './types.ts';
import { textSign } from '../core/signs.ts';
import {
  kitPlatforms, kitNameSign, kitTimetable, kitBench, kitBin, kitLamp, PLATFORM_H,
} from './kit/index.ts';

type XY = [number, number];
const loc = (x: number, y: number, ox: number, oy: number): V2 => [x - ox, -(y - oy)];

/** OSM 294789164 Palotakert állomásépület. A: alaprajz. */
const HALL: XY[] = [[16495.73, 10621.38], [16502.85, 10597.89], [16510.00, 10600.04], [16502.89, 10623.54]];
/** OSM 272542501 Egykori HÉV kocsiszín rom. A: alaprajz. Magasság C. */
const RUIN: XY[] = [[16433.61, 10684.28], [16451.58, 10643.78], [16463.41, 10649.00], [16445.45, 10689.49]];

function hrefOf(i: StationInput, pts: XY[]): number {
  let cx = 0, cy = 0; for (const [x, y] of pts) { cx += x / pts.length; cy += y / pts.length; }
  const hit = i.world.track.out.project(cx, cy, 90);
  return (hit ? i.world.track.out.at(hit.s).h : i.world.track.out.at(i.km).h) - i.chunk.oh;
}

function stationHall(i: StationInput): void {
  const { b, chunk, signs } = i, ox = chunk.ox, oy = chunk.oy;
  const ring = HALL.map(([x, y]) => loc(x, y, ox, oy));
  const href = hrefOf(i, HALL);
  // szürke lábazat + krémszínű fal (B: 2017-es fotó)
  b.use('st_concrete', [0, 520], true).hex(0x6e6a64).prism(ring, href, href + 1.05, { top: false });
  b.use('st_concrete', [0, 520], true).hex(0xd8d0c0).prism(ring, href + 1.05, href + 3.45, { top: false });

  // nyeregtető a hosszú tengelyen (B). Gerincmagasság C.
  const a = loc(HALL[0][0], HALL[0][1], ox, oy), c = loc(HALL[1][0], HALL[1][1], ox, oy);
  const d = loc(HALL[2][0], HALL[2][1], ox, oy), e = loc(HALL[3][0], HALL[3][1], ox, oy);
  const r0: V2 = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2], r1: V2 = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2];
  const yEave = href + 3.45, yRidge = href + 4.55;
  b.use('st_metal', [0, 520], true).hex(0x8a4030);
  b.quad([a[0], yEave, a[1]], [c[0], yEave, c[1]], [r1[0], yRidge, r1[1]], [r0[0], yRidge, r0[1]]);
  b.quad([d[0], yEave, d[1]], [e[0], yEave, e[1]], [r0[0], yRidge, r0[1]], [r1[0], yRidge, r1[1]]);
  b.use('st_concrete', [0, 400], true).hex(0xd8d0c0);
  b.tri([a[0], yEave, a[1]], [e[0], yEave, e[1]], [r0[0], yRidge, r0[1]]);
  b.tri([c[0], yEave, c[1]], [r1[0], yRidge, r1[1]], [d[0], yEave, d[1]]);

  // peron felőli homlok: ablakok, faajtók (B)
  b.use('st_glass_dark', [0, 200], false);
  for (const t of [0.16, 0.38, 0.62, 0.84]) {
    const x = a[0] + (c[0] - a[0]) * t, z = a[1] + (c[1] - a[1]) * t;
    b.box(x, href + 1.55, z, 1.05, 1.25, 0.07);
  }
  b.use('st_wood', [0, 200], true).hex(0x5a3a28);
  for (const t of [0.28, 0.52, 0.74]) {
    b.box(a[0] + (c[0] - a[0]) * t, href, a[1] + (c[1] - a[1]) * t, 0.95, 2.15, 0.08);
  }
  const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
  signs.panel(b, 'pk-hall', mx, href + 3.05, mz, 4.6, 0.42, textSign('GÖDÖLLŐ PALOTAKERT', { bg: '#f4f1e6', fg: '#1a1a1a', weight: '700', border: '#1a1a1a' }), { range: [0, 320] });
  // kémény (B)
  const ch = loc(16504.2, 10608.5, ox, oy);
  b.use('st_concrete', [0, 280], true).hex(0x8a5040).box(ch[0], href + 3.4, ch[1], 0.55, 1.55, 0.55);
}

function ruin(i: StationInput): void {
  const { b, chunk } = i, ox = chunk.ox, oy = chunk.oy;
  const ring = RUIN.map(([x, y]) => loc(x, y, ox, oy));
  const href = hrefOf(i, RUIN);
  const hWall = 4.15; // C: 2020/2023 fotóarány
  // téglafalak nagy nyílásokkal, tető nélkül a vágány felől (B)
  for (let e = 0; e < ring.length; e++) {
    const p = ring[e], q = ring[(e + 1) % ring.length];
    const dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz) || 1;
    const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
    const openings = e === 1 || e === 3 ? [0.20, 0.50, 0.80] : [0.32, 0.68];
    let t0 = 0;
    const segs: [number, number][] = [];
    for (const o of openings) { segs.push([t0, o - 0.11]); t0 = o + 0.11; }
    segs.push([t0, 1]);
    for (const [u0, u1] of segs) {
      if (u1 - u0 < 0.04) continue;
      const x0 = p[0] + dx * u0, z0 = p[1] + dz * u0, x1 = p[0] + dx * u1, z1 = p[1] + dz * u1;
      b.use('st_concrete', [0, 420], true).hex(0x8a4a38);
      b.quad([x0, href, z0], [x1, href, z1], [x1, href + hWall, z1], [x0, href + hWall, z0]);
      b.quad([x1 + nx * 0.38, href, z1 + nz * 0.38], [x0 + nx * 0.38, href, z0 + nz * 0.38], [x0 + nx * 0.38, href + hWall, z0 + nz * 0.38], [x1 + nx * 0.38, href + hWall, z1 + nz * 0.38]);
    }
    // nyílás fölötti áthidaló
    for (const o of openings) {
      const x0 = p[0] + dx * (o - 0.11), z0 = p[1] + dz * (o - 0.11);
      const x1 = p[0] + dx * (o + 0.11), z1 = p[1] + dz * (o + 0.11);
      b.use('st_concrete', [0, 420], true).hex(0x7a4030);
      b.quad([x0, href + 2.55, z0], [x1, href + 2.55, z1], [x1, href + hWall, z1], [x0, href + hWall, z0]);
    }
  }
  // hiányos hullámtető (B)
  b.use('st_metal', [0, 280], true).hex(0x5a4034).flat([ring[0], ring[1], [(ring[1][0] + ring[2][0]) / 2, (ring[1][1] + ring[2][1]) / 2]], href + hWall + 0.08);
}

function build(i: StationInput): void {
  const { world, b, chunk, km } = i, path = world.track.out, inn = world.track.in;
  kitPlatforms(i, { surface: 'asphalt', yellow: true, white: true, tactile: false });

  // jobb peron: ívben a befelé vágányhoz kötve, hogy a tábla ne lógjon az űrszelvénybe (A/C)
  const sIn = inn.project(path.at(km).x, path.at(km).y, 40)?.s ?? 612;
  kitNameSign(i, { path, s: km - 8, lateral: -4.15, name: 'Gödöllő, Palotakert' });
  kitNameSign(i, { path: inn, s: sIn - 8, lateral: -3.55, name: 'Gödöllő, Palotakert' });
  kitTimetable(i, { path: inn, s: sIn - 2, lateral: -3.55 });
  kitBench(i, { path: inn, s: sIn + 10, lateral: -3.65, kind: 'green' });
  kitBench(i, { path: inn, s: sIn + 24, lateral: -3.65, kind: 'green' });
  kitBin(i, { path: inn, s: sIn + 14, lateral: -3.75 });
  kitLamp(i, { path, s: km - 40, lateral: -4.2 });
  kitLamp(i, { path, s: km + 36, lateral: -4.2 });
  kitLamp(i, { path: inn, s: sIn - 16, lateral: -3.7 });
  kitLamp(i, { path: inn, s: sIn + 36, lateral: -3.7 });

  // kék névtábla oszlopon a jobb peronon (B: 2023 fotó)
  b.with(inn.frame(sIn + 16, -3.5, PLATFORM_H, chunk.ox, chunk.oy, chunk.oh), () => {
    b.use('st_metal', [0, 300], true).hex(0x2f6b38).cyl([0, 0, 0], [0, 2.65, 0], 0.045);
    i.signs.panel(b, 'pk-kek', 0, 2.45, 0.05, 2.55, 0.4, textSign('Gödöllő, Palotakert', { bg: '#1f5fae', fg: '#fff', weight: '700' }), { double: true, range: [0, 300] });
  });

  stationHall(i);
  ruin(i);
}

export const station: StationDef = { index: 18, build };
